-- FILE: migration 20261217000000_store.sql — the foundation of the live store: new columns, the reader/review/settings/
--   coupon/notification/audit tables, locked-down permissions, helper functions, the restock trigger, and restrictive RLS.
-- Design patterns / concepts:
--   - Least privilege: every new table has RLS on and ALL privileges revoked; the browser can only reach data through
--     SECURITY DEFINER functions (store_snapshot, store_cart, store_checkout…) that check the role themselves.
--   - Database trigger (Observer): store_restock notifies readers when a sold-out or archived book becomes available again.
--   - Restrictive RLS policies: an extra condition AND-ed with the existing policies (e.g. suspended users lose access).
--   - Audit log: store_log writes who did what into store_audit.
--   - Realtime publication: notifications are streamed to the browser (store.jsx subscribes to new rows).
-- Connected to: every later store_* migration; showcase/store.jsx (store_snapshot, store_read, realtime);
--   the send-invoice Edge Function (store_role).

-- Admins can suspend customer accounts.
alter table public.profiles add column if not exists suspended boolean not null default false;
-- New book fields.
alter table public.books
  -- Archived = hidden from customers but kept for order history.
  add column if not exists archived boolean not null default false,
  -- Cover image (WebP data URL resized in the browser).
  add column if not exists cover text not null default '',
  -- "Read a sample" text.
  add column if not exists sample text not null default '';
-- New order fields.
alter table public.orders
  -- 'inside' or 'outside' Dhaka.
  add column if not exists region text,
  -- Delivery fee charged.
  add column if not exists delivery numeric(10,2) not null default 0,
  -- Coupon discount.
  add column if not exists discount numeric(10,2) not null default 0,
  -- Coupon code used.
  add column if not exists coupon text not null default '',
  -- 'cash' | 'card' | 'bkash' | 'nagad'.
  add column if not exists provider text,
  -- Return reason / admin note.
  add column if not exists reason text not null default '',
  -- Status history: [{date, actor, status}, …].
  add column if not exists history jsonb not null default '[]';
-- Replace the old status checks with the full lifecycle.
alter table public.orders drop constraint if exists orders_order_status_check,
  drop constraint if exists orders_payment_status_check;
-- Allowed order statuses (normal flow, cancellation and returns; 'pending' kept for old rows).
alter table public.orders add constraint orders_order_status_check check(order_status in
  ('pending','confirmed','processing','shipped','delivered','cancelled','requested','approved','rejected','refunded')),
  -- Allowed payment statuses.
  add constraint orders_payment_status_check check(payment_status in ('pending','paid','refunded'));
-- Per-reader lists (one row per user).
create table public.reader_data (
  -- Owner; deleted with the user.
  user_id uuid primary key references auth.users on delete cascade,
  -- Arrays of book ids: wishlist, recently viewed, back-in-stock alerts.
  wishlist int[] not null default '{}', recent int[] not null default '{}', alerts int[] not null default '{}',
  -- Saved delivery addresses: [{address, phone, region}, …].
  addresses jsonb not null default '[]'
);
-- Data migration: copy each customer's old single default_address into their new address book.
insert into public.reader_data(user_id,addresses)
 -- One address object per customer that has a non-blank default address.
 select id,jsonb_build_array(jsonb_build_object('address',default_address,'phone',coalesce(phone,''),'region','inside'))
 from public.profiles where role='customer' and nullif(trim(default_address),'') is not null;
-- Book reviews.
create table public.reviews (
  -- Reviewer and book (rows removed if either is deleted).
  user_id uuid references auth.users on delete cascade, book_id int references public.books on delete cascade,
  -- 1–5 stars; text 1–1000 characters (not blank).
  rating int not null check(rating between 1 and 5), body text not null check(length(trim(body)) between 1 and 1000),
  -- One review per user per book (composite primary key).
  created_at timestamptz not null default now(),primary key(user_id,book_id)
);
-- Delivery settings: a single row (id is forced to 1).
create table public.store_settings (
  -- Fees and threshold are non-negative whole taka.
  id int primary key check(id=1), inside int not null check(inside>=0), outside int not null check(outside>=0),
  -- Free delivery from this subtotal.
  free int not null check(free>=0)
);
-- Defaults: ৳60 inside Dhaka, ৳120 outside, free from ৳1500.
insert into public.store_settings values(1,60,120,1500);
-- Coupons: the code plus a JSON config (type, value, cap, min, limit, first, active, genre, expires).
create table public.coupons (code text primary key, config jsonb not null);
-- Starter coupons.
insert into public.coupons values
 -- 10% off the first order, capped at ৳200.
 ('WELCOME10','{"code":"WELCOME10","type":"percent","value":10,"cap":200,"min":0,"limit":1,"first":true,"active":true,"genre":"","expires":""}'),
 -- 20% off novels over ৳300, capped at ৳300.
 ('BOOKFAIR20','{"code":"BOOKFAIR20","type":"percent","value":20,"cap":300,"min":300,"limit":1,"first":false,"active":true,"genre":"Novel","expires":""}'),
 -- Free delivery over ৳500.
 ('FREESHIP','{"code":"FREESHIP","type":"shipping","value":0,"cap":0,"min":500,"limit":1,"first":false,"active":true,"genre":"","expires":""}');
-- In-app notifications.
create table public.notifications (
  -- Id and recipient.
  id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users on delete cascade,
  -- Message, time, read flag.
  body text not null, created_at timestamptz not null default now(),is_read boolean not null default false
);
-- Fast "my notifications, newest first".
create index notifications_by_reader on public.notifications(user_id,created_at desc);
-- Admin audit log: who did what, when.
create table public.store_audit (actor text not null,action text not null,created_at timestamptz not null default now());

-- Turn on RLS for every new table (no policy = no access).
alter table public.reader_data enable row level security;
alter table public.reviews enable row level security;
alter table public.store_settings enable row level security;
alter table public.coupons enable row level security;
alter table public.notifications enable row level security;
alter table public.store_audit enable row level security;
-- Remove all table privileges: these tables are reached only through the store_* functions.
revoke all on public.reader_data,public.reviews,public.store_settings,public.coupons,public.notifications,public.store_audit
 from public,anon,authenticated;
-- No direct writes to books or genres (admins use store_save_books / store_archive_book).
revoke insert,update,delete,truncate on public.books, public.categories from public,anon,authenticated;
-- Users cannot create or delete profiles directly (the sign-up trigger creates them).
revoke insert,delete,truncate on public.profiles from public,anon,authenticated;

-- store_role(): the caller's role, or NULL if signed out or suspended. Every store function starts with this check.
create function public.store_role() returns text language sql stable security definer set search_path='' as $$
 select role from public.profiles where id=auth.uid() and not suspended
$$;
-- store_log(text): append an audit entry named after the caller.
create function public.store_log(p_action text) returns void language sql security definer set search_path='' as $$
 insert into public.store_audit(actor,action)
 select coalesce(nullif(full_name,''),email,'Reader'),p_action from public.profiles where id=auth.uid()
$$;
-- store_notice(user, text): add a notification for a user.
create function public.store_notice(p_user uuid,p_body text) returns void language sql security definer set search_path='' as $$
 insert into public.notifications(user_id,body) values(p_user,p_body)
$$;
-- Internal helpers: not callable from the browser.
revoke execute on function public.store_log(text),public.store_notice(uuid,text) from public,anon,authenticated;
-- store_read(id): mark one of my notifications read (or all of them when id is null). Used by pages/Inbox.jsx.
create function public.store_read(p_id uuid default null) returns void language sql security definer set search_path='' as $$
 update public.notifications set is_read=true where user_id=auth.uid() and (p_id is null or id=p_id)
$$;
-- Signed-in users only.
revoke execute on function public.store_read(uuid) from public,anon;
grant execute on function public.store_read(uuid) to authenticated;
-- store_restock(): trigger function — when a book becomes available again, notify everyone waiting and clear their alert.
create function public.store_restock() returns trigger language plpgsql security definer set search_path='' as $$
begin
  -- Was unavailable (archived or 0 stock) and is now available.
  if (old.archived or old.stock_qty=0) and not new.archived and new.stock_qty>0 then
    -- Remove the alert from every reader waiting for this book, remembering who they are…
    with readers as (
      update public.reader_data set alerts=array_remove(alerts,new.book_id)
       where new.book_id=any(alerts) returning user_id
    -- …and send each one a "back in stock" notification.
    ) insert into public.notifications(user_id,body) select user_id,new.title||' is back in stock.' from readers;
  end if;
  -- Keep the update.
  return new;
end $$;
-- Trigger-only function.
revoke execute on function public.store_restock() from public,anon,authenticated;
-- Fire after a book's archived flag or stock changes.
create trigger store_restock after update of archived,stock_qty on public.books for each row execute function public.store_restock();

-- Restrictive policies (AND-ed with the existing permissive ones):
-- Customers and guests never see archived books; admins see all.
create policy visible_books on public.books as restrictive for select to anon,authenticated
 using (not archived or public.store_role()='admin');
-- Only active customers may touch cart rows.
create policy active_cart on public.cart_items as restrictive for all to authenticated
 using (public.store_role()='customer') with check(public.store_role()='customer');
-- Suspended users cannot read orders.
create policy active_orders on public.orders as restrictive for select to authenticated
 using (public.store_role() is not null);
-- Suspended users cannot update their profile.
create policy active_profile on public.profiles as restrictive for update to authenticated
 using (public.store_role() is not null);

-- Publish only a reader's own notifications, including when using Realtime.
-- Realtime needs SELECT permission…
grant select on public.notifications to authenticated;
-- …limited by RLS to the reader's own rows.
create policy own_notices on public.notifications for select to authenticated using(user_id=auth.uid());
-- Add notifications to Supabase's realtime publication (if it exists), so the browser receives new rows live.
do $$ begin
 if exists(select from pg_publication where pubname='supabase_realtime') then
   alter publication supabase_realtime add table public.notifications;
 end if;
end $$;


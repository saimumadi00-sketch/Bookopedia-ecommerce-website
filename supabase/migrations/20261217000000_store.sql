alter table public.profiles add column if not exists suspended boolean not null default false;
alter table public.books
  add column if not exists archived boolean not null default false,
  add column if not exists cover text not null default '',
  add column if not exists sample text not null default '';
alter table public.orders
  add column if not exists region text,
  add column if not exists delivery numeric(10,2) not null default 0,
  add column if not exists discount numeric(10,2) not null default 0,
  add column if not exists coupon text not null default '',
  add column if not exists provider text,
  add column if not exists reason text not null default '',
  add column if not exists history jsonb not null default '[]';
alter table public.orders drop constraint if exists orders_order_status_check,
  drop constraint if exists orders_payment_status_check;
alter table public.orders add constraint orders_order_status_check check(order_status in
  ('pending','confirmed','processing','shipped','delivered','cancelled','requested','approved','rejected','refunded')),
  add constraint orders_payment_status_check check(payment_status in ('pending','paid','refunded'));
create table public.reader_data (
  user_id uuid primary key references auth.users on delete cascade,
  wishlist int[] not null default '{}', recent int[] not null default '{}', alerts int[] not null default '{}',
  addresses jsonb not null default '[]'
);
insert into public.reader_data(user_id,addresses)
 select id,jsonb_build_array(jsonb_build_object('address',default_address,'phone',coalesce(phone,''),'region','inside'))
 from public.profiles where role='customer' and nullif(trim(default_address),'') is not null;
create table public.reviews (
  user_id uuid references auth.users on delete cascade, book_id int references public.books on delete cascade,
  rating int not null check(rating between 1 and 5), body text not null check(length(trim(body)) between 1 and 1000),
  created_at timestamptz not null default now(),primary key(user_id,book_id)
);
create table public.store_settings (
  id int primary key check(id=1), inside int not null check(inside>=0), outside int not null check(outside>=0),
  free int not null check(free>=0)
);
insert into public.store_settings values(1,60,120,1500);
create table public.coupons (code text primary key, config jsonb not null);
insert into public.coupons values
 ('WELCOME10','{"code":"WELCOME10","type":"percent","value":10,"cap":200,"min":0,"limit":1,"first":true,"active":true,"genre":"","expires":""}'),
 ('BOOKFAIR20','{"code":"BOOKFAIR20","type":"percent","value":20,"cap":300,"min":300,"limit":1,"first":false,"active":true,"genre":"Novel","expires":""}'),
 ('FREESHIP','{"code":"FREESHIP","type":"shipping","value":0,"cap":0,"min":500,"limit":1,"first":false,"active":true,"genre":"","expires":""}');
create table public.notifications (
  id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users on delete cascade,
  body text not null, created_at timestamptz not null default now(),is_read boolean not null default false
);
create index notifications_by_reader on public.notifications(user_id,created_at desc);
create table public.store_audit (actor text not null,action text not null,created_at timestamptz not null default now());

alter table public.reader_data enable row level security;
alter table public.reviews enable row level security;
alter table public.store_settings enable row level security;
alter table public.coupons enable row level security;
alter table public.notifications enable row level security;
alter table public.store_audit enable row level security;
revoke all on public.reader_data,public.reviews,public.store_settings,public.coupons,public.notifications,public.store_audit
 from public,anon,authenticated;
revoke insert,update,delete,truncate on public.books, public.categories from public,anon,authenticated;
revoke insert,delete,truncate on public.profiles from public,anon,authenticated;

create function public.store_role() returns text language sql stable security definer set search_path='' as $$
 select role from public.profiles where id=auth.uid() and not suspended
$$;
create function public.store_log(p_action text) returns void language sql security definer set search_path='' as $$
 insert into public.store_audit(actor,action)
 select coalesce(nullif(full_name,''),email,'Reader'),p_action from public.profiles where id=auth.uid()
$$;
create function public.store_notice(p_user uuid,p_body text) returns void language sql security definer set search_path='' as $$
 insert into public.notifications(user_id,body) values(p_user,p_body)
$$;
revoke execute on function public.store_log(text),public.store_notice(uuid,text) from public,anon,authenticated;
create function public.store_read(p_id uuid default null) returns void language sql security definer set search_path='' as $$
 update public.notifications set is_read=true where user_id=auth.uid() and (p_id is null or id=p_id)
$$;
revoke execute on function public.store_read(uuid) from public,anon;
grant execute on function public.store_read(uuid) to authenticated;
create function public.store_restock() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if (old.archived or old.stock_qty=0) and not new.archived and new.stock_qty>0 then
    with readers as (
      update public.reader_data set alerts=array_remove(alerts,new.book_id)
       where new.book_id=any(alerts) returning user_id
    ) insert into public.notifications(user_id,body) select user_id,new.title||' is back in stock.' from readers;
  end if;
  return new;
end $$;
revoke execute on function public.store_restock() from public,anon,authenticated;
create trigger store_restock after update of archived,stock_qty on public.books for each row execute function public.store_restock();

create policy visible_books on public.books as restrictive for select to anon,authenticated
 using (not archived or public.store_role()='admin');
create policy active_cart on public.cart_items as restrictive for all to authenticated
 using (public.store_role()='customer') with check(public.store_role()='customer');
create policy active_orders on public.orders as restrictive for select to authenticated
 using (public.store_role() is not null);
create policy active_profile on public.profiles as restrictive for update to authenticated
 using (public.store_role() is not null);

-- Publish only a reader's own notifications, including when using Realtime.
grant select on public.notifications to authenticated;
create policy own_notices on public.notifications for select to authenticated using(user_id=auth.uid());
do $$ begin
 if exists(select from pg_publication where pubname='supabase_realtime') then
   alter publication supabase_realtime add table public.notifications;
 end if;
end $$;


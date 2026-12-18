-- FILE: migration 20261217050000_store_snapshot.sql — store_snapshot(): ONE function that returns everything the
--   current viewer is allowed to see, as one JSON object. The whole browser app reads its data from this.
-- Design patterns / concepts:
--   - Facade / Read model: one call replaces dozens of table queries; the JSON is shaped exactly as the browser uses it.
--   - Consistent snapshot: everything is read in one statement, so the books, cart and orders all match each other.
--   - Authorisation inside the query: `staff` (admin) sees everything; a customer sees only their own rows; a guest sees
--     only public data (books, active coupons, anonymous sales). SECURITY DEFINER lets it read tables the browser can't.
--   - Privacy: other users' review ids are hashed (md5) so readers can't learn who wrote a review.
-- Connected to: client/src/showcase/store.jsx refresh() (supabase.rpc('store_snapshot')), which feeds every page.

-- Return the caller's permitted rows in a single consistent snapshot.
create function public.store_snapshot() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  -- Signed-in user id (null for guests).
  viewer uuid := auth.uid();
  -- 'customer' | 'admin' | null (guest or suspended).
  access_role text := public.store_role();
  -- True for admins.
  staff boolean := coalesce(access_role='admin',false);
begin
 -- Signed in but no role → suspended (or profile missing): refuse.
 if viewer is not null and access_role is null then
   raise exception 'Your account is unavailable. Please contact the store.' using errcode='42501';
 end if;
 -- Build the JSON object.
 return jsonb_build_object(
  -- Who this snapshot is for (store.jsx checks it matches the signed-in user).
  'viewer',viewer,
  -- BOOKS: every book (admins also get archived ones), newest first, each with its reviews.
  'books',coalesce((select jsonb_agg(jsonb_build_object(
   -- Identity and genre.
   'id',b.book_id,'title',b.title,'author',b.author,'isbn',b.isbn,'genre',c.category_name,'slug',c.slug,
   -- Year, price, stock, low-stock threshold.
   'year',b.published_year,'price',b.price,'stock',b.stock_qty,'threshold',b.low_stock_threshold,
   -- Cover, archived flag, sample text, description.
   'cover',b.cover,'archived',b.archived,'sample',b.sample,'description',b.description,
   -- Reviews, newest first.
   'reviews',coalesce((select jsonb_agg(jsonb_build_object(
    -- The viewer's own review keeps their id (so the UI knows they reviewed); others get an anonymous hash.
    'userId',case when r.user_id=viewer then viewer::text else md5(r.user_id::text||r.book_id::text) end,
    -- Stars, text, date.
    'rating',r.rating,'text',r.body,'date',r.created_at) order by r.created_at desc)
    from public.reviews r where r.book_id=b.book_id),'[]')
   ) order by b.book_id desc) from public.books b join public.categories c using(category_id)
   -- Archived books for admins only.
   where staff or not b.archived),'[]'),
  -- USERS: admins get every profile; customers get only themselves (with their private lists and cart).
  'users',coalesce((select jsonb_agg(jsonb_build_object(
   -- Profile fields.
   'id',p.id,'name',coalesce(nullif(p.full_name,''),'Reader'),'email',p.email,'role',p.role,'suspended',p.suspended,
   -- Reader lists (only joined for the viewer's own row, see the join below).
   'wishlist',coalesce(d.wishlist,'{}'),'alerts',coalesce(d.alerts,'{}'),'recent',coalesce(d.recent,'{}'),
   -- Saved addresses.
   'addresses',coalesce(d.addresses,'[]'),
   -- Cart lines — only for the viewer's own row.
   'cart',coalesce((select jsonb_agg(jsonb_build_object('bookId',ci.book_id,'qty',ci.quantity) order by ci.created_at)
    from public.cart_items ci where ci.user_id=viewer and p.id=viewer),'[]')
   -- Private reader data is joined only for the viewer (admins don't see customers' wishlists or addresses).
   ) order by p.full_name) from public.profiles p left join public.reader_data d on d.user_id=p.id and p.id=viewer
   -- Admins see all profiles; others only their own.
   where staff or p.id=viewer),'[]'),
  -- ORDERS: admins get all; customers only their own; each with its line items.
  'orders',coalesce((select jsonb_agg(jsonb_build_object(
   -- Identity, owner, date, status.
   'id',o.order_id,'code',o.purchase_code,'userId',o.user_id,'date',o.created_at,'status',o.order_status,
   -- Placed-by-admin flag (old test data), delivery details.
   'admin',o.placed_by_admin,'address',o.shipping_address,'phone',o.customer_phone,'region',o.region,
   -- Payment provider (older rows without a provider fall back to card/cash).
   'payment',coalesce(o.provider,case when o.payment_method='online' then 'card' else 'cash' end),
   -- Paid flag and money breakdown.
   'paid',o.payment_status='paid','coupon',o.coupon,'delivery',o.delivery,'discount',o.discount,'total',o.total_amount,
   -- Subtotal rebuilt from the stored totals; return reason; status history.
   'subtotal',o.total_amount+o.discount-o.delivery,'reason',o.reason,'history',o.history,
   -- Line items as copied at checkout (price and title frozen).
   'items',coalesce((select jsonb_agg(jsonb_build_object('bookId',i.book_id,'qty',i.quantity,'price',i.unit_price,'title',i.book_title))
    from public.order_items i where i.order_id=o.order_id),'[]')
   ) order by o.created_at desc) from public.orders o where staff or o.user_id=viewer),'[]'),
  -- SALES: anonymous recent sales lines (no customer info) for the "Trending" and "Bought together" shelves.
  'sales',coalesce((select jsonb_agg(jsonb_build_object('date',s.day,'items',s.items)) from (
   -- One entry per order: its date and its books.
   select o.created_at::date as day, jsonb_agg(jsonb_build_object('bookId',i.book_id,'qty',i.quantity)) as items
   from public.orders o join public.order_items i using(order_id)
   -- Last 90 days, real customer orders, not cancelled or returned.
   where o.created_at>now()-interval '90 days' and not o.placed_by_admin
     and o.order_status not in ('cancelled','approved','refunded')
   -- Newest 500 orders at most.
   group by o.order_id,o.created_at order by o.created_at desc limit 500
  ) s),'[]'),
  -- Delivery settings (the single row).
  'settings',(select to_jsonb(s) from public.store_settings s where id=1),
  -- Coupons: admins see all; others only active ones.
  'coupons',coalesce((select jsonb_agg(config||jsonb_build_object('code',code) order by code)
    from public.coupons where staff or (config->>'active')::boolean),'[]'),
  -- Audit log: admins only.
  'audit',case when staff then coalesce((select jsonb_agg(jsonb_build_object('actor',actor,'date',created_at,'action',action)
    order by created_at desc) from public.store_audit),'[]') else '[]'::jsonb end,
  -- The viewer's own notifications, newest first.
  'notifications',coalesce((select jsonb_agg(jsonb_build_object('id',id,'userId',user_id,'date',created_at,'text',body,'read',is_read)
    order by created_at desc) from public.notifications where user_id=viewer),'[]')
 );
end $$;
-- Remove the default execute permission…
revoke execute on function public.store_snapshot() from public;
-- …then allow guests (public catalogue) and signed-in users.
grant execute on function public.store_snapshot() to anon,authenticated;

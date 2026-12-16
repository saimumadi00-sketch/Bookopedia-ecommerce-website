-- Return the caller's permitted rows in a single consistent snapshot.
create function public.store_snapshot() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  viewer uuid := auth.uid();
  access_role text := public.store_role();
  staff boolean := coalesce(access_role='admin',false);
begin
 if viewer is not null and access_role is null then
   raise exception 'Your account is unavailable. Please contact the store.' using errcode='42501';
 end if;
 return jsonb_build_object(
  'viewer',viewer,
  'books',coalesce((select jsonb_agg(jsonb_build_object(
   'id',b.book_id,'title',b.title,'author',b.author,'isbn',b.isbn,'genre',c.category_name,'slug',c.slug,
   'year',b.published_year,'price',b.price,'stock',b.stock_qty,'threshold',b.low_stock_threshold,
   'cover',b.cover,'archived',b.archived,'sample',b.sample,'description',b.description,
   'reviews',coalesce((select jsonb_agg(jsonb_build_object(
    'userId',case when r.user_id=viewer then viewer::text else md5(r.user_id::text||r.book_id::text) end,
    'rating',r.rating,'text',r.body,'date',r.created_at) order by r.created_at desc)
    from public.reviews r where r.book_id=b.book_id),'[]')
   ) order by b.book_id desc) from public.books b join public.categories c using(category_id)
   where staff or not b.archived),'[]'),
  'users',coalesce((select jsonb_agg(jsonb_build_object(
   'id',p.id,'name',coalesce(nullif(p.full_name,''),'Reader'),'email',p.email,'role',p.role,'suspended',p.suspended,
   'wishlist',coalesce(d.wishlist,'{}'),'alerts',coalesce(d.alerts,'{}'),'recent',coalesce(d.recent,'{}'),
   'addresses',coalesce(d.addresses,'[]'),
   'cart',coalesce((select jsonb_agg(jsonb_build_object('bookId',ci.book_id,'qty',ci.quantity) order by ci.created_at)
    from public.cart_items ci where ci.user_id=viewer and p.id=viewer),'[]')
   ) order by p.full_name) from public.profiles p left join public.reader_data d on d.user_id=p.id and p.id=viewer
   where staff or p.id=viewer),'[]'),
  'orders',coalesce((select jsonb_agg(jsonb_build_object(
   'id',o.order_id,'code',o.purchase_code,'userId',o.user_id,'date',o.created_at,'status',o.order_status,
   'admin',o.placed_by_admin,'address',o.shipping_address,'phone',o.customer_phone,'region',o.region,
   'payment',coalesce(o.provider,case when o.payment_method='online' then 'card' else 'cash' end),
   'paid',o.payment_status='paid','coupon',o.coupon,'delivery',o.delivery,'discount',o.discount,'total',o.total_amount,
   'subtotal',o.total_amount+o.discount-o.delivery,'reason',o.reason,'history',o.history,
   'items',coalesce((select jsonb_agg(jsonb_build_object('bookId',i.book_id,'qty',i.quantity,'price',i.unit_price,'title',i.book_title))
    from public.order_items i where i.order_id=o.order_id),'[]')
   ) order by o.created_at desc) from public.orders o where staff or o.user_id=viewer),'[]'),
  'sales',coalesce((select jsonb_agg(jsonb_build_object('date',s.day,'items',s.items)) from (
   select o.created_at::date as day, jsonb_agg(jsonb_build_object('bookId',i.book_id,'qty',i.quantity)) as items
   from public.orders o join public.order_items i using(order_id)
   where o.created_at>now()-interval '90 days' and not o.placed_by_admin
     and o.order_status not in ('cancelled','approved','refunded')
   group by o.order_id,o.created_at order by o.created_at desc limit 500
  ) s),'[]'),
  'settings',(select to_jsonb(s) from public.store_settings s where id=1),
  'coupons',coalesce((select jsonb_agg(config||jsonb_build_object('code',code) order by code)
    from public.coupons where staff or (config->>'active')::boolean),'[]'),
  'audit',case when staff then coalesce((select jsonb_agg(jsonb_build_object('actor',actor,'date',created_at,'action',action)
    order by created_at desc) from public.store_audit),'[]') else '[]'::jsonb end,
  'notifications',coalesce((select jsonb_agg(jsonb_build_object('id',id,'userId',user_id,'date',created_at,'text',body,'read',is_read)
    order by created_at desc) from public.notifications where user_id=viewer),'[]')
 );
end $$;
revoke execute on function public.store_snapshot() from public;
grant execute on function public.store_snapshot() to anon,authenticated;

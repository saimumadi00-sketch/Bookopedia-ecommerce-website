-- Run as postgres after migrations on a disposable local database.
-- FILE: supabase/tests/store_checkout.sql — database tests for the live store_checkout(): input validation, coupons
--   (genre, fixed, free shipping, expired, missing), totals that must match, online orders saved as paid and cash as
--   pending, and stock/cart changes. Runs in a transaction that is rolled back.
-- Design pattern: assertion-based SQL tests impersonating users via request.jwt.claims.
begin;
set local plpgsql.check_asserts = on;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000101', 'customer101@example.invalid'),
  ('00000000-0000-4000-8000-000000000102', 'admin102@example.invalid'),
  ('00000000-0000-4000-8000-000000000103', 'inactive103@example.invalid');
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000102';
update public.profiles set suspended = true where id = '00000000-0000-4000-8000-000000000103';
insert into public.categories (category_id, category_name, slug) overriding system value values
  (-201, 'Checkout qualifying', 'checkout-qualifying'), (-202, 'Checkout other', 'checkout-other');
insert into public.books (book_id, category_id, title, author, isbn, price, stock_qty, archived)
overriding system value values
  (-203, -201, 'Qualifying', 'Test', 'checkout-203', 50, 6, false),
  (-202, -202, 'Other', 'Test', 'checkout-202', 20, 1, false),
  (-201, -202, 'Archived', 'Test', 'checkout-201', 20, 1, true);
update public.store_settings set inside = 10, outside = 25, free = 150 where id = 1;
insert into public.coupons (code, config) values
  ('TGENRE', '{"active":true,"type":"percent","value":20,"cap":21,"min":100,"genre":"Checkout qualifying","limit":1}'),
  ('TFIRST', '{"active":true,"type":"fixed","value":5,"first":true}'),
  ('TEXPIRED', '{"active":true,"type":"shipping","expires":"2000-01-01"}'),
  ('TSHIP', '{"active":true,"type":"shipping"}'),
  ('TFIX', '{"active":true,"type":"fixed","value":60,"cap":15}');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000101';
do $test$
declare
  details jsonb := '{"address":" Dhaka ","phone":"+88017-12345678","region":"outside","payment":"bkash","code":" tgenre ","total":125}';
  bad jsonb;
  receipt jsonb;
  target uuid;
  denied uuid;
begin
  assert not has_function_privilege('anon','public.store_checkout(jsonb)','execute');
  assert not has_function_privilege('authenticated','public.process_checkout(text,text,text,text)','execute');
  insert into public.cart_items(user_id, book_id, quantity) values (auth.uid(), -203, 2), (auth.uid(), -202, 2);
  begin
    perform public.store_checkout(details);
    assert false, 'Oversold';
  exception when raise_exception then
    assert sqlerrm like 'Check the quantity%';
  end;
  update public.cart_items set quantity = 1 where book_id = -202;
  insert into public.cart_items(user_id, book_id) values (auth.uid(), -201);
  begin
    perform public.store_checkout(details);
    assert false, 'Archived book purchased';
  exception when raise_exception then
    assert sqlerrm like 'Remove unavailable%';
  end;
  delete from public.cart_items where book_id = -201;
  for bad in select value from jsonb_array_elements(
    '[{"total":1},{"total":null},{"payment":"online"},{"address":" "},{"region":null},{"phone":"01212345678"},{"code":"TEXPIRED"},{"code":"MISSING"}]'
  ) loop
    begin
      perform public.store_checkout(details || bad);
      assert false, 'Invalid checkout accepted';
    exception when raise_exception then null;
    end;
  end loop;
  assert (select stock_qty = 6 from public.books where book_id = -203);
  assert (select count(*) = 2 from public.cart_items);
  assert not exists (select from public.orders);

  receipt := public.store_checkout(details);
  target := (receipt->>'order_id')::uuid;
  assert (select purchase_code = receipt->>'purchase_code' and total_amount = 125 and delivery = 25
    and discount = 20 and coupon = 'TGENRE' and payment_method = 'online' and provider = 'bkash'
    and payment_status = 'paid' and shipping_address = 'Dhaka' and order_status = 'confirmed'
    and history->0->>'status' = 'confirmed' and history->0 ?& array['actor','date']
    from public.orders where order_id = target);
  assert (select count(*) = 2 and sum(subtotal) = 120 from public.order_items where order_id = target);
  assert not exists (select from public.cart_items);
  assert (select stock_qty = 4 from public.books where book_id = -203);

  insert into public.cart_items(user_id, book_id, quantity) values (auth.uid(), -203, 3);
  begin
    perform public.store_checkout(details || '{"total":129}');
    assert false, 'Coupon reused';
  exception when raise_exception then
    assert sqlerrm like 'You reached%';
  end;
  begin
    perform public.store_checkout(details || '{"code":"TFIRST","total":145}');
    assert false, 'First-order coupon reused';
  exception when raise_exception then
    assert sqlerrm like 'This coupon%';
  end;
  perform public.store_checkout(details || '{"code":"TFIX","payment":"cash","total":135}');
  assert exists (select from public.orders where payment_method = 'cash' and payment_status = 'pending'
    and delivery = 0 and discount = 15 and total_amount = 135);
  insert into public.cart_items(user_id, book_id, quantity) values (auth.uid(), -203, 1);
  perform public.store_checkout(details || '{"code":"TSHIP","region":"inside","payment":"card","total":50}');
  assert (select stock_qty = 0 from public.books where book_id = -203);

  foreach denied in array array['00000000-0000-4000-8000-000000000102','00000000-0000-4000-8000-000000000103']::uuid[] loop
    perform set_config('request.jwt.claim.sub', denied::text, true);
    begin
      perform public.store_checkout(details);
      assert false, 'Non-customer checkout accepted';
    exception when insufficient_privilege then null;
    end;
  end loop;
end;
$test$;
reset role;
do $test$
begin
  assert (select count(*) = 3 from public.orders o
    join public.notifications n on n.user_id = o.user_id and n.body = 'Order #' || o.purchase_code || ' confirmed'
    join public.store_audit a on a.action = n.body
    where o.user_id = '00000000-0000-4000-8000-000000000101');
end;
$test$;
rollback;

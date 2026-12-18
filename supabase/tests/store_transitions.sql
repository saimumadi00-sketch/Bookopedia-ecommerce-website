-- Run as postgres on a disposable local Supabase database.
-- FILE: supabase/tests/store_transitions.sql — database tests for store_transition(): allowed and forbidden moves for
--   admins and customers, return reasons, restocking on cancel/refund, paid→refunded, audit and notifications.
-- Design pattern: assertion-based SQL tests of the order state machine; rolled back at the end.
begin;
set local plpgsql.check_asserts = on;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000101', 'owner@example.invalid'),
  ('00000000-0000-4000-8000-000000000102', 'other@example.invalid'),
  ('00000000-0000-4000-8000-000000000103', 'admin@example.invalid');
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000103';
insert into public.categories (category_id, category_name, slug) overriding system value
values (-401, 'Transitions', 'transition-test');
insert into public.books (book_id, category_id, title, author, isbn, price, stock_qty)
overriding system value values (-401, -401, 'Transitions', 'Test', 'test-transition', 5, 0);
insert into public.orders (order_id, purchase_code, user_id, customer_name, shipping_address,
                           payment_method, payment_status, total_amount)
values
  ('00000000-0000-4000-8000-000000000201', 'TRANS-A', '00000000-0000-4000-8000-000000000101',
   'Owner', 'Test', 'online', 'paid', 10),
  ('00000000-0000-4000-8000-000000000202', 'TRANS-B', '00000000-0000-4000-8000-000000000101',
   'Owner', 'Test', 'cash', 'pending', 10);
insert into public.order_items (order_id, book_id, book_title, unit_price, quantity, subtotal)
select order_id, -401, 'Transitions', 5, 2, 10 from public.orders where purchase_code in ('TRANS-A', 'TRANS-B');

set local role authenticated;
do $$
declare
  buyer text := '00000000-0000-4000-8000-000000000101';
  seller text := '00000000-0000-4000-8000-000000000103';
  prepaid uuid := '00000000-0000-4000-8000-000000000201';
  cod uuid := '00000000-0000-4000-8000-000000000202';
begin
  assert not has_function_privilege('anon', 'public.store_transition(uuid,text,text)', 'EXECUTE');
  assert not has_function_privilege('public.admin_set_order_status(uuid,text)', 'EXECUTE');
  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000102', true);
  begin
    perform public.store_transition(prepaid, 'cancelled');
    raise exception 'Other customer cancelled purchase';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub', buyer, true);
  begin
    perform public.store_transition(cod, 'processing');
    raise exception 'Customer advanced delivery';
  exception when insufficient_privilege then null;
  end;
  perform public.store_transition(prepaid, 'cancelled');
  begin
    perform public.store_transition(prepaid, 'cancelled');
    raise exception 'Duplicate cancellation';
  exception when invalid_parameter_value then null;
  end;
  perform set_config('request.jwt.claim.sub', seller, true);
  begin
    perform public.store_transition(cod, 'delivered');
    raise exception 'Skipped delivery steps';
  exception when invalid_parameter_value then null;
  end;
  perform public.store_transition(cod, 'processing');
  perform public.store_transition(cod, 'shipped');
  perform public.store_transition(cod, 'delivered');
  assert (select payment_status = 'paid' from public.orders where order_id = cod);
  begin
    perform public.store_transition(cod, 'requested', 'Test');
    raise exception 'Admin requested return';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub', buyer, true);
  begin
    perform public.store_transition(cod, 'requested', E' \t ');
    raise exception 'Blank reason accepted';
  exception when invalid_parameter_value then null;
  end;
  perform public.store_transition(cod, 'requested', ' Damaged ');
  perform set_config('request.jwt.claim.sub', seller, true);
  perform public.store_transition(cod, 'approved');
  assert (select stock_qty = 2 from public.books where book_id = -401);
  perform public.store_transition(cod, 'refunded');
  begin
    perform public.store_transition(cod, 'refunded');
    raise exception 'Duplicate refund';
  exception when invalid_parameter_value then null;
  end;
end;
$$;
reset role;
do $$
begin
  assert (select stock_qty = 4 from public.books where book_id = -401);
  assert (select payment_status = 'refunded' and order_status = 'cancelled'
            from public.orders where purchase_code = 'TRANS-A');
  assert (select payment_status = 'refunded' and reason = 'Damaged'
             and jsonb_array_length(history) = 6 and history->-1->>'status' = 'refunded'
             and history->3->>'actor' = 'owner@example.invalid' and history->3->>'date' is not null
            from public.orders where purchase_code = 'TRANS-B');
  assert (select count(*) = 7 from public.store_audit where action like 'Order #TRANS-%');
  assert (select count(*) = 7 from public.notifications
           where user_id = '00000000-0000-4000-8000-000000000101' and body like 'Order #TRANS-%');
end;
$$;
rollback;

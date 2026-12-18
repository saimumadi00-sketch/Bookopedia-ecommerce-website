-- Run as postgres on a disposable local Supabase database.
-- FILE: supabase/tests/checkout.sql — database tests for the OLD process_checkout() (superseded): stock checks, order
--   creation, admin block, delivery marking paid. Everything runs in one transaction that is rolled back at the end.
-- Design pattern: assertion-based SQL tests (ASSERT inside DO blocks; plpgsql.check_asserts turns them on).
begin;
set local plpgsql.check_asserts = on;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'buyer@example.invalid'),
  ('00000000-0000-4000-8000-000000000002', 'other@example.invalid'),
  ('00000000-0000-4000-8000-000000000003', 'seller@example.invalid');
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000003';

insert into public.categories (category_id, category_name, slug) overriding system value
values (-101, 'Checkout test', 'checkout-regression');
insert into public.books (book_id, category_id, title, author, isbn, price, stock_qty)
overriding system value values
  (-103, -101, 'First', 'Test', 'test-first', 12.50, 3),
  (-102, -101, 'Last copy', 'Test', 'test-last', 5, 1),
  (-101, -101, 'Late', 'Test', 'test-late', 10, 1);

-- Deterministically add a new cart row between pricing and writing the lines.
create function pg_temp.add_late_item() returns trigger language plpgsql as $$
begin
  insert into public.cart_items (user_id, book_id, quantity) values (new.user_id, -101, 1);
  return new;
end;
$$;
create trigger checkout_test_late after insert on public.orders
  for each row execute function pg_temp.add_late_item();

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
do $test$
declare
  receipt jsonb;
  target uuid;
begin
  assert not has_function_privilege('anon', 'public.process_checkout(text,text,text,text)', 'EXECUTE');
  assert not has_table_privilege('anon', 'public.orders', 'SELECT');
  assert not has_column_privilege('public.profiles', 'role', 'UPDATE');
  assert not has_column_privilege('public.cart_items', 'user_id', 'UPDATE');
  assert not has_any_column_privilege('public.orders', 'INSERT,UPDATE');
  assert not has_any_column_privilege('public.order_items', 'INSERT,UPDATE');
  assert not has_table_privilege('public.orders', 'DELETE,TRUNCATE');
  assert not has_table_privilege('public.order_items', 'DELETE,TRUNCATE');

  insert into public.cart_items (user_id, book_id, quantity) values
    (auth.uid(), -103, 2), (auth.uid(), -102, 2);
  begin
    perform public.process_checkout('cash', 'Test address');
    raise exception 'Oversell succeeded';
  exception when raise_exception then
    if sqlerrm not like 'Insufficient stock%' then raise; end if;
  end;
  assert (select stock_qty = 3 from public.books where book_id = -103);
  assert (select count(*) = 2 from public.cart_items);
  assert not exists (select from public.orders);

  update public.cart_items set quantity = 1, updated_at = now() where book_id = -102;
  receipt := public.process_checkout('cash', ' Test address ', null, '01712345678');
  target := (receipt->>'order_id')::uuid;
  assert (receipt->>'total_amount')::numeric = 30 and jsonb_array_length(receipt->'items') = 2;
  assert receipt->>'payment_status' = 'pending' and receipt->>'order_status' = 'confirmed';
  assert (select count(*) = 2 and sum(subtotal) = 30 from public.order_items where order_id = target);
  assert (select count(*) = 1 and min(book_id) = -101 from public.cart_items);
  assert (select stock_qty = 1 from public.books where book_id = -103);
  assert (select stock_qty = 0 from public.books where book_id = -102);
  assert (select default_address = 'Test address' and phone = '01712345678' from public.profiles where id = auth.uid());
  begin
    perform public.admin_set_order_status(target, 'delivered');
    raise exception 'Buyer changed status';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
  assert not exists (select from public.cart_items);
  assert not exists (select from public.orders);
  assert not exists (select from public.order_items);
  delete from public.cart_items;
  assert not found;
  begin
    perform public.process_checkout('cash', 'Test address');
    raise exception 'Empty checkout succeeded';
  exception when raise_exception then
    if sqlerrm <> 'Your cart is empty.' then raise; end if;
  end;

  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000003', true);
  assert not exists (select from public.cart_items);
  begin
    insert into public.cart_items (user_id, book_id, quantity) values (auth.uid(), -103, 1);
    raise exception 'Admin wrote cart';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.process_checkout('online', 'Test address', 'SIM-TEST');
    raise exception 'Admin checked out';
  exception when insufficient_privilege then null;
  end;
  assert (select count(*) = 2 from public.order_items where order_id = target);
  perform public.admin_set_order_status(target, 'delivered');
  assert (select payment_status = 'paid' and order_status = 'delivered' from public.orders where order_id = target);
end;
$test$;
rollback;

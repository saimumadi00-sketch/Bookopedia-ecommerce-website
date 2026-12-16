-- Also applies to installations with the original dashboard tables.
alter table public.cart_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

revoke all on public.cart_items, public.orders, public.order_items from public, anon, authenticated;
grant select on public.profiles, public.orders, public.order_items to authenticated;
grant select, delete, insert (user_id, book_id, quantity), update (quantity, updated_at)
  on public.cart_items to authenticated;
grant select, update (invoice_sent_at) on public.orders to service_role;
grant select on public.order_items to service_role;

-- Restrictive policies bound any older permissive dashboard policies.
create policy cart_api on public.cart_items for all to authenticated using (true);
create policy cart_customer_only on public.cart_items as restrictive for all to authenticated
  using (user_id = (select auth.uid()) and exists (
    select 1 from public.profiles where id = (select auth.uid()) and role = 'customer'
  ))
  with check (user_id = (select auth.uid()) and quantity is not null and quantity > 0 and exists (
    select 1 from public.profiles where id = (select auth.uid()) and role = 'customer'
  ));

create policy orders_api on public.orders for select to authenticated using (true);
create policy orders_owner_or_admin on public.orders as restrictive for select to authenticated
  using (user_id = (select auth.uid()) or exists (
    select 1 from public.profiles where id = (select auth.uid()) and role = 'admin'
  ));

create policy lines_api on public.order_items for select to authenticated using (true);
create policy lines_visible_order on public.order_items as restrictive for select to authenticated
  using (exists (select 1 from public.orders o where o.order_id = order_items.order_id));

create or replace function public.process_checkout(
  p_payment_method text,
  p_shipping_address text default '',
  p_transaction_id text default null,
  p_phone text default null
) returns jsonb
language plpgsql security definer set search_path = ''
as $checkout$
declare
  v_user_id uuid := auth.uid();
  v_customer_name text;
  v_customer_email text;
  v_role text;
  v_address text := trim(coalesce(p_shipping_address, ''));
  v_phone text := nullif(trim(p_phone), '');
  v_total numeric(10,2) := 0;
  v_purchase_code text;
  v_order_id uuid;
  v_payment_status text;
  v_item record;
  v_items_json jsonb := '[]';
begin
  if v_user_id is null then
    raise exception 'Authentication required to checkout.';
  end if;

  -- Serialize checkouts and role changes for this buyer before reading the cart.
  select p.role, coalesce(nullif(trim(p.full_name), ''), split_part(u.email, '@', 1), 'Customer'), u.email
    into v_role, v_customer_name, v_customer_email
    from public.profiles p join auth.users u on u.id = p.id
   where p.id = v_user_id
   for no key update of p;

  if v_role is distinct from 'customer' then
    raise exception 'Store admins cannot place orders. Sign in with a customer account to buy books.' using errcode = '42501';
  end if;
  if p_payment_method is null or p_payment_method not in ('cash', 'online') then
    raise exception 'Invalid payment method.';
  end if;
  if v_address = '' then
    raise exception 'Please enter your delivery address.';
  end if;
  if v_phone is not null and v_phone !~ '^\+?[0-9][0-9 -]{6,18}[0-9]$' then
    raise exception 'Enter a phone number the courier can call, for example 01712 345678.';
  end if;

  -- Lock shared inventory in book order. Only consume rows in this statement's snapshot.
  for v_item in
    select ci.cart_item_id, ci.book_id, ci.quantity, b.title, b.price, b.stock_qty
      from public.cart_items ci join public.books b on b.book_id = ci.book_id
     where ci.user_id = v_user_id
     order by ci.book_id, ci.cart_item_id
     for update of ci for no key update of b
  loop
    if v_item.quantity is null or v_item.quantity <= 0 then
      raise exception 'Quantity must be at least 1.';
    end if;
    if v_item.stock_qty < v_item.quantity then
      raise exception 'Insufficient stock for "%". Available: %', v_item.title, v_item.stock_qty;
    end if;
    update public.books set stock_qty = stock_qty - v_item.quantity where book_id = v_item.book_id;
    delete from public.cart_items where cart_item_id = v_item.cart_item_id;

    v_total := v_total + v_item.price * v_item.quantity;
    v_items_json := v_items_json || jsonb_build_object(
      'book_id', v_item.book_id, 'title', v_item.title, 'unit_price', v_item.price,
      'quantity', v_item.quantity, 'subtotal', v_item.price * v_item.quantity
    );
  end loop;
  if v_items_json = '[]'::jsonb then
    raise exception 'Your cart is empty.';
  end if;

  v_purchase_code := 'BKP-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(gen_random_uuid()::text, 1, 6));
  v_payment_status := case when p_payment_method = 'online' then 'paid' else 'pending' end;

  insert into public.orders (
    purchase_code, user_id, customer_name, customer_email, customer_phone,
    shipping_address, payment_method, payment_status, transaction_id, total_amount
  ) values (
    v_purchase_code, v_user_id, v_customer_name, v_customer_email, v_phone,
    v_address, p_payment_method, v_payment_status, p_transaction_id, v_total
  ) returning order_id into v_order_id;

  insert into public.order_items (order_id, book_id, book_title, unit_price, quantity, subtotal)
  select v_order_id, book_id, title, unit_price, quantity, subtotal
    from jsonb_to_recordset(v_items_json)
      as line(book_id int, title text, unit_price numeric, quantity int, subtotal numeric);

  update public.profiles set default_address = v_address, phone = coalesce(v_phone, phone)
   where id = v_user_id;

  return jsonb_build_object(
    'order_id', v_order_id, 'purchase_code', v_purchase_code,
    'customer_name', v_customer_name, 'customer_email', v_customer_email,
    'customer_phone', v_phone, 'shipping_address', v_address,
    'payment_method', p_payment_method, 'payment_status', v_payment_status,
    'order_status', (select order_status from public.orders where order_id = v_order_id),
    'transaction_id', p_transaction_id, 'total_amount', v_total,
    'created_at', now(), 'items', v_items_json
  );
end;
$checkout$;

revoke execute on function public.process_checkout(text, text, text, text) from public, anon;
grant execute on function public.process_checkout(text, text, text, text) to authenticated;

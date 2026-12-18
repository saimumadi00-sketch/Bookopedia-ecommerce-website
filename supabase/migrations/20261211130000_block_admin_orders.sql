-- Store admins must not buy from their own store; any order they did place is flagged for the admin table.
-- FILE: migration 20261211130000_block_admin_orders.sql — flags old admin-placed orders (test data) and blocks admins from
--   checking out. The process_checkout() below is SUPERSEDED (store_checkout replaced it and enforces the same rule
--   through store_role() = 'customer').
-- Connected to: store_snapshot (sends placed_by_admin as `admin`), showcase/Admin.jsx (the "Admin" badge),
--   showcase/Analytics.jsx and lib/orders.js (exclude admin orders from sales figures).

-- New flag on orders.
alter table public.orders add column if not exists placed_by_admin boolean not null default false;

-- Back-fill: mark every existing order whose buyer is an admin.
update public.orders o
   set placed_by_admin = true
  from public.profiles p
 where p.id = o.user_id and p.role = 'admin';

-- Same function as before, plus the admin check after the sign-in check.
-- process_checkout v3 (superseded): identical to v2 in 20261207000000_checkout_contact.sql except the admin block.
create or replace function public.process_checkout(p_payment_method text, p_shipping_address text default ''::text, p_transaction_id text default null::text, p_phone text default null::text)
 -- The new order as JSON.
 returns jsonb
 -- Procedural SQL.
 language plpgsql
 -- Owner rights.
 security definer
 -- Search path.
 set search_path to 'public'
as $function$
declare
  -- Buyer.
  v_user_id uuid := auth.uid();
  -- Name and email copied onto the order.
  v_customer_name text;
  v_customer_email text;
  -- Trimmed address.
  v_address text := trim(coalesce(p_shipping_address, ''));
  -- Trimmed phone or null.
  v_phone text := nullif(trim(coalesce(p_phone, '')), '');
  -- Running total.
  v_total numeric(10, 2) := 0;
  -- Receipt code.
  v_purchase_code text;
  -- New order id.
  v_order_id uuid;
  -- 'paid' or 'pending'.
  v_payment_status text;
  -- Loop variable.
  v_item record;
  -- Lines returned to the caller.
  v_items_json jsonb := '[]'::jsonb;
begin
  -- Must be signed in.
  if v_user_id is null then
    raise exception 'Authentication required to checkout.';
  end if;

  -- NEW in this version: admins cannot buy.
  if exists (select 1 from public.profiles where id = v_user_id and role = 'admin') then
    raise exception 'Store admins cannot place orders. Sign in with a customer account to buy books.' using errcode = '42501';
  end if;

  -- Valid payment method.
  if p_payment_method not in ('cash', 'online') then
    raise exception 'Invalid payment method.';
  end if;

  -- Address required.
  if v_address = '' then
    raise exception 'Please enter your delivery address.';
  end if;

  -- Loose phone format check.
  if v_phone is not null and v_phone !~ '^\+?[0-9][0-9 -]{6,18}[0-9]$' then
    raise exception 'Enter a phone number the courier can call, for example 01712 345678.';
  end if;

  -- Buyer's display name and email.
  select
    coalesce(nullif(trim(p.full_name), ''), split_part(u.email, '@', 1), 'Customer'),
    u.email
  into v_customer_name, v_customer_email
  from auth.users u
  left join public.profiles p on p.id = u.id
  where u.id = v_user_id;

  -- Empty cart.
  if not exists (select 1 from public.cart_items where user_id = v_user_id) then
    raise exception 'Your cart is empty.';
  end if;

  -- Pass 1: lock the books and check stock, adding up the total.
  for v_item in
    select ci.cart_item_id, ci.book_id, ci.quantity, b.title, b.price, b.stock_qty
    from public.cart_items ci
    join public.books b on b.book_id = ci.book_id
    where ci.user_id = v_user_id
    for update of b
  loop
    -- Not enough copies.
    if v_item.stock_qty < v_item.quantity then
      raise exception 'Insufficient stock for "%". Available: %', v_item.title, v_item.stock_qty;
    end if;
    -- Add to the total.
    v_total := v_total + (v_item.price * v_item.quantity);
  end loop;

  -- Receipt code.
  v_purchase_code := 'BKP-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
  -- Online "paid" immediately in this version.
  v_payment_status := case when p_payment_method = 'online' then 'paid' else 'pending' end;

  -- Create the order.
  insert into public.orders (
    purchase_code, user_id, customer_name, customer_email, customer_phone,
    shipping_address, payment_method, payment_status, transaction_id, total_amount
  )
  values (
    v_purchase_code, v_user_id, v_customer_name, v_customer_email, v_phone,
    v_address, p_payment_method, v_payment_status, p_transaction_id, v_total
  )
  returning order_id into v_order_id;

  -- Pass 2: create the lines and reduce stock.
  for v_item in
    select ci.book_id, ci.quantity, b.title, b.price
    from public.cart_items ci
    join public.books b on b.book_id = ci.book_id
    where ci.user_id = v_user_id
  loop
    -- Order line.
    insert into public.order_items (order_id, book_id, book_title, unit_price, quantity, subtotal)
    values (v_order_id, v_item.book_id, v_item.title, v_item.price, v_item.quantity, v_item.price * v_item.quantity);

    -- Reduce stock.
    update public.books
    set stock_qty = stock_qty - v_item.quantity
    where book_id = v_item.book_id;

    -- Add the line to the returned JSON.
    v_items_json := v_items_json || jsonb_build_object(
      'book_id', v_item.book_id,
      'title', v_item.title,
      'unit_price', v_item.price,
      'quantity', v_item.quantity,
      'subtotal', v_item.price * v_item.quantity
    );
  end loop;

  -- Empty the cart.
  delete from public.cart_items where user_id = v_user_id;

  -- Remember the delivery details.
  update public.profiles
  set default_address = v_address,
      phone = coalesce(v_phone, phone)
  where id = v_user_id;

  -- Return the order summary.
  return jsonb_build_object(
    'order_id', v_order_id,
    'purchase_code', v_purchase_code,
    'customer_name', v_customer_name,
    'customer_email', v_customer_email,
    'customer_phone', v_phone,
    'shipping_address', v_address,
    'payment_method', p_payment_method,
    'payment_status', v_payment_status,
    'order_status', (select order_status from public.orders where order_id = v_order_id),
    'transaction_id', p_transaction_id,
    'total_amount', v_total,
    'created_at', now(),
    'items', v_items_json
  );
end;
$function$;

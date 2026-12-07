-- Checkout contact details + profile role lock-down.
-- Depends on the cart/orders tables (cart_items, orders, order_items) that were
-- created in the Supabase dashboard for the Cart-Checkout branch.

-- 1. Saved delivery details on the profile, and the phone number on each order.
alter table public.profiles
  add column if not exists phone text,
  add column if not exists default_address text;

alter table public.orders
  add column if not exists customer_phone text;

-- 2. Security fix: "Users can update own profile" had no column limit, so any
--    signed-in user could set their own role to 'admin'. Users may now edit
--    only their own name and delivery details; role changes need the service role.
revoke update on public.profiles from anon, authenticated;
grant update (full_name, phone, default_address) on public.profiles to authenticated;

-- 3. process_checkout gains an optional phone number, validates the address and
--    phone, and remembers both on the profile for next time. The old 3-argument
--    version is dropped so PostgREST has one unambiguous function; existing
--    3-argument calls still work through the default.
drop function if exists public.process_checkout(text, text, text);

create function public.process_checkout(
  p_payment_method text,
  p_shipping_address text default '',
  p_transaction_id text default null,
  p_phone text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_user_id uuid := auth.uid();
  v_customer_name text;
  v_customer_email text;
  v_address text := trim(coalesce(p_shipping_address, ''));
  v_phone text := nullif(trim(coalesce(p_phone, '')), '');
  v_total numeric(10, 2) := 0;
  v_purchase_code text;
  v_order_id uuid;
  v_payment_status text;
  v_item record;
  v_items_json jsonb := '[]'::jsonb;
begin
  if v_user_id is null then
    raise exception 'Authentication required to checkout.';
  end if;

  if p_payment_method not in ('cash', 'online') then
    raise exception 'Invalid payment method.';
  end if;

  if v_address = '' then
    raise exception 'Please enter your delivery address.';
  end if;

  if v_phone is not null and v_phone !~ '^\+?[0-9][0-9 -]{6,18}[0-9]$' then
    raise exception 'Enter a phone number the courier can call, for example 01712 345678.';
  end if;

  select
    coalesce(nullif(trim(p.full_name), ''), split_part(u.email, '@', 1), 'Customer'),
    u.email
  into v_customer_name, v_customer_email
  from auth.users u
  left join public.profiles p on p.id = u.id
  where u.id = v_user_id;

  if not exists (select 1 from public.cart_items where user_id = v_user_id) then
    raise exception 'Your cart is empty.';
  end if;

  for v_item in
    select ci.cart_item_id, ci.book_id, ci.quantity, b.title, b.price, b.stock_qty
    from public.cart_items ci
    join public.books b on b.book_id = ci.book_id
    where ci.user_id = v_user_id
    for update of b
  loop
    if v_item.stock_qty < v_item.quantity then
      raise exception 'Insufficient stock for "%". Available: %', v_item.title, v_item.stock_qty;
    end if;
    v_total := v_total + (v_item.price * v_item.quantity);
  end loop;

  v_purchase_code := 'BKP-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
  v_payment_status := case when p_payment_method = 'online' then 'paid' else 'pending' end;

  insert into public.orders (
    purchase_code, user_id, customer_name, customer_email, customer_phone,
    shipping_address, payment_method, payment_status, transaction_id, total_amount
  )
  values (
    v_purchase_code, v_user_id, v_customer_name, v_customer_email, v_phone,
    v_address, p_payment_method, v_payment_status, p_transaction_id, v_total
  )
  returning order_id into v_order_id;

  for v_item in
    select ci.book_id, ci.quantity, b.title, b.price
    from public.cart_items ci
    join public.books b on b.book_id = ci.book_id
    where ci.user_id = v_user_id
  loop
    insert into public.order_items (order_id, book_id, book_title, unit_price, quantity, subtotal)
    values (v_order_id, v_item.book_id, v_item.title, v_item.price, v_item.quantity, v_item.price * v_item.quantity);

    update public.books
    set stock_qty = stock_qty - v_item.quantity
    where book_id = v_item.book_id;

    v_items_json := v_items_json || jsonb_build_object(
      'book_id', v_item.book_id,
      'title', v_item.title,
      'unit_price', v_item.price,
      'quantity', v_item.quantity,
      'subtotal', v_item.price * v_item.quantity
    );
  end loop;

  delete from public.cart_items where user_id = v_user_id;

  -- remember the delivery details for the next checkout
  update public.profiles
  set default_address = v_address,
      phone = coalesce(v_phone, phone)
  where id = v_user_id;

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

revoke execute on function public.process_checkout(text, text, text, text) from public, anon;
grant execute on function public.process_checkout(text, text, text, text) to authenticated;

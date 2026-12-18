-- Simulated online payment: card, bKash and Nagad orders are recorded as paid (simulated); cash stays pending until delivery.
-- FILE: migration 20261218010000_simulated_online_payment.sql — the CURRENT (live) version of store_checkout().
--   It replaces 20261217060000 (which left every order unpaid); the only difference is the payment_status line.
-- Design patterns / concepts:
--   - Transaction script: the whole checkout (validate → lock → price → coupon → order → lines → empty cart → notify)
--     runs as one database transaction; any error rolls everything back, so stock is never lost or double-sold.
--   - Pessimistic locking: the cart rows and their books are locked (FOR UPDATE / FOR NO KEY UPDATE) in book_id order.
--   - Server-side truth: prices, delivery and discount are recalculated here; the browser's total must match exactly.
--   - Strategy (client side): lib/PaymentStrategy.js runs the simulated payment before this function is called.
-- Connected to: showcase/Checkout.jsx submit() → run('store_checkout') in showcase/store.jsx; mirrored by
--   showcase/commerce.js (quote / placeOrder) for the preview and the tests.
create or replace function public.store_checkout(p_details jsonb) returns jsonb
-- Security definer (users cannot write orders directly); safe search path.
language plpgsql security definer set search_path = ''
as $checkout$
declare
  -- The buyer.
  buyer uuid := auth.uid();
  -- Name and email copied onto the order.
  buyer_name text;
  buyer_email text;
  -- Trimmed address and phone from the request.
  address_input text := regexp_replace(p_details->>'address', '^\s+|\s+$', '', 'g');
  phone_input text := regexp_replace(p_details->>'phone', '^\s+|\s+$', '', 'g');
  -- 'inside' | 'outside'.
  zone_name text := p_details->>'region';
  -- 'cash' | 'card' | 'bkash' | 'nagad'.
  payment text := p_details->>'payment';
  -- Coupon code, trimmed and upper-cased ('' if none).
  promo text := upper(regexp_replace(coalesce(p_details->>'code', ''), '^\s+|\s+$', '', 'g'));
  -- The coupon's JSON config.
  rules jsonb;
  -- Delivery fees and threshold.
  settings public.store_settings%rowtype;
  -- Today's date in Dhaka (coupon expiry and the receipt code use local time).
  today date := (now() at time zone 'Asia/Dhaka')::date;
  -- Loop variable for cart rows.
  item record;
  -- Order lines collected as JSON.
  lines jsonb := '[]';
  -- Sum of price × quantity.
  merchandise numeric := 0;
  -- Value of the coupon-qualifying books.
  eligible numeric;
  -- Delivery fee.
  shipping numeric;
  -- Coupon discount.
  savings numeric := 0;
  -- Final total.
  amount_due numeric;
  -- Receipt code, e.g. BKP-20261218-1A2B3C4D.
  receipt_code text;
  -- New order id.
  target uuid;
  -- Notification and audit text.
  action_text text;
begin
  -- Serialize first-order and per-buyer coupon checks with profile changes.
  -- Lock the buyer's profile so two checkouts by the same customer run one after the other.
  select coalesce(nullif(trim(p.full_name), ''), split_part(u.email, '@', 1), 'Customer'), u.email
    into buyer_name, buyer_email
    from public.profiles p join auth.users u on u.id = p.id
   where p.id = buyer for no key update of p;
  -- Must be an active customer.
  if not found or public.store_role() is distinct from 'customer' then
    raise exception 'Use an active customer account to order.' using errcode = '42501';
  end if;
  -- Address must be a non-blank string.
  if jsonb_typeof(p_details->'address') is distinct from 'string' or address_input = '' then
    raise exception 'Enter a delivery address.';
  end if;
  -- Phone must be a Bangladesh mobile number (spaces and dashes ignored).
  if jsonb_typeof(p_details->'phone') is distinct from 'string'
     or regexp_replace(phone_input, '[\s-]', '', 'g') !~ '^(\+?88)?01[3-9][0-9]{8}$' then
    raise exception 'Enter a Bangladesh mobile number.';
  end if;
  -- Valid delivery zone.
  if zone_name is null or zone_name not in ('inside', 'outside') then
    raise exception 'Select a delivery region.';
  end if;
  -- Valid payment method.
  if payment is null or payment not in ('cash', 'card', 'bkash', 'nagad') then
    raise exception 'Select a payment method.';
  end if;
  -- Read the delivery settings (shared lock: an admin can't change them mid-checkout).
  select * into strict settings from public.store_settings where id = 1 for share;
  -- Coupon checks (before touching stock).
  if promo <> '' then
    -- Load the coupon.
    select config into rules from public.coupons where upper(code) = promo for share;
    -- Missing, inactive or expired.
    if (rules->>'active')::boolean is not true or nullif(rules->>'expires', '')::date < today then
      raise exception 'Coupon is invalid or expired.';
    end if;
    -- First-order-only coupon, but the buyer has a non-cancelled order already.
    if (rules->>'first')::boolean and exists (
      select from public.orders where user_id = buyer and order_status <> 'cancelled'
    ) then
      raise exception 'This coupon is for first orders only.';
    end if;
    -- Per-customer use limit reached (0 = unlimited).
    if (rules->>'limit')::int > 0 and (
      select count(*) from public.orders
       where user_id = buyer and order_status <> 'cancelled' and upper(coupon) = promo
    ) >= (rules->>'limit')::int then
      raise exception 'You reached the per-customer limit for this coupon.';
    end if;
  end if;

  -- Consume only the locked snapshot. Any later exception rolls the changes back.
  -- Walk the cart, locking each cart row and its book, in book_id order (avoids deadlocks with other checkouts).
  for item in
    select ci.cart_item_id, ci.book_id, ci.quantity, b.title, b.price, b.stock_qty, b.archived, c.category_name
      from public.cart_items ci join public.books b using (book_id)
      join public.categories c using (category_id)
     where ci.user_id = buyer
     order by ci.book_id, ci.cart_item_id
     for update of ci for no key update of b
  loop
    -- Archived books cannot be bought.
    if item.archived then raise exception 'Remove unavailable books to continue.'; end if;
    -- Quantity must be 1..stock.
    if item.quantity is null or item.quantity < 1 or item.quantity > item.stock_qty then
      raise exception 'Check the quantity for %', item.title;
    end if;
    -- Reserve the stock.
    update public.books set stock_qty = stock_qty - item.quantity where book_id = item.book_id;
    -- Empty this cart line.
    delete from public.cart_items where cart_item_id = item.cart_item_id;
    -- Add to the subtotal.
    merchandise := merchandise + item.price * item.quantity;
    -- Counts towards the coupon if the coupon has no genre or the genre matches.
    if nullif(rules->>'genre', '') is null or item.category_name = rules->>'genre' then
      eligible := coalesce(eligible, 0) + item.price * item.quantity;
    end if;
    -- Remember the line (price and title frozen as they are now).
    lines := lines || jsonb_build_object('book_id', item.book_id, 'title', item.title,
      'price', item.price, 'quantity', item.quantity);
  end loop;
  -- Nothing was in the cart.
  if lines = '[]'::jsonb then raise exception 'Your cart is empty.'; end if;
  -- Delivery: free at/above the threshold, otherwise the zone fee.
  shipping := case when merchandise >= settings.free then 0
                   when zone_name = 'inside' then settings.inside else settings.outside end;
  -- Apply the coupon.
  if promo <> '' then
    -- No qualifying books.
    if eligible is null then raise exception 'Add a qualifying book for this coupon.'; end if;
    -- Minimum spend on qualifying books.
    if eligible < (rules->>'min')::numeric then
      raise exception 'Spend at least % on qualifying books.', rules->>'min';
    end if;
    -- Discount by coupon type.
    case rules->>'type'
      -- Free delivery.
      when 'shipping' then shipping := 0;
      -- Percent of the qualifying amount.
      when 'percent' then savings := eligible * (rules->>'value')::numeric / 100;
      -- Fixed taka amount.
      when 'fixed' then savings := (rules->>'value')::numeric;
      -- Unknown type.
      else raise exception 'Invalid coupon type.';
    end case;
    -- Sanity check.
    if savings is null or savings < 0 then raise exception 'Invalid coupon value.'; end if;
    -- Never more than the qualifying amount, nor more than the cap (0 = no cap); round to poisha.
    savings := round(least(eligible, savings, nullif((rules->>'cap')::numeric, 0)), 2);
  end if;
  -- The total.
  amount_due := merchandise + shipping - savings;
  -- The browser's total must match exactly — otherwise prices changed (or someone tampered): refuse.
  if jsonb_typeof(p_details->'total') is distinct from 'number'
     or (p_details->>'total')::numeric is distinct from amount_due then
    raise exception 'Order total changed. Review your cart and try again.';
  end if;

  -- Receipt code: BKP-<date>-<8 random hex characters>.
  receipt_code := 'BKP-' || to_char(today, 'YYYYMMDD') || '-' || upper(substr(gen_random_uuid()::text, 1, 8));
  -- Create the order header.
  insert into public.orders (
    -- Columns being filled.
    purchase_code, user_id, customer_name, customer_email, customer_phone, shipping_address,
    payment_method, payment_status, transaction_id, provider, total_amount,
    region, delivery, discount, coupon, order_status, history
  ) values (
    -- Code, buyer, contact and delivery details.
    receipt_code, buyer, buyer_name, buyer_email, phone_input, address_input,
    -- 'cash' or 'online'.
    case when payment = 'cash' then 'cash' else 'online' end,
    -- SIMULATED PAYMENT: online orders are recorded as paid now; cash is paid on delivery.
    case when payment = 'cash' then 'pending' else 'paid' end,
    -- Simulated transaction id for online payments; the provider name; the total.
    case when payment <> 'cash' then 'SIM-' || gen_random_uuid()::text end, payment, amount_due,
    -- Zone, fees, coupon; first status 'confirmed' (shown as Pending).
    zone_name, shipping, savings, promo, 'confirmed',
    -- First history entry.
    jsonb_build_array(jsonb_build_object('date', now(), 'actor', buyer_name, 'status', 'confirmed'))
  ) returning order_id into target;

  -- Create the order lines from the collected JSON.
  insert into public.order_items (order_id, book_id, book_title, unit_price, quantity, subtotal)
  select target, book_id, title, price, quantity, price * quantity
    from jsonb_to_recordset(lines) as line(book_id int, title text, price numeric, quantity int);
  -- Remember the delivery details on the profile.
  update public.profiles set default_address = address_input, phone = phone_input where id = buyer;
  -- e.g. "Order #BKP-20261218-1A2B3C4D confirmed".
  action_text := 'Order #' || receipt_code || ' confirmed';
  -- Customer notification.
  perform public.store_notice(buyer, action_text);
  -- Admin audit.
  perform public.store_log(action_text);
  -- Returned to the browser, which opens /receipt/<purchase_code>.
  return jsonb_build_object('purchase_code', receipt_code, 'order_id', target, 'total_amount', amount_due);
end;
$checkout$;

-- Signed-in users only (the function checks for an active customer itself).
revoke execute on function public.store_checkout(jsonb) from public, anon;
grant execute on function public.store_checkout(jsonb) to authenticated;

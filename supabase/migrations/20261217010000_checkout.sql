revoke execute on function public.process_checkout(text, text, text, text) from public, anon, authenticated;

create function public.store_checkout(p_details jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $checkout$
declare
  buyer uuid := auth.uid();
  buyer_name text;
  buyer_email text;
  address_input text := regexp_replace(p_details->>'address', '^\s+|\s+$', '', 'g');
  phone_input text := regexp_replace(p_details->>'phone', '^\s+|\s+$', '', 'g');
  zone_name text := p_details->>'region';
  payment text := p_details->>'payment';
  promo text := upper(regexp_replace(coalesce(p_details->>'code', ''), '^\s+|\s+$', '', 'g'));
  rules jsonb;
  settings public.store_settings%rowtype;
  today date := (now() at time zone 'Asia/Dhaka')::date;
  item record;
  lines jsonb := '[]';
  merchandise numeric := 0;
  eligible numeric;
  shipping numeric;
  savings numeric := 0;
  amount_due numeric;
  receipt_code text;
  target uuid;
  action_text text;
begin
  -- Serialize first-order and per-buyer coupon checks with profile changes.
  select coalesce(nullif(trim(p.full_name), ''), split_part(u.email, '@', 1), 'Customer'), u.email
    into buyer_name, buyer_email
    from public.profiles p join auth.users u on u.id = p.id
   where p.id = buyer for no key update of p;
  if not found or public.store_role() is distinct from 'customer' then
    raise exception 'Use an active customer account to order.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_details->'address') is distinct from 'string' or address_input = '' then
    raise exception 'Enter a delivery address.';
  end if;
  if jsonb_typeof(p_details->'phone') is distinct from 'string'
     or regexp_replace(phone_input, '[\s-]', '', 'g') !~ '^(\+?88)?01[3-9][0-9]{8}$' then
    raise exception 'Enter a Bangladesh mobile number.';
  end if;
  if zone_name is null or zone_name not in ('inside', 'outside') then
    raise exception 'Select a delivery region.';
  end if;
  if payment is null or payment not in ('cash', 'card', 'bkash', 'nagad') then
    raise exception 'Select a payment method.';
  end if;
  select * into strict settings from public.store_settings where id = 1 for share;
  if promo <> '' then
    select config into rules from public.coupons where upper(code) = promo for share;
    if (rules->>'active')::boolean is not true or nullif(rules->>'expires', '')::date < today then
      raise exception 'Coupon is invalid or expired.';
    end if;
    if (rules->>'first')::boolean and exists (
      select from public.orders where user_id = buyer and order_status <> 'cancelled'
    ) then
      raise exception 'This coupon is for first orders only.';
    end if;
    if (rules->>'limit')::int > 0 and (
      select count(*) from public.orders
       where user_id = buyer and order_status <> 'cancelled' and upper(coupon) = promo
    ) >= (rules->>'limit')::int then
      raise exception 'You reached the per-customer limit for this coupon.';
    end if;
  end if;

  -- Consume only the locked snapshot. Any later exception rolls the changes back.
  for item in
    select ci.cart_item_id, ci.book_id, ci.quantity, b.title, b.price, b.stock_qty, b.archived, c.category_name
      from public.cart_items ci join public.books b using (book_id)
      join public.categories c using (category_id)
     where ci.user_id = buyer
     order by ci.book_id, ci.cart_item_id
     for update of ci for no key update of b
  loop
    if item.archived then raise exception 'Remove unavailable books to continue.'; end if;
    if item.quantity is null or item.quantity < 1 or item.quantity > item.stock_qty then
      raise exception 'Check the quantity for %', item.title;
    end if;
    update public.books set stock_qty = stock_qty - item.quantity where book_id = item.book_id;
    delete from public.cart_items where cart_item_id = item.cart_item_id;
    merchandise := merchandise + item.price * item.quantity;
    if nullif(rules->>'genre', '') is null or item.category_name = rules->>'genre' then
      eligible := coalesce(eligible, 0) + item.price * item.quantity;
    end if;
    lines := lines || jsonb_build_object('book_id', item.book_id, 'title', item.title,
      'price', item.price, 'quantity', item.quantity);
  end loop;
  if lines = '[]'::jsonb then raise exception 'Your cart is empty.'; end if;
  shipping := case when merchandise >= settings.free then 0
                   when zone_name = 'inside' then settings.inside else settings.outside end;
  if promo <> '' then
    if eligible is null then raise exception 'Add a qualifying book for this coupon.'; end if;
    if eligible < (rules->>'min')::numeric then
      raise exception 'Spend at least % on qualifying books.', rules->>'min';
    end if;
    case rules->>'type'
      when 'shipping' then shipping := 0;
      when 'percent' then savings := eligible * (rules->>'value')::numeric / 100;
      when 'fixed' then savings := (rules->>'value')::numeric;
      else raise exception 'Invalid coupon type.';
    end case;
    if savings is null or savings < 0 then raise exception 'Invalid coupon value.'; end if;
    savings := round(least(eligible, savings, nullif((rules->>'cap')::numeric, 0)), 2);
  end if;
  amount_due := merchandise + shipping - savings;
  if jsonb_typeof(p_details->'total') is distinct from 'number'
     or (p_details->>'total')::numeric is distinct from amount_due then
    raise exception 'Order total changed. Review your cart and try again.';
  end if;

  receipt_code := 'BKP-' || to_char(today, 'YYYYMMDD') || '-' || upper(substr(gen_random_uuid()::text, 1, 8));
  insert into public.orders (
    purchase_code, user_id, customer_name, customer_email, customer_phone, shipping_address,
    payment_method, payment_status, transaction_id, provider, total_amount,
    region, delivery, discount, coupon, order_status, history
  ) values (
    receipt_code, buyer, buyer_name, buyer_email, phone_input, address_input,
    case when payment = 'cash' then 'cash' else 'online' end,
    case when payment = 'cash' then 'pending' else 'paid' end,
    case when payment <> 'cash' then 'SIM-' || gen_random_uuid()::text end, payment, amount_due,
    zone_name, shipping, savings, promo, 'confirmed',
    jsonb_build_array(jsonb_build_object('date', now(), 'actor', buyer_name, 'status', 'confirmed'))
  ) returning order_id into target;

  insert into public.order_items (order_id, book_id, book_title, unit_price, quantity, subtotal)
  select target, book_id, title, price, quantity, price * quantity
    from jsonb_to_recordset(lines) as line(book_id int, title text, price numeric, quantity int);
  update public.profiles set default_address = address_input, phone = phone_input where id = buyer;
  action_text := 'Order #' || receipt_code || ' confirmed';
  perform public.store_notice(buyer, action_text);
  perform public.store_log(action_text);
  return jsonb_build_object('purchase_code', receipt_code, 'order_id', target, 'total_amount', amount_due);
end;
$checkout$;

revoke execute on function public.store_checkout(jsonb) from public, anon;
grant execute on function public.store_checkout(jsonb) to authenticated;

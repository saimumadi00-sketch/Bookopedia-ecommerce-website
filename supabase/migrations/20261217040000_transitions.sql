revoke all on function public.admin_set_order_status(uuid, text) from public, anon, authenticated;

create or replace function public.store_transition(p_order uuid, p_status text, p_reason text default '')
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_role text := public.store_role();
  actor_name text;
  purchase public.orders%rowtype;
  item record;
  note text := nullif(regexp_replace(p_reason, '^[[:space:]]+|[[:space:]]+$', '', 'g'), '');
  action text;
begin
  if auth.uid() is null or actor_role is null or actor_role not in ('admin', 'customer')
     or (actor_role = 'admin' and p_status = 'requested')
     or (actor_role = 'customer' and p_status not in ('requested', 'cancelled')) then
    raise exception 'You cannot perform this action.' using errcode = '42501';
  end if;

  select * into purchase from public.orders
   where order_id = p_order and (actor_role = 'admin' or user_id = auth.uid())
   for update;
  if not found then
    raise exception 'Order unavailable.' using errcode = '42501';
  end if;

  if p_status is null or not (case purchase.order_status
    when 'pending' then p_status in ('processing', 'cancelled')
    when 'confirmed' then p_status in ('processing', 'cancelled')
    when 'processing' then p_status in ('shipped', 'cancelled')
    when 'shipped' then p_status = 'delivered'
    when 'delivered' then p_status = 'requested'
    when 'requested' then p_status in ('approved', 'rejected')
    when 'approved' then p_status = 'refunded'
    else false
  end) then
    raise exception 'Invalid order transition.' using errcode = '22023';
  end if;
  if p_status = 'requested' and note is null then
    raise exception 'Enter a reason for the return.' using errcode = '22023';
  end if;

  select coalesce(nullif(full_name, ''), email, 'Reader') into actor_name
    from public.profiles where id = auth.uid();
  action := 'Order #' || purchase.purchase_code || ' ' || p_status;
  if p_status in ('cancelled', 'refunded') then
    -- Match checkout's book lock order for overlapping purchases.
    for item in select book_id, quantity from public.order_items
                 where order_id = p_order order by book_id
    loop
      update public.books set stock_qty = stock_qty + item.quantity where book_id = item.book_id;
      if not found then
        raise exception 'Cannot restock a missing book.';
      end if;
    end loop;
    if purchase.payment_status = 'paid' then
      purchase.payment_status := 'refunded';
      action := action || ' · ৳' || purchase.total_amount || ' returned';
    end if;
  elsif p_status = 'delivered' then
    purchase.payment_status := 'paid';
  end if;

  update public.orders
     set order_status = p_status, payment_status = purchase.payment_status,
         reason = coalesce(note, reason),
         history = coalesce(history, '[]'::jsonb) || jsonb_build_object(
           'date', clock_timestamp(), 'actor', actor_name, 'status', p_status)
   where order_id = p_order;
  action := action || coalesce(' · ' || note, '');
  perform public.store_log(action);
  perform public.store_notice(purchase.user_id, action);
  return p_status;
end;
$$;

revoke all on function public.store_transition(uuid, text, text) from public, anon;
grant execute on function public.store_transition(uuid, text, text) to authenticated;

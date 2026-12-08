-- Admin order-status changes for the Seller-Central-style admin dashboard.
-- orders has no UPDATE policy; this definer function is the only write path, and it checks the admin role itself.
create or replace function public.admin_set_order_status(p_order_id uuid, p_status text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') then
    raise exception 'Only admins can change order status' using errcode = '42501';
  end if;

  if p_status not in ('confirmed', 'processing', 'shipped', 'delivered') then
    raise exception 'Unknown order status: %', p_status using errcode = '22023';
  end if;

  -- cash on delivery is collected at the door, so a delivered order is paid
  update public.orders
     set order_status = p_status,
         payment_status = case when p_status = 'delivered' then 'paid' else payment_status end
   where order_id = p_order_id;

  if not found then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;

  return p_status;
end;
$$;

revoke all on function public.admin_set_order_status(uuid, text) from public, anon;
grant execute on function public.admin_set_order_status(uuid, text) to authenticated;

-- Admin order-status changes for the Seller-Central-style admin dashboard.
-- orders has no UPDATE policy; this definer function is the only write path, and it checks the admin role itself.
-- FILE: migration 20261208000000_admin_order_status.sql — SUPERSEDED. admin_set_order_status() was the first admin
--   "move the order along" function. Migration 20261217040000_transitions.sql revoked it and replaced it with
--   store_transition() (full state machine, cancellations, returns, refunds, audit, notifications).
-- Design patterns: Command function with a built-in authorisation check (SECURITY DEFINER + role check).
-- Connected to (historically): client/src/lib/CartService.js setOrderStatus() (no longer called).
create or replace function public.admin_set_order_status(p_order_id uuid, p_status text)
-- Returns the new status.
returns text
-- Procedural SQL.
language plpgsql
-- Runs with the owner's rights (users have no UPDATE policy on orders).
security definer
-- Safe search path.
set search_path = ''
as $$
begin
  -- Caller must be an admin.
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') then
    raise exception 'Only admins can change order status' using errcode = '42501';
  end if;

  -- Only the four normal statuses existed at this point.
  if p_status not in ('confirmed', 'processing', 'shipped', 'delivered') then
    raise exception 'Unknown order status: %', p_status using errcode = '22023';
  end if;

  -- cash on delivery is collected at the door, so a delivered order is paid
  -- Set the status; mark paid on delivery.
  update public.orders
     set order_status = p_status,
         payment_status = case when p_status = 'delivered' then 'paid' else payment_status end
   where order_id = p_order_id;

  -- No such order.
  if not found then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;

  -- The new status.
  return p_status;
end;
$$;

-- Signed-in users only (the function checks for admin itself).
revoke all on function public.admin_set_order_status(uuid, text) from public, anon;
grant execute on function public.admin_set_order_status(uuid, text) to authenticated;

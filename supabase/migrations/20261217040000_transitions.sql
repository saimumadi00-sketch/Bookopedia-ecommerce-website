-- FILE: migration 20261217040000_transitions.sql — store_transition(): the ONE way an order's status changes
--   (admin: process/ship/deliver/approve/reject/refund; customer: cancel/request a return).
-- Design patterns / concepts:
--   - State machine enforced in the database: the CASE block lists every allowed move; anything else is rejected.
--   - Role-based authorisation: admins and customers may do different moves; customers only on their own orders.
--   - Row locking (SELECT … FOR UPDATE): two people changing the same order at once are serialised.
--   - Side effects in one transaction: restock, payment status, history, audit log and notification all succeed or fail together.
-- Connected to: showcase/Admin.jsx (Orders panel buttons) and showcase/Checkout.jsx Receipt (Cancel / Request return),
--   both via run('store_transition', …) in showcase/store.jsx. Mirrored in JavaScript by commerce.js transition() for tests.

-- The older admin-only status function is switched off (replaced by store_transition).
revoke all on function public.admin_set_order_status(uuid, text) from public, anon, authenticated;

-- store_transition(order, new status, optional reason) → the new status.
create or replace function public.store_transition(p_order uuid, p_status text, p_reason text default '')
-- Returns the new status text.
returns text
-- Procedural SQL.
language plpgsql
-- Runs with owner rights (users cannot update orders directly).
security definer
-- Safe search path.
set search_path = ''
as $$
declare
  -- Caller's role (null if suspended or signed out).
  actor_role text := public.store_role();
  -- Caller's display name (for history and audit).
  actor_name text;
  -- The order row.
  purchase public.orders%rowtype;
  -- Loop variable for line items.
  item record;
  -- Trimmed reason, or null if blank.
  note text := nullif(regexp_replace(p_reason, '^[[:space:]]+|[[:space:]]+$', '', 'g'), '');
  -- Audit and notification text.
  action text;
begin
  -- Who may request which change: signed-in active users only; admins cannot request returns;
  -- customers may only cancel or request a return.
  if auth.uid() is null or actor_role is null or actor_role not in ('admin', 'customer')
     or (actor_role = 'admin' and p_status = 'requested')
     or (actor_role = 'customer' and p_status not in ('requested', 'cancelled')) then
    -- 42501 = insufficient privilege.
    raise exception 'You cannot perform this action.' using errcode = '42501';
  end if;

  -- Load and LOCK the order (admins: any order; customers: only their own).
  select * into purchase from public.orders
   where order_id = p_order and (actor_role = 'admin' or user_id = auth.uid())
   for update;
  -- Missing or not theirs.
  if not found then
    raise exception 'Order unavailable.' using errcode = '42501';
  end if;

  -- The state machine: which new statuses are allowed from the current one.
  if p_status is null or not (case purchase.order_status
    -- Old rows: same as confirmed.
    when 'pending' then p_status in ('processing', 'cancelled')
    -- Pending → processing or cancelled.
    when 'confirmed' then p_status in ('processing', 'cancelled')
    -- Processing → shipped or cancelled.
    when 'processing' then p_status in ('shipped', 'cancelled')
    -- Shipped → delivered.
    when 'shipped' then p_status = 'delivered'
    -- Delivered → return requested.
    when 'delivered' then p_status = 'requested'
    -- Requested → approved or rejected.
    when 'requested' then p_status in ('approved', 'rejected')
    -- Approved → refunded.
    when 'approved' then p_status = 'refunded'
    -- Final states: no moves.
    else false
  end) then
    -- 22023 = invalid parameter.
    raise exception 'Invalid order transition.' using errcode = '22023';
  end if;
  -- A return request needs a reason.
  if p_status = 'requested' and note is null then
    raise exception 'Enter a reason for the return.' using errcode = '22023';
  end if;

  -- Caller's name for the history.
  select coalesce(nullif(full_name, ''), email, 'Reader') into actor_name
    from public.profiles where id = auth.uid();
  -- e.g. "Order #BKP-20261218-1A2B3C4D shipped".
  action := 'Order #' || purchase.purchase_code || ' ' || p_status;
  -- Cancel or refund → put the books back and reverse the payment.
  if p_status in ('cancelled', 'refunded') then
    -- Match checkout's book lock order for overlapping purchases.
    -- Lock books in book_id order (same as checkout) to avoid deadlocks.
    for item in select book_id, quantity from public.order_items
                 where order_id = p_order order by book_id
    loop
      -- Restock (the store_restock trigger then notifies anyone waiting).
      update public.books set stock_qty = stock_qty + item.quantity where book_id = item.book_id;
      -- The book was deleted.
      if not found then
        raise exception 'Cannot restock a missing book.';
      end if;
    end loop;
    -- Paid orders (simulated online, or delivered cash) become refunded.
    if purchase.payment_status = 'paid' then
      purchase.payment_status := 'refunded';
      -- Mention the amount in the audit text.
      action := action || ' · ৳' || purchase.total_amount || ' returned';
    end if;
  -- Delivery = the courier collected the cash → paid.
  elsif p_status = 'delivered' then
    purchase.payment_status := 'paid';
  end if;

  -- Save the change.
  update public.orders
     -- New status and payment status; keep the reason if no new note.
     set order_status = p_status, payment_status = purchase.payment_status,
         reason = coalesce(note, reason),
         -- Append a history entry {date, actor, status}.
         history = coalesce(history, '[]'::jsonb) || jsonb_build_object(
           'date', clock_timestamp(), 'actor', actor_name, 'status', p_status)
   where order_id = p_order;
  -- Add the note to the audit text.
  action := action || coalesce(' · ' || note, '');
  -- Admin audit log.
  perform public.store_log(action);
  -- Notify the customer (realtime pushes it to their browser).
  perform public.store_notice(purchase.user_id, action);
  -- The new status.
  return p_status;
end;
$$;

-- Signed-in users only (the function itself checks the role and ownership).
revoke all on function public.store_transition(uuid, text, text) from public, anon;
grant execute on function public.store_transition(uuid, text, text) to authenticated;

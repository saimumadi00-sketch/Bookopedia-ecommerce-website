-- Launch-audit fixes.

-- 1. handle_new_user is a trigger; nobody should reach it through /rest/v1/rpc.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- 2. The send-invoice edge function sends one email per order; this records when it did.
--    Only the service role writes it (orders has no UPDATE policy for users).
alter table public.orders add column if not exists invoice_sent_at timestamptz;

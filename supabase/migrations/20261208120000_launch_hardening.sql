-- Launch-audit fixes.
-- FILE: migration 20261208120000_launch_hardening.sql — two fixes from the pre-launch security audit.
-- Connected to: 20261202000000_profiles_and_roles.sql (handle_new_user), supabase/functions/send-invoice (invoice_sent_at).

-- 1. handle_new_user is a trigger; nobody should reach it through /rest/v1/rpc.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- 2. The send-invoice edge function sends one email per order; this records when it did.
--    Only the service role writes it (orders has no UPDATE policy for users).
-- Null = not sent yet; send-invoice claims it atomically to guarantee one email per order.
alter table public.orders add column if not exists invoice_sent_at timestamptz;

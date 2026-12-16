# Local Supabase checkout

These migrations support the existing CartService and invoice function. The fictional /showcase store runs independently.

On a fresh disposable Supabase database, apply the migrations in filename order. The December 6 baseline supplies the three tables needed by checkout_contact. The December 16 migration grants client access and replaces process_checkout. Apply the full chain before using the app.

For an existing dashboard installation, compare column types, defaults, foreign keys, and uniqueness against the baseline first. In particular, check for one cart row per buyer and book, unique purchase codes, and UUID order IDs. CREATE TABLE IF NOT EXISTS preserves existing rows and skips existing definitions. It cannot repair schema drift. The baseline predates later migration history, so include the earlier missing migration when replaying locally. The forward migration also works with compatible dashboard tables alone.

Customers can manage their own cart and read their orders and lines. Admins can read all orders and lines and change status through admin_set_order_status. Both roles lack direct order writes. The invoice function uses the service role for invoice_sent_at. Online payment remains simulated. A paid status from this RPC is unsuitable as evidence of real payment.

## Regression checks

With a migrated disposable local database and its postgres connection URL in LOCAL_DATABASE_URL, run from PowerShell:

```powershell
psql -X -v ON_ERROR_STOP=1 "$env:LOCAL_DATABASE_URL" -f supabase/tests/checkout.sql
```

The test rolls back its fixtures and trigger. It checks permissions, ownership, admin status changes, and rollback when the second title lacks stock. A trigger adds a third title after pricing to check that later additions survive and stay off the receipt.

For actual lock contention, use two local sessions with separate transactions. Set role authenticated and request.jwt.claim.sub to the buyer UUID in each transaction. Start with one cart row. Call process_checkout('cash', 'Test address') in session A and leave the transaction open. Call it again in B. B should wait until A commits, then report an empty cart. Roll back B and verify one order and one stock deduction. Repeat with two different buyers competing for one remaining copy. B should report insufficient stock and retain its cart. Use disposable data because these checks commit A.

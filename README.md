# Bookopedia

An online bookstore for readers in Bangladesh. Search by title, author or ISBN, see the exact edition and live stock, pay cash on delivery or by simulated card/bKash/Nagad, and track every order from Pending to Delivered, with cancellations, returns and refunds.

CSE327 Software Engineering project, North South University, Fall 2026.

Live: **https://bookopedia-blue.vercel.app**

## Presenting Bookopedia

Start the website at `/` with your Supabase environment settings. Follow the [presentation walkthrough](docs/showcase.md). All accounts share one store and checkout writes real database orders.

**Payments:** cash on delivery is real (the order is paid when an admin marks it delivered). Card, bKash and Nagad are **simulated** by `client/src/lib/PaymentStrategy.js`: any test number of 6 or more digits is approved after a short "processing" step, a number ending in `0000` is declined (no order is created), and no money moves. Simulated orders are saved as *Paid (simulated)*; cancelling one marks it *Refunded*. See [database setup](docs/db-showcase.md).

## Stack

- **Client:** React 19, Vite, React Router, Motion. Plain CSS with design tokens from [`DESIGN.md`](DESIGN.md). Heavy pages load on demand (code splitting).
- **Backend:** [Supabase](https://supabase.com): Postgres, Auth, Realtime, Edge Functions. The browser talks to Supabase directly. Row-level security and `SECURITY DEFINER` database functions decide what each visitor may read or change; the browser cannot write store tables directly.
- **Email:** the `send-invoice` Edge Function emails a receipt after checkout (Resend).
- **Tests:** Node's built-in test runner (client), SQL assertion tests (database), Jest + supertest (legacy server).

> `server/` holds the earlier Express + MySQL API from the first Phase 1 build. The storefront no longer uses it.

## Run it locally

You need **Node 20.19+** (22 recommended).

```bash
cd client
npm install
cp .env.example .env    # set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY
npm run dev             # http://localhost:5173
```

Use the **publishable** key (`sb_publishable_…`), from Project Settings → API Keys. Never put the secret or `service_role` key in the client: everything in `client/.env` is shipped to the browser.

### Setting up a fresh Supabase project

1. Run `supabase/migrations/*.sql` in order, then `supabase/seed.sql`, in the SQL editor (or with `supabase db push` if you use the CLI). The live checkout is `20261218010000_simulated_online_payment.sql`; earlier checkout migrations are kept as history and marked *superseded*.
2. **Authentication → URL Configuration:** set Site URL to your site (`http://localhost:5173` in development) and add `http://localhost:5173/**` to Redirect URLs. Password-reset links only return to listed URLs.
3. **Authentication → Providers → Email:** set the minimum password length to 8.
4. **Email delivery:** Supabase's built-in email only reaches members of your Supabase team, at 2 emails an hour. Before real customers sign up, add custom SMTP (Authentication → Emails → SMTP), for example Resend, Brevo or Gmail SMTP. For a demo without SMTP, turn **Confirm email** off so new accounts can sign in at once.
5. **Invoice email:** deploy `supabase/functions/send-invoice` and set the `RESEND_API_KEY` secret (optional: `INVOICE_FROM`, `SITE_URL`).
6. **Admins:** new accounts are customers. Promote one with `update public.profiles set role = 'admin' where email = '…';`.

## Deploy (Vercel)

Vercel project `bookopedia`, root directory `client/`. Production deploys from `main`.

```bash
cd client
vercel deploy          # preview
vercel deploy --prod   # production
```

- `client/vercel.json` sends every path to `index.html`, so links like `/books/9780262046305` work when opened directly.
- `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are set in the Vercel project for Production and Preview (`vercel env ls`).
- The live URL must also be in Supabase's Redirect URLs, or password-reset links won't return to the site.

## Tests

```bash
cd client && npm test      # 36 checks
cd server && npm test      # 19 checks (legacy API, throwaway MySQL)
```

- **Client (`npm test`):** live catalogue checks against Supabase as a guest (search, paging, error codes, guests cannot write), plus unit tests for order statuses, simulated payment, search, recommendations, coupons, CSV import, analytics, and a full purchase → delivery → return → refund scenario.
- **Database (`supabase/tests/*.sql`):** run as `postgres` on a disposable local database; each file is one rolled-back transaction testing `store_checkout`, `store_transition` and the full store flow.

## How it works

The browser loads one **snapshot** of everything the viewer may see, and every change goes through one database function:

| Call (supabase-js) | What it does | Who |
|---|---|---|
| `rpc('store_snapshot')` | Books, the viewer's cart/lists/orders/notifications, coupons, settings; admins also get all users, orders and the audit log | Everyone |
| `rpc('store_cart', { p_book, p_qty })` | Set a cart quantity (0 removes); checks stock | Customer |
| `rpc('store_reader', { p_field, p_value })` | Save wishlist, back-in-stock alerts, recently viewed or address book | Customer |
| `rpc('store_checkout', { p_details })` | Locks stock, recalculates prices, delivery and coupon, refuses if the browser's total differs, saves the order | Customer |
| `rpc('store_transition', { p_order, p_status, p_reason })` | Order state machine: cancel / request return (customer); process, ship, deliver, approve, reject, refund (admin). Restocks and refunds | Customer, admin |
| `rpc('store_review', …)` | Review a book you received (one per book) | Customer |
| `rpc('store_save_books' / 'store_archive_book' / 'store_suspend_customer' / 'store_save_coupon' / 'store_save_delivery', …)` | Inventory (incl. CSV import), customers, coupons, delivery fees; every change is audited | Admin |
| `rpc('store_read', { p_id })` | Mark notifications read | Signed in |

Suspended accounts lose access everywhere (`store_role()` returns null). New notifications reach the browser live through Supabase Realtime.

## Pages

| Path | Page | Who |
|---|---|---|
| `/` | Landing: search desk, genre stalls, how ordering works | Everyone |
| `/books`, `/books/:isbn` | Catalogue (typo-tolerant search, filters, sort, recommendations) and book detail with reviews | Everyone |
| `/login`, `/register`, `/forgot-password`, `/reset-password` | Accounts (email or Google) | Everyone |
| `/cart`, `/checkout` | Cart, saved addresses, coupons, payment | Customer |
| `/orders`, `/receipt/:code` | Order history and printable invoices with progress tracking | Customer (admins can open any receipt) |
| `/wishlist`, `/notifications`, `/dashboard` | Saved books, inbox, account and password | Signed in |
| `/admin`, `/analytics` | Orders and returns, inventory, customers, coupons, delivery, audit; sales reports and CSV export | Admin |

## Design patterns

Every source file starts with a comment naming its patterns and connections. The main ones:

| Pattern | Where |
|---|---|
| Singleton | `lib/AuthService.js`, `lib/CartService.js` |
| Strategy + Simple Factory | `lib/PaymentStrategy.js` (cash vs simulated online payment) |
| Provider (Context) + Facade | `lib/auth.jsx`, `showcase/store.jsx` (`run()` is the single write path) |
| Observer | Supabase auth events, Realtime notifications, the `store_restock` trigger |
| Guard | `components/ProtectedRoute.jsx` (the database re-checks every role) |
| Adapter | `lib/api.js` (`toApiError`), the `book_list` / `genre_list` views |
| State machine | `store_transition` in SQL, mirrored in `showcase/commerce.js` for tests |
| Virtual Proxy (lazy loading) | `App.jsx` (`React.lazy` pages) |
| MVC, Repository, Middleware chain | legacy `server/` |

## Project layout

```
client/src/
  pages/          one file per route
  components/     Layout (header/footer), NoticeBoard (forms), OrderFlags, ProtectedRoute, Bunting
  showcase/       store snapshot, browse, checkout, admin, analytics, and their pure-logic modules and tests
  lib/            supabase client, auth, AuthService, CartService, PaymentStrategy, order labels, error mapping
  data/           catalogue.js (genre colours, money formatter)
client/tests/     live catalogue checks and order/payment unit tests
supabase/
  migrations/     schema, security rules and functions, in order
  functions/      send-invoice (receipt email)
  tests/          SQL assertion tests
  seed.sql        6 genres, 13 books
server/           legacy Express + MySQL API (not used by the site)
```

## Git, GitHub and AI agents

**AI agents never push.** Only a person pushes to GitHub. All GitHub work goes through the local `git` repository.

- Agents may make local commits **only when asked**. They never push, force-push, rewrite history, merge pull requests, or write to the repository through GitHub's API or MCP tools.
- When work is ready, the agent says which commits are waiting. You review them and push yourself:
  ```bash
  git log --oneline origin/main..HEAD   # what will be pushed
  git diff origin/main                  # the changes
  git push origin main
  ```
- The full rules are in [`AGENTS.md`](AGENTS.md), which Claude Code (through `CLAUDE.md`), Codex, Cursor and other agents read. For Claude Code, [`.claude/settings.json`](.claude/settings.json) also **blocks** `git push` and GitHub's file-writing and merge tools, so the rule holds even if an agent ignores it.

## Design

The look is a walk along book-fair stalls: dyed cloth fields, white enamel signboards and Bangla and English names painted at equal weight. [`DESIGN.md`](DESIGN.md) is the source of truth for colours, type, components and motion. [`PRODUCT.md`](PRODUCT.md) covers who the store is for and what it may and may not claim.

## Known limits

- Online payment is simulated; connecting a real gateway (e.g. SSLCommerz) means adding one strategy class and a server-side payment confirmation.
- Email confirmation and password-reset mail need custom SMTP before real customers use the store.
- Search uses `ILIKE` and in-browser matching, which is fine for thousands of titles. Move to Postgres full-text search past that.
- The store snapshot sends the whole catalogue at once; page it if the catalogue grows large.
- The books and stock are sample seed data until the store goes live.

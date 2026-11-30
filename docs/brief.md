# Bookopedia brief

**What:** a full online bookstore for readers in Bangladesh (leisure readers and university students), built to production quality for both CSE327 evaluators and real buyers. Who it serves and what it may claim: see `PRODUCT.md`. The look: see `DESIGN.md`.

**Checkpoints:** a progress report around 2026-12-07 (Phase 1 demo). No hard final deadline.

**Payments:** cash on delivery is fully real. Card payments go behind one payment interface running the SSLCommerz sandbox, clearly labelled simulated, until a merchant account (trade licence) exists. Going live is then a configuration change.

## Phases

1. **Browse** (done): API server, auth (register / sign in / reset), catalogue API (search by title, author or ISBN, genre filter, sort, pages, book detail), client routing, catalogue, book and account pages, landing reads the API, API tests.
2. **Buy:** a cart that works without an account and merges on sign-in, COD checkout that holds stock in a transaction, promo codes, email confirmation + PDF invoice, order history with the Pending → Delivered tracker.
3. **Admin:** book and stock CRUD, low-stock list, order status changes that email the buyer, promo management.
4. **Trust:** verified-buyer reviews, SSLCommerz sandbox card flow.
5. **Production:** hosting, CI, logging, backups, httpOnly-cookie sessions, security / accessibility / performance audits, SEO, legal pages.

## Stack

| Choice | Why |
|---|---|
| React 19 + Vite (client) | Already in the repo. A storefront with forms and client state suits a client SPA. |
| React Router | The standard router for React SPAs (verified in the awesome-repositories directory). Needed for per-page URLs and shareable search. |
| Plain CSS + tokens | Already in the repo, and `DESIGN.md` is written against it. |
| Motion | Already drives the stall and flag animations. No new motion added in Phase 1. |
| Supabase (Postgres, Auth, Data API), project `bookopedia` in ap-south-1 | Chosen by the user on 2026-11-30 (fully on Supabase, replacing Express + MySQL). Hosted database with backups, built-in auth, no server to run. Trusted logic (search; later checkout, admin) lives in database functions behind row-level security. |
| `@supabase/supabase-js` 2.119.0, pinned | The newest release at least two weeks old at install time. |

Superseded: Express 5 + MySQL 8 (`server/`). It's kept until the user decides to delete it. Note for the CSE327 report: the proposal named MySQL.

3D and img2threejs: no. Motion: subtle, the existing system only.

# Bookopedia: Design Patterns Demo Report

**Course:** CSE327 Software Engineering, North South University, Fall 2026
**Project:** Bookopedia, an online bookstore for readers in Bangladesh
**Date:** 2026-12-08
**Branch shown:** `feature/amazon-style-dashboards`

---

## 1. System at a glance

| Layer | Technology | Role |
|---|---|---|
| Client | React 19 + Vite, React Router, Motion | Single-page storefront, cart, checkout, dashboards |
| Backend | Supabase (PostgreSQL, Auth, Data API) | Data, sign-in, row-level security, trusted logic in database functions |
| Hosting | Vercel (client) | `bookopedia-blue.vercel.app` |

The client never holds trusted logic. Anything that must not be faked (stock, totals, roles, order status) runs inside PostgreSQL functions protected by row-level security.

---

## 2. Design patterns used

There are eleven patterns, grouped as in the Gang of Four book (creational, structural, behavioural), plus two architectural ones.

### Creational

#### 2.1 Singleton: `AuthService` and `CartService`
**Problem:** Sign-in state and cart operations must go through one shared object, so every page sees the same role and the same cart.
**Where:**
- `client/src/lib/AuthService.js:45-60`: a private static `#instance`, a constructor that returns the existing instance, and `getInstance()`. Exported once as `authService` (line 213).
- `client/src/lib/CartService.js:3-17`: the same structure, exported as `cartService` (line 179).

```js
class CartService {
  static #instance = null;
  constructor() {
    if (CartService.#instance) return CartService.#instance;
    CartService.#instance = this;
  }
  static getInstance() { ... }
}
export const cartService = CartService.getInstance();
```
**Applied this sprint:** the admin dashboard's new order-status feature was added to the same Singleton (`CartService.setOrderStatus`, line 173), not as a second service, so all order traffic still has one entry point.

#### 2.2 Simple Factory: `getPaymentStrategy`
**Where:** `client/src/lib/PaymentStrategy.js:45`. The checkout page asks for a payment method by name (`'cash'` or `'online'`) and gets back the right object. It never calls `new` on a concrete class.

### Structural

#### 2.3 Adapter: `toApiError`
**Problem:** Supabase, PostgREST and the network each fail with different error shapes. Pages should show one kind of readable message.
**Where:** `client/src/lib/api.js:4-20` (`ApiError`, `toApiError`) and `client/src/lib/AuthService.js` (`mapAuthError`). These turn Supabase error codes (`invalid_credentials`, `22023`, network failures) into a single `ApiError(status, message, fields)` that every form understands.

#### 2.4 Protection Proxy: `ProtectedRoute`
**Problem:** `/cart`, `/checkout`, `/dashboard` and `/admin` must not render for the wrong visitor.
**Where:** `client/src/components/ProtectedRoute.jsx`. It wraps a page and lets it render only if there is a user, and, for `/admin`, only if `role === 'admin'`. Otherwise it redirects.
**Fixed this sprint:** the proxy used to decide before the role had loaded, so an admin who refreshed `/admin` was sent to `/dashboard`. `client/src/lib/auth.jsx` now reports `ready` only once the role is known.
**Defence in depth:** the proxy only hides pages. The real guard is in the database: row-level security policies, and admin checks inside `admin_set_order_status`.

#### 2.5 Facade: database functions behind one call
**Problem:** Checkout touches four tables (cart, books, orders, order_items) and must be all-or-nothing.
**Where:**
- `supabase/migrations/20261207000000_checkout_contact.sql`: `process_checkout(...)` locks stock (`for update`, line 82), checks it, writes the order and its lines, and empties the cart in one transaction. The client calls it once: `cartService.checkout()`.
- `supabase/migrations/20261130120000_catalogue.sql:65`: `search_books(...)` hides search, genre filter, sort and paging behind one call.
- **New this sprint:** `supabase/migrations/20261208000000_admin_order_status.sql`. `admin_set_order_status(order_id, status)` checks the admin role, checks the status is allowed, updates the order, and marks cash-on-delivery as paid on delivery, all in one call.

#### 2.6 Lazy loading (virtual proxy)
**Where:** `client/src/App.jsx:18-21`. The dashboard, admin, checkout and receipt pages are loaded with `React.lazy`, so a first-time visitor downloads only the storefront. Each dashboard is its own small bundle (about 2.5 kB and 3.3 kB gzipped).

### Behavioural

#### 2.7 Strategy: payment methods
**Problem:** Cash on delivery and card payment behave differently. Checkout should not branch on each one, and adding bKash or Nagad later should not change checkout.
**Where:**
- `client/src/lib/PaymentStrategy.js:7`: `CashPaymentStrategy.pay()` returns `pending` with no transaction.
- `client/src/lib/PaymentStrategy.js:18`: `OnlinePaymentStrategy.pay()` checks the number, simulates the SSLCommerz sandbox, and returns `paid` with a transaction ID. It is clearly labelled as simulated.
- `client/src/pages/CheckoutPage.jsx:93-94`: the page calls `getPaymentStrategy(method).pay(...)` and treats both strategies the same way.

```
CheckoutPage ──uses──▶ «interface» pay()
                          ▲            ▲
        CashPaymentStrategy    OnlinePaymentStrategy
```

#### 2.8 Observer: auth state and the profile trigger
- **Client:** `client/src/lib/auth.jsx:39` subscribes to `supabase.auth.onAuthStateChange`. On sign-in, sign-out or token refresh, the provider updates and every subscribed component (header, cart, dashboards) re-renders. It unsubscribes on unmount (line 45).
- **Database:** `supabase/migrations/20261202000000_profiles_and_roles.sql:41`. The trigger `on_auth_user_created` watches `auth.users` and creates a `profiles` row (with role `customer`) for every new account.

#### 2.9 State machine: the order lifecycle
**Problem:** An order may only move forward: Pending → Processing → Shipped → Delivered.
**Where (new this sprint):** `client/src/lib/orders.js`
- `ORDER_FLOW` lists the states in order. `nextStatus(status)` returns the only allowed next state, or `null` once delivered.
- The admin table shows only the next valid action (*Start packing*, *Mark shipped*, *Mark delivered*), so an admin cannot skip or reverse a stage.
- The database enforces the same allowed set inside `admin_set_order_status`.
- Unit tested in `client/tests/orders.test.js`.

### Architectural

#### 2.10 Provider / Context (dependency injection in React)
**Where:** `client/src/lib/auth.jsx:13-15` (`AuthContext`, `AuthProvider`, `useAuth`) and `client/src/lib/cart.jsx:5-7` (`CartContext`, `CartProvider`, `useCart`). Pages get the user and cart through hooks instead of passing props through every level. In the new dashboards, the account page reads `useCart()` for the live cart count and *Buy again*, and `useAuth()` for the role that shows the admin card.

#### 2.11 Layered architecture and Template layout
```
pages/        UI: what the visitor sees      (UserDashboard, AdminDashboard, CheckoutPage…)
  │ calls
lib/          services + domain logic        (CartService, AuthService, PaymentStrategy, orders.js)
  │ calls
supabase.js   one shared client              (a single createClient instance)
  │ HTTPS
PostgreSQL    trusted functions + RLS        (process_checkout, search_books, admin_set_order_status)
```
- Pages never write SQL, and services never render UI.
- **Template layout:** `client/src/components/Layout.jsx:84` holds the shared header, bunting and footer, and each page fills the `<Outlet />`.
- **Reusable hooks:** `useApi` (`client/src/lib/api.js:40`) and `useSubmit` (`client/src/components/NoticeBoard.jsx:41`) hold the load and submit steps that every page and form repeats.

---

## 3. What was built in this sprint: Amazon-style dashboards

The structure follows Amazon's *Your Account* and *Seller Central* pages. The visual style is Bookopedia's own book-fair design system (`DESIGN.md`): no Amazon branding.

| Page | Amazon pattern borrowed | Bookopedia version |
|---|---|---|
| `/dashboard` | *Your Account* card grid | Cards for Your orders, Login & security, Your cart (live count), Browse, and Store admin (admins only) |
| | *Your Orders* list | Filters (All / Open / Delivered). Each card has a header strip (placed · total · payment · order #), then status, books, **Track & receipt**, **Buy again** |
| `/admin` | *Seller Central* KPI row | Revenue, Orders, Open orders, Low stock. The last two are clickable shortcuts |
| | *Manage Orders* | Status filters, an orders table, and a one-click next-step action |
| | *Inventory* | Search by title, author or ISBN, a low-stock filter, and −/+ stock buttons |

**Patterns applied in this sprint:** Singleton (2.1, `setOrderStatus`), Facade (2.5, `admin_set_order_status`), State machine (2.9, `orders.js`), Provider (2.10, live cart and role), Protection Proxy fix (2.4).

---

## 4. Verification

| Check | Result |
|---|---|
| `npm run build` | Passes |
| `npm test` | 15/15 pass (12 catalogue API + 3 new order-state tests) |
| Browser check (Playwright) at 375, 768 and 1440 px | No console errors, no sideways scrolling; filters, status change, low-stock filter and Buy again all work |
| Migration applied to Supabase | `admin_set_order_status`: anonymous visitors cannot call it; signed-in non-admins are refused with "Only admins can change order status" |

Note: the browser checks used a test session with made-up data on `localhost`, not real customer data.

---

## 5. Demo script (about 5 minutes)

1. **Storefront:** browse a genre stall and search by ISBN (Facade: `search_books`).
2. **Checkout:** add a book, check out with *Cash on delivery*, then again with the *simulated card* (Strategy + Factory).
3. **Your Account:** show the cards, filter orders by Open and Delivered, press *Buy again* (Provider: the cart updates everywhere).
4. **Store admin:** sign in as an admin, read the totals, press *Start packing* on the new order, and show its status pill change (State machine + Facade).
5. **Back as the customer:** open *Track & receipt*; the order flags now show *Processing*, read from the same `orders` row the admin changed.
6. **Security:** visit `/admin` as a customer and get redirected (Protection Proxy). Explain that the database refuses the same action anyway.

---

## 6. Next steps

- Email the buyer when an order changes status (Phase 3 of the brief).
- Promo codes and their management screen.
- Verified-buyer reviews and the real SSLCommerz sandbox flow (Phase 4).

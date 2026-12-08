# Plan: Amazon-style dashboards (branch `feature/amazon-style-dashboards`)

Structure is borrowed from Amazon's "Your Account" and Seller Central pages. All visuals come from `DESIGN.md` (book-fair tokens). No Amazon branding, colours or copy.

## User dashboard (`/dashboard`): Amazon "Your Account"
1. A header with a greeting, and the signed-in email and role.
2. A tile grid: Your orders, Login & security, Your cart (live count), Browse books, Admin (admins only).
3. Your orders: filter tabs (All / Open / Delivered). Each order card has a header strip (Order placed · Total · Payment · Order #) and a body with the stage name, its items, and *View receipt* and *Buy again* (adds every item to the cart).
4. Login & security: the existing name and password form, plus Sign out.

Check: the tabs filter the list, Buy again adds the items to the cart, and the form still saves.

## Admin dashboard (`/admin`): Seller Central
1. A KPI row: Revenue, Orders, Open orders, Low-stock titles.
2. Manage orders: status tabs (All / Pending / Processing / Shipped / Delivered), a table with the next status action, and a link to the receipt.
3. Inventory: a search box, a table (title, ISBN, price, stock, low badge, −/+).
4. Add a book: the existing form, in a `<details>` disclosure.

Check: KPIs match the data, a status change persists (needs the migration), stock −/+ persists, Add book still works.

## Data
- New migration `20261208000000_admin_order_status.sql`: `admin_set_order_status(order_id, status)`, a security-definer function that checks the admin role and the allowed statuses. Not applied until the user approves.

Skipped: sales chart, returns, address book, payment-method management.

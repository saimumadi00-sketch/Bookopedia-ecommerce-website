# Presenting Bookopedia

Run `npm run dev` in `client` with the project's Supabase environment values. Open the root URL printed by Vite. Use two different browser profiles or one normal and one private window to keep sign-ins separate.

1. Sign in with a customer account. Search for a novel, add it to your wishlist and cart, then use BOOKFAIR20 for qualifying novels or WELCOME10 for a first order.
2. Save a delivery address. Submitting checkout reserves real inventory. Online payments and refunds are simulated. Only place an order you intend to keep or cancel.
3. Sign in with a separate admin account. Open Admin, locate the order code, and process, ship and deliver the order. Review Analytics and export a report.
4. From the customer account, open Orders, print the receipt, follow the book link, submit a verified review and request a return. Approve and refund the return from Admin to restore inventory.
5. Open Notifications to see updates. Orders, reviews, customer addresses and admin actions persist in Supabase. There is no presentation reset.

The store uses the existing catalogue. Historical admin purchases are identified and excluded from customer analytics. The fictional catalogue and order fixtures are only used by offline tests.

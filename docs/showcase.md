# Bookopedia showcase

From the repository root run `cd client`, `npm ci`, then `npm run dev`. Open [the showcase](http://localhost:5173/showcase) using the port Vite prints. No Supabase credentials are needed for this route. Run `npm run test:showcase` for the offline tests.

The main storefront at `/` uses Supabase for accounts, books, orders and admin operations. Its checkout creates database orders. The separate `/showcase` route uses fictional browser data and simulates payments, refunds and fulfilment. It makes no external orders or email requests. Use fictional details and covers you own. Its role picker is for presentations only.

## Five-minute walkthrough

1. Start as Ayla. Search Bengali titles, open a sample, save a book and view the wishlist. The cart starts with two Ekushey books.
2. Open Cart, try `BOOKFAIR20` or `FREESHIP`, change the delivery region, select bKash and submit. Print the receipt or save it as a PDF. For `WELCOME10`, choose Mira under Accounts. Use `LASTFAIR` to demonstrate expiry.
3. Choose Admin in the header. Process, ship and deliver the newest order. Open Analytics and export the monthly report. Inventory supports a CSV import with the column names shown in the form.
4. Switch back to Customer. Read Notifications, open Orders, follow a book title to publish a verified review, then request a return. As Admin, approve the return and issue a simulated refund. Check Audit history and the restored stock.
5. Under Accounts, choose Reset showcase to restore a fresh fictional dataset. This clears changes in every tab on this origin. The real store is unaffected.

Two tabs in the same browser profile and origin can show different roles. Updates propagate through browser storage. Use one writer at a time. Browser storage is limited, editable and local to the device. It is unsuitable for real customer data or payment enforcement.

## How the demo works

The browser generates 128 titles in 16 genres, 30 established readers, a first-time buyer, one admin and 150 purchases. Reviews are linked to delivered orders. Search matches Bengali digits and tolerates one spelling edit in longer words. Recommendations use recent views and order history. The restocking estimate uses the last 30 days of demand and each book's low-stock threshold.

The cart checks stock at checkout, limits coupons by customer, and calculates delivery on the subtotal before discounts. Cancellation and refund each restore the purchased quantity once. Stock alerts and order events appear under Notifications. Daily, weekly and monthly reports use Dhaka dates and exclude cancelled and refunded sales.

For the live database migration requirements and checkout checks, see [database setup](db-showcase.md).

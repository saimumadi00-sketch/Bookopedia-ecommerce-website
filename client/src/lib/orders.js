// FILE: lib/orders.js — shared helpers for order statuses: labels, order of steps, and region names.
// Design patterns:
//   - Lookup table (Table-Driven Methods): LABEL maps database values to display text instead of long if/else chains.
//   - State machine (partial): ORDER_FLOW lists the normal order lifecycle; nextStatus() moves one step forward.
// Connected to: components/OrderFlags.jsx (progress flags), showcase/Checkout.jsx (receipt labels, region names),
//   showcase/Admin.jsx (admin order list), tests/orders.test.js.
// Note: nextStatus, isOpen, isLowStock, isOpenCustomerOrder and salesSummary work on raw database rows
//   (order_status, total_amount, stock_qty) and are used by tests/orders.test.js only; the live pages use the store snapshot.

// orders.order_status values in delivery order; checkout writes 'confirmed', which the store calls Pending
// The four normal steps an order goes through, in order.
export const ORDER_FLOW = ['confirmed', 'processing', 'shipped', 'delivered'];
// Display label for every status the database can store (normal flow plus cancellation and return outcomes).
const LABEL = {
  // Normal flow. 'confirmed' is shown as "Pending" (placed but not yet packed).
  confirmed: 'Pending', processing: 'Processing', shipped: 'Shipped', delivered: 'Delivered',
  // Cancellation and the return request outcomes.
  cancelled: 'Cancelled', requested: 'Return requested', approved: 'Return approved',
  // Final return states.
  rejected: 'Return rejected', refunded: 'Refunded',
};

// normalStatus: cleans a status value (any case, null, unknown) into a known key of LABEL.
export function normalStatus(status) {
  // Convert to a lower-case string; null/undefined become ''.
  const s = String(status || '').toLowerCase();
  // Known status → keep it; anything unknown (e.g. legacy 'pending') → treat as 'confirmed'.
  return Object.hasOwn(LABEL, s) ? s : 'confirmed';
}

// statusLabel: database status → text shown to people ('confirmed' → 'Pending').
export const statusLabel = (status) => LABEL[normalStatus(status)];
// regions: delivery-zone names in the current language. t(en, bn) is the translator from showcase/store.jsx.
export const regions = (t) => ({ inside: t('Inside Dhaka', 'ঢাকার ভিতরে'), outside: t('Outside Dhaka', 'ঢাকার বাইরে') });
// nextStatus: the status an admin would move this order to next, or null if there is none.
export function nextStatus(status) {
  // Clean the input first.
  const s = normalStatus(status);
  // An approved return's next step is the refund.
  if (s === 'approved') return 'refunded';
  // Where this status sits in the normal flow (-1 if not in it).
  const index = ORDER_FLOW.indexOf(s);
  // Not in the flow → null; otherwise the next step, or null after 'delivered'.
  return index < 0 ? null : ORDER_FLOW[index + 1] ?? null;
}
// isOpen: true while an order still needs work (not delivered, cancelled, rejected or refunded).
export const isOpen = (order) => !['delivered', 'cancelled', 'rejected', 'refunded'].includes(normalStatus(order.order_status));
// isLowStock: true when copies left are at or below the book's threshold (default 5).
export const isLowStock = (book) => Number(book.stock_qty) <= Number(book.low_stock_threshold ?? 5);

// isOpenCustomerOrder: an open order that a real customer placed (old admin test orders are excluded).
export const isOpenCustomerOrder = (order) => !order.placed_by_admin && isOpen(order);

// salesSummary: headline numbers (revenue, order count, open orders, low-stock books) from raw order and book rows.
export function salesSummary(allOrders, books) {
  // Ignore orders placed by admin accounts (they were test orders).
  const orders = allOrders.filter((order) => !order.placed_by_admin);
  // Build the summary object.
  return {
    // Revenue: sum of totals, excluding cancelled and refunded orders.
    revenue: orders.filter(o => !['cancelled', 'refunded'].includes(normalStatus(o.order_status)))
      // total_amount arrives as text from PostgreSQL numeric, so Number() converts it before adding.
      .reduce((sum, o) => sum + Number(o.total_amount || 0), 0),
    // How many customer orders there are.
    orders: orders.length,
    // How many still need work.
    open: orders.filter(isOpen).length,
    // How many books need restocking.
    lowStock: books.filter(isLowStock).length,
  };
}

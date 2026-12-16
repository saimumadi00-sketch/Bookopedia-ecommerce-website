// orders.order_status values in delivery order; checkout writes 'confirmed', which the store calls Pending
export const ORDER_FLOW = ['confirmed', 'processing', 'shipped', 'delivered'];
const LABEL = {
  confirmed: 'Pending', processing: 'Processing', shipped: 'Shipped', delivered: 'Delivered',
  cancelled: 'Cancelled', requested: 'Return requested', approved: 'Return approved',
  rejected: 'Return rejected', refunded: 'Refunded',
};

export function normalStatus(status) {
  const s = String(status || '').toLowerCase();
  return Object.hasOwn(LABEL, s) ? s : 'confirmed';
}

export const statusLabel = (status) => LABEL[normalStatus(status)];
export function nextStatus(status) {
  const s = normalStatus(status);
  if (s === 'approved') return 'refunded';
  const index = ORDER_FLOW.indexOf(s);
  return index < 0 ? null : ORDER_FLOW[index + 1] ?? null;
}
export const isOpen = (order) => !['delivered', 'cancelled', 'rejected', 'refunded'].includes(normalStatus(order.order_status));
export const isLowStock = (book) => Number(book.stock_qty) <= Number(book.low_stock_threshold ?? 5);

export const isOpenCustomerOrder = (order) => !order.placed_by_admin && isOpen(order);

export function salesSummary(allOrders, books) {
  const orders = allOrders.filter((order) => !order.placed_by_admin);
  return {
    revenue: orders.filter(o => !['cancelled', 'refunded'].includes(normalStatus(o.order_status)))
      .reduce((sum, o) => sum + Number(o.total_amount || 0), 0),
    orders: orders.length,
    open: orders.filter(isOpen).length,
    lowStock: books.filter(isLowStock).length,
  };
}

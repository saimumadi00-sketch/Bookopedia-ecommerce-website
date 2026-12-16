// orders.order_status values in delivery order; checkout writes 'confirmed', which the store calls Pending
export const ORDER_FLOW = ['confirmed', 'processing', 'shipped', 'delivered'];
const LABEL = { confirmed: 'Pending', processing: 'Processing', shipped: 'Shipped', delivered: 'Delivered' };

export function normalStatus(status) {
  const s = String(status || '').toLowerCase();
  return ORDER_FLOW.includes(s) ? s : 'confirmed'; // 'pending' and unknown values are the first stage
}

export const statusLabel = (status) => LABEL[normalStatus(status)];
export const nextStatus = (status) => ORDER_FLOW[ORDER_FLOW.indexOf(normalStatus(status)) + 1] ?? null;
export const isOpen = (order) => normalStatus(order.order_status) !== 'delivered';
export const isLowStock = (book) => Number(book.stock_qty) <= Number(book.low_stock_threshold ?? 5);

export const isOpenCustomerOrder = (order) => !order.placed_by_admin && isOpen(order);

export function salesSummary(allOrders, books) {
  const orders = allOrders.filter((order) => !order.placed_by_admin);
  return {
    revenue: orders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0),
    orders: orders.length,
    open: orders.filter(isOpen).length,
    lowStock: books.filter(isLowStock).length,
  };
}

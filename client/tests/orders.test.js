import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getPaymentStrategy } from '../src/lib/PaymentStrategy.js';
import { nextStatus, isOpen, isOpenCustomerOrder, statusLabel, salesSummary } from '../src/lib/orders.js';

test('open customer orders match the summary without hiding admin history', () => {
  const orders = [
    { placed_by_admin: true, order_status: 'confirmed', total_amount: 540 },
    { placed_by_admin: true, order_status: 'delivered', total_amount: 200 },
    { placed_by_admin: false, order_status: 'processing', total_amount: 30 },
    { order_status: 'shipped', total_amount: 20 },
    { order_status: 'delivered', total_amount: 10 },
  ];
  assert.deepEqual(salesSummary(orders, []), { revenue: 60, orders: 3, open: 2, lowStock: 0 });
  assert.deepEqual(orders.filter(isOpenCustomerOrder), orders.slice(2, 4));
  assert.equal(orders.length, 5);
});

test('demo payments reject letters and short numbers', async () => {
  const strategy = getPaymentStrategy('online');
  for (const accountNumber of ['abcd12', '12345']) {
    await assert.rejects(strategy.pay({ accountNumber }), /at least 6 digits/);
  }
});

test('nextStatus walks the delivery flow and stops at delivered', () => {
  assert.equal(nextStatus('confirmed'), 'processing');
  assert.equal(nextStatus('pending'), 'processing');
  assert.equal(nextStatus('processing'), 'shipped');
  assert.equal(nextStatus('shipped'), 'delivered');
  assert.equal(nextStatus('delivered'), null);
  assert.equal(nextStatus(undefined), 'processing');
});

test('statusLabel shows checkout\'s confirmed as Pending', () => {
  assert.equal(statusLabel('confirmed'), 'Pending');
  assert.equal(statusLabel('SHIPPED'), 'Shipped');
});

test('returns and cancellations keep their own labels, actions and sales treatment', () => {
  const orders = ['cancelled', 'requested', 'approved', 'rejected', 'refunded']
    .map(order_status => ({ order_status, total_amount: 10 }));
  assert.deepEqual(orders.map(o => statusLabel(o.order_status)), [
    'Cancelled', 'Return requested', 'Return approved', 'Return rejected', 'Refunded',
  ]);
  assert.deepEqual(orders.map(o => nextStatus(o.order_status)), [null, null, 'refunded', null, null]);
  assert.deepEqual(orders.map(isOpen), [false, true, true, false, false]);
  assert.deepEqual(salesSummary(orders, []), { revenue: 30, orders: 5, open: 2, lowStock: 0 });
});

test('salesSummary counts revenue, open orders and low stock', () => {
  const orders = [
    { total_amount: '500.50', order_status: 'confirmed' },
    { total_amount: 200, order_status: 'delivered' },
  ];
  const books = [
    { stock_qty: 2, low_stock_threshold: 5 },
    { stock_qty: 9, low_stock_threshold: null },
  ];
  assert.deepEqual(salesSummary(orders, books), { revenue: 700.5, orders: 2, open: 1, lowStock: 1 });
  assert.equal(isOpen({ order_status: 'delivered' }), false);
});

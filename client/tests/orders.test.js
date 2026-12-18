// FILE: client/tests/orders.test.js — unit tests for lib/orders.js (status helpers) and lib/PaymentStrategy.js.
// Design pattern: Arrange–Act–Assert unit tests with Node's built-in test runner (no extra test library needed).
// Run with: npm test (client/package.json → node --test …).

// Node's test runner.
import { test } from 'node:test';
// Strict assertions (deepEqual compares objects and arrays by value).
import assert from 'node:assert/strict';
// The Strategy factory under test.
import { getPaymentStrategy } from '../src/lib/PaymentStrategy.js';
// The status helpers under test.
import { nextStatus, isOpen, isOpenCustomerOrder, statusLabel, salesSummary } from '../src/lib/orders.js';

// Orders placed by admin accounts are excluded from customer totals, but the input list itself is not changed.
test('open customer orders match the summary without hiding admin history', () => {
  // Two admin orders and three customer orders.
  const orders = [
    { placed_by_admin: true, order_status: 'confirmed', total_amount: 540 },
    { placed_by_admin: true, order_status: 'delivered', total_amount: 200 },
    { placed_by_admin: false, order_status: 'processing', total_amount: 30 },
    { order_status: 'shipped', total_amount: 20 },
    { order_status: 'delivered', total_amount: 10 },
  ];
  // Revenue 30+20+10 = 60 from 3 customer orders, 2 still open.
  assert.deepEqual(salesSummary(orders, []), { revenue: 60, orders: 3, open: 2, lowStock: 0 });
  // The open customer orders are exactly the processing and shipped ones.
  assert.deepEqual(orders.filter(isOpenCustomerOrder), orders.slice(2, 4));
  // The input array was not modified.
  assert.equal(orders.length, 5);
});

// The simulated gateway refuses test numbers that contain letters or are shorter than 6 digits.
test('demo payments reject letters and short numbers', async () => {
  // The online strategy.
  const strategy = getPaymentStrategy('online');
  // Two invalid inputs.
  for (const accountNumber of ['abcd12', '12345']) {
    // pay() must reject with the "at least 6 digits" message.
    await assert.rejects(strategy.pay({ accountNumber }), /at least 6 digits/);
  }
});

// The normal lifecycle moves one step at a time and ends at delivered.
test('nextStatus walks the delivery flow and stops at delivered', () => {
  // Each step.
  assert.equal(nextStatus('confirmed'), 'processing');
  // Legacy 'pending' is treated as confirmed.
  assert.equal(nextStatus('pending'), 'processing');
  assert.equal(nextStatus('processing'), 'shipped');
  assert.equal(nextStatus('shipped'), 'delivered');
  // No step after delivered.
  assert.equal(nextStatus('delivered'), null);
  // Missing status is treated as confirmed.
  assert.equal(nextStatus(undefined), 'processing');
});

// Database 'confirmed' is displayed as "Pending"; labels are case-insensitive.
test('statusLabel shows checkout\'s confirmed as Pending', () => {
  // Display label.
  assert.equal(statusLabel('confirmed'), 'Pending');
  // Upper-case input still works.
  assert.equal(statusLabel('SHIPPED'), 'Shipped');
});

// Cancellation and return statuses have their own labels, next steps, open/closed state and sales treatment.
test('returns and cancellations keep their own labels, actions and sales treatment', () => {
  // One ৳10 order per outcome status.
  const orders = ['cancelled', 'requested', 'approved', 'rejected', 'refunded']
    .map(order_status => ({ order_status, total_amount: 10 }));
  // Labels.
  assert.deepEqual(orders.map(o => statusLabel(o.order_status)), [
    'Cancelled', 'Return requested', 'Return approved', 'Return rejected', 'Refunded',
  ]);
  // Only an approved return has a next step (refund).
  assert.deepEqual(orders.map(o => nextStatus(o.order_status)), [null, null, 'refunded', null, null]);
  // Requested and approved returns are still open.
  assert.deepEqual(orders.map(isOpen), [false, true, true, false, false]);
  // Cancelled and refunded are excluded from revenue: 3 × ৳10 = ৳30.
  assert.deepEqual(salesSummary(orders, []), { revenue: 30, orders: 5, open: 2, lowStock: 0 });
});

// Revenue adds text totals correctly, and low stock uses each book's threshold (default 5).
test('salesSummary counts revenue, open orders and low stock', () => {
  // Totals as text (as PostgreSQL numeric arrives) and as numbers.
  const orders = [
    { total_amount: '500.50', order_status: 'confirmed' },
    { total_amount: 200, order_status: 'delivered' },
  ];
  // One low-stock book (2 ≤ 5); one not low (9 > default 5).
  const books = [
    { stock_qty: 2, low_stock_threshold: 5 },
    { stock_qty: 9, low_stock_threshold: null },
  ];
  // 500.5 + 200 = 700.5; 1 open; 1 low-stock book.
  assert.deepEqual(salesSummary(orders, books), { revenue: 700.5, orders: 2, open: 1, lowStock: 1 });
  // Delivered is closed.
  assert.equal(isOpen({ order_status: 'delivered' }), false);
});

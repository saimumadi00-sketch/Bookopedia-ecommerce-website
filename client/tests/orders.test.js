import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextStatus, isOpen, statusLabel, salesSummary } from '../src/lib/orders.js';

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

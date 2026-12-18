// FILE: showcase/analytics.test.js — unit tests for showcase/analyticsReport.js: paid vs pending totals, period
//   boundaries in Dhaka time (daily/weekly/monthly), rates, and that CSV export neutralises formula injection.
// Design pattern: Arrange–Act–Assert unit tests with a fixed "now" so results are deterministic.
// Node test runner.
import { test } from 'node:test';
// Strict assertions.
import assert from 'node:assert/strict';
// Functions under test.
import { analyticsReport, rate, reportCsv } from './analyticsReport.js';

const now = Date.parse('2026-01-04T18:00:00Z'); // Monday midnight in Dhaka
const book = { id: 'a', title: 'গল্প', genre: 'Fiction', stock: 4, threshold: 2, price: 80 };
const db = { books: [book], users: [{ id: 'u', name: 'Sam' }], orders: [] };
const order = {
  userId: 'u', date: new Date(now).toISOString(), status: 'delivered', paid: true, total: 200,
  items: [{ bookId: 'a', title: book.title, qty: 2 }],
};

test('sales and rankings exclude cancellations and refunds but rates retain them', () => {
  const orders = [order, { ...order, paid: false, status: 'confirmed', total: 150 },
    { ...order, status: 'cancelled' }, { ...order, status: 'refunded' }];
  const r = analyticsReport({ ...db, orders }, 'daily', now);
  assert.deepEqual([r.sales, r.paid, r.pending, r.units], [350, 200, 150, 4]);
  assert.deepEqual(r.books, [{ name: book.title, amount: 4 }]);
  assert.deepEqual(r.genres, [{ name: 'Fiction', amount: 4 }]);
  assert.deepEqual(r.customers, [{ name: 'Sam', amount: 350 }]);
  assert.equal(rate(r.cancelled, r.placed), '25.0%');
  assert.equal(rate(r.returned, r.delivered), '50.0%');
  assert.equal(r.inventory[0].days, 15);
});

test('Dhaka day, Monday week and month boundaries include empty periods', () => {
  const orders = [order, { ...order, date: new Date(now - 1).toISOString() },
    { ...order, date: '2025-12-31T17:59:59Z' }];
  for (const [interval, count, last] of [['daily', 7, 200], ['weekly', 8, 200], ['monthly', 12, 400]]) {
    const r = analyticsReport({ ...db, orders }, interval, now);
    assert.equal(r.periods.length, count);
    assert.equal(r.periods[0].paid, 0);
    assert.equal(r.periods.at(-1).paid, last);
    assert.equal(r.periods.at(-2).paid, interval === 'weekly' ? 400 : 200);
  }
});

test('active inventory uses rolling demand independent of chart, handles no sales and low stock', () => {
  const books = [book, { ...book, id: 'b', stock: 2 }, { ...book, id: 'c' }, { ...book, archived: true }];
  const orders = [{ ...order, date: '2025-12-16T12:00:00Z' }];
  const r = analyticsReport({ ...db, books, orders }, 'daily', now);
  assert.equal(r.sales, 0);
  assert.equal(rate(r.cancelled, r.placed), '—');
  assert.equal(r.value, 800);
  assert.deepEqual(r.inventory.map(b => b.days), [0, 30, null]);
});

test('CSV quotes multiline names and protects formula-like cells', () => {
  const users = [{ id: 'u', name: ' =1,"two"\nthree' }];
  const csv = reportCsv(analyticsReport({ ...db, users, orders: [order] }, 'daily', now), 'daily');
  assert.ok(csv.includes(`"' =1,""two""\nthree","200"`));
  assert.ok(csv.includes('"গল্প","2"'));
});

// FILE: showcase/showcase.test.js — integration-style tests over the full generated store (data.js seed()):
//   data consistency, and a whole order lifecycle from first purchase to refund.
// Design pattern: end-to-end scenario test on the in-memory domain model (commerce.js, browse.js, analyticsReport.js).

// Test runner.
import { test } from 'node:test';
// Strict assertions.
import assert from 'node:assert/strict';
// Generated store.
import { seed } from './data.js';
// Order model.
import { placeOrder, transition } from './commerce.js';
// Verified-purchase rule.
import { purchased } from './browse.js';
// Sales report.
import { analyticsReport } from './analyticsReport.js';

// The generated data is internally consistent.
test('the presentation data has valid, attributable reviews and balanced receipts', () => {
  // Fresh store.
  const db = seed();
  // At least 100 books…
  assert.ok(db.books.length >= 100);
  // …across at least 15 genres…
  assert.ok(new Set(db.books.map(b => b.genre)).size >= 15);
  // …with unique ISBNs.
  assert.equal(new Set(db.books.map(b => b.isbn)).size, db.books.length);
  // Every review is by someone who received that book.
  for (const book of db.books) {
    for (const review of book.reviews) assert.ok(purchased(db.orders, review.userId, book.id));
  }
  // Every order's numbers add up.
  for (const order of db.orders) {
    // The last history step equals the current status.
    assert.equal(order.history.at(-1).status, order.status);
    // Lines add up to the subtotal.
    assert.equal(order.items.reduce((sum, i) => sum + i.price * i.qty, 0), order.subtotal);
    // subtotal + delivery − discount = total.
    assert.equal(order.subtotal + order.delivery - order.discount, order.total);
  }
});

// A full lifecycle keeps stock, reports and notifications consistent.
test('first purchase through refund reconciles stock, reports and notifications', () => {
  // Fresh store.
  const db = seed();
  // A customer with no orders yet ("Mira", for the first-order coupon).
  const customer = db.users.find(u => u.role === 'customer' && !db.orders.some(o => o.userId === u.id));
  // The admin.
  const admin = db.users.find(u => u.role === 'admin');
  // The book in her cart.
  const book = db.books.find(b => b.id === customer.cart[0].bookId);
  // Its stock before.
  const stock = book.stock;
  // The report before.
  const before = analyticsReport(db, 'weekly');
  // Place the order with WELCOME10, paying by Nagad.
  const order = placeOrder(db, customer.id, {...customer.addresses[0], code:'WELCOME10', payment:'nagad'});
  // 10% off one copy.
  assert.equal(order.discount, book.price / 10);
  // Stock reserved.
  assert.equal(book.stock, stock - 1);
  // The model leaves new orders unpaid, so the total appears as pending in the report.
  assert.equal(analyticsReport(db, 'weekly').pending, before.pending + order.total);
  // Admin processes, ships and delivers.
  for (const status of ['processing','shipped','delivered']) transition(db, order.id, status, admin.id);
  // Now counts as received.
  assert.ok(purchased(db.orders, customer.id, book.id));
  // Customer requests a return.
  transition(db, order.id, 'requested', customer.id, 'Damaged binding');
  // Admin approves…
  transition(db, order.id, 'approved', admin.id);
  // …and refunds.
  transition(db, order.id, 'refunded', admin.id);
  // Stock restored.
  assert.equal(book.stock, stock);
  // Sales back to the starting figure.
  assert.equal(analyticsReport(db, 'weekly').sales, before.sales);
  // The customer got the latest notification.
  assert.equal(db.notifications[0].userId, customer.id);
  // The audit log records the refund.
  assert.match(db.audit[0].action, /refunded/);
});

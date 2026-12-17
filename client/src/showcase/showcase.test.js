import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seed } from './data.js';
import { placeOrder, transition } from './commerce.js';
import { purchased } from './browse.js';
import { analyticsReport } from './analyticsReport.js';

test('the presentation data has valid, attributable reviews and balanced receipts', () => {
  const db = seed();
  assert.ok(db.books.length >= 100);
  assert.ok(new Set(db.books.map(b => b.genre)).size >= 15);
  assert.equal(new Set(db.books.map(b => b.isbn)).size, db.books.length);
  for (const book of db.books) {
    for (const review of book.reviews) assert.ok(purchased(db.orders, review.userId, book.id));
  }
  for (const order of db.orders) {
    assert.equal(order.history.at(-1).status, order.status);
    assert.equal(order.items.reduce((sum, i) => sum + i.price * i.qty, 0), order.subtotal);
    assert.equal(order.subtotal + order.delivery - order.discount, order.total);
  }
});

test('first purchase through refund reconciles stock, reports and notifications', () => {
  const db = seed();
  const customer = db.users.find(u => u.role === 'customer' && !db.orders.some(o => o.userId === u.id));
  const admin = db.users.find(u => u.role === 'admin');
  const book = db.books.find(b => b.id === customer.cart[0].bookId);
  const stock = book.stock;
  const before = analyticsReport(db, 'weekly');
  const order = placeOrder(db, customer.id, {...customer.addresses[0], code:'WELCOME10', payment:'nagad'});
  assert.equal(order.discount, book.price / 10);
  assert.equal(book.stock, stock - 1);
  assert.equal(analyticsReport(db, 'weekly').pending, before.pending + order.total);
  for (const status of ['processing','shipped','delivered']) transition(db, order.id, status, admin.id);
  assert.ok(purchased(db.orders, customer.id, book.id));
  transition(db, order.id, 'requested', customer.id, 'Damaged binding');
  transition(db, order.id, 'approved', admin.id);
  transition(db, order.id, 'refunded', admin.id);
  assert.equal(book.stock, stock);
  assert.equal(analyticsReport(db, 'weekly').sales, before.sales);
  assert.equal(db.notifications[0].userId, customer.id);
  assert.match(db.audit[0].action, /refunded/);
});

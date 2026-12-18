// FILE: showcase/commerce.test.js — unit tests for showcase/commerce.js: price quotes, coupons (first order, per-customer
//   limit, genre, minimum, cap, free shipping), placing orders, and the order state machine (who may move an order where,
//   restocking on cancel/refund, back-in-stock alerts). These are the same rules the SQL functions store_checkout and
//   store_transition enforce on the live site.
// Design pattern: Arrange–Act–Assert unit tests on an in-memory store object, run by Node's built-in test runner (npm test).
// Node test runner.
import test from 'node:test'
// Strict assertions.
import assert from 'node:assert/strict'
// Functions under test.
import { quote, placeOrder, transition } from './commerce.js'

const details = { address: 'Demo Road', phone: '01700000000', region: 'inside', payment: 'cash' }

function fixture() {
  return {
    users: ['a', 'b', 'admin'].map(id => ({
      id, name: id, role: id === 'admin' ? 'admin' : 'customer',
      alerts: [], cart: [{ bookId: '1', qty: 1 }],
    })),
    books: [
      { id: '1', genre: 'Drama', title: 'One', price: 500, stock: 3 },
      { id: '2', genre: 'Poetry', title: 'Two', price: 1000, stock: 1 },
    ],
    settings: { inside: 60, outside: 120, free: 1500 },
    coupons: [{ active: true, code: 'READ', type: 'percent', value: 20, limit: 1 }],
    orders: [], notifications: [], audit: [],
  }
}

test('coupon limit is per customer across quote and checkout', () => {
  const db = fixture()
  const checkout = { ...details, code: ' read ' }
  assert.equal(placeOrder(db, 'a', checkout).total, 460)
  db.users[0].cart.push({ bookId: '1', qty: 1 })
  assert.throws(() => quote(db, db.users[0], 'READ', 'inside'), /per-customer/)
  assert.throws(() => placeOrder(db, 'a', checkout), /per-customer/)
  assert.equal(placeOrder(db, 'b', checkout).discount, 100)
  assert.equal(db.books[0].stock, 1)
})

test('delivery, minimum, genre, cap, expiry and first order rules', () => {
  const db = fixture(), user = db.users[0], coupon = db.coupons[0]
  const price = () => quote(db, user, 'READ', 'outside')
  coupon.type = 'shipping'
  assert.equal(price().delivery, 0)
  assert.equal(quote(db, user, '', 'outside').delivery, 120)
  user.cart.push({ bookId: '2', qty: 1 })
  Object.assign(coupon, { type: 'fixed', genre: 'Drama', value: 700 })
  assert.deepEqual(price(), { subtotal: 1500, delivery: 0, discount: 500, total: 1000 })
  coupon.cap = 75
  assert.equal(price().discount, 75)
  coupon.min = 501
  assert.throws(price, /qualifying/)
  coupon.min = 0
  coupon.expires = '2000-01-01'
  assert.throws(price, /expired/)
  Object.assign(coupon, { expires: '', first: true })
  db.orders.push({ userId: 'a', status: 'delivered' })
  assert.throws(price, /first/)
})

test('invalid checkout does not partially reserve stock', () => {
  const db = fixture()
  db.users[0].cart.push({ bookId: '2', qty: 2 })
  const before = structuredClone(db)
  assert.throws(() => placeOrder(db, 'a', details), /quantity/)
  assert.deepEqual(db, before)
})

test('unpaid online-order cancellation restores stock and notifies watchers once', () => {
  const db = fixture()
  db.books[0].stock = 1
  const order = placeOrder(db, 'a', { ...details, payment: 'bkash' })
  assert.equal(order.paid, false)
  db.users[1].alerts.push('1')
  assert.throws(() => transition(db, order.id, 'cancelled', 'b'))
  assert.throws(() => transition(db, order.id, 'processing', 'a'))
  transition(db, order.id, 'cancelled', 'a')
  assert.throws(() => transition(db, order.id, 'cancelled', 'a'))
  assert.equal(order.paid, false)
  assert.equal(db.books[0].stock, 1)
  assert.deepEqual(db.users[1].alerts, [])
  assert.equal(db.notifications.filter(n => n.userId === 'b').length, 1)
})

test('cash collection, return and refund follow the recorded sequence', () => {
  const db = fixture()
  const order = placeOrder(db, 'a', details)
  const admin = status => transition(db, order.id, status, 'admin')
  assert.equal(order.paid, false)
  assert.throws(() => admin('delivered'))
  admin('processing')
  admin('shipped')
  assert.throws(() => transition(db, order.id, 'cancelled', 'a'))
  admin('delivered')
  assert.ok(order.paid)
  assert.throws(() => transition(db, order.id, 'requested', 'a'))
  transition(db, order.id, 'requested', 'a', 'Damaged')
  admin('approved')
  admin('refunded')
  assert.throws(() => admin('refunded'))
  assert.equal(order.paid, false)
  assert.equal(db.books[0].stock, 3)
  assert.deepEqual(order.history.map(h => h.status),
    ['confirmed', 'processing', 'shipped', 'delivered', 'requested', 'approved', 'refunded'])
  assert.equal(db.audit.length, 7)
  assert.equal(db.notifications.length, 7)
})

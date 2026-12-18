// FILE: showcase/adminInventory.test.js — unit tests for showcase/adminInventory.js (CSV import, stock reasons,
//   back-in-stock alerts) and the per-customer coupon limit in showcase/commerce.js.
// Design pattern: Arrange–Act–Assert unit tests on an in-memory db object.

// Test runner.
import test from 'node:test'
// Strict assertions.
import assert from 'node:assert/strict'
// Inventory model under test.
import { columns, importBooks, saveBook } from './adminInventory.js'
// Search (to check the imported title is searchable).
import { matches } from './browse.js'
// Price quote (for the coupon limit test).
import { quote } from './commerce.js'

// A CSV with the header line and one book whose title contains a comma and quotes ("" = one literal quote); stock 0.
const csv = columns.join(',') + '\r\n"Quiet, ""Please""",Author,01234,Novel,2025,100,0,2'

// Quoted fields are parsed correctly, leading zeros in ISBNs are kept, duplicates and negative stock are rejected.
test('CSV preserves quoted titles and ISBNs, rejects duplicates and invalid stock', () => {
  // Empty store.
  const db = { books: [], audit: [] }
  // One book imported.
  assert.equal(importBooks(db, 'Admin', csv), 1)
  // Comma and quotes kept.
  assert.equal(db.books[0].title, 'Quiet, "Please"')
  // ISBN stays text (leading zero kept).
  assert.equal(db.books[0].isbn, '01234')
  // Searchable.
  assert.ok(matches(db.books[0], 'Quiet'))
  // Importing the same ISBN again fails.
  assert.throws(() => importBooks(db, 'Admin', csv), /duplicate ISBN/)
  // Negative stock fails.
  assert.throws(() => importBooks(db, 'Admin', csv.replace(',0,', ',-1,')), /Invalid stock/)
})

// Changing stock requires a reason; watchers are alerted once, and only when the book is actually available.
test('stock changes need a reason and only available books alert watchers once', () => {
  // Store with users and notifications.
  const db = { books: [], audit: [], users: [], notifications: [] }
  // Import the sold-out book.
  importBooks(db, 'Admin', csv)
  // The imported book.
  const book = db.books[0]
  // 'reader' waits for it; 'other' does not.
  db.users.push({ id: 'reader', alerts: [book.id] }, { id: 'other', alerts: [] })
  // Restock to 2 but archived (still unavailable).
  const restock = { ...book, archived: true, stock: 2 }
  // No reason → error.
  assert.throws(() => saveBook(db, 'Admin', restock, book.id), /reason/)
  // With a reason → saved.
  saveBook(db, 'Admin', restock, book.id, 'New shipment')
  // Audit shows the stock change and the reason.
  assert.match(db.audit[0].action, /0 → 2 · New shipment/)
  // Archived → no alert yet.
  assert.equal(db.notifications.length, 0)
  // Un-archive (back to stock 0 from the original fields).
  saveBook(db, 'Admin', { ...book, archived: false }, book.id)
  // Stock to 3 → available → alert.
  saveBook(db, 'Admin', { ...book, stock: 3 }, book.id, 'Correction')
  // Only the watcher was notified.
  assert.deepEqual(db.notifications.map(n => n.userId), ['reader'])
  // Their alert was cleared (fires once).
  assert.deepEqual(db.users[0].alerts, [])
})

// A once-per-customer coupon used by customer a is still available to customer b.
test('coupon redemption limit applies independently per customer', () => {
  // Store with one fixed ৳10 coupon (limit 1) already used by customer 'a'.
  const db = { books: [], audit: [], settings: { inside: 60, free: 1500 },
    coupons: [{ code: 'SAVE', active: true, limit: 1, type: 'fixed', value: 10, min: 0 }],
    orders: [{ userId: 'a', coupon: 'SAVE', status: 'confirmed' }] }
  // Import the book with 5 in stock.
  importBooks(db, 'Admin', csv.replace(',0,', ',5,'))
  // A cart with one copy.
  const cart = [{ bookId: db.books[0].id, qty: 1 }]
  // Customer b gets the discount.
  assert.equal(quote(db, { id: 'b', cart }, 'SAVE').discount, 10)
  // Customer a has reached the limit.
  assert.throws(() => quote(db, { id: 'a', cart }, 'SAVE'), /limit/i)
})

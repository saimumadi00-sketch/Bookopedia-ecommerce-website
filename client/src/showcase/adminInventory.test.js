import test from 'node:test'
import assert from 'node:assert/strict'
import { columns, importBooks, saveBook } from './adminInventory.js'
import { matches } from './browse.js'
import { quote } from './commerce.js'

const csv = columns.join(',') + '\r\n"Quiet, ""Please""",Author,01234,Novel,2025,100,0,2'

test('CSV preserves quoted titles and ISBNs, rejects duplicates and invalid stock', () => {
  const db = { books: [], audit: [] }
  assert.equal(importBooks(db, 'Admin', csv), 1)
  assert.equal(db.books[0].title, 'Quiet, "Please"')
  assert.equal(db.books[0].isbn, '01234')
  assert.ok(matches(db.books[0], 'Quiet'))
  assert.throws(() => importBooks(db, 'Admin', csv), /duplicate ISBN/)
  assert.throws(() => importBooks(db, 'Admin', csv.replace(',0,', ',-1,')), /Invalid stock/)
})

test('stock changes need a reason and only available books alert watchers once', () => {
  const db = { books: [], audit: [], users: [], notifications: [] }
  importBooks(db, 'Admin', csv)
  const book = db.books[0]
  db.users.push({ id: 'reader', alerts: [book.id] }, { id: 'other', alerts: [] })
  const restock = { ...book, archived: true, stock: 2 }
  assert.throws(() => saveBook(db, 'Admin', restock, book.id), /reason/)
  saveBook(db, 'Admin', restock, book.id, 'New shipment')
  assert.match(db.audit[0].action, /0 → 2 · New shipment/)
  assert.equal(db.notifications.length, 0)
  saveBook(db, 'Admin', { ...book, archived: false }, book.id)
  saveBook(db, 'Admin', { ...book, stock: 3 }, book.id, 'Correction')
  assert.deepEqual(db.notifications.map(n => n.userId), ['reader'])
  assert.deepEqual(db.users[0].alerts, [])
})

test('coupon redemption limit applies independently per customer', () => {
  const db = { books: [], audit: [], settings: { inside: 60, free: 1500 },
    coupons: [{ code: 'SAVE', active: true, limit: 1, type: 'fixed', value: 10, min: 0 }],
    orders: [{ userId: 'a', coupon: 'SAVE', status: 'confirmed' }] }
  importBooks(db, 'Admin', csv.replace(',0,', ',5,'))
  const cart = [{ bookId: db.books[0].id, qty: 1 }]
  assert.equal(quote(db, { id: 'b', cart }, 'SAVE').discount, 10)
  assert.throws(() => quote(db, { id: 'a', cart }, 'SAVE'), /limit/i)
})

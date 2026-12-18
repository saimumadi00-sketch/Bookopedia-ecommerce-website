// FILE: showcase/browse.test.js — unit tests for showcase/browse.js (search, cart model, review rule, recommendations).
// Design pattern: Arrange–Act–Assert unit tests with Node's built-in test runner.

// Test runner.
import test from 'node:test'
// Strict assertions.
import assert from 'node:assert/strict'
// Functions under test.
import { addToCart, matches, purchased, shelves } from './browse.js'

// A Bangla-titled sample book with 2 copies in stock.
const book = { id:'a', title:'নদীর গল্প', author:'Farhana', genre:'Stories', isbn:'978-1234', stock:2 }
// A delivered order by user 'u' containing books 'a' and 'b'.
const order = {userId:'u', status:'delivered', date:'2026-02-01T00:00:00Z',
  items:[{bookId:'a',qty:1},{bookId:'b',qty:2}]}

// Search works with Bangla words, Bangla digits, ISBN dashes, typos (swapped letters) and multiple words.
test('search handles Bengali, ISBN punctuation, swapped letters and combined terms', () => {
  // Every one of these queries must match the book.
  for (const q of ['নদীর', '৯৭৮১২৩৪', '978-1234', 'Farhnaa গল্প', 'farhana storis'])
    // q is shown if it fails.
    assert.ok(matches(book,q), q)
  // A word that matches nothing ("history") makes the whole search fail.
  assert.equal(matches(book,'Farhana history'),false)
})

// Adding the same book twice merges into one line; a third add exceeds the stock of 2.
test('cart merges identical lines and rejects excess stock', () => {
  // An empty in-memory cart.
  const reader = {cart:[]}
  // add() adds one copy (the translator just returns the English text).
  const add = () => addToCart(reader,book,en => en)
  // First copy.
  add()
  // Second copy (merged into the same line).
  add()
  // Third copy is over the stock.
  assert.throws(add,/Stock limit/)
  // One line with quantity 2.
  assert.deepEqual(reader.cart,[{bookId:'a',qty:2}])
})

// Only the customer who received the book may review it; undelivered, cancelled or refunded orders don't count.
test('reviews require delivery to this reader and exclude refunded orders', () => {
  // The buyer received book a.
  assert.ok(purchased([order],'u','a'))
  // A different user.
  assert.equal(purchased([order],'other','a'),false)
  // A book not in the order.
  assert.equal(purchased([order],'u','c'),false)
  // These statuses do not count as received.
  for (const status of ['shipped','cancelled','refunded'])
    assert.equal(purchased([{...order,status}],'u','a'),false)
})

// Trending counts only the last 30 days; "bought together" uses co-purchases; picks skip owned books.
test('shelves count recent sales separately from historical pairs and skip owned picks', () => {
  // Three books with the same genre.
  const books = [book, {...book,id:'b'}, {...book,id:'c'}]
  // The delivered order and a cancelled order (cancelled must not count).
  const orders = [order,{...order,status:'cancelled',items:[{bookId:'c',qty:5}]}]
  // The user recently viewed book a.
  const user = {id:'u',recent:['a']}
  // Viewing book a on 20 Feb 2026 (19 days after the order).
  const result = shelves(books,orders,user,book,Date.parse('2026-02-20'))
  // Pick: only c (a is being viewed, b is owned).
  assert.deepEqual(result.picks,[books[2]])
  // Trending: b sold within 30 days (c's sale was cancelled).
  assert.deepEqual(result.trending,[books[1]])
  // Bought together with a: b.
  assert.deepEqual(result.together,[books[1]])
  // Favourite genre.
  assert.deepEqual(result.favourites,['Stories'])
  // On 1 April the sale is older than 30 days → nothing trending.
  assert.deepEqual(shelves(books,orders,user,null,Date.parse('2026-04-01')).trending,[])
})

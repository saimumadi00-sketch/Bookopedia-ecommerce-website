import test from 'node:test'
import assert from 'node:assert/strict'
import { addToCart, matches, purchased, shelves } from './browse.js'

const book = { id:'a', title:'নদীর গল্প', author:'Farhana', genre:'Stories', isbn:'978-1234', stock:2 }
const order = {userId:'u', status:'delivered', date:'2026-02-01T00:00:00Z',
  items:[{bookId:'a',qty:1},{bookId:'b',qty:2}]}

test('search handles Bengali, ISBN punctuation, swapped letters and combined terms', () => {
  for (const q of ['নদীর', '৯৭৮১২৩৪', '978-1234', 'Farhnaa গল্প', 'farhana storis'])
    assert.ok(matches(book,q), q)
  assert.equal(matches(book,'Farhana history'),false)
})

test('cart merges identical lines and rejects excess stock', () => {
  const reader = {cart:[]}
  const add = () => addToCart(reader,book,en => en)
  add()
  add()
  assert.throws(add,/Stock limit/)
  assert.deepEqual(reader.cart,[{bookId:'a',qty:2}])
})

test('reviews require delivery to this reader and exclude refunded orders', () => {
  assert.ok(purchased([order],'u','a'))
  assert.equal(purchased([order],'other','a'),false)
  assert.equal(purchased([order],'u','c'),false)
  for (const status of ['shipped','cancelled','refunded'])
    assert.equal(purchased([{...order,status}],'u','a'),false)
})

test('shelves count recent sales separately from historical pairs and skip owned picks', () => {
  const books = [book, {...book,id:'b'}, {...book,id:'c'}]
  const orders = [order,{...order,status:'cancelled',items:[{bookId:'c',qty:5}]}]
  const user = {id:'u',recent:['a']}
  const result = shelves(books,orders,user,book,Date.parse('2026-02-20'))
  assert.deepEqual(result.picks,[books[2]])
  assert.deepEqual(result.trending,[books[1]])
  assert.deepEqual(result.together,[books[1]])
  assert.deepEqual(result.favourites,['Stories'])
  assert.deepEqual(shelves(books,orders,user,null,Date.parse('2026-04-01')).trending,[])
})

// Checks the live Supabase catalogue the way the storefront uses it: as an anonymous visitor.
// Run: npm test (reads VITE_SUPABASE_* from .env).
// FILE: client/tests/catalogue.test.js — integration tests against the LIVE Supabase project as a guest (anon key):
//   search_books() searching, filtering, sorting and paging, book_list/genre_list views, and that guests cannot write.
// Design pattern: black-box integration testing through the public API (the same way the browser talks to Supabase).
// Connected to: supabase/migrations/20261130120000_catalogue.sql (search_books, views), client/.env (project URL and key).
// Node test runner.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: false },
});

const search = async (args) => {
  const { data, error } = await supabase.rpc('search_books', args);
  assert.equal(error, null);
  return data;
};

// The live catalogue grows as admins add books and its stock moves with real orders, so these tests
// check the 13 seeded books (supabase/seed.sql) are present and correct rather than an exact total.
const SEED_ISBNS = [
  '9780061120084', '9780062316097', '9780133943030', '9780141439518', '9780253201157', '9780262046305', '9780441172719',
  '9780441478125', '9780553293357', '9780670086962', '9780679745587', '9781107670983', '9781451648539',
];
const isSortedBy = (values, cmp) => values.every((v, i) => i === 0 || cmp(values[i - 1], v) <= 0);

test('lists the seeded catalogue sorted by title, with edition and stock facts', async () => {
  const { total, books } = await search({ page_size: 100 });
  assert.equal(books.length, total);
  assert.ok(total >= SEED_ISBNS.length, `expected at least ${SEED_ISBNS.length} books, got ${total}`);
  const isbns = new Set(books.map((b) => b.isbn));
  for (const isbn of SEED_ISBNS) assert.ok(isbns.has(isbn), `seed book ${isbn} is missing`);
  assert.ok(isSortedBy(books.map((b) => b.title), (a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })), 'sorted by title');

  const { id, stock, ...facts } = books.find((b) => b.isbn === '9781107670983');
  assert.ok(Number.isInteger(stock) && stock >= 0, 'stock is a live, non-negative count');
  assert.deepEqual(facts, {
    title: 'A History of Bangladesh', author: 'Willem van Schendel', isbn: '9781107670983', price: 990,
    lowStockThreshold: 5, imageUrl: null, year: 2009,
    description: 'From the Bengal delta to the modern state.', genre: 'history', genreName: 'History',
  });
});

for (const [label, q, title, field] of [
  ['title fragment', 'panchali', 'Pather Panchali', 'title'],
  ['author', 'asimov', 'Foundation', 'author'],
]) {
  test(`searches by ${label}`, async () => {
    const { books } = await search({ q });
    assert.ok(books.some((b) => b.title === title), `${title} is found`);
    assert.ok(books.every((b) => b[field].toLowerCase().includes(q)), `every hit matches "${q}" in its ${field}`);
  });
}

for (const [label, q] of [['plain ISBN', '9780441172719'], ['hyphenated ISBN', '978-0-441-17271-9']]) {
  test(`searches by ${label}`, async () => {
    const { books } = await search({ q });
    assert.deepEqual(books.map((b) => b.title), ['Dune']);
  });
}

test('treats LIKE wildcards in the query as literal text', async () => {
  assert.equal((await search({ q: '%' })).total, 0);
  assert.equal((await search({ q: '_' })).total, 0);
});

test('filters by genre and sorts by price', async () => {
  const { books } = await search({ genre: 'academic', sort: 'price-desc' });
  assert.ok(books.every((b) => b.genre === 'academic'), 'only academic books');
  assert.ok(isSortedBy(books.map((b) => b.price), (a, b) => b - a), 'highest price first');
  // the two seeded textbooks keep their relative order
  const seeded = books.filter((b) => SEED_ISBNS.includes(b.isbn)).map((b) => b.price);
  assert.deepEqual(seeded, [2950, 2400]);
});

test('paginates and still reports the total past the last page', async () => {
  const { total } = await search({});
  const page3 = await search({ page_size: 5, page_number: 3 });
  assert.equal(page3.total, total);
  assert.equal(page3.books.length, Math.max(0, Math.min(5, total - 10)));
  const past = await search({ page_size: 5, page_number: Math.ceil(total / 5) + 1 });
  assert.deepEqual(past, { total, books: [] });
});

test('rejects an unknown sort and a bad page', async () => {
  for (const args of [{ sort: 'DROP TABLE' }, { page_number: 0 }, { page_size: 500 }]) {
    const { error } = await supabase.rpc('search_books', args);
    assert.equal(error?.code, '22023');
  }
});

test('one book by ISBN, and none for an unknown ISBN', async () => {
  const hit = await supabase.from('book_list').select('*').eq('isbn', '9780262046305').maybeSingle();
  assert.equal(hit.data.title, 'Introduction to Algorithms');
  const miss = await supabase.from('book_list').select('*').eq('isbn', '9780000000000').maybeSingle();
  assert.equal(miss.data, null);
});

test('genre list has the six genres with title counts', async () => {
  const { data } = await supabase.from('genre_list').select('*').order('id');
  assert.equal(data.length, 6);
  const scifi = data.find((g) => g.slug === 'science-fiction');
  assert.deepEqual(scifi, {
    id: scifi.id, slug: 'science-fiction', name: 'Science Fiction', description: 'Futures, space and speculative worlds', bookCount: 3,
  });
});

test('visitors cannot change the catalogue', async () => {
  const insert = await supabase.from('books').insert({ category_id: 1, title: 'x', author: 'x', isbn: '1', price: 1 });
  assert.ok(insert.error, 'insert must be refused');

  const update = await supabase.from('books').update({ price: 1 }).eq('isbn', '9780441172719').select();
  assert.ok(update.error || update.data.length === 0, 'update must change nothing');

  const del = await supabase.from('categories').delete().eq('slug', 'novel').select();
  assert.ok(del.error || del.data.length === 0, 'delete must change nothing');

  const { books } = await search({ q: '9780441172719' });
  assert.equal(books[0].price, 690);
});

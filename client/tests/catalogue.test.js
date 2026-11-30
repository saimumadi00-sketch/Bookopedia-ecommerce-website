// Checks the live Supabase catalogue the way the storefront uses it: as an anonymous visitor.
// Run: npm test (reads VITE_SUPABASE_* from .env).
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

test('lists the seeded catalogue sorted by title, with edition and stock facts', async () => {
  const { total, books } = await search({});
  assert.equal(total, 13);
  assert.deepEqual(
    { ...books[0], id: undefined },
    {
      id: undefined, title: 'A History of Bangladesh', author: 'Willem van Schendel', isbn: '9781107670983', price: 990,
      stock: 4, lowStockThreshold: 5, imageUrl: null, year: 2009,
      description: 'From the Bengal delta to the modern state.', genre: 'history', genreName: 'History',
    }
  );
});

for (const [label, q, title] of [
  ['title fragment', 'panchali', 'Pather Panchali'],
  ['author', 'asimov', 'Foundation'],
  ['plain ISBN', '9780441172719', 'Dune'],
  ['hyphenated ISBN', '978-0-441-17271-9', 'Dune'],
]) {
  test(`searches by ${label}`, async () => {
    const { books } = await search({ q });
    assert.deepEqual(books.map((b) => b.title), [title]);
  });
}

test('treats LIKE wildcards in the query as literal text', async () => {
  assert.equal((await search({ q: '%' })).total, 0);
  assert.equal((await search({ q: '_' })).total, 0);
});

test('filters by genre and sorts by price', async () => {
  const { books } = await search({ genre: 'academic', sort: 'price-desc' });
  assert.deepEqual(books.map((b) => b.price), [2950, 2400]);
});

test('paginates and still reports the total past the last page', async () => {
  const page3 = await search({ page_size: 5, page_number: 3 });
  assert.equal(page3.total, 13);
  assert.equal(page3.books.length, 3);
  const past = await search({ page_size: 5, page_number: 9 });
  assert.deepEqual(past, { total: 13, books: [] });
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

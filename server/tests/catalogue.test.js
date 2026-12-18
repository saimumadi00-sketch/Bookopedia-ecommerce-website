// FILE: server/tests/catalogue.test.js — Jest + supertest tests for the legacy catalogue endpoints: listing, search,
//   genre filter, sorting, paging, ISBN lookup, input validation and 404s.
// Design pattern: HTTP-level integration tests against the real Express app and the seeded throwaway MySQL.
// supertest sends HTTP requests to the app in memory.
const request = require('supertest');
// The Express app under test.
const app = require('../src/app');
// Database pool (closed after the tests).
const pool = require('../src/db/pool');

afterAll(() => pool.end());

describe('GET /api/books', () => {
  test('lists the seeded catalogue sorted by title, with edition and stock facts', async () => {
    const res = await request(app).get('/api/books').expect(200);
    expect(res.body.total).toBe(13);
    expect(res.body.books[0].title).toBe('A History of Bangladesh');
    expect(res.body.books[0]).toEqual(
      expect.objectContaining({ isbn: '9781107670983', price: 990, stock: 4, year: 2009, genre: 'history', genreName: 'History' })
    );
  });

  test.each([
    ['title fragment', 'panchali', 'Pather Panchali'],
    ['author', 'asimov', 'Foundation'],
    ['plain ISBN', '9780441172719', 'Dune'],
    ['hyphenated ISBN', '978-0-441-17271-9', 'Dune'],
  ])('searches by %s', async (_label, q, title) => {
    const res = await request(app).get('/api/books').query({ q }).expect(200);
    expect(res.body.books.map((b) => b.title)).toEqual([title]);
  });

  test('treats LIKE wildcards in the query as literal text', async () => {
    const res = await request(app).get('/api/books').query({ q: '%' }).expect(200);
    expect(res.body.total).toBe(0);
  });

  test('filters by genre and sorts by price', async () => {
    const res = await request(app).get('/api/books').query({ genre: 'academic', sort: 'price-desc' }).expect(200);
    expect(res.body.books.map((b) => b.price)).toEqual([2950, 2400]);
  });

  test('paginates', async () => {
    const res = await request(app).get('/api/books').query({ limit: 5, page: 3 }).expect(200);
    expect(res.body).toEqual(expect.objectContaining({ total: 13, page: 3, pageSize: 5 }));
    expect(res.body.books).toHaveLength(3);
  });

  test('rejects an unknown sort or a bad page', async () => {
    await request(app).get('/api/books').query({ sort: 'DROP TABLE' }).expect(400);
    await request(app).get('/api/books').query({ page: 0 }).expect(400);
  });
});

describe('GET /api/books/:isbn', () => {
  test('returns one book', async () => {
    const res = await request(app).get('/api/books/9780262046305').expect(200);
    expect(res.body.book).toEqual(expect.objectContaining({ title: 'Introduction to Algorithms', lowStockThreshold: 5 }));
  });

  test('404 for an unknown ISBN, 400 for a malformed one', async () => {
    await request(app).get('/api/books/9780000000000').expect(404);
    await request(app).get('/api/books/not-an-isbn').expect(400);
  });
});

test('GET /api/categories returns the six genres with title counts', async () => {
  const res = await request(app).get('/api/categories').expect(200);
  expect(res.body.categories).toHaveLength(6);
  expect(res.body.categories.find((c) => c.slug === 'science-fiction')).toEqual(
    expect.objectContaining({ name: 'Science Fiction', bookCount: 3 })
  );
});

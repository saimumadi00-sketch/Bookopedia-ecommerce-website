// FILE: server/src/repositories/bookRepository.js — data access for books and genres (legacy MySQL API).
// Design patterns:
//   - Repository: all catalogue SQL lives here; controllers never write SQL.
//   - Data Mapper: toBook() converts a database row (snake_case) into the API shape (camelCase).
//   - Whitelist: SORTS maps allowed sort keys to fixed ORDER BY text, so user input never becomes SQL.
// Connected to: controllers/catalogueController.js, db/pool.js.
// Shared MySQL pool.
const pool = require('../db/pool');

// FROM clause shared by every book query: books joined to their genre.
const FROM = 'FROM books b JOIN categories c ON c.category_id = b.category_id';
// Columns selected for a book (with the genre's slug and name).
const COLUMNS = `b.book_id, b.title, b.author, b.isbn, b.price, b.stock_qty, b.low_stock_threshold,
  b.image_url, b.published_year, b.description, c.slug AS genre, c.category_name AS genre_name`;

// Whitelisted ORDER BY clauses; the route validator only lets these keys through.
const SORTS = {
  title: 'b.title ASC',
  'price-asc': 'b.price ASC, b.title ASC',
  'price-desc': 'b.price DESC, b.title ASC',
  newest: 'b.published_year DESC, b.title ASC',
};

// toBook: database row → API object (Data Mapper).
const toBook = (r) => ({
  id: r.book_id,
  title: r.title,
  author: r.author,
  isbn: r.isbn,
  price: Number(r.price),
  stock: r.stock_qty,
  lowStockThreshold: r.low_stock_threshold,
  imageUrl: r.image_url,
  year: r.published_year,
  description: r.description,
  genre: r.genre,
  genreName: r.genre_name,
});

// escapeLike: make \ % _ literal inside a LIKE pattern (a visitor's "%" is not a wildcard).
const escapeLike = (s) => s.replace(/[\\%_]/g, '\\$&');

// shortcut: LIKE scans the table; fine for thousands of rows, move to the FULLTEXT index past that.
// searchClause(q, genre): builds the WHERE text and its bound parameters (never concatenating user input into SQL).
function searchClause(q, genre) {
  // Conditions joined with AND.
  const where = [];
  // Values for the ? placeholders.
  const params = [];
  // Text search.
  if (q) {
    // "%text%" for LIKE.
    const text = `%${escapeLike(q)}%`;
    // The query without dashes and spaces.
    const isbn = q.replace(/[-\s]/g, '');
    // Looks like an ISBN → also match the start of the ISBN.
    if (/^\d+X?$/i.test(isbn)) {
      where.push('(b.isbn LIKE ? OR b.title LIKE ? OR b.author LIKE ?)');
      params.push(`${isbn}%`, text, text);
    // Otherwise search title and author only.
    } else {
      where.push('(b.title LIKE ? OR b.author LIKE ?)');
      params.push(text, text);
    }
  }
  // Genre filter by slug.
  if (genre) {
    where.push('c.slug = ?');
    params.push(genre);
  }
  // "WHERE a AND b" (or nothing) plus the parameters.
  return { sql: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

// Repository methods.
module.exports = {
  // list: one page of matching books plus the total number of matches.
  async list({ q, genre, sort = 'title', limit, offset }) {
    // Build the WHERE clause.
    const { sql, params } = searchClause(q, genre);
    // Page query: ORDER BY comes from the whitelist; LIMIT/OFFSET are bound parameters.
    const [rows] = await pool.query(`SELECT ${COLUMNS} ${FROM} ${sql} ORDER BY ${SORTS[sort]} LIMIT ? OFFSET ?`, [
      ...params,
      limit,
      offset,
    ]);
    // Total matches (for page counts).
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total ${FROM} ${sql}`, params);
    // Mapped books and the total.
    return { books: rows.map(toBook), total };
  },

  // findByIsbn: one book or null.
  async findByIsbn(isbn) {
    const [rows] = await pool.execute(`SELECT ${COLUMNS} ${FROM} WHERE b.isbn = ?`, [isbn]);
    return rows[0] ? toBook(rows[0]) : null;
  },

  // listCategories: every genre with its number of books (LEFT JOIN keeps empty genres), converting the count to a number.
  async listCategories() {
    const [rows] = await pool.query(
      `SELECT c.slug, c.category_name AS name, c.description, COUNT(b.book_id) AS bookCount
       FROM categories c LEFT JOIN books b ON b.category_id = c.category_id
       GROUP BY c.category_id ORDER BY c.category_id`
    );
    return rows.map((r) => ({ ...r, bookCount: Number(r.bookCount) }));
  },
};

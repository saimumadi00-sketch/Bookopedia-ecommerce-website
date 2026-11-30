const pool = require('../db/pool');

const FROM = 'FROM books b JOIN categories c ON c.category_id = b.category_id';
const COLUMNS = `b.book_id, b.title, b.author, b.isbn, b.price, b.stock_qty, b.low_stock_threshold,
  b.image_url, b.published_year, b.description, c.slug AS genre, c.category_name AS genre_name`;

// Whitelisted ORDER BY clauses; the route validator only lets these keys through.
const SORTS = {
  title: 'b.title ASC',
  'price-asc': 'b.price ASC, b.title ASC',
  'price-desc': 'b.price DESC, b.title ASC',
  newest: 'b.published_year DESC, b.title ASC',
};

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

const escapeLike = (s) => s.replace(/[\\%_]/g, '\\$&');

// shortcut: LIKE scans the table; fine for thousands of rows, move to the FULLTEXT index past that.
function searchClause(q, genre) {
  const where = [];
  const params = [];
  if (q) {
    const text = `%${escapeLike(q)}%`;
    const isbn = q.replace(/[-\s]/g, '');
    if (/^\d+X?$/i.test(isbn)) {
      where.push('(b.isbn LIKE ? OR b.title LIKE ? OR b.author LIKE ?)');
      params.push(`${isbn}%`, text, text);
    } else {
      where.push('(b.title LIKE ? OR b.author LIKE ?)');
      params.push(text, text);
    }
  }
  if (genre) {
    where.push('c.slug = ?');
    params.push(genre);
  }
  return { sql: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

module.exports = {
  async list({ q, genre, sort = 'title', limit, offset }) {
    const { sql, params } = searchClause(q, genre);
    const [rows] = await pool.query(`SELECT ${COLUMNS} ${FROM} ${sql} ORDER BY ${SORTS[sort]} LIMIT ? OFFSET ?`, [
      ...params,
      limit,
      offset,
    ]);
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total ${FROM} ${sql}`, params);
    return { books: rows.map(toBook), total };
  },

  async findByIsbn(isbn) {
    const [rows] = await pool.execute(`SELECT ${COLUMNS} ${FROM} WHERE b.isbn = ?`, [isbn]);
    return rows[0] ? toBook(rows[0]) : null;
  },

  async listCategories() {
    const [rows] = await pool.query(
      `SELECT c.slug, c.category_name AS name, c.description, COUNT(b.book_id) AS bookCount
       FROM categories c LEFT JOIN books b ON b.category_id = c.category_id
       GROUP BY c.category_id ORDER BY c.category_id`
    );
    return rows.map((r) => ({ ...r, bookCount: Number(r.bookCount) }));
  },
};

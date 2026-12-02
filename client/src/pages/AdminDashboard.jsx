import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';

export default function AdminDashboard() {
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');

  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [price, setPrice] = useState('');
  const [stockQty, setStockQty] = useState('10');
  const [lowStockThreshold, setLowStockThreshold] = useState('3');
  const [submitting, setSubmitting] = useState(false);

  async function loadBooks() {
    setLoading(true);
    setErrorMsg('');
    const { data, error } = await supabase
      .from('books')
      .select('book_id, title, author, price, stock_qty, low_stock_threshold')
      .order('book_id', { ascending: true });

    if (error) {
      setErrorMsg(error.message);
    } else {
      setBooks(data || []);
    }
    setLoading(false);
  }

  useEffect(() => {
    loadBooks();
  }, []);

  async function handleAddBook(e) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg('');
    setNoticeMsg('');

    const numericPrice = Number(price);
    const numericStock = Number(stockQty);
    const numericThreshold = Number(lowStockThreshold);

    if (!title.trim() || !author.trim() || Number.isNaN(numericPrice)) {
      setErrorMsg('Title, author, and a valid price are required.');
      setSubmitting(false);
      return;
    }

    const { error } = await supabase.from('books').insert({
      title: title.trim(),
      author: author.trim(),
      price: numericPrice,
      stock_qty: Number.isNaN(numericStock) ? 0 : numericStock,
      low_stock_threshold: Number.isNaN(numericThreshold) ? 3 : numericThreshold,
    });

    if (error) {
      setErrorMsg(error.message);
    } else {
      setTitle('');
      setAuthor('');
      setPrice('');
      setStockQty('10');
      setNoticeMsg('Book added to catalogue.');
      await loadBooks();
    }
    setSubmitting(false);
  }

  async function handleStockUpdate(bookId, nextStock) {
    setErrorMsg('');
    setNoticeMsg('');
    const { error } = await supabase
      .from('books')
      .update({ stock_qty: Math.max(0, Number(nextStock) || 0) })
      .eq('book_id', bookId);

    if (error) {
      setErrorMsg(error.message);
    } else {
      setNoticeMsg('Stock updated.');
      await loadBooks();
    }
  }

  const lowStockBooks = books.filter(
    (b) => Number(b.stock_qty) <= Number(b.low_stock_threshold ?? 3)
  );

  return (
    <>
      <title>Admin Dashboard — Bookopedia</title>
      <section className="section">
        <div className="container">
          <h1>Admin Dashboard</h1>
          <p className="board__lede">Manage inventory, stock counts, and low-stock alerts.</p>

          {errorMsg && <p className="form-alert form-alert--error" role="alert">{errorMsg}</p>}
          {noticeMsg && <p className="form-alert form-alert--ok" role="status">{noticeMsg}</p>}

          <h2 className="dashboard__subheading">Add Book</h2>
          <form className="dashboard__form" onSubmit={handleAddBook}>
            <div className="dashboard__grid">
              <div className="field">
                <label className="field__label" htmlFor="book-title">Book title</label>
                <input
                  id="book-title"
                  className="field__input"
                  type="text"
                  placeholder="Book title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label className="field__label" htmlFor="book-author">Author</label>
                <input
                  id="book-author"
                  className="field__input"
                  type="text"
                  placeholder="Author"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label className="field__label" htmlFor="book-price">Price</label>
                <input
                  id="book-price"
                  className="field__input"
                  type="number"
                  step="0.01"
                  placeholder="Price"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label className="field__label" htmlFor="book-stock">Stock qty</label>
                <input
                  id="book-stock"
                  className="field__input"
                  type="number"
                  placeholder="Stock qty"
                  value={stockQty}
                  onChange={(e) => setStockQty(e.target.value)}
                />
              </div>

              <div className="field">
                <label className="field__label" htmlFor="book-threshold">Low stock threshold</label>
                <input
                  id="book-threshold"
                  className="field__input"
                  type="number"
                  placeholder="Low stock threshold"
                  value={lowStockThreshold}
                  onChange={(e) => setLowStockThreshold(e.target.value)}
                />
              </div>
            </div>

            <div className="dashboard__actions">
              <button className="btn btn--red" type="submit" disabled={submitting}>
                {submitting ? 'Adding…' : 'Add book'}
              </button>
            </div>
          </form>

          <h2 className="dashboard__subheading">Low-Stock Alerts ({lowStockBooks.length})</h2>
          {lowStockBooks.length === 0 ? (
            <p className="board__lede">All books are above their low-stock threshold.</p>
          ) : (
            <ul className="dashboard__list">
              {lowStockBooks.map((b) => (
                <li className="dashboard__row" key={b.book_id}>
                  <div>
                    <strong>{b.title}</strong> ({b.author}) — Stock: {b.stock_qty} (Threshold:{' '}
                    {b.low_stock_threshold ?? 3})
                  </div>
                </li>
              ))}
            </ul>
          )}

          <h2 className="dashboard__subheading">Catalogue Inventory</h2>
          {loading ? (
            <p className="board__lede">Loading books…</p>
          ) : (
            <ul className="dashboard__list">
              {books.map((b) => (
                <li className="dashboard__row" key={b.book_id}>
                  <div>
                    <strong>{b.title}</strong> — {b.author} (${Number(b.price).toFixed(2)}) · Stock:{' '}
                    {b.stock_qty}
                  </div>
                  <div className="dashboard__row-actions">
                    <button
                      className="btn btn--sm"
                      type="button"
                      onClick={() => handleStockUpdate(b.book_id, Number(b.stock_qty) + 1)}
                    >
                      +1 Stock
                    </button>
                    <button
                      className="btn btn--sm"
                      type="button"
                      onClick={() => handleStockUpdate(b.book_id, Number(b.stock_qty) - 1)}
                    >
                      -1 Stock
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </>
  );
}
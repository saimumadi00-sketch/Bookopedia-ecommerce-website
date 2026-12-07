import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { supabase } from '../lib/supabase.js';
import { cartService } from '../lib/CartService.js';
import { formatBDT } from '../data/catalogue.js';

export default function AdminDashboard() {
  const [books, setBooks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');

  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState('');

  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [isbn, setIsbn] = useState('');
  const [categoryId, setCategoryId] = useState('1');
  const [price, setPrice] = useState('');
  const [stockQty, setStockQty] = useState('10');
  const [lowStockThreshold, setLowStockThreshold] = useState('5');
  const [submitting, setSubmitting] = useState(false);

  async function loadCategories() {
    const { data, error } = await supabase
      .from('categories')
      .select('category_id, category_name')
      .order('category_id', { ascending: true });

    if (!error && data?.length) {
      setCategories(data);
      setCategoryId((prev) => prev || String(data[0].category_id));
    }
  }

  async function loadBooks() {
    setLoading(true);
    setErrorMsg('');
    const { data, error } = await supabase
      .from('books')
      .select('book_id, category_id, title, author, isbn, price, stock_qty, low_stock_threshold')
      .order('book_id', { ascending: true });

    if (error) {
      setErrorMsg(error.message);
    } else {
      setBooks(data || []);
    }
    setLoading(false);
  }

  async function loadOrders() {
    setOrdersLoading(true);
    setOrdersError('');
    try {
      const rows = await cartService.fetchAllOrders();
      setOrders(rows);
    } catch (err) {
      setOrdersError(err?.message || 'Could not load purchase history.');
    } finally {
      setOrdersLoading(false);
    }
  }

  useEffect(() => {
    loadCategories();
    loadBooks();
    loadOrders();
  }, []);

  async function handleAddBook(e) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg('');
    setNoticeMsg('');

    const numericPrice = Number(price);
    const numericCategory = Number(categoryId);
    const numericStock = Number(stockQty);
    const numericThreshold = Number(lowStockThreshold);
    const cleanedIsbn = isbn.replace(/[^0-9X]/gi, '').trim();

    if (
      !title.trim() ||
      !author.trim() ||
      !cleanedIsbn ||
      Number.isNaN(numericPrice) ||
      Number.isNaN(numericCategory)
    ) {
      setErrorMsg('Title, author, ISBN, category, and a valid price are required.');
      setSubmitting(false);
      return;
    }

    const { error } = await supabase.from('books').insert({
      category_id: numericCategory,
      title: title.trim(),
      author: author.trim(),
      isbn: cleanedIsbn,
      price: numericPrice,
      stock_qty: Number.isNaN(numericStock) ? 0 : numericStock,
      low_stock_threshold: Number.isNaN(numericThreshold) ? 5 : numericThreshold,
    });

    if (error) {
      setErrorMsg(error.message);
    } else {
      setTitle('');
      setAuthor('');
      setIsbn('');
      setPrice('');
      setStockQty('10');
      setLowStockThreshold('5');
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
    (b) => Number(b.stock_qty) <= Number(b.low_stock_threshold ?? 5)
  );

  const totalRevenue = orders.reduce((sum, ord) => sum + Number(ord.total_amount || 0), 0);

  return (
    <>
      <title>Admin Dashboard — Bookopedia</title>
      <section className="section">
        <div className="container">
          <h1>Admin Dashboard</h1>
          <p className="board__lede">
            Manage inventory, stock counts, low-stock alerts, and customer purchase history.
          </p>

          {errorMsg && <p className="form-alert form-alert--error" role="alert">{errorMsg}</p>}
          {noticeMsg && <p className="form-alert form-alert--ok" role="status">{noticeMsg}</p>}

          <h2 className="dashboard__subheading">Sales Overview</h2>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: '1rem',
              marginBottom: '1.5rem',
            }}
          >
            <div className="counter" style={{ padding: '1rem 1.25rem' }}>
              <div style={{ fontSize: '0.85rem', opacity: 0.75 }}>Total Orders</div>
              <strong className="num" style={{ fontSize: '1.5rem' }}>{orders.length}</strong>
            </div>
            <div className="counter" style={{ padding: '1rem 1.25rem' }}>
              <div style={{ fontSize: '0.85rem', opacity: 0.75 }}>Total Revenue</div>
              <strong className="num" style={{ fontSize: '1.5rem' }}>{formatBDT(totalRevenue)}</strong>
            </div>
          </div>

          <h2 className="dashboard__subheading">Purchase History ({orders.length})</h2>
          {ordersError && <p className="form-alert form-alert--error" role="alert">{ordersError}</p>}
          {ordersLoading ? (
            <p className="board__lede">Loading purchase history…</p>
          ) : orders.length === 0 ? (
            <p className="board__lede">No purchases have been made yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', marginBottom: '2rem' }}>
              {orders.map((order) => (
                <div key={order.order_id} className="counter" style={{ padding: '1.15rem 1.25rem' }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '0.75rem',
                    }}
                  >
                    <div>
                      <div>
                        <strong className="num">{order.purchase_code}</strong> ·{' '}
                        <strong>{order.customer_name}</strong>
                        {order.customer_email ? ` (${order.customer_email})` : ''}
                      </div>
                      <p style={{ margin: '0.3rem 0 0', fontSize: '0.92rem' }}>
                        Books:{' '}
                        {(order.order_items || []).length > 0
                          ? order.order_items
                              .map((it) => `${it.book_title} ×${it.quantity} (${formatBDT(it.subtotal)})`)
                              .join(', ')
                          : 'Line items unavailable'}
                      </p>
                      <p style={{ margin: '0.2rem 0 0', fontSize: '0.86rem', opacity: 0.8 }}>
                        {new Date(order.created_at).toLocaleString('en-BD', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}{' '}
                        · Payment:{' '}
                        <strong>
                          {order.payment_method === 'online'
                            ? `Online (${order.payment_status})`
                            : `Cash on Delivery (${order.payment_status})`}
                        </strong>{' '}
                        · Total: <strong className="num">{formatBDT(order.total_amount)}</strong>
                      </p>
                    </div>

                    <Link className="btn btn--sm" to={`/receipt/${order.purchase_code}`}>
                      View Receipt
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}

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
                <label className="field__label" htmlFor="book-isbn">ISBN-13</label>
                <input
                  id="book-isbn"
                  className="field__input"
                  type="text"
                  placeholder="e.g. 9780132350884"
                  value={isbn}
                  onChange={(e) => setIsbn(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label className="field__label" htmlFor="book-category">Category</label>
                {categories.length > 0 ? (
                  <select
                    id="book-category"
                    className="field__input"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    required
                  >
                    {categories.map((c) => (
                      <option key={c.category_id} value={c.category_id}>
                        {c.category_name} (#{c.category_id})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="book-category"
                    className="field__input"
                    type="number"
                    placeholder="Category ID (e.g. 1)"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    required
                  />
                )}
              </div>

              <div className="field">
                <label className="field__label" htmlFor="book-price">Price (BDT)</label>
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
                    {b.low_stock_threshold ?? 5})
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
                    <strong>{b.title}</strong> — {b.author} ({formatBDT(b.price)}) · ISBN: {b.isbn} · Stock:{' '}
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
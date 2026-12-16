import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { supabase } from '../lib/supabase.js';
import { cartService } from '../lib/CartService.js';
import { formatBDT } from '../data/catalogue.js';
import { ORDER_FLOW, isLowStock, isOpenCustomerOrder, nextStatus, normalStatus, salesSummary, statusLabel } from '../lib/orders.js';

const STATUS_TABS = ['all', 'open', ...ORDER_FLOW];
const ACTION = { processing: 'Start packing', shipped: 'Mark shipped', delivered: 'Mark delivered' };

export default function AdminDashboard() {
  const [books, setBooks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');

  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState('');
  const [statusTab, setStatusTab] = useState('all');
  const [busyOrder, setBusyOrder] = useState(null);

  const [query, setQuery] = useState('');
  const [lowOnly, setLowOnly] = useState(false);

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
      setOrdersError(err?.message || 'Could not load orders.');
    } finally {
      setOrdersLoading(false);
    }
  }

  useEffect(() => {
    loadCategories();
    loadBooks();
    loadOrders();
  }, []);

  async function handleAdvance(order) {
    const next = nextStatus(order.order_status);
    if (!next) return;
    setBusyOrder(order.order_id);
    setOrdersError('');
    setNoticeMsg('');
    try {
      await cartService.setOrderStatus(order.order_id, next);
      setNoticeMsg(`${order.purchase_code} is now ${statusLabel(next)}.`);
      await loadOrders();
    } catch (err) {
      setOrdersError(err?.message || 'Could not change the order status.');
    } finally {
      setBusyOrder(null);
    }
  }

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

  const kpi = salesSummary(orders, books);
  function ordersFor(tab) {
    if (tab === 'all') return orders;
    if (tab === 'open') return orders.filter(isOpenCustomerOrder);
    return orders.filter((o) => normalStatus(o.order_status) === tab);
  }
  const shownOrders = ordersFor(statusTab);
  const q = query.trim().toLowerCase();
  const shownBooks = books.filter(
    (b) => (!lowOnly || isLowStock(b)) && (!q || `${b.title} ${b.author} ${b.isbn}`.toLowerCase().includes(q))
  );

  const tiles = [
    { label: 'Order value', value: formatBDT(kpi.revenue), note: 'includes unpaid customer orders' },
    { label: 'Orders', value: kpi.orders, note: 'customer orders only' },
    { label: 'Open orders', value: kpi.open, note: 'undelivered customer orders', go: () => setStatusTab('open'), href: '#orders' },
    { label: 'Low stock', value: kpi.lowStock, note: 'titles at or under threshold', go: () => setLowOnly(true), href: '#inventory', alert: kpi.lowStock > 0 },
  ];

  return (
    <>
      <title>Store Admin — Bookopedia</title>
      <section className="section">
        <div className="container acct">
          <header className="acct__head">
            <h1>Store admin</h1>
            <p className="board__lede">Orders to send, stock to watch and the catalogue, on one page.</p>
          </header>

          {errorMsg && <p className="form-alert form-alert--error" role="alert">{errorMsg}</p>}
          {noticeMsg && <p className="form-alert form-alert--ok" role="status">{noticeMsg}</p>}

          <ul className="kpis" aria-label="Store at a glance">
            {tiles.map((t) => {
              const body = (
                <>
                  <span className="kpi__label">{t.label}</span>
                  <strong className="kpi__value num">{ordersLoading || loading ? '…' : t.value}</strong>
                  <span className="kpi__note">{t.note}</span>
                </>
              );
              return (
                <li key={t.label} className={`kpi${t.alert ? ' kpi--alert' : ''}`}>
                  {t.go ? <a className="kpi__link" href={t.href} onClick={t.go}>{body}</a> : body}
                </li>
              );
            })}
          </ul>

          <section id="orders" className="acct__section" aria-labelledby="orders-title">
            <h2 id="orders-title" className="acct__title">Manage orders</h2>
            <div className="seg" role="group" aria-label="Filter orders by status">
              {STATUS_TABS.map((s) => (
                <button key={s} type="button" className="seg__btn" aria-pressed={statusTab === s} onClick={() => setStatusTab(s)}>
                  {s === 'all' ? 'All' : s === 'open' ? 'Open customer orders' : statusLabel(s)}{' '}
                  <span className="num">({ordersFor(s).length})</span>
                </button>
              ))}
            </div>
            {ordersError && <p className="form-alert form-alert--error" role="alert">{ordersError}</p>}
            {ordersLoading ? (
              <p className="lane__status">Loading orders…</p>
            ) : shownOrders.length === 0 ? (
              <p className="board__lede">No orders with this status.</p>
            ) : (
              <div className="table-scroll" tabIndex={0} aria-label="Orders table, scrolls sideways">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th scope="col">Order</th>
                      <th scope="col">Customer</th>
                      <th scope="col">Books</th>
                      <th scope="col" className="admin-table__num">Total</th>
                      <th scope="col">Payment</th>
                      <th scope="col">Status</th>
                      <th scope="col"><span className="visually-hidden">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {shownOrders.map((o) => {
                      const next = nextStatus(o.order_status);
                      return (
                        <tr key={o.order_id}>
                          <td>
                            <Link className="link-paint num" to={`/receipt/${o.purchase_code}`}>{o.purchase_code}</Link>
                            <div className="admin-table__sub">
                              {new Date(o.created_at).toLocaleString('en-BD', { dateStyle: 'medium', timeStyle: 'short' })}
                            </div>
                          </td>
                          <td>
                            {o.customer_name}
                            {o.placed_by_admin && <span className="pill pill--admin">Admin</span>}
                            {o.customer_email && <div className="admin-table__sub">{o.customer_email}</div>}
                          </td>
                          <td>{(o.order_items || []).map((it) => `${it.book_title} ×${it.quantity}`).join(', ') || '—'}</td>
                          <td className="admin-table__num num">{formatBDT(o.total_amount)}</td>
                          <td>
                            {o.payment_method === 'online' ? 'Card or bKash (demo)' : 'COD'}
                            <div className="admin-table__sub">{o.payment_status}</div>
                          </td>
                          <td><span className={`pill pill--${normalStatus(o.order_status)}`}>{statusLabel(o.order_status)}</span></td>
                          <td>
                            {next && (
                              <button
                                className="btn btn--sm"
                                type="button"
                                disabled={busyOrder === o.order_id}
                                onClick={() => handleAdvance(o)}
                              >
                                {busyOrder === o.order_id ? 'Saving…' : ACTION[next]}
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section id="inventory" className="acct__section" aria-labelledby="inventory-title">
            <h2 id="inventory-title" className="acct__title">Inventory</h2>
            <div className="admin-filter">
              <div className="field">
                <label className="field__label" htmlFor="inv-search">Search title, author or ISBN</label>
                <input
                  id="inv-search"
                  className="field__input"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              <label className="admin-filter__check">
                <input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} /> Low stock only
              </label>
            </div>
            {loading ? (
              <p className="lane__status">Loading books…</p>
            ) : shownBooks.length === 0 ? (
              <p className="board__lede">No books match.</p>
            ) : (
              <div className="table-scroll" tabIndex={0} aria-label="Inventory table, scrolls sideways">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th scope="col">Title</th>
                      <th scope="col">ISBN</th>
                      <th scope="col" className="admin-table__num">Price</th>
                      <th scope="col" className="admin-table__num">Stock</th>
                      <th scope="col"><span className="visually-hidden">Adjust stock</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {shownBooks.map((b) => (
                      <tr key={b.book_id}>
                        <td>
                          {b.title}
                          <div className="admin-table__sub">{b.author}</div>
                        </td>
                        <td className="num">{b.isbn}</td>
                        <td className="admin-table__num num">{formatBDT(b.price)}</td>
                        <td className="admin-table__num">
                          <span className="num">{b.stock_qty}</span>
                          {isLowStock(b) && <span className="pill pill--low">Low</span>}
                        </td>
                        <td>
                          <div className="admin-table__stepper">
                            <button
                              className="btn btn--sm"
                              type="button"
                              aria-label={`Remove one from stock of ${b.title}`}
                              disabled={Number(b.stock_qty) <= 0}
                              onClick={() => handleStockUpdate(b.book_id, Number(b.stock_qty) - 1)}
                            >
                              −
                            </button>
                            <button
                              className="btn btn--sm"
                              type="button"
                              aria-label={`Add one to stock of ${b.title}`}
                              onClick={() => handleStockUpdate(b.book_id, Number(b.stock_qty) + 1)}
                            >
                              +
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <details className="acct__section admin-add">
            <summary className="acct__title">Add a book</summary>
            <form className="admin-add__form" onSubmit={handleAddBook}>
              <div className="field">
                <label className="field__label" htmlFor="book-title">Book title</label>
                <input id="book-title" className="field__input" type="text" value={title} onChange={(e) => setTitle(e.target.value)} required />
              </div>

              <div className="field">
                <label className="field__label" htmlFor="book-author">Author</label>
                <input id="book-author" className="field__input" type="text" value={author} onChange={(e) => setAuthor(e.target.value)} required />
              </div>

              <div className="field">
                <label className="field__label" htmlFor="book-isbn">ISBN-13</label>
                <input
                  id="book-isbn"
                  className="field__input"
                  type="text"
                  inputMode="numeric"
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
                        {c.category_name}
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
                <input id="book-price" className="field__input" type="number" step="0.01" min="0" value={price} onChange={(e) => setPrice(e.target.value)} required />
              </div>

              <div className="field">
                <label className="field__label" htmlFor="book-stock">Stock</label>
                <input id="book-stock" className="field__input" type="number" min="0" value={stockQty} onChange={(e) => setStockQty(e.target.value)} />
              </div>

              <div className="field">
                <label className="field__label" htmlFor="book-threshold">Low-stock threshold</label>
                <input id="book-threshold" className="field__input" type="number" min="0" value={lowStockThreshold} onChange={(e) => setLowStockThreshold(e.target.value)} />
              </div>

              <div className="admin-add__actions">
                <button className="btn btn--red" type="submit" disabled={submitting}>
                  {submitting ? 'Adding…' : 'Add book'}
                </button>
              </div>
            </form>
          </details>
        </div>
      </section>
    </>
  );
}

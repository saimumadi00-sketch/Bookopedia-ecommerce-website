import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../lib/auth.jsx';
import { useCart } from '../lib/cart.jsx';
import { cartService } from '../lib/CartService.js';
import { supabase } from '../lib/supabase.js';
import { formatBDT } from '../data/catalogue.js';
import { isOpen, statusLabel } from '../lib/orders.js';

const ORDER_TABS = [
  { key: 'all', label: 'All orders', test: () => true },
  { key: 'open', label: 'Open', test: isOpen },
  { key: 'delivered', label: 'Delivered', test: (o) => !isOpen(o) },
];

const shortDate = (iso) => new Date(iso).toLocaleDateString('en-BD', { dateStyle: 'medium' });

function OrderCard({ order }) {
  const { addItem } = useCart();
  const { role } = useAuth();
  const [note, setNote] = useState('');
  const items = order.order_items || [];

  async function buyAgain() {
    setNote('Adding…');
    try {
      for (const it of items) await addItem(it.book_id, it.quantity);
      setNote('Added to your cart.');
    } catch (err) {
      setNote(err?.message || 'Could not add these books.');
    }
  }

  return (
    <li className="acct-order">
      <dl className="acct-order__strip">
        <div><dt>Order placed</dt><dd>{shortDate(order.created_at)}</dd></div>
        <div><dt>Total</dt><dd className="num">{formatBDT(order.total_amount)}</dd></div>
        <div><dt>Payment</dt><dd>{order.payment_method === 'online' ? 'Card (simulated)' : 'Cash on delivery'}</dd></div>
        <div className="acct-order__code"><dt>Order #</dt><dd className="num">{order.purchase_code}</dd></div>
      </dl>
      <div className="acct-order__body">
        <div>
          <p className={`acct-order__status${isOpen(order) ? '' : ' acct-order__status--done'}`}>
            {statusLabel(order.order_status)}
          </p>
          <ul className="acct-order__items">
            {items.length === 0 && <li>Line items unavailable</li>}
            {items.map((it) => (
              <li key={it.order_item_id}>
                {it.book_title} <span className="num">×{it.quantity}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="acct-order__actions">
          <Link className="btn btn--sm btn--red" to={`/receipt/${order.purchase_code}`}>Track &amp; receipt</Link>
          {role === 'customer' && items.length > 0 && (
            <button className="btn btn--sm" type="button" onClick={buyAgain}>Buy again</button>
          )}
          <p className="acct-order__note" role="status">{note}</p>
        </div>
      </div>
    </li>
  );
}

export default function UserDashboard() {
  const { user, role, logout } = useAuth();
  const { itemCount, subtotal } = useCart();
  const [fullName, setFullName] = useState(user?.name || '');
  const [newPassword, setNewPassword] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState('');
  const [tab, setTab] = useState('all');

  useEffect(() => {
    if (user?.name && !fullName) {
      setFullName(user.name);
    }
  }, [user?.name, fullName]);

  useEffect(() => {
    if (!user?.id) return;
    setOrdersLoading(true);
    cartService
      .fetchOrders(user.id)
      .then((rows) => setOrders(rows))
      .catch((err) => setOrdersError(err?.message || 'Could not load your orders.'))
      .finally(() => setOrdersLoading(false));
  }, [user?.id]);

  async function handleProfileSave(e) {
    e.preventDefault();
    setSaving(true);
    setStatusMsg('');
    setErrorMsg('');

    try {
      const trimmedName = fullName.trim();
      if (trimmedName) {
        const { error: authErr } = await supabase.auth.updateUser({
          data: { full_name: trimmedName },
        });
        if (authErr) throw authErr;

        await supabase
          .from('profiles')
          .update({ full_name: trimmedName })
          .eq('id', user.id);
      }

      if (newPassword) {
        if (newPassword.length < 8) {
          throw new Error('New password must be at least 8 characters.');
        }
        const { error: passErr } = await supabase.auth.updateUser({
          password: newPassword,
        });
        if (passErr) throw passErr;
        setNewPassword('');
      }

      setStatusMsg('Profile updated.');
    } catch (err) {
      setErrorMsg(err?.message || 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  }

  const openCount = orders.filter(isOpen).length;
  const shown = orders.filter(ORDER_TABS.find((t) => t.key === tab).test);
  const firstName = (user?.name || '').split(' ')[0];

  const tiles = [
    { to: '#orders', title: 'Your orders', text: ordersLoading ? 'Loading orders…' : `${orders.length} placed · ${openCount} on the way` },
    { to: '#security', title: 'Login & security', text: 'Change your name or password' },
    ...(role === 'customer' ? [{ to: '/cart', title: 'Your cart', text: itemCount ? `${itemCount} ${itemCount === 1 ? 'book' : 'books'} · ${formatBDT(subtotal)}` : 'Your cart is empty' }] : []),
    { to: '/books', title: 'Browse the stalls', text: 'Find your next book by genre, author or ISBN' },
    ...(role === 'admin' ? [{ to: '/admin', title: 'Store admin', text: 'Orders, stock and the catalogue', admin: true }] : []),
  ];

  return (
    <>
      <title>Your Account — Bookopedia</title>
      <section className="section">
        <div className="container acct">
          <header className="acct__head">
            <h1>{firstName ? `Hello, ${firstName}` : 'Your account'}</h1>
            <p className="board__lede">
              Signed in as <strong>{user?.email}</strong>{role === 'admin' ? ' · Admin' : ''}
            </p>
          </header>

          <nav aria-label="Account sections">
            <ul className="acct-tiles">
              {tiles.map((t) => (
                <li key={t.title}>
                  {t.to.startsWith('#') ? (
                    <a className={`acct-tile${t.admin ? ' acct-tile--admin' : ''}`} href={t.to}>
                      <span className="acct-tile__title">{t.title}</span>
                      <span className="acct-tile__text">{t.text}</span>
                    </a>
                  ) : (
                    <Link className={`acct-tile${t.admin ? ' acct-tile--admin' : ''}`} to={t.to}>
                      <span className="acct-tile__title">{t.title}</span>
                      <span className="acct-tile__text">{t.text}</span>
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>

          <section id="orders" className="acct__section" aria-labelledby="orders-title">
            <h2 id="orders-title" className="acct__title">Your orders</h2>
            <div className="seg" role="group" aria-label="Filter orders">
              {ORDER_TABS.map((t) => (
                <button key={t.key} type="button" className="seg__btn" aria-pressed={tab === t.key} onClick={() => setTab(t.key)}>
                  {t.label} <span className="num">({orders.filter(t.test).length})</span>
                </button>
              ))}
            </div>
            {ordersError && <p className="form-alert form-alert--error" role="alert">{ordersError}</p>}
            {ordersLoading ? (
              <p className="lane__status">Loading your orders…</p>
            ) : shown.length === 0 ? (
              <p className="board__lede">
                {orders.length === 0 ? 'No orders placed yet. ' : 'No orders here. '}
                <Link className="link-paint" to="/books">Browse books</Link>
              </p>
            ) : (
              <ul className="acct-orders">
                {shown.map((order) => <OrderCard key={order.order_id} order={order} />)}
              </ul>
            )}
          </section>

          <section id="security" className="acct__section" aria-labelledby="security-title">
            <h2 id="security-title" className="acct__title">Login &amp; security</h2>
            {statusMsg && <p className="form-alert form-alert--ok" role="status">{statusMsg}</p>}
            {errorMsg && <p className="form-alert form-alert--error" role="alert">{errorMsg}</p>}

            <form className="board__form acct__form" onSubmit={handleProfileSave}>
              <div className="field">
                <label className="field__label" htmlFor="dash-email">Email</label>
                <input id="dash-email" className="field__input" type="email" value={user?.email || ''} readOnly />
              </div>

              <div className="field">
                <label className="field__label" htmlFor="dash-name">Full name</label>
                <input
                  id="dash-name"
                  className="field__input"
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>

              <div className="field">
                <label className="field__label" htmlFor="dash-password">New password (optional)</label>
                <input
                  id="dash-password"
                  className="field__input"
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Leave blank to keep current"
                />
              </div>

              <div className="acct__form-actions">
                <button className="btn btn--red" type="submit" disabled={saving}>
                  {saving ? 'Saving…' : 'Save changes'}
                </button>
                <button className="btn" type="button" onClick={logout}>
                  Sign out
                </button>
              </div>
            </form>
          </section>
        </div>
      </section>
    </>
  );
}

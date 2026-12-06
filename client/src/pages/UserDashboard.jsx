import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../lib/auth.jsx';
import { useCart } from '../lib/cart.jsx';
import { cartService } from '../lib/CartService.js';
import { supabase } from '../lib/supabase.js';
import { formatBDT } from '../data/catalogue.js';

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
      .catch((err) => console.error('Failed to load orders:', err))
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

  return (
    <>
      <title>My Dashboard — Bookopedia</title>
      <section className="section">
        <div className="container">
          <h1>Account Dashboard</h1>
          <p className="board__lede">
            Signed in as <strong>{user?.email}</strong> · Role: <strong>{role}</strong>
          </p>

          {role === 'admin' && (
            <p style={{ marginTop: '1rem' }}>
              <Link className="btn btn--red" to="/admin">Open Admin Dashboard</Link>
            </p>
          )}

          {statusMsg && <p className="form-alert form-alert--ok" role="status">{statusMsg}</p>}
          {errorMsg && <p className="form-alert form-alert--error" role="alert">{errorMsg}</p>}

          <form className="board__form" onSubmit={handleProfileSave} style={{ maxWidth: '460px' }}>
            <div className="field">
              <label className="field__label" htmlFor="dash-name">Full name</label>
              <input
                id="dash-name"
                className="field__input"
                type="text"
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
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Leave blank to keep current"
              />
            </div>

            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
              <button className="btn btn--red" type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save changes'}
              </button>
              <button className="btn" type="button" onClick={logout}>
                Sign out
              </button>
            </div>
          </form>

          <h2 style={{ marginTop: '2.5rem' }}>Active Cart</h2>
          <p className="board__lede">
            You currently have <strong>{itemCount}</strong> {itemCount === 1 ? 'book' : 'books'} in your cart
            {itemCount > 0 ? ` (${formatBDT(subtotal)})` : ''}.{' '}
            <Link className="link-paint" to="/cart">Open Cart</Link>
          </p>

          <h2 style={{ marginTop: '2.5rem' }}>Order History &amp; Invoices</h2>
          {ordersLoading ? (
            <p className="lane__status">Loading your orders…</p>
          ) : orders.length === 0 ? (
            <p className="board__lede">No orders placed yet. <Link className="link-paint" to="/books">Browse books</Link></p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}>
              {orders.map((order) => (
                <div key={order.order_id} className="counter" style={{ padding: '1.25rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                    <div>
                      <strong className="num">{order.purchase_code}</strong> ·{' '}
                      <span>{new Date(order.created_at).toLocaleDateString('en-BD', { dateStyle: 'medium' })}</span>
                      <p style={{ margin: '0.35rem 0 0', fontSize: '0.92rem' }}>
                        Books: {(order.order_items || []).map((i) => `${i.book_title} (×${i.quantity})`).join(', ')}
                      </p>
                      <p style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', opacity: 0.75 }}>
                        Payment: {order.payment_method === 'online' ? 'Online (Paid)' : 'Cash on Delivery'} · Total: <strong className="num">{formatBDT(order.total_amount)}</strong>
                      </p>
                    </div>
                    <Link className="btn btn--sm btn--red" to={`/receipt/${order.purchase_code}`}>
                      View Receipt
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
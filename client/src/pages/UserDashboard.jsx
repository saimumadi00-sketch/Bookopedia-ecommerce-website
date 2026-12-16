import { useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../lib/auth.jsx';
import { authService } from '../lib/AuthService.js';
import { useStore } from '../showcase/store.jsx';
import { formatBDT } from '../data/catalogue.js';

const isOpen = order => ['pending', 'confirmed', 'processing', 'shipped', 'requested', 'approved'].includes(order.status);

function OrderCard({ order }) {
  const { t, lang } = useStore();
  const statuses = {
    pending: t('Pending', 'অপেক্ষমাণ'),
    confirmed: t('Confirmed', 'নিশ্চিত'),
    processing: t('Processing', 'প্রস্তুত হচ্ছে'),
    shipped: t('Shipped', 'পাঠানো হয়েছে'),
    delivered: t('Delivered', 'পৌঁছেছে'),
    cancelled: t('Cancelled', 'বাতিল'),
    requested: t('Return requested', 'ফেরতের আবেদন করা হয়েছে'),
    approved: t('Return approved', 'ফেরত অনুমোদিত'),
    rejected: t('Return declined', 'ফেরতের আবেদন প্রত্যাখ্যাত'),
    refunded: t('Refunded', 'টাকা ফেরত দেওয়া হয়েছে'),
  };
  const providers = { card: t('Card', 'কার্ড'), bkash: 'bKash', nagad: 'Nagad' };

  return (
    <li className="acct-order">
      <dl className="acct-order__strip">
        <div><dt>{t('Order placed', 'অর্ডারের তারিখ')}</dt><dd>{new Date(order.date).toLocaleDateString(lang, { dateStyle: 'medium' })}</dd></div>
        <div><dt>{t('Total', 'মোট')}</dt><dd className="num">{formatBDT(order.total)}</dd></div>
        <div><dt>{t('Payment', 'পেমেন্ট')}</dt><dd>{order.payment === 'cash'
          ? t('Cash on delivery', 'ক্যাশ অন ডেলিভারি')
          : (providers[order.payment] || order.payment) + t(' (simulated)', ' (সিমুলেটেড)')}</dd></div>
        <div className="acct-order__code"><dt>{t('Order #', 'অর্ডার নম্বর')}</dt><dd className="num">{order.code}</dd></div>
      </dl>
      <div className="acct-order__body">
        <div>
          <p className={isOpen(order) ? 'acct-order__status' : 'acct-order__status acct-order__status--done'}>
            {statuses[order.status] || order.status}
          </p>
          <ul className="acct-order__items">
            {!order.items.length && <li>{t('Line items unavailable', 'বইয়ের তালিকা পাওয়া যায়নি')}</li>}
            {order.items.map(item => (
              <li key={item.bookId}>{item.title} <span className="num">×{item.qty}</span></li>
            ))}
          </ul>
        </div>
      </div>
    </li>
  );
}

export default function UserDashboard() {
  const { logout } = useAuth();
  const { db, user, t, refresh } = useStore();
  const [name, setName] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState('all');

  if (!user) return null;
  const fullName = name ?? user.name ?? '';

  async function handleProfileSave(e) {
    e.preventDefault();
    setStatusMsg('');
    setErrorMsg('');
    if (!fullName.trim()) return setErrorMsg(t('Enter your name.', 'আপনার নাম লিখুন।'));
    setSaving(true);
    try {
      await authService.updateProfile({
        userId: user.id,
        fullName: fullName.trim() === user.name ? undefined : fullName,
        password: newPassword,
      });
      setNewPassword('');
      await refresh();
      setName(null);
      setStatusMsg(t('Profile updated.', 'প্রোফাইল আপডেট হয়েছে।'));
    } catch (err) {
      setErrorMsg(err?.message || t('Could not update profile.', 'প্রোফাইল আপডেট করা যায়নি।'));
    } finally {
      setSaving(false);
    }
  }

  const customer = user.role === 'customer';
  const orders = customer ? db.orders.filter(o => o.userId === user.id) : [];
  const tabs = [
    { key: 'all', label: t('All orders', 'সব অর্ডার'), test: () => true },
    { key: 'open', label: t('Open', 'চলমান'), test: isOpen },
    { key: 'delivered', label: t('Delivered', 'পৌঁছেছে'), test: o => o.status === 'delivered' },
  ];
  const shown = orders.filter(tabs.find(option => option.key === tab).test);
  const firstName = user.name?.split(' ')[0];
  const tiles = [
    { to: '#security', title: t('Login & security', 'লগইন ও নিরাপত্তা'), text: t('Change your name or password', 'নাম বা পাসওয়ার্ড বদলান') },
    ...(customer ? [
      { to: '/orders', title: t('Your orders', 'আপনার অর্ডার'), text: t('Track orders, view receipts and manage returns', 'অর্ডার ট্র্যাক করুন, রসিদ দেখুন ও ফেরতের আবেদন করুন') },
      { to: '/cart', title: t('Your cart', 'আপনার কার্ট'), text: t('Review your cart and check out', 'কার্ট দেখুন ও অর্ডার করুন') },
      { to: '/wishlist', title: t('Wishlist', 'পছন্দের বই'), text: t('View saved books', 'সংরক্ষিত বই দেখুন') },
    ] : []),
    { to: '/notifications', title: t('Notifications', 'বিজ্ঞপ্তি'), text: t('Read your updates', 'নতুন খবর দেখুন') },
    { to: '/books', title: t('Browse the stalls', 'স্টল ঘুরুন'), text: t('Find books by genre, author or ISBN', 'ধরন, লেখক বা ISBN দিয়ে বই খুঁজুন') },
    ...(user.role === 'admin' ? [{ to: '/admin', title: t('Store admin', 'দোকান পরিচালনা'), text: t('Orders, stock and catalogue', 'অর্ডার, মজুত ও বইয়ের তালিকা'), admin: true }] : []),
  ];

  return (
    <>
      <title>{t('Your account', 'আপনার অ্যাকাউন্ট')} — Bookopedia</title>
      <section className="section">
        <div className="container acct">
          <header className="acct__head">
            <h1>{firstName ? t('Hello, ', 'স্বাগতম, ') + firstName : t('Your account', 'আপনার অ্যাকাউন্ট')}</h1>
            <p className="board__lede">
              {t('Signed in as', 'লগইন করেছেন')} <strong>{user.email}</strong>{user.role === 'admin' && t(' · Admin', ' · অ্যাডমিন')}
            </p>
          </header>

          <nav aria-label={t('Account sections', 'অ্যাকাউন্টের বিভাগ')}>
            <ul className="acct-tiles">
              {tiles.map(tile => (
                <li key={tile.to}>
                  <Link className={tile.admin ? 'acct-tile acct-tile--admin' : 'acct-tile'} to={tile.to} reloadDocument={tile.to.startsWith('#')}>
                    <span className="acct-tile__title">{tile.title}</span>
                    <span className="acct-tile__text">{tile.text}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {customer && (
            <section id="orders" className="acct__section" aria-labelledby="orders-title">
              <h2 id="orders-title" className="acct__title">{t('Order history', 'অর্ডারের ইতিহাস')}</h2>
              <Link className="link-paint" to="/orders">{t('Manage orders and view receipts', 'অর্ডার পরিচালনা করুন ও রসিদ দেখুন')}</Link>
              <div className="seg" role="group" aria-label={t('Filter orders', 'অর্ডার বাছাই')}>
                {tabs.map(option => (
                  <button key={option.key} type="button" className="seg__btn" aria-pressed={tab === option.key} onClick={() => setTab(option.key)}>
                    {option.label} <span className="num">({orders.filter(option.test).length})</span>
                  </button>
                ))}
              </div>
              {shown.length === 0 ? (
                <p className="board__lede">
                  {t('No orders here.', 'এখানে কোনো অর্ডার নেই।')} <Link className="link-paint" to="/books">{t('Browse books', 'বই দেখুন')}</Link>
                </p>
              ) : (
                <ul className="acct-orders">
                  {shown.map(order => <OrderCard key={order.id} order={order} />)}
                </ul>
              )}
            </section>
          )}

          <section id="security" className="acct__section" aria-labelledby="security-title">
            <h2 id="security-title" className="acct__title">{t('Login & security', 'লগইন ও নিরাপত্তা')}</h2>
            {statusMsg && <p className="form-alert form-alert--ok" role="status">{statusMsg}</p>}
            {errorMsg && <p className="form-alert form-alert--error" role="alert">{errorMsg}</p>}

            <form className="board__form acct__form" onSubmit={handleProfileSave}>
              <div className="field">
                <label className="field__label" htmlFor="dash-email">{t('Email', 'ইমেইল')}</label>
                <input id="dash-email" className="field__input" type="email" value={user?.email || ''} readOnly />
              </div>

              <div className="field">
                <label className="field__label" htmlFor="dash-name">{t('Full name', 'পুরো নাম')}</label>
                <input
                  id="dash-name"
                  className="field__input"
                  type="text"
                  autoComplete="name"
                  required maxLength={100}
                  value={fullName}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <div className="field">
                <label className="field__label" htmlFor="dash-password">{t('New password (optional)', 'নতুন পাসওয়ার্ড (ঐচ্ছিক)')}</label>
                <input
                  id="dash-password"
                  className="field__input"
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  minLength={8} maxLength={72}
                  placeholder={t('Leave blank to keep current', 'বদলাতে না চাইলে ফাঁকা রাখুন')}
                />
              </div>

              <div className="acct__form-actions">
                <button className="btn btn--red" type="submit" disabled={saving}>
                  {saving ? t('Saving…', 'সংরক্ষণ হচ্ছে…') : t('Save changes', 'সংরক্ষণ করুন')}
                </button>
                <button className="btn" type="button" onClick={logout}>
                  {t('Sign out', 'সাইন আউট')}
                </button>
              </div>
            </form>
          </section>
        </div>
      </section>
    </>
  );
}

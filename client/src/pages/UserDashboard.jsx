// FILE: pages/UserDashboard.jsx — the account page (/dashboard): greeting, shortcut tiles, order history with filters,
//   and the "Login & security" form (change name or password, sign out).
// Design patterns:
//   - Role-based view: customers see order sections and shopping tiles; admins see an admin tile instead.
//   - Strategy-like filter objects: each tab carries its own test() function, so filtering is one line (orders.filter(tab.test)).
//   - Controlled form inputs (React state holds the input values).
// Connected to: App.jsx (route "dashboard", any signed-in user), lib/auth.jsx (logout), lib/AuthService.js (updateProfile),
//   showcase/store.jsx (db.orders, user, refresh, t), data/catalogue.js (formatBDT).

// Local state for the form and the selected tab.
import { useState } from 'react';
// In-app links.
import { Link } from 'react-router';
// Auth context (logout).
import { useAuth } from '../lib/auth.jsx';
// The Singleton service, for updateProfile.
import { authService } from '../lib/AuthService.js';
// Store context.
import { useStore } from '../showcase/store.jsx';
// ৳ formatter.
import { formatBDT } from '../data/catalogue.js';

// isOpen: true while an order is still in progress (not delivered, cancelled, rejected or refunded).
const isOpen = order => ['pending', 'confirmed', 'processing', 'shipped', 'requested', 'approved'].includes(order.status);

// OrderCard: one order summary (date, total, payment, code, status, items).
function OrderCard({ order }) {
  // Translator and current language.
  const { t, lang } = useStore();
  // Status labels in the current language ('confirmed' is shown as Pending, like on receipts).
  const statuses = {
    // Normal flow.
    confirmed: t('Pending', 'অপেক্ষমাণ'),
    processing: t('Processing', 'প্রস্তুত হচ্ছে'),
    shipped: t('Shipped', 'পাঠানো হয়েছে'),
    delivered: t('Delivered', 'পৌঁছেছে'),
    // Cancellation and returns.
    cancelled: t('Cancelled', 'বাতিল'),
    requested: t('Return requested', 'ফেরতের আবেদন করা হয়েছে'),
    approved: t('Return approved', 'ফেরত অনুমোদিত'),
    rejected: t('Return declined', 'ফেরতের আবেদন প্রত্যাখ্যাত'),
    refunded: t('Refunded', 'টাকা ফেরত দেওয়া হয়েছে'),
  };
  // Display names for the online payment providers.
  const providers = { card: t('Card', 'কার্ড'), bkash: 'bKash', nagad: 'Nagad' };

  // Card markup.
  return (
    // One list item.
    <li className="acct-order">
      {/* Top strip as a description list: label/value pairs. */}
      <dl className="acct-order__strip">
        {/* Order date, formatted for the current language. */}
        <div><dt>{t('Order placed', 'অর্ডারের তারিখ')}</dt><dd>{new Date(order.date).toLocaleDateString(lang, { dateStyle: 'medium' })}</dd></div>
        {/* Order total. */}
        <div><dt>{t('Total', 'মোট')}</dt><dd className="num">{formatBDT(order.total)}</dd></div>
        {/* Payment: cash on delivery, or provider + "(simulated)". */}
        <div><dt>{t('Payment', 'পেমেন্ট')}</dt><dd>{order.payment === 'cash'
          ? t('Cash on delivery', 'ক্যাশ অন ডেলিভারি')
          : (providers[order.payment] || order.payment) + t(' (simulated)', ' (সিমুলেটেড)')}</dd></div>
        {/* Receipt code. */}
        <div className="acct-order__code"><dt>{t('Order #', 'অর্ডার নম্বর')}</dt><dd className="num">{order.code}</dd></div>
      </dl>
      {/* Body: status and items. */}
      <div className="acct-order__body">
        {/* Inner wrapper. */}
        <div>
          {/* Status; finished orders get the --done style. */}
          <p className={isOpen(order) ? 'acct-order__status' : 'acct-order__status acct-order__status--done'}>
            {statuses[order.status] || order.status}
          </p>
          {/* Line items. */}
          <ul className="acct-order__items">
            {/* Fallback when an order has no items. */}
            {!order.items.length && <li>{t('Line items unavailable', 'বইয়ের তালিকা পাওয়া যায়নি')}</li>}
            {/* Title × quantity for each line. */}
            {order.items.map(item => (
              <li key={item.bookId}>{item.title} <span className="num">×{item.qty}</span></li>
            ))}
          </ul>
        </div>
      </div>
    </li>
  );
}

// UserDashboard page component.
export default function UserDashboard() {
  // Sign-out action.
  const { logout } = useAuth();
  // Store data; refresh reloads the snapshot after saving.
  const { db, user, t, refresh } = useStore();
  // Edited name (null = not edited, so the saved name is shown).
  const [name, setName] = useState(null);
  // New password input.
  const [newPassword, setNewPassword] = useState('');
  // Success message.
  const [statusMsg, setStatusMsg] = useState('');
  // Error message.
  const [errorMsg, setErrorMsg] = useState('');
  // Save in progress.
  const [saving, setSaving] = useState(false);
  // Selected order filter tab.
  const [tab, setTab] = useState('all');

  // Store user not loaded yet → render nothing (Layout shows the loading message).
  if (!user) return null;
  // Value shown in the name box.
  const fullName = name ?? user.name ?? '';

  // Save handler for the security form.
  async function handleProfileSave(e) {
    // No page reload.
    e.preventDefault();
    // Clear old messages.
    setStatusMsg('');
    setErrorMsg('');
    // Name is required.
    if (!fullName.trim()) return setErrorMsg(t('Enter your name.', 'আপনার নাম লিখুন।'));
    // Disable the button.
    setSaving(true);
    // Try to save.
    try {
      // Updates Supabase Auth metadata and profiles.full_name, and/or the password.
      await authService.updateProfile({
        // Which profile row to update.
        userId: user.id,
        // Send the name only if it changed.
        fullName: fullName.trim() === user.name ? undefined : fullName,
        // Empty string = keep the current password.
        password: newPassword,
      });
      // Clear the password box.
      setNewPassword('');
      // Reload the snapshot so the new name shows everywhere.
      await refresh();
      // Go back to showing the saved name.
      setName(null);
      // Success message.
      setStatusMsg(t('Profile updated.', 'প্রোফাইল আপডেট হয়েছে।'));
    // Show the failure.
    } catch (err) {
      // Error message.
      setErrorMsg(err?.message || t('Could not update profile.', 'প্রোফাইল আপডেট করা যায়নি।'));
    // Always re-enable the button.
    } finally {
      // Not saving any more.
      setSaving(false);
    }
  }

  // Is this a customer account?
  const customer = user.role === 'customer';
  // The user's own orders (admins have none here).
  const orders = customer ? db.orders.filter(o => o.userId === user.id) : [];
  // Filter tabs: each has a key, a label and a test function.
  const tabs = [
    // Every order.
    { key: 'all', label: t('All orders', 'সব অর্ডার'), test: () => true },
    // In progress.
    { key: 'open', label: t('Open', 'চলমান'), test: isOpen },
    // Delivered only.
    { key: 'delivered', label: t('Delivered', 'পৌঁছেছে'), test: o => o.status === 'delivered' },
  ];
  // Orders that pass the selected tab's test.
  const shown = orders.filter(tabs.find(option => option.key === tab).test);
  // First word of the name for the greeting.
  const firstName = user.name?.split(' ')[0];
  // Shortcut tiles; customer and admin tiles are added conditionally with the spread operator.
  const tiles = [
    // Everyone: jump to the security form on this page.
    { to: '#security', title: t('Login & security', 'লগইন ও নিরাপত্তা'), text: t('Change your name or password', 'নাম বা পাসওয়ার্ড বদলান') },
    // Customer-only tiles.
    ...(customer ? [
      // Orders page.
      { to: '/orders', title: t('Your orders', 'আপনার অর্ডার'), text: t('Track orders, view receipts and manage returns', 'অর্ডার ট্র্যাক করুন, রসিদ দেখুন ও ফেরতের আবেদন করুন') },
      // Cart page.
      { to: '/cart', title: t('Your cart', 'আপনার কার্ট'), text: t('Review your cart and check out', 'কার্ট দেখুন ও অর্ডার করুন') },
      // Wishlist page.
      { to: '/wishlist', title: t('Wishlist', 'পছন্দের বই'), text: t('View saved books', 'সংরক্ষিত বই দেখুন') },
    ] : []),
    // Everyone: inbox.
    { to: '/notifications', title: t('Notifications', 'বিজ্ঞপ্তি'), text: t('Read your updates', 'নতুন খবর দেখুন') },
    // Everyone: catalogue.
    { to: '/books', title: t('Browse the stalls', 'স্টল ঘুরুন'), text: t('Find books by genre, author or ISBN', 'ধরন, লেখক বা ISBN দিয়ে বই খুঁজুন') },
    // Admin-only tile (styled differently).
    ...(user.role === 'admin' ? [{ to: '/admin', title: t('Store admin', 'দোকান পরিচালনা'), text: t('Orders, stock and catalogue', 'অর্ডার, মজুত ও বইয়ের তালিকা'), admin: true }] : []),
  ];

  // Page markup.
  return (
    // Fragment.
    <>
      {/* Tab title. */}
      <title>{t('Your account', 'আপনার অ্যাকাউন্ট')} — Bookopedia</title>
      {/* Page section. */}
      <section className="section">
        {/* Account layout container. */}
        <div className="container acct">
          {/* Greeting header. */}
          <header className="acct__head">
            {/* "Hello, Name" or "Your account". */}
            <h1>{firstName ? t('Hello, ', 'স্বাগতম, ') + firstName : t('Your account', 'আপনার অ্যাকাউন্ট')}</h1>
            {/* Signed-in email, plus "Admin" for admins. */}
            <p className="board__lede">
              {t('Signed in as', 'লগইন করেছেন')} <strong>{user.email}</strong>{user.role === 'admin' && t(' · Admin', ' · অ্যাডমিন')}
            </p>
          </header>

          {/* Shortcut tiles as a navigation landmark. */}
          <nav aria-label={t('Account sections', 'অ্যাকাউন্টের বিভাগ')}>
            {/* Tile grid. */}
            <ul className="acct-tiles">
              {/* One tile per entry. */}
              {tiles.map(tile => (
                <li key={tile.to}>
                  {/* reloadDocument for "#security": a plain anchor jump instead of router navigation. */}
                  <Link className={tile.admin ? 'acct-tile acct-tile--admin' : 'acct-tile'} to={tile.to} reloadDocument={tile.to.startsWith('#')}>
                    <span className="acct-tile__title">{tile.title}</span>
                    <span className="acct-tile__text">{tile.text}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Order history (customers only). */}
          {customer && (
            <section id="orders" className="acct__section" aria-labelledby="orders-title">
              {/* Section title. */}
              <h2 id="orders-title" className="acct__title">{t('Order history', 'অর্ডারের ইতিহাস')}</h2>
              {/* Link to the full orders page with receipts and actions. */}
              <Link className="link-paint" to="/orders">{t('Manage orders and view receipts', 'অর্ডার পরিচালনা করুন ও রসিদ দেখুন')}</Link>
              {/* Segmented filter control. */}
              <div className="seg" role="group" aria-label={t('Filter orders', 'অর্ডার বাছাই')}>
                {/* One toggle button per tab, with its count. */}
                {tabs.map(option => (
                  <button key={option.key} type="button" className="seg__btn" aria-pressed={tab === option.key} onClick={() => setTab(option.key)}>
                    {option.label} <span className="num">({orders.filter(option.test).length})</span>
                  </button>
                ))}
              </div>
              {/* Empty state or the list. */}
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

          {/* Login & security (everyone). */}
          <section id="security" className="acct__section" aria-labelledby="security-title">
            {/* Section title. */}
            <h2 id="security-title" className="acct__title">{t('Login & security', 'লগইন ও নিরাপত্তা')}</h2>
            {/* Success and error messages. */}
            {statusMsg && <p className="form-alert form-alert--ok" role="status">{statusMsg}</p>}
            {errorMsg && <p className="form-alert form-alert--error" role="alert">{errorMsg}</p>}

            {/* The profile form. */}
            <form className="board__form acct__form" onSubmit={handleProfileSave}>
              {/* Email: read-only (changing the sign-in email is not supported here). */}
              <div className="field">
                <label className="field__label" htmlFor="dash-email">{t('Email', 'ইমেইল')}</label>
                <input id="dash-email" className="field__input" type="email" value={user?.email || ''} readOnly />
              </div>

              {/* Full name (controlled input). */}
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

              {/* Optional new password. */}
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

              {/* Buttons. */}
              <div className="acct__form-actions">
                {/* Save. */}
                <button className="btn btn--red" type="submit" disabled={saving}>
                  {saving ? t('Saving…', 'সংরক্ষণ হচ্ছে…') : t('Save changes', 'সংরক্ষণ করুন')}
                </button>
                {/* Sign out. */}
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

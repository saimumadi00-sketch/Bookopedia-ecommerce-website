// FILE: pages/ReceiptPage.jsx — the invoice page for one order (/receipt/BKP-YYYYMMDD-XXXXXXXX).
// Design patterns:
//   - Composition: reuses <Receipt> from showcase/Checkout.jsx and <OrderFlags> for the progress tracker.
//   - Authorisation filter in the view: customers only find their own orders; admins can open any order.
//     (The database snapshot already contains only what the viewer is allowed to see.)
// Connected to: App.jsx (route "receipt/:purchaseCode"), showcase/Checkout.jsx (navigates here after placing an order,
//   with state.justPlaced), the invoice email (send-invoice links here), showcase/store.jsx (db.orders).

// useParams = the code from the URL; useLocation = navigation state (justPlaced).
import { Link, useLocation, useParams } from 'react-router'
// Progress flags and the status → index helper.
import OrderFlags, { stageIndex } from '../components/OrderFlags.jsx'
// The printable receipt card.
import { Receipt } from '../showcase/Checkout.jsx'
// Store context.
import { useStore } from '../showcase/store.jsx'

// ReceiptPage component.
export default function ReceiptPage() {
  // e.g. "BKP-20261218-6D728D0D".
  const { purchaseCode } = useParams()
  // { justPlaced: true } right after checkout.
  const { state } = useLocation()
  // busy = a database call is in progress.
  const { db, user, busy, t, go } = useStore()
  // Not signed in (the route guard normally prevents this) → offer sign-in.
  if (!user) return <button className="btn" onClick={() => go('account')}>{t('Sign in to view your receipt', 'রসিদ দেখতে লগ ইন করুন')}</button>

  // Admins may view every receipt.
  const admin = user.role === 'admin'
  // Find the order by code, restricted to the user's own orders unless admin.
  const order = db.orders.find(o => o.code === purchaseCode && (admin || o.userId === user.id))
  // Just after checkout the snapshot may still be refreshing → show loading instead of "not found".
  if (!order && busy) return <p role="status">{t('Loading receipt…', 'রসিদ লোড হচ্ছে…')}</p>

  // Page markup.
  return <div className="show-stack">
    {/* Tab title shows the invoice code. */}
    <title>{order ? 'Invoice ' + order.code + ' — Bookopedia' : 'Bookopedia'}</title>
    {/* Heading: found or not found. */}
    <h1>{order ? t('Invoice', 'চালান') : t('Invoice not found', 'চালান পাওয়া যায়নি')}</h1>
    {/* Thank-you line, only on arrival from checkout. */}
    {state?.justPlaced && order?.status === 'confirmed' &&
      <p role="status">{t('Order confirmed. Thank you!', 'অর্ডার নিশ্চিত হয়েছে। ধন্যবাদ!')}</p>}
    {/* Progress tracker for this order. */}
    {order &&
      <div className="receipt__route">
        {/* current = index of this order's status (0–3 normal, 4+ outcomes). */}
        <OrderFlags current={stageIndex(order.status)} compact label={t('Order progress', 'অর্ডারের অগ্রগতি')} />
      </div>}
    {/* The receipt itself; standalone hides its own "View receipt" link (we are already on it). */}
    {order && <Receipt order={order} standalone />}
    {/* Navigation buttons. */}
    <div className="show-row sc-actions">
      {/* Admin → back to the admin page; customer → their orders. */}
      {admin ? <button className="btn" onClick={() => go('admin')}>{t('Manage store', 'দোকান পরিচালনা')}</button>
        : <Link className="btn" to="/orders">{t('My orders', 'আমার অর্ডার')}</Link>}
      {/* Keep shopping. */}
      <Link className="btn" to="/books">{t('Browse books', 'বই দেখুন')}</Link>
    </div>
  </div>
}

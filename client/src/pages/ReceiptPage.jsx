import { Link, useLocation, useParams } from 'react-router'
import OrderFlags, { stageIndex } from '../components/OrderFlags.jsx'
import { Receipt } from '../showcase/Checkout.jsx'
import { useStore } from '../showcase/store.jsx'

export default function ReceiptPage() {
  const { purchaseCode } = useParams()
  const { state } = useLocation()
  const { db, user, busy, t, go } = useStore()
  if (!user) return <button className="btn" onClick={() => go('account')}>{t('Sign in to view your receipt', 'রসিদ দেখতে লগ ইন করুন')}</button>

  const admin = user.role === 'admin'
  const order = db.orders.find(o => o.code === purchaseCode && (admin || o.userId === user.id))
  if (!order && busy) return <p role="status">{t('Loading receipt…', 'রসিদ লোড হচ্ছে…')}</p>

  return <div className="show-stack">
    <title>{order ? 'Invoice ' + order.code + ' — Bookopedia' : 'Bookopedia'}</title>
    <h1>{order ? t('Invoice', 'চালান') : t('Invoice not found', 'চালান পাওয়া যায়নি')}</h1>
    {state?.justPlaced && order?.status === 'confirmed' &&
      <p role="status">{t('Order confirmed. Thank you!', 'অর্ডার নিশ্চিত হয়েছে। ধন্যবাদ!')}</p>}
    {order &&
      <div className="receipt__route">
        <OrderFlags current={stageIndex(order.status)} compact label={t('Order progress', 'অর্ডারের অগ্রগতি')} />
      </div>}
    {order && <Receipt order={order} standalone />}
    <div className="show-row sc-actions">
      {admin ? <button className="btn" onClick={() => go('admin')}>{t('Manage store', 'দোকান পরিচালনা')}</button>
        : <Link className="btn" to="/orders">{t('My orders', 'আমার অর্ডার')}</Link>}
      <Link className="btn" to="/books">{t('Browse books', 'বই দেখুন')}</Link>
    </div>
  </div>
}

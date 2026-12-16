import { useState } from 'react'
import { formatBDT as money } from '../data/catalogue.js'
import { useStore } from './store.jsx'
import { deliveryDetails, placeOrder, quote, transition } from './commerce.js'
import './checkout.css'

const empty = { address: '', phone: '', region: 'inside' }
const payments = { cash: 'Cash on delivery', card: 'Card', bkash: 'bKash', nagad: 'Nagad' }

function Totals({ value }) {
  const { t } = useStore()
  return <div className="sc-totals num">
    <p>{t('Subtotal', 'উপমোট')} <span>{money(value.subtotal)}</span></p>
    <p>{t('Discount', 'ছাড়')} <span>−{money(value.discount)}</span></p>
    <p>{t('Delivery', 'ডেলিভারি')} <span>{money(value.delivery)}</span></p>
    <p>{t('Total', 'মোট')} <span>{money(value.total)}</span></p>
  </div>
}

function Cart() {
  const { db, user, update, go, notify, t } = useStore()
  const [index, setIndex] = useState(user.addresses.length ? 0 : -1)
  const [details, setDetails] = useState(user.addresses[0] || empty)
  const [payment, setPayment] = useState('cash')
  const [code, setCode] = useState('')
  const { address, phone, region } = details
  let totals, error
  try { totals = quote(db, user, code, region) }
  catch (e) { error = e.message }

  function quantity(bookId, qty) {
    update(d => {
      const cart = d.users.find(u => u.id === user.id).cart
      const i = cart.findIndex(item => item.bookId === bookId)
      if (i < 0) throw Error('Cart changed. Please try again.')
      if (!qty) cart.splice(i, 1)
      else cart[i].qty = qty
    })
  }

  function select(i) {
    setIndex(i)
    setDetails(user.addresses[i] || empty)
  }

  function save(remove) {
    const i = index < 0 ? user.addresses.length : index
    if (update(d => {
      const addresses = d.users.find(u => u.id === user.id).addresses
      if (remove) addresses.splice(i, 1)
      else addresses[i] = deliveryDetails(details)
    })) {
      if (remove) select(-1)
      else setIndex(i)
      notify(remove ? t('Address deleted', 'ঠিকানা মুছে ফেলা হয়েছে') : t('Address saved', 'ঠিকানা সংরক্ষিত'))
    }
  }

  function submit(e) {
    e.preventDefault()
    if (update(d => placeOrder(d, user.id, { ...details, payment, code }))) {
      go('orders')
      notify(t('Demo order confirmed', 'ডেমো অর্ডার নিশ্চিত হয়েছে'))
    }
  }

  return <div className="show-stack">
    <h1>{t('Your cart', 'আপনার কার্ট')}</h1>
    <div className="show-card show-stack">
      {!user.cart.length && <p>{t('Your cart is empty.', 'আপনার কার্ট খালি।')}</p>}
      {user.cart.map(({ bookId, qty }) => {
        const book = db.books.find(b => b.id === bookId)
        const available = book && !book.archived
        return <div className="show-row sc-line" key={bookId}>
          <div>
            {available ? <button className="link-paint" onClick={() => go('book', bookId)}>{book.title}</button>
              : <strong>{book?.title} · {t('Unavailable', 'অনুপলব্ধ')}</strong>}
            {available && <p className="show-muted">{money(book.price)} · {book.stock} {t('in stock', 'কপি আছে')}</p>}
          </div>
          <button className="btn btn--sm" aria-label={'Decrease ' + book?.title} disabled={qty <= 1} onClick={() => quantity(bookId, qty - 1)}>−</button>
          <strong>{qty}</strong>
          <button className="btn btn--sm" aria-label={'Increase ' + book?.title} disabled={!available || qty >= book.stock} onClick={() => quantity(bookId, qty + 1)}>+</button>
          {available && <strong>{money(book.price * qty)}</strong>}
          <button className="btn btn--sm" onClick={() => quantity(bookId, 0)}>{t('Remove', 'সরান')}</button>
        </div>
      })}
      <div><button className="btn" onClick={() => go('home')}>{t('Browse books', 'বই দেখুন')}</button></div>
    </div>
    <form className="show-grid sc-form" onSubmit={submit}>
      <section className="show-stack show-card">
        <h2>{t('Delivery address', 'ডেলিভারির ঠিকানা')}</h2>
        <p className="show-muted">{t('Use fictional details only.', 'শুধু কাল্পনিক তথ্য দিন।')}</p>
        <label>{t('Address book', 'ঠিকানা তালিকা')}
          <select value={index} onChange={e => select(Number(e.target.value))}>
            <option value="-1">{t('New address', 'নতুন ঠিকানা')}</option>
            {user.addresses.map((a, i) => <option key={i} value={i}>{a.address} · {a.phone}</option>)}
          </select>
        </label>
        <label>{t('Address', 'ঠিকানা')}<input required autoComplete="off" value={address} onChange={e => setDetails({ ...details, address: e.target.value })} /></label>
        <label>{t('Mobile', 'মোবাইল')}<input required type="tel" autoComplete="off" placeholder="01700000000" value={phone} onChange={e => setDetails({ ...details, phone: e.target.value })} /></label>
        <label>{t('Region & estimated delivery', 'এলাকা ও সম্ভাব্য সময়')}
          <select value={region} onChange={e => setDetails({ ...details, region: e.target.value })}>
            <option value="inside">{t('Inside Dhaka · 1–2 days', 'ঢাকার ভিতরে · ১–২ দিন')} · {money(db.settings.inside)}</option>
            <option value="outside">{t('Outside Dhaka · 3–5 days', 'ঢাকার বাইরে · ৩–৫ দিন')} · {money(db.settings.outside)}</option>
          </select>
        </label>
        <div className="show-row">
          <button type="button" className="btn" onClick={() => save(false)}>{index < 0 ? t('Save address', 'ঠিকানা রাখুন') : t('Update address', 'ঠিকানা বদলান')}</button>
          {index >= 0 && <button type="button" className="btn" onClick={() => save(true)}>{t('Delete', 'মুছুন')}</button>}
        </div>
      </section>
      {!!user.cart.length && <section className="show-card show-stack">
        <h2>{t('Checkout', 'চেকআউট')}</h2>
        <p>{t('Free delivery from', 'ফ্রি ডেলিভারি শুরু')} {money(db.settings.free)}</p>
        <label>{t('Coupon code', 'কুপন কোড')}<input type="search" value={code} onChange={e => setCode(e.target.value)} /></label>
        <details>
          <summary>{t('View coupons', 'কুপন দেখুন')}</summary>
          {db.coupons.filter(c => c.active).map(c => <p key={c.code}>
            <button className="link-paint" type="button" onClick={() => setCode(c.code)}>{c.code}</button>
            {' · '}{c.type === 'shipping' ? t('Free delivery', 'ফ্রি ডেলিভারি') : c.type === 'percent' ? c.value + '%' : money(c.value)}
            {c.genre && ' · ' + c.genre}
            {c.min > 0 && ' · Min ' + money(c.min)}
            {c.cap > 0 && ' · Max ' + money(c.cap)}
            {c.first && t(' · First order', ' · প্রথম অর্ডার')}
            {' · ' + (c.limit || '∞') + t(' uses per customer', ' বার প্রতি গ্রাহক')}
            {c.expires && ' · ' + c.expires}
          </p>)}
        </details>
        <label>{t('Demo payment', 'ডেমো পেমেন্ট')}
          <select value={payment} onChange={e => setPayment(e.target.value)}>
            {Object.entries(payments).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <p className="show-muted">{t('No real payment or delivery.', 'বাস্তবে টাকা কাটা বা ডেলিভারি হবে না।')}</p>
        <div aria-live="polite">{error || <Totals value={totals} />}</div>
        <button className="btn btn--red" disabled={!!error}>{payment === 'cash' ? t('Place demo order', 'ডেমো অর্ডার করুন') : t('Simulate payment & order', 'ডেমো পেমেন্ট ও অর্ডার করুন')}</button>
      </section>}
    </form>
  </div>
}

function Receipt({ order }) {
  const { user, update, go, t, lang } = useStore()
  const date = iso => new Date(iso).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-BD')
  function print(e) {
    const receipt = e.currentTarget.closest('article')
    receipt.classList.add('sc-print')
    window.addEventListener('afterprint', () => receipt.classList.remove('sc-print'), { once: true })
    window.print()
  }
  return <article className="show-card show-stack sc-receipt">
    <h2>Bookopedia · {t('Demo receipt', 'ডেমো রসিদ')} #{order.id.slice(0, 8)}</h2>
    <p>{date(order.date)} · <strong>{order.status}</strong> · {payments[order.payment]} · {order.paid ? t('Paid', 'পরিশোধিত')
      : order.status === 'refunded' || (order.status === 'cancelled' && order.payment !== 'cash') ? t('Refunded', 'টাকা ফেরত হয়েছে')
      : order.status === 'cancelled' ? t('No charge', 'কোনো চার্জ নেই') : t('Due on delivery', 'ডেলিভারিতে পরিশোধ')}</p>
    <p>{order.address} · {order.phone} · {order.region} Dhaka</p>
    <div>{order.items.map(i => <p className="sc-item" key={i.bookId}><span>
      <button className="link-paint" onClick={() => go('book', i.bookId)}>{i.title}</button>
      {' · '}{i.qty} × {money(i.price)}</span><strong>{money(i.qty * i.price)}</strong></p>)}</div>
    {order.coupon && <p>{t('Coupon', 'কুপন')} · {order.coupon}</p>}
    <Totals value={order} />
    <h3>{t('Order history', 'অর্ডারের ইতিহাস')}</h3>
    <ol>{order.history.map((h, i) => <li key={i}>{date(h.date)} · {h.actor} · <strong>{h.status}</strong></li>)}</ol>
    {order.reason && <p>{order.reason}</p>}
    <div className="show-row sc-actions">
      <button className="btn" onClick={print}>{t('Print receipt', 'রসিদ প্রিন্ট করুন')}</button>
      {['confirmed', 'processing'].includes(order.status) && <button className="btn" onClick={() => {
        if (window.confirm(t('Cancel this order?', 'অর্ডার বাতিল করবেন?'))) update(d => transition(d, order.id, 'cancelled', user.id))
      }}>{t('Cancel order', 'অর্ডার বাতিল করুন')}</button>}
      {order.status === 'delivered' && <form className="show-row" onSubmit={e => {
        e.preventDefault()
        const reason = new FormData(e.currentTarget).get('reason')
        update(d => transition(d, order.id, 'requested', user.id, reason))
      }}>
        <label>{t('Return reason', 'ফেরতের কারণ')}<input required name="reason" /></label>
        <button className="btn">{t('Request return', 'ফেরতের আবেদন')}</button>
      </form>}
    </div>
  </article>
}

export default function Checkout({ page }) {
  const { db, user, t, go } = useStore()
  if (user?.role !== 'customer') return <button className="btn" onClick={() => go('account')}>{t('Choose a customer', 'গ্রাহক নির্বাচন করুন')}</button>
  if (page === 'cart') return <Cart key={user.id} />
  const orders = db.orders.filter(o => o.userId === user.id)
  return <div className="show-stack">
    <h1>{t('My orders', 'আমার অর্ডার')}</h1>
    {!orders.length && <p>{t('No orders yet.', 'এখনও কোনো অর্ডার নেই।')}</p>}
    {orders.map(o => <Receipt key={o.id} order={o} />)}
  </div>
}

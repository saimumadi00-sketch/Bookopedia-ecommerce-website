// FILE: showcase/Checkout.jsx — the cart and checkout page (/cart, /checkout), the "My orders" page (/orders),
//   and the reusable <Receipt> card (also used by pages/ReceiptPage.jsx).
// Design patterns:
//   - Strategy (+ Simple Factory): the payment step calls getPaymentStrategy('online').pay(...) from lib/PaymentStrategy.js;
//     the checkout does not need to know how a payment works inside.
//   - Command via the store Facade: every change goes through run('store_...') in showcase/store.jsx.
//   - Client-side preview + server-side truth: quote() (commerce.js) shows the total; the database function store_checkout
//     recalculates it and refuses the order if the numbers differ.
//   - Composition: <Totals> is reused by the cart and the receipt; <Receipt> is reused by /orders and /receipt/:code.
// Connected to: App.jsx (routes cart, checkout, orders), pages/ReceiptPage.jsx (imports Receipt), showcase/store.jsx,
//   showcase/commerce.js, lib/PaymentStrategy.js, lib/CartService.js (invoice email), lib/orders.js (labels), data/catalogue.js.
// Database functions used: store_cart, store_reader (saved addresses), store_checkout, store_transition (cancel / return).

// Local state for the forms.
import { useState } from 'react'
// ৳ formatter, renamed `money` here.
import { formatBDT as money } from '../data/catalogue.js'
// Store context (data, run, translation).
import { useStore } from './store.jsx'
// Link for "View receipt"; useNavigate to open the receipt after ordering.
import { Link, useNavigate } from 'react-router'
// Singleton service; only sendInvoiceEmail is used.
import { cartService } from '../lib/CartService.js'
// Region names and status labels.
import { regions, statusLabel } from '../lib/orders.js'
// Payment Strategy factory (simulated online payment).
import { getPaymentStrategy } from '../lib/PaymentStrategy.js'
// Address/phone validation and the price preview.
import { deliveryDetails, quote } from './commerce.js'
// Styles for the cart, checkout and receipt.
import './checkout.css'

// Blank delivery form.
const empty = { address: '', phone: '', region: 'inside' }
// Payment methods: database key → label. Cash is real (pay on delivery); the others are simulated.
const payments = { cash: 'Cash on delivery', card: 'Card', bkash: 'bKash', nagad: 'Nagad' }
// Totals: four rows — subtotal, discount, delivery, total.
function Totals({ value }) {
  // Translator.
  const { t } = useStore()
  // num = tabular number styling.
  return <div className="sc-totals num">
    {/* Sum of books. */}
    <p>{t('Subtotal', 'উপমোট')} <span>{money(value.subtotal)}</span></p>
    {/* Coupon discount, shown as negative. */}
    <p>{t('Discount', 'ছাড়')} <span>−{money(value.discount)}</span></p>
    {/* Delivery fee. */}
    <p>{t('Delivery', 'ডেলিভারি')} <span>{money(value.delivery)}</span></p>
    {/* Amount to pay. */}
    <p>{t('Total', 'মোট')} <span>{money(value.total)}</span></p>
  </div>
}

// Cart: cart lines, delivery address form and checkout form.
function Cart() {
  // Store data and helpers.
  const { db, user, run, busy, go, notify, t } = useStore()
  // Used to open the receipt after ordering.
  const navigate = useNavigate()
  // Selected saved address (index), or -1 for "new address".
  const [index, setIndex] = useState(user.addresses.length ? 0 : -1)
  // Delivery form values, prefilled with the first saved address.
  const [details, setDetails] = useState(user.addresses[0] || empty)
  // Chosen payment method key.
  const [payment, setPayment] = useState('cash')
  // Coupon code input.
  const [code, setCode] = useState('')
  // Test account/card number for simulated payment.
  const [account, setAccount] = useState('')
  // True while the simulated gateway is "processing".
  const [paying, setPaying] = useState(false)
  // Current form values.
  const { address, phone, region } = details
  // Price preview, or an error message (e.g. invalid coupon).
  let totals, error
  // Recalculated on every render, so the totals follow every change.
  try { totals = quote(db, user, code, region) }
  // Shown instead of the totals; the order button is disabled.
  catch (e) { error = e.message }

  // quantity: set a cart line's quantity (0 removes it) through the store_cart database function.
  async function quantity(bookId, qty) {
    // The database checks the stock and the customer role.
    await run('store_cart', { p_book: bookId, p_qty: qty })
  }

  // select: choose a saved address (or -1 for new) and fill the form with it.
  function select(i) {
    // Remember the choice.
    setIndex(i)
    // Fill or clear the form.
    setDetails(user.addresses[i] || empty)
  }

  // save: save (remove=false) or delete (remove=true) the selected address in the customer's address book.
  async function save(remove) {
    // Copy of the saved list.
    const addresses = [...user.addresses]
    // New address → append; otherwise replace the selected one.
    const i = index < 0 ? addresses.length : index
    // Delete it…
    if (remove) addresses.splice(i, 1)
    // …or validate and store it.
    else {
      // Throws if the address or phone is invalid.
      try { addresses[i] = deliveryDetails(details) }
      // Show the problem and stop.
      catch (err) { return notify(err.message) }
    }
    // store_reader saves one of the reader's lists (addresses, wishlist, alerts, recent) in the database.
    const result = await run('store_reader', { p_field: 'addresses', p_value: addresses })
    // Saved.
    if (result.ok) {
      // After deleting, switch to "new address".
      if (remove) select(-1)
      // After saving, keep it selected.
      else setIndex(i)
      // Confirmation toast.
      notify(remove ? t('Address deleted', 'ঠিকানা মুছে ফেলা হয়েছে') : t('Address saved', 'ঠিকানা সংরক্ষিত'))
    }
  }

  // submit: place the order.
  async function submit(e) {
    // No page reload.
    e.preventDefault()
    // Ignore while busy, while paying, on errors, or with an empty cart.
    if (busy || paying || error || !user.cart.length) return
    // Validated delivery details.
    let shipping
    // Validate the address and phone.
    try { shipping = deliveryDetails(details) }
    // Show the problem and stop.
    catch (err) { return notify(err.message) }
    // Card / bKash / Nagad → run the simulated payment first (Strategy pattern).
    if (payment !== 'cash') {
      // Show "Processing payment…".
      setPaying(true)
      // A declined payment or a bad number throws and stops here — no order is created.
      try {
        // ~1.4 s fake gateway; any 6+ digit number is approved, one ending in 0000 is declined.
        await getPaymentStrategy('online').pay({ amount: totals.total, provider: payments[payment], accountNumber: account })
      // Payment failed.
      } catch (err) {
        // Show why and do not place the order.
        return notify(err.message)
      // Always leave the paying state.
      } finally {
        // Button back to normal.
        setPaying(false)
      }
    }
    // store_checkout: the database locks the stock, recalculates every price, checks the coupon, saves the order
    // (online = paid (simulated), cash = pending), empties the cart, and returns the receipt code.
    const { ok, data } = await run('store_checkout', {
      // Delivery details, payment method, coupon, and the total the customer saw (must match the database's own calculation).
      p_details: { ...shipping, payment, code: code.trim().toUpperCase(), total: totals.total },
    })
    // Failed (the toast already shows why).
    if (!ok) return
    // Open the receipt; replace so "Back" doesn't return to a now-empty checkout; justPlaced shows "Thank you".
    navigate('/receipt/' + encodeURIComponent(data.purchase_code), { replace: true, state: { justPlaced: true } })
    // Ask the send-invoice Edge Function to email the receipt.
    try { await cartService.sendInvoiceEmail(data.purchase_code) }
    // The order is placed either way; only the email failed.
    catch { notify(t('Order confirmed. Invoice email could not be sent.', 'অর্ডার নিশ্চিত হয়েছে। ইমেইল পাঠানো যায়নি।')) }
  }

  // Page markup.
  return <div className="show-stack">
    {/* Page title. */}
    <h1>{t('Your cart', 'আপনার কার্ট')}</h1>
    {/* Cart lines card. */}
    <div className="show-card show-stack">
      {/* Empty state. */}
      {!user.cart.length && <p>{t('Your cart is empty.', 'আপনার কার্ট খালি।')}</p>}
      {/* One row per cart line. */}
      {user.cart.map(({ bookId, qty }) => {
        // The book for this line.
        const book = db.books.find(b => b.id === bookId)
        // Archived or removed books cannot be bought.
        const available = book && !book.archived
        // The row.
        return <div className="show-row sc-line" key={bookId}>
          {/* Title and price/stock. */}
          <div>
            {/* Clickable title, or the title marked "Unavailable". */}
            {available ? <button className="link-paint" onClick={() => go('book', bookId)}>{book.title}</button>
              : <strong>{book?.title} · {t('Unavailable', 'অনুপলব্ধ')}</strong>}
            {/* Unit price and stock left. */}
            {available && <p className="show-muted">{money(book.price)} · {book.stock} {t('in stock', 'কপি আছে')}</p>}
          </div>
          {/* Decrease (disabled at 1; use Remove instead). */}
          <button className="btn btn--sm" aria-label={'Decrease ' + book?.title} disabled={busy || qty <= 1} onClick={() => quantity(bookId, qty - 1)}>−</button>
          {/* Current quantity. */}
          <strong>{qty}</strong>
          {/* Increase (disabled at the stock limit). */}
          <button className="btn btn--sm" aria-label={'Increase ' + book?.title} disabled={busy || !available || qty >= book.stock} onClick={() => quantity(bookId, qty + 1)}>+</button>
          {/* Line total. */}
          {available && <strong>{money(book.price * qty)}</strong>}
          {/* Remove the line (quantity 0). */}
          <button className="btn btn--sm" disabled={busy} onClick={() => quantity(bookId, 0)}>{t('Remove', 'সরান')}</button>
        </div>
      })}
      {/* Back to the catalogue. */}
      <div><button className="btn" onClick={() => go('home')}>{t('Browse books', 'বই দেখুন')}</button></div>
    </div>
    {/* The checkout form: address on the left, payment and totals on the right. */}
    <form className="show-grid sc-form" onSubmit={submit}>
      {/* Delivery address card. */}
      <section className="show-stack show-card">
        {/* Heading. */}
        <h2>{t('Delivery address', 'ডেলিভারির ঠিকানা')}</h2>
        {/* Saved address picker. */}
        <label>{t('Address book', 'ঠিকানা তালিকা')}
          <select value={index} onChange={e => select(Number(e.target.value))}>
            <option value="-1">{t('New address', 'নতুন ঠিকানা')}</option>
            {user.addresses.map((a, i) => <option key={i} value={i}>{a.address} · {a.phone}</option>)}
          </select>
        </label>
        {/* Address input. */}
        <label>{t('Address', 'ঠিকানা')}<input required autoComplete="off" value={address} onChange={e => setDetails({ ...details, address: e.target.value })} /></label>
        {/* Mobile number input. */}
        <label>{t('Mobile', 'মোবাইল')}<input required type="tel" autoComplete="off" placeholder="01700000000" value={phone} onChange={e => setDetails({ ...details, phone: e.target.value })} /></label>
        {/* Region choice; the fees come from the admin's delivery settings. */}
        <label>{t('Region & estimated delivery', 'এলাকা ও সম্ভাব্য সময়')}
          <select value={region} onChange={e => setDetails({ ...details, region: e.target.value })}>
            <option value="inside">{t('Inside Dhaka · 1–2 days', 'ঢাকার ভিতরে · ১–২ দিন')} · {money(db.settings.inside)}</option>
            <option value="outside">{t('Outside Dhaka · 3–5 days', 'ঢাকার বাইরে · ৩–৫ দিন')} · {money(db.settings.outside)}</option>
          </select>
        </label>
        {/* Save / delete the address in the address book (type="button" so they don't submit the order). */}
        <div className="show-row">
          <button type="button" className="btn" disabled={busy} onClick={() => save(false)}>{index < 0 ? t('Save address', 'ঠিকানা রাখুন') : t('Update address', 'ঠিকানা বদলান')}</button>
          {index >= 0 && <button type="button" className="btn" disabled={busy} onClick={() => save(true)}>{t('Delete', 'মুছুন')}</button>}
        </div>
      </section>
      {/* Checkout card (only when the cart has items). */}
      {!!user.cart.length && <section className="show-card show-stack">
        {/* Heading. */}
        <h2>{t('Checkout', 'চেকআউট')}</h2>
        {/* Free-delivery threshold. */}
        <p>{t('Free delivery from', 'ফ্রি ডেলিভারি শুরু')} {money(db.settings.free)}</p>
        {/* Coupon input. */}
        <label>{t('Coupon code', 'কুপন কোড')}<input type="search" value={code} onChange={e => setCode(e.target.value)} /></label>
        {/* Expandable list of active coupons; clicking a code fills it in. */}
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
        {/* Payment method choice. */}
        <label>{t('Payment method', 'পেমেন্ট পদ্ধতি')}
          <select value={payment} onChange={e => setPayment(e.target.value)}>
            {Object.entries(payments).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        {/* Cash: an explanation line. Online: the test-number field plus the simulation explanation. */}
        {payment === 'cash'
          ? <p className="show-muted">{t('Pay the courier when your books arrive.', 'বই পৌঁছালে কুরিয়ারকে টাকা দিন।')}</p>
          : <>
            <label>{payments[payment] + t(' number (test)', ' নম্বর (টেস্ট)')}
              <input required inputMode="numeric" autoComplete="off" placeholder="01700000000" value={account} onChange={e => setAccount(e.target.value)} />
            </label>
            <p className="show-muted">{t('Simulated payment: no money moves. Any number with 6 or more digits is approved; one ending in 0000 is declined.',
              'সিমুলেটেড পেমেন্ট: আসল টাকা কাটা হয় না। ৬ বা তার বেশি অঙ্কের যেকোনো নম্বর গৃহীত হয়; ০০০০ দিয়ে শেষ হলে প্রত্যাখ্যাত।')}</p>
          </>}
        {/* Live price preview or the error; aria-live announces changes to screen readers. */}
        <div aria-live="polite">{error || <Totals value={totals} />}</div>
        {/* Submit button; its label shows the payment state. */}
        <button className="btn btn--red" disabled={busy || paying || !!error}>
          {paying ? t('Processing payment…', 'পেমেন্ট প্রক্রিয়া চলছে…')
            : payment === 'cash' ? t('Place order', 'অর্ডার করুন') : t('Pay and place order', 'পরিশোধ করে অর্ডার করুন')}
        </button>
      </section>}
    </form>
  </div>
}

// Receipt: one order as a printable card, with the customer's actions (cancel, return) when allowed.
export function Receipt({ order, standalone = false }) {
  // Store data and helpers.
  const { db, user, run, busy, go, t, lang } = useStore()
  // Is the viewer the customer who placed this order?
  const owner = user.role === 'customer' && user.id === order.userId
  // Buyer details: the viewer if owner; otherwise (admin) look the buyer up.
  const buyer = owner ? user : db.users.find(u => u.id === order.userId)
  // Refunded orders get their own payment wording.
  const refunded = order.status === 'refunded'
  // Payment status text: refunded / cancelled / unpaid (cash) / paid (cash) / paid (simulated online).
  const paymentStatus = refunded ? t('Refunded (simulated)', 'রিফান্ড (সিমুলেটেড)')
    : order.status === 'cancelled' ? t('No charge', 'কোনো চার্জ নেই')
    : !order.paid ? t('Due on delivery', 'ডেলিভারিতে পরিশোধ')
    : order.payment === 'cash' ? t('Paid', 'পরিশোধিত') : t('Paid (simulated)', 'পরিশোধিত (সিমুলেটেড)')
  // transition: ask the database to change the status (it checks who may do what — see store_transition).
  async function transition(status, reason = '') {
    // Command through the store Facade.
    await run('store_transition', { p_order: order.id, p_status: status, p_reason: reason })
  }
  // Date and time in the current language.
  const date = iso => new Date(iso).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-BD')
  // print: print only this receipt (CSS hides everything except .sc-print while printing).
  function print(e) {
    // This receipt's <article>.
    const receipt = e.currentTarget.closest('article')
    // Mark it for print CSS.
    receipt.classList.add('sc-print')
    // Remove the mark after the print dialog closes.
    window.addEventListener('afterprint', () => receipt.classList.remove('sc-print'), { once: true })
    // Open the browser's print dialog.
    window.print()
  }
  // Receipt markup.
  return <article className="show-card show-stack sc-receipt">
    {/* Heading with the receipt code. */}
    <h2>Bookopedia · {t('Receipt', 'রসিদ')} #{order.code}</h2>
    {/* Buyer name and email. */}
    {buyer && <p>{buyer.name} · {buyer.email}</p>}
    {/* Date, status, payment method and payment status. */}
    <p>{date(order.date)} · <strong>{statusLabel(order.status)}</strong> · {payments[order.payment]} · {paymentStatus}</p>
    {/* Delivery address, phone and region. */}
    <p>{[order.address, order.phone, regions(t)[order.region]].filter(Boolean).join(' · ')}</p>
    {/* Line items. */}
    <div>{order.items.map((i, index) => {
      // The book if still for sale (for the link).
      const book = db.books.find(b => b.id === i.bookId && !b.archived)
      // Offer "Write a review" to the owner after delivery if they haven't reviewed it yet.
      const review = owner && ['delivered', 'rejected'].includes(order.status)
        && book && !book.reviews.some(r => r.userId === user.id)
      // One line: title (as a link when possible), quantity × unit price, line total.
      return <p className="sc-item" key={index}><span>
        {book ? <button className="link-paint" onClick={() => go('book', i.bookId)}>
          {i.title}{review && t(' · Write a review', ' · রিভিউ দিন')}
        </button> : i.title}
        {' · '}{i.qty} × {money(i.price)}</span><strong>{money(i.qty * i.price)}</strong></p>
    })}</div>
    {/* Applied coupon. */}
    {order.coupon && <p>{t('Coupon', 'কুপন')} · {order.coupon}</p>}
    {/* Totals stored on the order (not recalculated). */}
    <Totals value={order} />
    {/* Status history (who changed what, when). */}
    {!!order.history.length && <>
      <h3>{t('Order history', 'অর্ডারের ইতিহাস')}</h3>
      <ol>{order.history.map((h, i) => <li key={i}>{date(h.date)} · {h.actor} · <strong>{statusLabel(h.status)}</strong></li>)}</ol>
    </>}
    {/* Return reason or admin note. */}
    {order.reason && <p>{order.reason}</p>}
    {/* Action buttons. */}
    <div className="show-row sc-actions">
      {/* Link to the full receipt page (hidden when already on it). */}
      {!standalone && <Link className="btn" to={'/receipt/' + encodeURIComponent(order.code)}>{t('View receipt', 'রসিদ দেখুন')}</Link>}
      {/* Print. */}
      <button className="btn" onClick={print}>{t('Print receipt', 'রসিদ প্রিন্ট করুন')}</button>
      {/* Cancel: owner only, before shipping, after a confirmation dialog. */}
      {owner && ['confirmed', 'processing'].includes(order.status) && <button disabled={busy} className="btn" onClick={() => {
        if (window.confirm(t('Cancel this order?', 'অর্ডার বাতিল করবেন?'))) transition('cancelled')
      }}>{t('Cancel order', 'অর্ডার বাতিল করুন')}</button>}
      {/* Return request: owner only, after delivery, with a required reason. */}
      {owner && order.status === 'delivered' && <form className="show-row" onSubmit={e => {
        e.preventDefault()
        transition('requested', new FormData(e.currentTarget).get('reason').trim())
      }}>
        {/* pattern=".*\S.*" requires at least one non-space character. */}
        <label>{t('Return reason', 'ফেরতের কারণ')}<input required pattern=".*\S.*" name="reason" /></label>
        <button disabled={busy} className="btn">{t('Request return', 'ফেরতের আবেদন')}</button>
      </form>}
    </div>
  </article>
}

// Checkout (default export): page="cart" shows the cart; page="orders" shows the customer's orders as receipts.
export default function Checkout({ page }) {
  // Store data.
  const { db, user, t, go } = useStore()
  // Only customers can shop (the route guard also checks this).
  if (user?.role !== 'customer') return <button className="btn" onClick={() => go('account')}>{t('Sign in as a customer', 'ক্রেতা হিসেবে লগ ইন করুন')}</button>
  // key resets the cart form if the user changes.
  if (page === 'cart') return <Cart key={user.id} />
  // The customer's own orders.
  const orders = db.orders.filter(o => o.userId === user.id)
  // Orders page markup.
  return <div className="show-stack">
    {/* Title. */}
    <h1>{t('My orders', 'আমার অর্ডার')}</h1>
    {/* Empty state. */}
    {!orders.length && <p>{t('No orders yet.', 'এখনও কোনো অর্ডার নেই।')}</p>}
    {/* One receipt per order. */}
    {orders.map(o => <Receipt key={o.id} order={o} />)}
  </div>
}

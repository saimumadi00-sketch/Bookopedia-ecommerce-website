// FILE: showcase/Admin.jsx — the admin dashboard (/admin) with six panels: Orders & returns, Inventory, Customers,
//   Coupons, Delivery settings and Audit history.
// Design patterns:
//   - Tabbed container: Admin keeps the panels in a list [label, Component] and shows the selected one.
//   - Command via the store Facade: every admin action calls a database function through run('store_...').
//     The database re-checks that the caller is an active admin (the user interface is not trusted).
//   - State machine (view side): `actions` lists the buttons allowed for each order status, matching store_transition.
//   - Uncontrolled forms: values are read on submit with FormData (values()), keeping the components simple.
// Connected to: App.jsx (route "admin", admin only), showcase/store.jsx, showcase/adminInventory.js (CSV columns, parser),
//   showcase/browse.js (search), lib/orders.js (labels), data/catalogue.js (money), admin.css.
// Database functions: store_transition, store_save_books, store_archive_book, store_suspend_customer,
//   store_save_coupon, store_save_delivery (all in supabase/migrations/20261217030000_admin.sql and later).

// Local state.
import { useState } from 'react'
// ৳ formatter.
import { formatBDT } from '../data/catalogue.js'
// Store context.
import { useStore } from './store.jsx'
// CSV headings and parser.
import { columns, parseBooks } from './adminInventory.js'
// Typo-tolerant search.
import { matches } from './browse.js'
// Region names and status labels.
import { regions, statusLabel } from '../lib/orders.js'
// Admin styles.
import './admin.css'

// date: ISO date → local date and time text.
const date = iso => new Date(iso).toLocaleString()
// values: read every named field of a form into an object.
const values = form => Object.fromEntries(new FormData(form))

// NumberField: a labelled required number input (uncontrolled, starts at `value`).
function NumberField({ name, label, value = 0, min = 0, step = 1, max = 2147483647 }) {
  // max defaults to the largest PostgreSQL integer.
  return <label>{label || name}<input required name={name} type="number" step={step} min={min} max={max} defaultValue={value} /></label>
}

// OrderInfo: collapsible details of one order (used in Orders and in Customers' purchase history).
function OrderInfo({ order }) {
  // Translator (for region names).
  const { t } = useStore()
  // <details> = expandable section.
  return <details>
    {/* Summary line: code, "Admin" badge for old admin test orders, date, status, total. */}
    <summary>{order.code} {order.admin && <span className="pill pill--admin">Admin</span>} · {date(order.date)} · {statusLabel(order.status)} · {formatBDT(order.total)}</summary>
    {/* Line items. */}
    {order.items.map(item => <p key={item.bookId}>{item.qty} × {item.title} · {formatBDT(item.price)} each</p>)}
    {/* Delivery address, region and phone. */}
    <p>{order.address} · {regions(t)[order.region] || order.region} · {order.phone}</p>
    {/* Payment method, paid state, delivery fee, discount and coupon. */}
    <p>{order.payment} · {order.paid ? 'Paid' : 'Unpaid'} · Delivery {formatBDT(order.delivery)} · Discount {formatBDT(order.discount)} {order.coupon}</p>
    {/* Status history. */}
    {order.history.map((entry, i) => <p className="show-muted" key={i}>{date(entry.date)} · {entry.actor} · {statusLabel(entry.status)}</p>)}
  </details>
}

// Orders panel: search and filter orders, and move them through their lifecycle.
function Orders() {
  // Store helpers.
  const { db, run, t } = useStore()
  // Status filter ('' = all).
  const [filter, setFilter] = useState('')
  // Search text (receipt code or customer name).
  const [query, setQuery] = useState('')
  // Admin buttons per current status: [next status, button label].
  const actions = {
    // Pending → start processing.
    confirmed: [['processing', t('Process', 'প্রক্রিয়া শুরু')]],
    // Processing → shipped.
    processing: [['shipped', t('Mark shipped', 'পাঠানো হয়েছে')]],
    // Shipped → delivered (the database also marks it paid).
    shipped: [['delivered', t('Mark delivered', 'ডেলিভারি সম্পন্ন')]],
    // Return requested → approve or reject.
    requested: [['approved', t('Approve return', 'ফেরত অনুমোদন')], ['rejected', t('Reject', 'প্রত্যাখ্যান')]],
    // Return approved → refund (restocks the books; the database marks the payment refunded).
    approved: [['refunded', t('Issue refund', 'টাকা ফেরত দিন')]],
  }
  // user id → name, for display and search.
  const names = new Map(db.users.map(u => [u.id, u.name]))
  // Apply the status filter and the text search.
  const orders = db.orders.filter(o => (!filter || o.status === filter) &&
    // Match the code or customer name, case-insensitive.
    (o.code + ' ' + names.get(o.userId)).toLowerCase().includes(query.trim().toLowerCase()))
  // Markup.
  return <>
    {/* Search box. */}
    <label>{t('Find a receipt or customer','রসিদ বা ক্রেতা খুঁজুন')}
      <input type="search" value={query} onChange={e => setQuery(e.target.value)} />
    </label>
    {/* Status filter (database value → readable label). */}
    <label>{t('Order status', 'অর্ডারের অবস্থা')}
      <select value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="">{t('All orders', 'সব অর্ডার')}</option>
        {[...Object.keys(actions), 'delivered', 'cancelled', 'rejected', 'refunded'].map(s => <option key={s} value={s}>{statusLabel(s)}</option>)}
      </select>
    </label>
    {/* Empty state. */}
    {!orders.length && <p>{t('No orders found', 'কোনো অর্ডার নেই')}</p>}
    {/* One card per order. */}
    {orders.map(o => <article className="show-card show-stack" key={o.id}>
      {/* Customer, status, total. */}
      <strong>{names.get(o.userId)} · {statusLabel(o.status)} · {formatBDT(o.total)}</strong>
      {/* Expandable details. */}
      <OrderInfo order={o} />
      {/* Return reason / notes. */}
      {o.reason && <p>{o.reason}</p>}
      {/* Action buttons for this status; key resets the form when the status changes. */}
      {actions[o.status] && <form className="show-row" key={o.status} onSubmit={async e => {
        // No page reload.
        e.preventDefault()
        // Which button was clicked (its value is the target status).
        const status = e.nativeEvent.submitter.value
        // Optional decision note (shown for return requests).
        const note = values(e.currentTarget).note?.trim()
        // Append the note to the existing reason.
        const reason = note ? [o.reason, note].filter(Boolean).join(' · ') : ''
        // The database validates the move, restocks on refund, logs it in the audit, and notifies the customer.
        await run('store_transition', { p_order: o.id, p_status: status, p_reason: reason || '' })
      }}>
        {/* Decision note input for return requests. */}
        {o.status === 'requested' && <label>{t('Decision note', 'সিদ্ধান্তের কারণ')}<input name="note" /></label>}
        {/* One submit button per allowed next status. */}
        {actions[o.status].map(([status, label]) => <button key={status} value={status} className="btn btn--red">{label}</button>)}
      </form>}
    </article>)}
  </>
}

// BookForm: add a new book or edit/restock an existing one (book = null for new).
function BookForm({ book, close }) {
  // Store helpers.
  const { run, notify, t } = useStore()
  // Cover image as a data URL (resized in the browser).
  const [cover, setCover] = useState(book?.cover || '')
  // True while an image is being processed.
  const [busy, setBusy] = useState(false)
  // upload: validate, shrink to at most 360×540, and convert the chosen cover image to WebP.
  async function upload(file) {
    // Nothing chosen.
    if (!file) return
    // Only JPEG/PNG/WebP up to 5 MB.
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5000000)
      // Reject with a message.
      return notify('Choose a JPEG, PNG or WebP up to 5 MB')
    // Disable inputs while processing.
    setBusy(true)
    // Decode and redraw the image.
    try {
      // Decode the image file.
      const image = await createImageBitmap(file)
      // Off-screen drawing surface.
      const canvas = document.createElement('canvas')
      // Scale down to fit 360×540, never up.
      const scale = Math.min(1, 360 / image.width, 540 / image.height)
      // New width (at least 1 px).
      canvas.width = Math.max(1, Math.round(image.width * scale))
      // New height.
      canvas.height = Math.max(1, Math.round(image.height * scale))
      // Draw the scaled image.
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
      // Free memory.
      image.close()
      // Compressed WebP at 80% quality, stored with the book.
      setCover(canvas.toDataURL('image/webp', 0.8))
    // Corrupt or unsupported image.
    } catch {
      // Tell the admin.
      notify('Unable to read this image')
    // Always re-enable.
    } finally {
      // Done.
      setBusy(false)
    }
  }
  // The form.
  return <form className="show-card show-stack" onSubmit={async e => {
    // No page reload.
    e.preventDefault()
    // reason = stock change reason; the rest are book fields.
    const { reason, ...fields } = values(e.currentTarget)
    // store_save_books validates the fields, checks ISBN uniqueness, records the stock change with its reason, sends alerts.
    const result = await run('store_save_books', {
      // One book with its cover; p_id = the book being edited (null = new).
      p_books: [{ ...fields, cover }], p_id: book?.id ?? null,
      // Old stock and archived state (the database refuses the save if someone else changed them meanwhile); reason text.
      p_stock: book?.stock ?? null, p_archived: book?.archived ?? null, p_reason: reason || '',
    })
    // Saved → back to the inventory list.
    if (result.ok) close()
  }}>
    {/* Heading. */}
    <h3>{book ? t('Edit / restock', 'সম্পাদনা / মজুত') : t('Add book', 'বই যোগ করুন')}</h3>
    {/* Fields grid. */}
    <div className="admin-fields">
      {/* Text fields: title, author, isbn, genre. */}
      {['title', 'author', 'isbn', 'genre'].map(key => <label key={key}>{key}
        <input name={key} required defaultValue={book?.[key]} />
      </label>)}
      {/* Publication year. */}
      <NumberField name="year" value={book?.year ?? new Date().getFullYear()} min={1} max={9999} />
      {/* Price with paisa (0.01 steps). */}
      <NumberField name="price" label="Price (৳)" value={book?.price ?? ''} min={0.01} step={0.01} max={99999999.99} />
      {/* New stock count. */}
      <NumberField name="stock" label="Stock after adjustment" value={book?.stock} />
      {/* Low-stock warning level. */}
      <NumberField name="threshold" label="Low stock threshold" value={book?.threshold ?? 5} />
      {/* Reason (only when editing; required by the database if the stock changes). */}
      {book && <label>{t('Stock change reason', 'মজুত পরিবর্তনের কারণ')}<input name="reason" /></label>}
      {/* Long text fields. */}
      {['description', 'sample'].map(key => <label key={key}>{key}<textarea name={key} defaultValue={book?.[key]} /></label>)}
      {/* Cover upload. */}
      <label>{t('Cover image', 'প্রচ্ছদ')}<input type="file" disabled={busy} accept="image/png,image/jpeg,image/webp" onChange={e => upload(e.target.files[0])} /></label>
    </div>
    {/* Buttons. */}
    <div className="show-row">
      {/* Cover preview and remove button. */}
      {cover && <><img width="64" src={cover} alt="Cover preview" /><button type="button" className="btn" onClick={() => setCover('')}>{t('Remove cover', 'প্রচ্ছদ সরান')}</button></>}
      {/* Save. */}
      <button className="btn btn--red" disabled={busy}>{t('Save book', 'বই সংরক্ষণ')}</button>
      {/* Cancel without saving. */}
      <button className="btn" type="button" onClick={close}>{t('Cancel', 'বাতিল')}</button>
    </div>
  </form>
}

// Inventory panel: list, search, filter, add, edit, archive and CSV import.
function Inventory() {
  // Store helpers.
  const { db, run, notify, t } = useStore()
  // null = list view; {} = adding; a book = editing it.
  const [editing, setEditing] = useState(null)
  // Search text.
  const [query, setQuery] = useState('')
  // 'all' | 'low' | 'archived'.
  const [filter, setFilter] = useState('all')
  // upload: bulk import from a CSV file.
  async function upload(file) {
    // Nothing chosen.
    if (!file) return
    // Size limit.
    if (file.size > 1000000) return notify('Choose a CSV up to 1 MB')
    // Read, parse and send.
    try {
      // Read the file as text.
      const csv = await file.text()
      // Parse and validate (throws on bad rows).
      const books = parseBooks(csv)
      // How many.
      const count = books.length
      // The database inserts all rows in one transaction (all or nothing).
      if ((await run('store_save_books', { p_books: books })).ok) notify(t(`Imported ${count} books`, `${count}টি বই যোগ হয়েছে`))
    // Show parse errors.
    } catch (error) { notify(error.message) }
  }
  // Books matching the search and the stock filter (low = at or below threshold and not archived).
  const books = db.books.filter(b => matches(b, query) && (filter === 'all' ||
    // Archived filter, or low-stock filter.
    (filter === 'archived' ? b.archived : !b.archived && b.stock <= b.threshold)))
  // Editing or adding → show the form instead of the list.
  if (editing) return <BookForm book={editing.id ? editing : null} close={() => setEditing(null)} />
  // List view.
  return <>
    {/* Toolbar. */}
    <div className="show-row">
      {/* Add a new book. */}
      <button className="btn btn--red" onClick={() => setEditing({})}>{t('Add book', 'বই যোগ করুন')}</button>
      {/* Search. */}
      <label>{t('Search inventory', 'বই খুঁজুন')}<input type="search" value={query} onChange={e => setQuery(e.target.value)} /></label>
      {/* Stock filter. */}
      <label>{t('Stock', 'মজুত')}<select value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="all">{t('All books', 'সব বই')}</option>
        <option value="low">{t('Low stock', 'মজুত কম')}</option>
        <option value="archived">{t('Archived', 'আর্কাইভ')}</option>
      </select></label>
    </div>
    {/* CSV import section. */}
    <details className="show-card">
      <summary>{t('Bulk import CSV', 'CSV থেকে বই যোগ করুন')}</summary>
      <p>New books only. Use these headings, optionally adding description and sample. A duplicate ISBN or invalid row cancels the entire import.</p>
      {/* The expected heading line. */}
      <code>{columns.join(',')}</code>
      {/* File picker; the value is reset so the same file can be picked again. */}
      <label>{t('Import CSV file', 'CSV ফাইল নির্বাচন করুন')}<input type="file" accept=".csv,text/csv" onChange={e => {
        upload(e.target.files[0])
        e.target.value = ''
      }} /></label>
    </details>
    {/* Inventory table (scrolls horizontally on small screens). */}
    <div className="show-table">
      <table><thead><tr><th>{t('Book', 'বই')}</th><th>{t('Price', 'দাম')}</th><th>{t('Stock', 'মজুত')}</th><th>{t('Actions', 'কাজ')}</th></tr></thead>
        <tbody>{books.map(b => <tr key={b.id}>
          {/* Title, author and ISBN. */}
          <td><strong>{b.title}</strong><p className="show-muted">{b.author} · {b.isbn}</p></td>
          {/* Price. */}
          <td>{formatBDT(b.price)}</td>
          {/* Stock with an Archived or Low marker. */}
          <td>{b.stock} {b.archived ? t('Archived', 'আর্কাইভ') : b.stock <= b.threshold && <strong>{t('Low', 'কম')}</strong>}</td>
          {/* Edit and archive/restore buttons. */}
          <td><div className="show-row">
            <button className="btn btn--sm" onClick={() => setEditing(b)}>{t('Edit / restock', 'সম্পাদনা / মজুত')}</button>
            {/* Archiving hides a book from customers without deleting it (old orders keep their history). */}
            <button className="btn btn--sm" onClick={() => run('store_archive_book', {
              p_id: b.id, p_archived: !b.archived,
            })}>
              {b.archived ? t('Restore', 'ফিরিয়ে আনুন') : t('Archive', 'আর্কাইভ')}
            </button>
          </div></td>
        </tr>)}</tbody>
      </table>
    </div>
    {/* Empty state. */}
    {!books.length && <p>{t('No matching books', 'কোনো বই পাওয়া যায়নি')}</p>}
  </>
}

// Customers panel: search customers, see their purchases, suspend or reactivate accounts.
function Customers() {
  // Store helpers.
  const { db, run, t } = useStore()
  // Search text.
  const [query, setQuery] = useState('')
  // Customers whose name, email or id contains the search text.
  const customers = db.users.filter(u => u.role === 'customer' &&
    // Case-insensitive match.
    [u.name, u.email, u.id].some(field => (field || '').toLowerCase().includes(query.trim().toLowerCase())))
  // Markup.
  return <>
    {/* Search box. */}
    <label>{t('Search by name, email or ID', 'নাম, ইমেইল বা আইডি খুঁজুন')}
      <input type="search" value={query} onChange={e => setQuery(e.target.value)} />
    </label>
    {/* Empty state. */}
    {!customers.length && <p>{t('No matching customers', 'কোনো ক্রেতা পাওয়া যায়নি')}</p>}
    {/* One card per customer. */}
    {customers.map(customer => {
      // Their orders.
      const orders = db.orders.filter(o => o.userId === customer.id)
      // Paid orders.
      const paid = orders.filter(o => o.paid)
      // Card.
      return <article key={customer.id} className="show-card show-stack">
        {/* Name, email and the suspend toggle. */}
        <div className="show-row">
          <strong>{customer.name} · {customer.email}</strong>
          {/* Suspended customers cannot shop (the database checks this on every action). */}
          <button className="btn btn--sm" onClick={() => run('store_suspend_customer', {
            p_id: customer.id, p_suspended: !customer.suspended,
          })}>{customer.suspended ? t('Reactivate', 'সক্রিয় করুন') : t('Suspend', 'স্থগিত করুন')}</button>
        </div>
        {/* Order count, paid count, total paid. */}
        <p>{orders.length} {t('orders', 'অর্ডার')} · {paid.length} {t('paid', 'পরিশোধিত')} · {formatBDT(paid.reduce((sum, o) => sum + o.total, 0))}</p>
        {/* Expandable purchase history. */}
        {orders.length > 0 && <details><summary>{t('Purchase history', 'কেনাকাটার ইতিহাস')}</summary>
          {orders.map(o => <OrderInfo key={o.id} order={o} />)}
        </details>}
      </article>
    })}
  </>
}

// Coupons panel: create and edit discount codes.
function Coupons() {
  // Store helpers.
  const { db, run, t } = useStore()
  // Coupon being edited (null = new).
  const [editing, setEditing] = useState(null)
  // 'percent' | 'fixed' | 'shipping' (controls which fields show).
  const [type, setType] = useState('percent')
  // save: create or update a coupon.
  async function save(e) {
    // No page reload.
    e.preventDefault()
    // Form values.
    const fields = values(e.currentTarget)
    // Codes are stored upper-case.
    const code = fields.code.trim().toUpperCase()
    // Kept for reset() after the await.
    const form = e.currentTarget
    // The coupon config sent to the database (numbers converted; checkboxes → true/false).
    const coupon = { code, type, value: Number(fields.value || 0), min: Number(fields.min),
        // Per-customer limit, maximum savings, genre restriction.
        limit: Number(fields.limit), cap: Number(fields.cap || 0), genre: fields.genre,
        // Expiry date, first-order-only, active.
        expires: fields.expires, first: !!fields.first, active: !!fields.active }
    // store_save_coupon validates and saves (p_edit = update an existing code instead of creating).
    if ((await run('store_save_coupon', { p_config: coupon, p_edit: !!editing })).ok) {
      // Clear the form.
      form.reset()
      // Back to "new coupon".
      setEditing(null)
      // Default type.
      setType('percent')
    }
  }
  // Markup.
  return <>
    {/* key: switching coupons re-creates the form with fresh default values. */}
    <form key={editing?.code} className="show-stack show-card" onSubmit={save}>
      {/* Heading. */}
      <h3>{editing ? t('Edit coupon', 'কুপন সম্পাদনা') : t('New coupon', 'নতুন কুপন')}</h3>
      {/* Fields. */}
      <div className="admin-fields">
        {/* Code (cannot be renamed when editing). */}
        <label>{t('Code', 'কোড')}<input required name="code" readOnly={!!editing} defaultValue={editing?.code} /></label>
        {/* Discount type. */}
        <label>{t('Discount', 'ছাড়')}<select value={type} onChange={e => setType(e.target.value)}>
          <option value="percent">Percent</option><option value="fixed">Fixed (৳)</option><option value="shipping">Free shipping</option>
        </select></label>
        {/* Amount and cap (not for free shipping). */}
        {type !== 'shipping' && <>
          <NumberField name="value" min={1} max={type === 'percent' ? 100 : undefined} value={editing?.value || 10} />
          <NumberField name="cap" label="Maximum savings (৳, 0 = unlimited)" value={editing?.cap} />
        </>}
        {/* Minimum spend. */}
        <NumberField name="min" label="Minimum spend (৳)" value={editing?.min} />
        {/* Uses per customer. */}
        <NumberField name="limit" label={t('Uses per customer (0 = unlimited)', 'প্রতি ক্রেতার ব্যবহারসীমা (০ = অসীম)')} value={editing?.limit} />
        {/* Expiry date. */}
        <label>{t('Expires', 'মেয়াদ')}<input type="date" name="expires" defaultValue={editing?.expires} /></label>
        {/* Genre restriction. */}
        <label>{t('Genre', 'ধরন')}<select name="genre" defaultValue={editing?.genre}>
          <option value="">All genres</option>
          {[...new Set(db.books.map(b => b.genre))].map(g => <option key={g}>{g}</option>)}
        </select></label>
      </div>
      {/* Flags and buttons. */}
      <div className="show-row">
        <label><input type="checkbox" name="first" defaultChecked={editing?.first} /> {t('First order only', 'শুধু প্রথম অর্ডার')}</label>
        <label><input type="checkbox" name="active" defaultChecked={editing?.active ?? true} /> {t('Active', 'সক্রিয়')}</label>
        <button className="btn btn--red">{t('Save coupon', 'কুপন সংরক্ষণ')}</button>
        {editing && <button type="button" className="btn" onClick={() => { setEditing(null); setType('percent') }}>{t('Cancel', 'বাতিল')}</button>}
      </div>
    </form>
    {/* Existing coupons with an Edit button. */}
    {db.coupons.map(c => <article className="show-card show-row" key={c.code}>
      <strong>{c.code}</strong>
      <span>{c.active ? t('Active', 'সক্রিয়') : t('Inactive', 'নিষ্ক্রিয়')} · {c.type === 'shipping' ? 'Free shipping' : c.type === 'percent' ? c.value + '%' : formatBDT(c.value)}
        {' · '}{c.limit || '∞'} {t('uses per customer', 'বার প্রতি ক্রেতা')} {c.expires && ' · ' + c.expires}</span>
      <button className="btn btn--sm" onClick={() => { setEditing(c); setType(c.type) }}>{t('Edit', 'সম্পাদনা')}</button>
    </article>)}
  </>
}

// Delivery panel: delivery fees and the free-delivery threshold.
function Delivery() {
  // Store helpers.
  const { db, run, notify, t } = useStore()
  // The form.
  return <form className="show-stack show-card" onSubmit={async e => {
    // No page reload.
    e.preventDefault()
    // Read the three numbers.
    const { inside, outside, free } = values(e.currentTarget)
    // store_save_delivery updates the single store_settings row; + converts text to numbers.
    if ((await run('store_save_delivery', {
      p_inside: +inside, p_outside: +outside, p_free: +free,
    })).ok) notify(t('Delivery settings saved', 'ডেলিভারি সেটিংস সংরক্ষিত'))
  }}>
    {/* Fields. */}
    <div className="admin-fields">
      {/* Fee inside Dhaka. */}
      <NumberField name="inside" label={t('Inside Dhaka (৳)', 'ঢাকার ভিতরে (৳)')} value={db.settings.inside} />
      {/* Fee outside Dhaka. */}
      <NumberField name="outside" label={t('Outside Dhaka (৳)', 'ঢাকার বাইরে (৳)')} value={db.settings.outside} />
      {/* Free delivery from this subtotal. */}
      <NumberField name="free" label={t('Free delivery from (৳)', 'ফ্রি ডেলিভারির ন্যূনতম মূল্য (৳)')} value={db.settings.free} />
    </div>
    {/* Save. */}
    <div><button className="btn btn--red">{t('Save settings', 'সংরক্ষণ করুন')}</button></div>
  </form>
}

// Audit panel: searchable log of every admin and order action (written by store_log in the database).
function Audit() {
  // Store helpers.
  const { db, t } = useStore()
  // Search text.
  const [query, setQuery] = useState('')
  // Entries matching the actor or action text.
  const entries = db.audit.filter(a => (a.actor + ' ' + a.action).toLowerCase().includes(query.trim().toLowerCase()))
  // Markup.
  return <>
    {/* Search. */}
    <label>{t('Search actions or names', 'কাজ বা নাম খুঁজুন')}<input type="search" value={query} onChange={e => setQuery(e.target.value)} /></label>
    {/* Empty state. */}
    {!entries.length && <p>{t('No matching activity', 'কোনো কার্যক্রম নেই')}</p>}
    {/* Entries: date, who, what. */}
    {entries.map((a, i) => <p className="show-card" key={i}><span className="show-muted">{date(a.date)} · {a.actor}</span><br />{a.action}</p>)}
  </>
}

// Admin (default export): the tab bar and the selected panel.
export default function Admin() {
  // Store helpers.
  const { user, t, busy } = useStore()
  // Selected panel index.
  const [index, setIndex] = useState(0)
  // Only active admins see anything (the route guard and the database also check).
  if (user?.role !== 'admin' || user.suspended) return null
  // [label, component] per panel.
  const panels = [
    [t('Orders & returns', 'অর্ডার ও ফেরত'), Orders],
    [t('Inventory', 'মজুত'), Inventory],
    [t('Customers', 'ক্রেতা'), Customers],
    [t('Coupons', 'কুপন'), Coupons],
    [t('Delivery', 'ডেলিভারি'), Delivery],
    [t('Audit history', 'কার্যক্রমের ইতিহাস'), Audit],
  ]
  // The selected panel.
  const [heading, Panel] = panels[index]
  // Markup.
  return <section className="show-admin show-stack">
    {/* Page title. */}
    <h1>{t('Manage store', 'দোকান পরিচালনা')}</h1>
    {/* Tab buttons (aria-pressed marks the selected one). */}
    <div className="show-row">{panels.map(([label], i) =>
      <button key={i} aria-pressed={index === i} className={index === i ? 'btn btn--sm btn--red' : 'btn btn--sm'} onClick={() => setIndex(i)}>{label}</button>
    )}</div>
    {/* Panel heading. */}
    <h2>{heading}</h2>
    {/* fieldset disabled={busy} disables every control in the panel while a change is saving. */}
    <fieldset className="show-stack" disabled={busy}><Panel /></fieldset>
  </section>
}

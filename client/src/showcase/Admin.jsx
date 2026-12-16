import { useState } from 'react'
import { formatBDT } from '../data/catalogue.js'
import { useStore } from './store.jsx'
import { transition } from './commerce.js'
import { columns, importBooks, log, saveBook } from './adminInventory.js'
import { matches } from './browse.js'
import './admin.css'

const date = iso => new Date(iso).toLocaleString()
const values = form => Object.fromEntries(new FormData(form))

function NumberField({ name, label, value = 0, min = 0, max = Number.MAX_SAFE_INTEGER }) {
  return <label>{label || name}<input required name={name} type="number" min={min} max={max} defaultValue={value} /></label>
}

function OrderInfo({ order }) {
  return <details>
    <summary>{order.id} · {date(order.date)} · {order.status} · {formatBDT(order.total)}</summary>
    {order.items.map(item => <p key={item.bookId}>{item.qty} × {item.title} · {formatBDT(item.price)} each</p>)}
    <p>{order.address} · {order.region} · {order.phone}</p>
    <p>{order.payment} · {order.paid ? 'Paid' : 'Unpaid'} · Delivery {formatBDT(order.delivery)} · Discount {formatBDT(order.discount)} {order.coupon}</p>
    {order.history.map((entry, i) => <p className="show-muted" key={i}>{date(entry.date)} · {entry.actor} · {entry.status}</p>)}
  </details>
}

function Orders() {
  const { db, user, update, t } = useStore()
  const [filter, setFilter] = useState('')
  const [query, setQuery] = useState('')
  const actions = {
    confirmed: [['processing', t('Process', 'প্রক্রিয়া শুরু')]],
    processing: [['shipped', t('Mark shipped', 'পাঠানো হয়েছে')]],
    shipped: [['delivered', t('Mark delivered', 'ডেলিভারি সম্পন্ন')]],
    requested: [['approved', t('Approve return', 'ফেরত অনুমোদন')], ['rejected', t('Reject', 'প্রত্যাখ্যান')]],
    approved: [['refunded', t('Issue refund', 'টাকা ফেরত দিন')]],
  }
  const names = new Map(db.users.map(u => [u.id, u.name]))
  const orders = db.orders.filter(o => (!filter || o.status === filter) &&
    (o.id + ' ' + names.get(o.userId)).toLowerCase().includes(query.trim().toLowerCase()))
  return <>
    <label>{t('Find a receipt or customer','রসিদ বা ক্রেতা খুঁজুন')}
      <input type="search" value={query} onChange={e => setQuery(e.target.value)} />
    </label>
    <label>{t('Order status', 'অর্ডারের অবস্থা')}
      <select value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="">{t('All orders', 'সব অর্ডার')}</option>
        {[...Object.keys(actions), 'delivered', 'cancelled', 'rejected', 'refunded'].map(s => <option key={s}>{s}</option>)}
      </select>
    </label>
    {!orders.length && <p>{t('No orders found', 'কোনো অর্ডার নেই')}</p>}
    {orders.map(o => <article className="show-card show-stack" key={o.id}>
      <strong>{names.get(o.userId)} · {o.status} · {formatBDT(o.total)}</strong>
      <OrderInfo order={o} />
      {o.reason && <p>{o.reason}</p>}
      {actions[o.status] && <form className="show-row" key={o.status} onSubmit={e => {
        e.preventDefault()
        const status = e.nativeEvent.submitter.value
        const note = values(e.currentTarget).note?.trim()
        const reason = note ? [o.reason, note].filter(Boolean).join(' · ') : ''
        update(d => transition(d, o.id, status, user.id, reason))
      }}>
        {o.status === 'requested' && <label>{t('Decision note', 'সিদ্ধান্তের কারণ')}<input name="note" /></label>}
        {actions[o.status].map(([status, label]) => <button key={status} value={status} className="btn btn--red">{label}</button>)}
      </form>}
    </article>)}
  </>
}

function BookForm({ book, close }) {
  const { update, user, notify, t } = useStore()
  const [cover, setCover] = useState(book?.cover || '')
  const [busy, setBusy] = useState(false)
  async function upload(file) {
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5000000)
      return notify('Choose a JPEG, PNG or WebP up to 5 MB')
    setBusy(true)
    try {
      const image = await createImageBitmap(file)
      const canvas = document.createElement('canvas')
      const scale = Math.min(1, 360 / image.width, 540 / image.height)
      canvas.width = Math.max(1, Math.round(image.width * scale))
      canvas.height = Math.max(1, Math.round(image.height * scale))
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
      image.close()
      setCover(canvas.toDataURL('image/webp', 0.8))
    } catch {
      notify('Unable to read this image')
    } finally {
      setBusy(false)
    }
  }
  return <form className="show-card show-stack" onSubmit={e => {
    e.preventDefault()
    const { reason, ...fields } = values(e.currentTarget)
    if (update(d => {
      const current = book && d.books.find(b => b.id === book.id)
      if (book && (current?.stock !== book.stock || current.archived !== book.archived)) {
        throw Error('Stock or availability changed. Cancel and reopen this book to review it.')
      }
      saveBook(d, user.name, { ...fields, cover, archived: book?.archived ?? false }, book?.id, reason)
    })) close()
  }}>
    <h3>{book ? t('Edit / restock', 'সম্পাদনা / মজুত') : t('Add book', 'বই যোগ করুন')}</h3>
    <div className="admin-fields">
      {['title', 'author', 'isbn', 'genre'].map(key => <label key={key}>{key}
        <input name={key} required defaultValue={book?.[key]} />
      </label>)}
      <NumberField name="year" value={book?.year ?? new Date().getFullYear()} min={1} max={9999} />
      <NumberField name="price" label="Price (৳)" value={book?.price ?? ''} min={1} />
      <NumberField name="stock" label="Stock after adjustment" value={book?.stock} />
      <NumberField name="threshold" label="Low stock threshold" value={book?.threshold ?? 5} />
      {book && <label>{t('Stock change reason', 'মজুত পরিবর্তনের কারণ')}<input name="reason" /></label>}
      {['description', 'sample'].map(key => <label key={key}>{key}<textarea name={key} defaultValue={book?.[key]} /></label>)}
      <label>{t('Cover image', 'প্রচ্ছদ')}<input type="file" disabled={busy} accept="image/png,image/jpeg,image/webp" onChange={e => upload(e.target.files[0])} /></label>
    </div>
    <div className="show-row">
      {cover && <><img width="64" src={cover} alt="Cover preview" /><button type="button" className="btn" onClick={() => setCover('')}>{t('Remove cover', 'প্রচ্ছদ সরান')}</button></>}
      <button className="btn btn--red" disabled={busy}>{t('Save book', 'বই সংরক্ষণ')}</button>
      <button className="btn" type="button" onClick={close}>{t('Cancel', 'বাতিল')}</button>
    </div>
  </form>
}

function Inventory() {
  const { db, user, update, notify, t } = useStore()
  const [editing, setEditing] = useState(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  async function upload(file) {
    if (!file) return
    if (file.size > 1000000) return notify('Choose a CSV up to 1 MB')
    try {
      const csv = await file.text()
      let count
      if (update(d => { count = importBooks(d, user.name, csv) })) notify(t(`Imported ${count} books`, `${count}টি বই যোগ হয়েছে`))
    } catch (error) { notify(error.message) }
  }
  const books = db.books.filter(b => matches(b, query) && (filter === 'all' ||
    (filter === 'archived' ? b.archived : !b.archived && b.stock <= b.threshold)))
  if (editing) return <BookForm book={editing.id ? editing : null} close={() => setEditing(null)} />
  return <>
    <div className="show-row">
      <button className="btn btn--red" onClick={() => setEditing({})}>{t('Add book', 'বই যোগ করুন')}</button>
      <label>{t('Search inventory', 'বই খুঁজুন')}<input type="search" value={query} onChange={e => setQuery(e.target.value)} /></label>
      <label>{t('Stock', 'মজুত')}<select value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="all">{t('All books', 'সব বই')}</option>
        <option value="low">{t('Low stock', 'মজুত কম')}</option>
        <option value="archived">{t('Archived', 'আর্কাইভ')}</option>
      </select></label>
    </div>
    <details className="show-card">
      <summary>{t('Bulk import CSV', 'CSV থেকে বই যোগ করুন')}</summary>
      <p>New books only. Use these headings, optionally adding description and sample. A duplicate ISBN or invalid row cancels the entire import.</p>
      <code>{columns.join(',')}</code>
      <label>{t('Import CSV file', 'CSV ফাইল নির্বাচন করুন')}<input type="file" accept=".csv,text/csv" onChange={e => {
        upload(e.target.files[0])
        e.target.value = ''
      }} /></label>
    </details>
    <div className="show-table">
      <table><thead><tr><th>{t('Book', 'বই')}</th><th>{t('Price', 'দাম')}</th><th>{t('Stock', 'মজুত')}</th><th>{t('Actions', 'কাজ')}</th></tr></thead>
        <tbody>{books.map(b => <tr key={b.id}>
          <td><strong>{b.title}</strong><p className="show-muted">{b.author} · {b.isbn}</p></td>
          <td>{formatBDT(b.price)}</td>
          <td>{b.stock} {b.archived ? t('Archived', 'আর্কাইভ') : b.stock <= b.threshold && <strong>{t('Low', 'কম')}</strong>}</td>
          <td><div className="show-row">
            <button className="btn btn--sm" onClick={() => setEditing(b)}>{t('Edit / restock', 'সম্পাদনা / মজুত')}</button>
            <button className="btn btn--sm" onClick={() => update(d => {
              const current = d.books.find(item => item.id === b.id)
              saveBook(d, user.name, { ...current, archived: !b.archived }, b.id)
            })}>
              {b.archived ? t('Restore', 'ফিরিয়ে আনুন') : t('Archive', 'আর্কাইভ')}
            </button>
          </div></td>
        </tr>)}</tbody>
      </table>
    </div>
    {!books.length && <p>{t('No matching books', 'কোনো বই পাওয়া যায়নি')}</p>}
  </>
}

function Customers() {
  const { db, user, update, t } = useStore()
  const [query, setQuery] = useState('')
  const customers = db.users.filter(u => u.role === 'customer' &&
    [u.name, u.email, u.id].some(field => field.toLowerCase().includes(query.trim().toLowerCase())))
  return <>
    <label>{t('Search by name, email or ID', 'নাম, ইমেইল বা আইডি খুঁজুন')}
      <input type="search" value={query} onChange={e => setQuery(e.target.value)} />
    </label>
    {!customers.length && <p>{t('No matching customers', 'কোনো ক্রেতা পাওয়া যায়নি')}</p>}
    {customers.map(customer => {
      const orders = db.orders.filter(o => o.userId === customer.id)
      const paid = orders.filter(o => o.paid)
      return <article key={customer.id} className="show-card show-stack">
        <div className="show-row">
          <strong>{customer.name} · {customer.email}</strong>
          <button className="btn btn--sm" onClick={() => update(d => {
            const target = d.users.find(u => u.id === customer.id && u.role === 'customer')
            if (!target) throw Error('Customer unavailable')
            target.suspended = !target.suspended
            log(d, user.name, `${target.suspended ? 'Suspended' : 'Reactivated'} ${target.email}`)
          })}>{customer.suspended ? t('Reactivate', 'সক্রিয় করুন') : t('Suspend', 'স্থগিত করুন')}</button>
        </div>
        <p>{orders.length} {t('orders', 'অর্ডার')} · {paid.length} {t('paid', 'পরিশোধিত')} · {formatBDT(paid.reduce((sum, o) => sum + o.total, 0))}</p>
        {orders.length > 0 && <details><summary>{t('Purchase history', 'কেনাকাটার ইতিহাস')}</summary>
          {orders.map(o => <OrderInfo key={o.id} order={o} />)}
        </details>}
      </article>
    })}
  </>
}

function Coupons() {
  const { db, user, update, t } = useStore()
  const [editing, setEditing] = useState(null)
  const [type, setType] = useState('percent')
  function save(e) {
    e.preventDefault()
    const fields = values(e.currentTarget)
    const code = fields.code.trim().toUpperCase()
    if (update(d => {
      if (!code) throw Error('Enter a coupon code')
      const current = d.coupons.find(c => c.code.toUpperCase() === code)
      if (!editing && current) throw Error('Coupon code already exists')
      if (editing && !current) throw Error('Coupon no longer exists')
      const coupon = { code, type, value: Number(fields.value || 0), min: Number(fields.min),
        limit: Number(fields.limit), cap: Number(fields.cap || 0), genre: fields.genre,
        expires: fields.expires, first: !!fields.first, active: !!fields.active }
      if (current) Object.assign(current, coupon)
      else d.coupons.unshift(coupon)
      log(d, user.name, `${current ? 'Updated' : 'Created'} ${code} · ${coupon.active ? 'active' : 'inactive'} · per customer: ${coupon.limit || 'unlimited'}`)
    })) {
      e.currentTarget.reset()
      setEditing(null)
      setType('percent')
    }
  }
  return <>
    <form key={editing?.code} className="show-stack show-card" onSubmit={save}>
      <h3>{editing ? t('Edit coupon', 'কুপন সম্পাদনা') : t('New coupon', 'নতুন কুপন')}</h3>
      <div className="admin-fields">
        <label>{t('Code', 'কোড')}<input required name="code" readOnly={!!editing} defaultValue={editing?.code} /></label>
        <label>{t('Discount', 'ছাড়')}<select value={type} onChange={e => setType(e.target.value)}>
          <option value="percent">Percent</option><option value="fixed">Fixed (৳)</option><option value="shipping">Free shipping</option>
        </select></label>
        {type !== 'shipping' && <>
          <NumberField name="value" min={1} max={type === 'percent' ? 100 : undefined} value={editing?.value || 10} />
          <NumberField name="cap" label="Maximum savings (৳, 0 = unlimited)" value={editing?.cap} />
        </>}
        <NumberField name="min" label="Minimum spend (৳)" value={editing?.min} />
        <NumberField name="limit" label={t('Uses per customer (0 = unlimited)', 'প্রতি ক্রেতার ব্যবহারসীমা (০ = অসীম)')} value={editing?.limit} />
        <label>{t('Expires', 'মেয়াদ')}<input type="date" name="expires" defaultValue={editing?.expires} /></label>
        <label>{t('Genre', 'ধরন')}<select name="genre" defaultValue={editing?.genre}>
          <option value="">All genres</option>
          {[...new Set(db.books.map(b => b.genre))].map(g => <option key={g}>{g}</option>)}
        </select></label>
      </div>
      <div className="show-row">
        <label><input type="checkbox" name="first" defaultChecked={editing?.first} /> {t('First order only', 'শুধু প্রথম অর্ডার')}</label>
        <label><input type="checkbox" name="active" defaultChecked={editing?.active ?? true} /> {t('Active', 'সক্রিয়')}</label>
        <button className="btn btn--red">{t('Save coupon', 'কুপন সংরক্ষণ')}</button>
        {editing && <button type="button" className="btn" onClick={() => { setEditing(null); setType('percent') }}>{t('Cancel', 'বাতিল')}</button>}
      </div>
    </form>
    {db.coupons.map(c => <article className="show-card show-row" key={c.code}>
      <strong>{c.code}</strong>
      <span>{c.active ? t('Active', 'সক্রিয়') : t('Inactive', 'নিষ্ক্রিয়')} · {c.type === 'shipping' ? 'Free shipping' : c.type === 'percent' ? c.value + '%' : formatBDT(c.value)}
        {' · '}{c.limit || '∞'} {t('uses per customer', 'বার প্রতি ক্রেতা')} {c.expires && ' · ' + c.expires}</span>
      <button className="btn btn--sm" onClick={() => { setEditing(c); setType(c.type) }}>{t('Edit', 'সম্পাদনা')}</button>
    </article>)}
  </>
}

function Delivery() {
  const { db, user, update, notify, t } = useStore()
  return <form className="show-stack show-card" onSubmit={e => {
    e.preventDefault()
    const { inside, outside, free } = values(e.currentTarget)
    if (update(d => {
      Object.assign(d.settings, { inside: +inside, outside: +outside, free: +free })
      log(d, user.name, `Delivery inside ৳${inside}, outside ৳${outside}, free from ৳${free}`)
    })) notify(t('Delivery settings saved', 'ডেলিভারি সেটিংস সংরক্ষিত'))
  }}>
    <div className="admin-fields">
      <NumberField name="inside" label={t('Inside Dhaka (৳)', 'ঢাকার ভিতরে (৳)')} value={db.settings.inside} />
      <NumberField name="outside" label={t('Outside Dhaka (৳)', 'ঢাকার বাইরে (৳)')} value={db.settings.outside} />
      <NumberField name="free" label={t('Free delivery from (৳)', 'ফ্রি ডেলিভারির ন্যূনতম মূল্য (৳)')} value={db.settings.free} />
    </div>
    <div><button className="btn btn--red">{t('Save settings', 'সংরক্ষণ করুন')}</button></div>
  </form>
}

function Audit() {
  const { db, t } = useStore()
  const [query, setQuery] = useState('')
  const entries = db.audit.filter(a => (a.actor + ' ' + a.action).toLowerCase().includes(query.trim().toLowerCase()))
  return <>
    <label>{t('Search actions or names', 'কাজ বা নাম খুঁজুন')}<input type="search" value={query} onChange={e => setQuery(e.target.value)} /></label>
    {!entries.length && <p>{t('No matching activity', 'কোনো কার্যক্রম নেই')}</p>}
    {entries.map((a, i) => <p className="show-card" key={i}><span className="show-muted">{date(a.date)} · {a.actor}</span><br />{a.action}</p>)}
  </>
}

export default function Admin() {
  const { user, t } = useStore()
  const [index, setIndex] = useState(0)
  if (user?.role !== 'admin' || user.suspended) return null
  const panels = [
    [t('Orders & returns', 'অর্ডার ও ফেরত'), Orders],
    [t('Inventory', 'মজুত'), Inventory],
    [t('Customers', 'ক্রেতা'), Customers],
    [t('Coupons', 'কুপন'), Coupons],
    [t('Delivery', 'ডেলিভারি'), Delivery],
    [t('Audit history', 'কার্যক্রমের ইতিহাস'), Audit],
  ]
  const [heading, Panel] = panels[index]
  return <section className="show-admin show-stack">
    <h1>{t('Manage store', 'দোকান পরিচালনা')}</h1>
    <div className="show-row">{panels.map(([label], i) =>
      <button key={i} aria-pressed={index === i} className={index === i ? 'btn btn--sm btn--red' : 'btn btn--sm'} onClick={() => setIndex(i)}>{label}</button>
    )}</div>
    <h2>{heading}</h2>
    <Panel />
  </section>
}

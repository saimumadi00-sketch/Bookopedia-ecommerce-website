import { useEffect, useState } from 'react'
import { useStore } from './store.jsx'
import { addToCart, matches, purchased, shelves } from './browse.js'
import './browse.css'

const average = b => b.reviews.reduce((sum, r) => sum + r.rating, 0) / (b.reviews.length || 1)
const colours = ['#184d43', '#813250', '#293e80', '#923423', '#315668']

function Cover({ book }) {
  const [failed, setFailed] = useState('')
  if (book.cover && failed !== book.cover)
    return <img className="browse-cover" src={book.cover} alt="" loading="lazy" onError={() => setFailed(book.cover)} />
  const seed = [...book.title].reduce((sum, ch) => sum + ch.charCodeAt(0), 0)
  return <span aria-hidden="true" className="browse-cover" style={{backgroundColor: colours[seed % colours.length]}}>
    <small>{book.genre}</small><strong>{book.title}</strong>
    <i data-art={seed % 5} style={{'--angle': seed % 90 + 'deg'}} />
    <small>{book.author}</small>
  </span>
}

function Actions({ book }) {
  const { user, update, notify, go, t } = useStore()
  function change(list) {
    if (user?.role !== 'customer') return go('account')
    if (update(d => {
      const reader = d.users.find(u => u.id === user.id)
      const live = d.books.find(b => b.id === book.id && !b.archived)
      if (reader?.role !== 'customer' || reader.suspended || !live) throw Error(t('Unavailable', 'অনুপলব্ধ'))
      if (list === 'cart') {
        addToCart(reader, live, t)
      } else if (reader[list].includes(book.id)) {
        reader[list] = reader[list].filter(id => id !== book.id)
      } else reader[list].push(book.id)
    })) notify(list === 'cart' ? t('Added to cart', 'কার্টে যোগ হয়েছে') : t('List updated', 'তালিকা আপডেট হয়েছে'))
  }
  if (user?.role === 'admin') return <button onClick={() => go('account')}>{t('Switch to customer','ক্রেতা হিসেবে প্রবেশ করুন')}</button>
  const saved = !!user?.wishlist.includes(book.id)
  const alert = !!user?.alerts.includes(book.id)
  return <div className="show-row">
    {book.stock > 0
      ? <button className="btn btn--red" onClick={() => change('cart')}>{t('Add to cart','কার্টে নিন')}</button>
      : <button className="btn" aria-pressed={alert} onClick={() => change('alerts')}>
          {alert ? t('Stop alerts','বার্তা বন্ধ করুন') : t('Notify when back','মজুত হলে জানান')}
        </button>}
    <button aria-pressed={saved} onClick={() => change('wishlist')}>
      {saved ? t('♥ Saved','♥ সংরক্ষিত') : t('♡ Save','♡ রাখুন')}
    </button>
  </div>
}

function Reviews({ book }) {
  const { db, user, go, update, notify, t, lang } = useStore()
  function submit(event) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const text = data.get('text').trim(), rating = Number(data.get('rating'))
    if (update(d => {
      const live = d.books.find(b => b.id === book.id && !b.archived)
      if (!live || !d.users.some(u => u.id === user.id && !u.suspended) ||
          !purchased(d.orders, user.id, book.id) || live.reviews.some(r => r.userId === user.id))
        throw Error(t('Review unavailable', 'রিভিউ দেওয়া যাচ্ছে না'))
      if (!text || text.length > 1000 || !Number.isInteger(rating) || rating < 1 || rating > 5)
        throw Error(t('Enter a rating and review', 'রেটিং ও রিভিউ দিন'))
      live.reviews.push({userId: user.id, rating, text, date: new Date().toISOString()})
    })) notify(t('Review published', 'রিভিউ প্রকাশিত হয়েছে'))
  }
  return <section className="show-card show-stack">
    <h2>{t('Reader reviews', 'পাঠকের রিভিউ')} ({book.reviews.length})</h2>
    {book.reviews.map(r => <article key={r.userId}>
      <strong>{db.users.find(u => u.id === r.userId)?.name || t('Reader','পাঠক')} · ★ {r.rating}/5</strong>
      <div className="show-muted">{new Date(r.date).toLocaleDateString(lang)}
        {purchased(db.orders, r.userId, book.id) && t(' · Verified purchase',' · যাচাইকৃত ক্রয়')}</div>
      <p>{r.text}</p>
    </article>)}
    {!user ? <button onClick={() => go('account')}>{t('Sign in to review','রিভিউ দিতে লগ ইন করুন')}</button>
      : book.reviews.some(r => r.userId === user.id) ? null
      : purchased(db.orders, user.id, book.id) ? <form className="show-stack" onSubmit={submit}>
        <label>{t('Rating','রেটিং')} <select name="rating">{[5,4,3,2,1].map(n => <option key={n} value={n}>{n}/5</option>)}</select></label>
        <label>{t('Your review','আপনার রিভিউ')}<textarea name="text" maxLength={1000} required /></label>
        <button className="btn btn--red">{t('Publish review','প্রকাশ করুন')}</button>
      </form> : <p>{t('You can review after delivery.', 'ডেলিভারির পর রিভিউ দিতে পারবেন।')}</p>}
  </section>
}

const defaults = {query:'', genre:'', author:'', min:'', max:'', year:'', stars:'', stock:false, sort:''}

function Catalog({ books, favourites, wishlist, grid }) {
  const { t } = useStore()
  const [filters, setFilters] = useState(defaults)
  const [limit, setLimit] = useState(12)
  function set(next) {
    setFilters(next)
    setLimit(12)
  }
  const {query, genre, author, min, max, year, stars, stock, sort} = filters
  const fair = genre === 'Ekushey'
  const field = key => ({value: filters[key], onChange: e => set({...filters, [key]: e.target.value})})
  const results = books.filter(b => matches(b, query))
  const visible = results.filter(b => (!genre || genre === b.genre) && (!author || author === b.author)
    && (!min || b.price >= +min) && (!max || b.price <= +max) && (!year || b.year === +year)
    && average(b) >= +stars && (!stock || b.stock > 0))
  if (sort === 'low') visible.sort((a,b) => a.price - b.price)
  if (sort === 'high') visible.sort((a,b) => b.price - a.price)
  if (sort === 'new') visible.sort((a,b) => b.year - a.year)
  if (sort === 'rating') visible.sort((a,b) => average(b) - average(a))
  const options = key => [...new Set(books.map(b => b[key]).filter(Boolean))].sort().map(v => <option key={v}>{v}</option>)
  return <>
    <h1>{wishlist ? t('Wishlist','পছন্দের বই') : t('Browse books','বই খুঁজুন')}</h1>
    <section className="show-card show-stack">
      <div className="show-row">
        <input type="search" className="browse-query" list="browse-titles" aria-label={t('Search books','বই খুঁজুন')}
          placeholder={t('Title, author, genre or ISBN','বই, লেখক, ধরন বা ISBN')} {...field('query')} />
        <datalist id="browse-titles">{results.slice(0,10).map(b => <option key={b.id} value={b.title}>{b.author}</option>)}</datalist>
        <select aria-label={t('Genre','ধরন')} {...field('genre')}><option value="">{t('All genres','সব ধরন')}</option>{options('genre')}</select>
        <select aria-label={t('Sort','সাজান')} {...field('sort')}>
          <option value="">{t('Default order','স্বাভাবিক ক্রম')}</option>
          <option value="low">{t('Lowest price','কম দাম')}</option><option value="high">{t('Highest price','বেশি দাম')}</option>
          <option value="new">{t('Newest first','নতুন আগে')}</option><option value="rating">{t('Top rated','সেরা রেটিং')}</option>
        </select>
        <button onClick={() => set(defaults)}>{t('Reset','মুছুন')}</button>
      </div>
      <details><summary>{t('Advanced filters','আরও ফিল্টার')}</summary>
        <div className="show-row">
          <label>{t('Author','লেখক')} <select {...field('author')}><option value="">{t('All','সব')}</option>{options('author')}</select></label>
          <label>{t('Year','সাল')} <select {...field('year')}><option value="">{t('All','সব')}</option>{options('year')}</select></label>
          <label>{t('Min ৳','সর্বনিম্ন ৳')} <input type="number" min="0" {...field('min')} /></label>
          <label>{t('Max ৳','সর্বোচ্চ ৳')} <input type="number" min="0" {...field('max')} /></label>
          <label>★ <select aria-label={t('Minimum rating','ন্যূনতম রেটিং')} {...field('stars')}><option value="">{t('All','সব')}</option>
            {[4,3,2,1].map(n => <option key={n} value={n}>{n}+</option>)}</select></label>
          <label><input type="checkbox" checked={stock} onChange={() => set({...filters,stock:!stock})} /> {t('In stock','মজুত আছে')}</label>
        </div>
      </details>
      {!wishlist && <div className="show-row">
        <button className={'btn ' + (fair || new Date().getMonth() === 1 ? 'btn--red' : 'btn--marigold')}
          aria-pressed={fair} onClick={() => set({...filters, genre:fair ? '' : 'Ekushey'})}>
          {fair && '✓ '}{t('Ekushey Book Fair · Bangla picks','একুশে বইমেলা · বাংলা বই')}
        </button>
        {!!favourites.length && <strong>{t('Favourite genres','পছন্দের ধরন')}</strong>}
        {favourites.map(g => <button key={g} aria-pressed={genre === g} onClick={() => set({...filters,genre:genre === g ? '' : g})}>{g}</button>)}
      </div>}
    </section>
    <p role="status">{visible.length ? visible.length + t(' books','টি বই') : t('No books here yet.', 'কোনো বই পাওয়া যায়নি।')}</p>
    {grid(visible.slice(0,limit))}
    {visible.length > limit && <button className="btn browse-more" onClick={() => setLimit(limit + 12)}>
      {t('Show more books','আরও বই দেখুন')} ({visible.length - limit})
    </button>}
  </>
}

export default function Browse({page, id}) {
  const {db, user, guestRecent, setGuestRecent, update, go, t, lang} = useStore()
  const books = db.books.filter(b => !b.archived)
  const book = page === 'book' && books.find(b => b.id === id)
  const bookId = book?.id, userId = user?.id
  useEffect(() => {
    if (!bookId) return
    const visit = ids => [bookId, ...ids.filter(i => i !== bookId)].slice(0, 12)
    if (!userId) return setGuestRecent(visit)
    update(d => {
      const reader = d.users.find(u => u.id === userId)
      if (reader) reader.recent = visit(reader.recent)
    })
  }, [bookId, userId, update, setGuestRecent])

  const {recent, picks, together, trending, favourites} = shelves(books, db.orders, user || {recent:guestRecent}, book)
  const wishlist = page === 'wishlist'
  const back = <button onClick={() => go('home')}>{t('All books','সব বই')}</button>
  function info(b) {
    return <>
      <p>{b.author} · {b.genre} · {b.year}</p>
      <div className="show-row">
        <strong>৳{b.price.toLocaleString(lang)}</strong>
        {!!b.reviews.length && <span>★ {average(b).toFixed(1)} ({b.reviews.length})</span>}
        <span className="show-muted">{b.stock ? b.stock + t(' in stock','টি মজুত') : t('Sold out','মজুত শেষ')}</span>
      </div>
    </>
  }
  function grid(list) {
    return <div className="show-grid">{list.map(b => <article className="show-card show-stack" key={b.id}>
      <h3><button className="browse-open" onClick={() => go('book',b.id)}>
        <Cover book={b} />{b.title}
      </button></h3>
      {info(b)}
      <Actions book={b} />
    </article>)}</div>
  }
  function shelf(title, list) {
    return list.length ? <section className="show-stack"><h2>{title}</h2>{grid(list)}</section> : null
  }
  return <div className="browse show-stack">
    {page === 'book' ? <>
      <div>{back}</div>
      {!book ? <h1>{t('Book unavailable','বইটি পাওয়া যায়নি')}</h1> : <>
        <article className="show-card browse-detail" key={book.id}>
          <Cover book={book} />
          <div className="show-stack">
            <h1>{book.title}</h1>
            {info(book)}
            <small>ISBN {book.isbn}</small>
            <Actions book={book} />
            <p>{book.description}</p>
            {book.sample && <details><summary>{t('Read a sample','একটু পড়ুন')}</summary><p>{book.sample}</p></details>}
          </div>
        </article>
        <Reviews key={JSON.stringify([book.id,userId])} book={book} />
        {shelf(t('Frequently bought together','একসঙ্গে কেনা হয়'), together)}
      </>}
    </> : wishlist && !user ?
      <button className="btn btn--red" onClick={() => go('account')}>{t('Sign in for your wishlist','পছন্দের বই দেখতে লগ ইন করুন')}</button> :
      <Catalog key={page} books={wishlist ? books.filter(b => user.wishlist.includes(b.id)) : books}
        favourites={favourites} wishlist={wishlist} grid={grid} />}
    {!wishlist && <>
      {shelf(t('Recommended for you','আপনার জন্য'), picks)}
      {shelf(t('Recently viewed','সম্প্রতি দেখেছেন'), recent)}
      {!book && shelf(t('Trending · Last 30 days','জনপ্রিয় · গত ৩০ দিন'), trending)}
    </>}
  </div>
}

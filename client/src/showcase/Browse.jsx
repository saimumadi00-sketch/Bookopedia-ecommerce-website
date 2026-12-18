// FILE: showcase/Browse.jsx — the catalogue (/books), one book's detail page (/books/:isbn) and the wishlist (/wishlist),
//   with search, filters, sorting, reviews and recommendation shelves.
// Design patterns:
//   - Composite UI: small components (Cover, Actions, Reviews, Catalog) assembled by one page component (Browse).
//   - Command via the store Facade: cart, wishlist, alerts, recently-viewed and reviews all go through run('store_...').
//   - Filter pipeline: search (matches) → filters → sort → paginate ("Show more").
//   - Render props: Browse passes its grid() function to Catalog, so both use the same card layout.
// Connected to: App.jsx (routes books, books/:isbn via Book(), wishlist), showcase/store.jsx, showcase/browse.js
//   (matches, purchased, shelves), browse.css. Database functions: store_cart, store_reader, store_review.

// React hooks.
import { useEffect, useRef, useState } from 'react'
// Read ?q= and ?genre= from the URL (links from the home page).
import { useSearchParams } from 'react-router'
// Store context.
import { useStore } from './store.jsx'
// Search, purchase check and recommendations.
import { matches, purchased, shelves } from './browse.js'
// Catalogue styles.
import './browse.css'

// average: mean star rating of a book (0 if no reviews; || 1 avoids dividing by zero).
const average = b => b.reviews.reduce((sum, r) => sum + r.rating, 0) / (b.reviews.length || 1)
// Background colours for generated covers.
const colours = ['#184d43', '#813250', '#293e80', '#923423', '#315668']

// Cover: the uploaded cover image, or a generated cover if there is none or it fails to load.
function Cover({ book }) {
  // Remembers which image URL failed.
  const [failed, setFailed] = useState('')
  // Has a cover that hasn't failed → show the image.
  if (book.cover && failed !== book.cover)
    // onError switches to the generated cover.
    return <img className="browse-cover" src={book.cover} alt="" loading="lazy" onError={() => setFailed(book.cover)} />
  // Number derived from the title, so each book always gets the same colour and pattern.
  const seed = [...book.title].reduce((sum, ch) => sum + ch.charCodeAt(0), 0)
  // Generated cover (decorative; the title is also shown as text nearby).
  return <span aria-hidden="true" className="browse-cover" style={{backgroundColor: colours[seed % colours.length]}}>
    {/* Genre and title. */}
    <small>{book.genre}</small><strong>{book.title}</strong>
    {/* One of 5 CSS art patterns at an angle. */}
    <i data-art={seed % 5} style={{'--angle': seed % 90 + 'deg'}} />
    {/* Author. */}
    <small>{book.author}</small>
  </span>
}

// Actions: Add to cart / Notify when back / Save to wishlist buttons for one book.
function Actions({ book }) {
  // Store helpers.
  const { user, run, busy, notify, go, t } = useStore()
  // change: 'cart' adds one copy; 'wishlist' or 'alerts' toggles the book in that list.
  async function change(list) {
    // Guests and admins → send to sign in / dashboard.
    if (user?.role !== 'customer') return go('account')
    // Add to cart.
    if (list === 'cart') {
      // Existing cart line, if any.
      const line = user.cart.find(item => item.bookId === book.id)
      // Set the new quantity (current + 1); the database refuses more than the stock.
      const result = await run('store_cart', {p_book: book.id, p_qty: (line?.qty ?? 0) + 1})
      // Confirmation toast.
      if (result.ok) notify(t('Added to cart', 'কার্টে যোগ হয়েছে'))
      // Done.
      return
    }
    // The current wishlist or alerts list.
    const ids = user[list]
    // Toggle: remove if present, add if not.
    const next = ids.includes(book.id) ? ids.filter(id => id !== book.id) : [...ids, book.id]
    // Save the list in the database.
    const result = await run('store_reader', {p_field: list, p_value: next})
    // Confirmation toast.
    if (result.ok) notify(t('List updated', 'তালিকা আপডেট হয়েছে'))
  }
  // Admins cannot shop; they get a shortcut to their dashboard instead.
  if (user?.role === 'admin') return <button onClick={() => go('account')}>{t('Dashboard','ড্যাশবোর্ড')}</button>
  // In the wishlist?
  const saved = !!user?.wishlist.includes(book.id)
  // Back-in-stock alert set?
  const alert = !!user?.alerts.includes(book.id)
  // Buttons.
  return <div className="show-row">
    {/* In stock → Add to cart; sold out → toggle the back-in-stock alert. */}
    {book.stock > 0
      ? <button className="btn btn--red" disabled={busy} onClick={() => change('cart')}>{t('Add to cart','কার্টে নিন')}</button>
      : <button className="btn" aria-pressed={alert} disabled={busy} onClick={() => change('alerts')}>
          {alert ? t('Stop alerts','বার্তা বন্ধ করুন') : t('Notify when back','মজুত হলে জানান')}
        </button>}
    {/* Wishlist toggle (aria-pressed tells screen readers it's on or off). */}
    <button aria-pressed={saved} disabled={busy} onClick={() => change('wishlist')}>
      {saved ? t('♥ Saved','♥ সংরক্ষিত') : t('♡ Save','♡ রাখুন')}
    </button>
  </div>
}

// Reviews: the list of reviews plus the review form (only for customers who received the book).
function Reviews({ book }) {
  // Store helpers.
  const { db, user, go, run, busy, notify, t, lang } = useStore()
  // submit: publish a review.
  async function submit(event) {
    // No page reload.
    event.preventDefault()
    // Read the form.
    const data = new FormData(event.currentTarget)
    // Review text and 1–5 rating.
    const text = data.get('text').trim(), rating = Number(data.get('rating'))
    // Text required.
    if (!text) return notify(t('Enter a review', 'রিভিউ দিন'))
    // The database checks delivery (verified purchase), one review per user, rating 1–5, length.
    const result = await run('store_review', {p_book: book.id, p_rating: rating, p_body: text})
    // Confirmation toast.
    if (result.ok) notify(t('Review published', 'রিভিউ প্রকাশিত হয়েছে'))
  }
  // Markup.
  return <section className="show-card show-stack">
    {/* Heading with the count. */}
    <h2>{t('Reader reviews', 'পাঠকের রিভিউ')} ({book.reviews.length})</h2>
    {/* Each review: reviewer name, stars, date, "verified purchase", text. */}
    {book.reviews.map(r => <article key={r.userId}>
      <strong>{db.users.find(u => u.id === r.userId)?.name || t('Reader','পাঠক')} · ★ {r.rating}/5</strong>
      <div className="show-muted">{new Date(r.date).toLocaleDateString(lang)}
        {t(' · Verified purchase',' · যাচাইকৃত ক্রয়')}</div>
      <p>{r.text}</p>
    </article>)}
    {/* Guest → sign-in button; admin or already reviewed → nothing; received the book → form; otherwise → explanation. */}
    {!user ? <button onClick={() => go('account')}>{t('Sign in to review','রিভিউ দিতে লগ ইন করুন')}</button>
      : user.role !== 'customer' || book.reviews.some(r => r.userId === user.id) ? null
      : purchased(db.orders, user.id, book.id) ? <form className="show-stack" onSubmit={submit}>
        <label>{t('Rating','রেটিং')} <select name="rating">{[5,4,3,2,1].map(n => <option key={n} value={n}>{n}/5</option>)}</select></label>
        <label>{t('Your review','আপনার রিভিউ')}<textarea name="text" maxLength={1000} required /></label>
        <button disabled={busy} className="btn btn--red">{t('Publish review','প্রকাশ করুন')}</button>
      </form> : <p>{t('You can review after delivery.', 'ডেলিভারির পর রিভিউ দিতে পারবেন।')}</p>}
  </section>
}

// Default filter values (empty = no filter).
const defaults = {query:'', genre:'', author:'', min:'', max:'', year:'', stars:'', stock:false, sort:''}

// Catalog: search box, filters, sort, result count, book grid and "Show more".
function Catalog({ books, favourites, wishlist, grid, queryParam, genreParam }) {
  // Translator.
  const { t } = useStore()
  // Filters start from the URL (?q=…&genre=…).
  const [filters, setFilters] = useState(() => ({
    // Search text from the URL.
    ...defaults, query: queryParam,
    // genre may be a slug or a name; map a slug to its genre name if one matches.
    genre: books.find(b => b.slug === genreParam)?.genre ?? genreParam
  }))
  // How many results to show (grows by 12 with "Show more").
  const [limit, setLimit] = useState(12)
  // set: change filters and reset the page size.
  function set(next) {
    // New filters.
    setFilters(next)
    // Back to the first 12.
    setLimit(12)
  }
  // Current filter values.
  const {query, genre, author, min, max, year, stars, stock, sort} = filters
  // "Ekushey Book Fair" shortcut is on when the genre is Novel.
  const fair = genre === 'Novel'
  // field(key): value + onChange props for a controlled input bound to filters[key].
  const field = key => ({value: filters[key], onChange: e => set({...filters, [key]: e.target.value})})
  // Step 1: text search (typo-tolerant).
  const results = books.filter(b => matches(b, query))
  // Step 2: all the other filters.
  const visible = results.filter(b => (!genre || genre === b.genre) && (!author || author === b.author)
    // Price range and year.
    && (!min || b.price >= +min) && (!max || b.price <= +max) && (!year || b.year === +year)
    // Minimum rating and in-stock only.
    && average(b) >= +stars && (!stock || b.stock > 0))
  // Step 3: sort (lowest price first).
  if (sort === 'low') visible.sort((a,b) => a.price - b.price)
  // Highest price first.
  if (sort === 'high') visible.sort((a,b) => b.price - a.price)
  // Newest publication year first.
  if (sort === 'new') visible.sort((a,b) => b.year - a.year)
  // Best rated first.
  if (sort === 'rating') visible.sort((a,b) => average(b) - average(a))
  // options(key): one <option> per distinct value of that field (for the genre, author and year dropdowns).
  const options = key => [...new Set(books.map(b => b[key]).filter(Boolean))].sort().map(v => <option key={v}>{v}</option>)
  // Markup.
  return <>
    {/* Title. */}
    <h1>{wishlist ? t('Wishlist','পছন্দের বই') : t('Browse books','বই খুঁজুন')}</h1>
    {/* Filter card. */}
    <section className="show-card show-stack">
      {/* Main row: search, genre, sort, reset. */}
      <div className="show-row">
        {/* Search box with title suggestions (datalist). */}
        <input type="search" className="browse-query" list="browse-titles" aria-label={t('Search books','বই খুঁজুন')}
          placeholder={t('Title, author, genre or ISBN','বই, লেখক, ধরন বা ISBN')} {...field('query')} />
        {/* Up to 10 title suggestions. */}
        <datalist id="browse-titles">{results.slice(0,10).map(b => <option key={b.id} value={b.title}>{b.author}</option>)}</datalist>
        {/* Genre filter. */}
        <select aria-label={t('Genre','ধরন')} {...field('genre')}><option value="">{t('All genres','সব ধরন')}</option>{options('genre')}</select>
        {/* Sort order. */}
        <select aria-label={t('Sort','সাজান')} {...field('sort')}>
          <option value="">{t('Default order','স্বাভাবিক ক্রম')}</option>
          <option value="low">{t('Lowest price','কম দাম')}</option><option value="high">{t('Highest price','বেশি দাম')}</option>
          <option value="new">{t('Newest first','নতুন আগে')}</option><option value="rating">{t('Top rated','সেরা রেটিং')}</option>
        </select>
        {/* Clear all filters. */}
        <button onClick={() => set(defaults)}>{t('Reset','মুছুন')}</button>
      </div>
      {/* Advanced filters (collapsed by default). */}
      <details><summary>{t('Advanced filters','আরও ফিল্টার')}</summary>
        <div className="show-row">
          {/* Author filter. */}
          <label>{t('Author','লেখক')} <select {...field('author')}><option value="">{t('All','সব')}</option>{options('author')}</select></label>
          {/* Year filter. */}
          <label>{t('Year','সাল')} <select {...field('year')}><option value="">{t('All','সব')}</option>{options('year')}</select></label>
          {/* Minimum price. */}
          <label>{t('Min ৳','সর্বনিম্ন ৳')} <input type="number" min="0" {...field('min')} /></label>
          {/* Maximum price. */}
          <label>{t('Max ৳','সর্বোচ্চ ৳')} <input type="number" min="0" {...field('max')} /></label>
          {/* Minimum star rating. */}
          <label>★ <select aria-label={t('Minimum rating','ন্যূনতম রেটিং')} {...field('stars')}><option value="">{t('All','সব')}</option>
            {[4,3,2,1].map(n => <option key={n} value={n}>{n}+</option>)}</select></label>
          {/* In-stock only. */}
          <label><input type="checkbox" checked={stock} onChange={() => set({...filters,stock:!stock})} /> {t('In stock','মজুত আছে')}</label>
        </div>
      </details>
      {/* Quick filters (not on the wishlist). */}
      {!wishlist && <div className="show-row">
        {/* Ekushey Book Fair shortcut (novels); highlighted in red during February (month index 1), when the fair runs. */}
        {books.some(b => b.genre === 'Novel') && <button className={'btn ' + (fair || new Date().getMonth() === 1 ? 'btn--red' : 'btn--marigold')}
          aria-pressed={fair} onClick={() => set({...filters, genre:fair ? '' : 'Novel'})}>
          {fair && '✓ '}{t('Ekushey Book Fair · Novels','একুশে বইমেলা · উপন্যাস')}
        </button>}
        {/* The user's favourite genres (from shelves()). */}
        {!!favourites.length && <strong>{t('Favourite genres','পছন্দের ধরন')}</strong>}
        {favourites.map(g => <button key={g} aria-pressed={genre === g} onClick={() => set({...filters,genre:genre === g ? '' : g})}>{g}</button>)}
      </div>}
    </section>
    {/* Result count (role="status" announces it). */}
    <p role="status">{visible.length ? visible.length + t(' books','টি বই') : t('No books here yet.', 'কোনো বই পাওয়া যায়নি।')}</p>
    {/* The first `limit` results as cards. */}
    {grid(visible.slice(0,limit))}
    {/* Show 12 more. */}
    {visible.length > limit && <button className="btn browse-more" onClick={() => setLimit(limit + 12)}>
      {t('Show more books','আরও বই দেখুন')} ({visible.length - limit})
    </button>}
  </>
}

// Browse (default export): page = 'home' (catalogue), 'book' (detail, with id) or 'wishlist'.
export default function Browse({page, id}) {
  // Store data.
  const {db, user, guestRecent, setGuestRecent, run, go, t, lang} = useStore()
  // URL query parameters.
  const [params] = useSearchParams()
  // ?q=
  const queryParam = params.get('q') || ''
  // ?genre=
  const genreParam = params.get('genre') || ''
  // Customers never see archived books.
  const books = db.books.filter(b => !b.archived)
  // The book for the detail page (false otherwise).
  const book = page === 'book' && books.find(b => b.id === id)
  // Plain values for the effect's dependencies.
  const bookId = book?.id, userId = user?.id
  // Last book visit recorded (prevents recording the same visit twice).
  const lastVisit = useRef(null)
  // Record "recently viewed" when a book page opens.
  useEffect(() => {
    // Not on a book page.
    if (!bookId) {
      // Reset.
      lastVisit.current = null
      // Nothing to record.
      return
    }
    // Unique per user and book.
    const key = userId + '/' + bookId
    // Already recorded.
    if (lastVisit.current === key) return
    // Remember.
    lastVisit.current = key
    // Move this book to the front of the list, max 12.
    const visit = ids => [bookId, ...ids.filter(i => i !== bookId)].slice(0, 12)
    // Guest → keep it in memory.
    if (!user) setGuestRecent(visit)
    // Customer → save in the database (skipped if it is already first).
    else if (user.role === 'customer' && user.recent[0] !== bookId)
      // Save the new list.
      run('store_reader', {p_field: 'recent', p_value: visit(user.recent)})
  }, [bookId, userId, user, run, setGuestRecent])

  // Recommendation shelves (see browse.js); db.sales = anonymous recent sales lines for "Trending".
  const {recent, picks, together, trending, favourites} = shelves(books, db.orders, user || {recent:guestRecent}, book, Date.now(), db.sales)
  // Wishlist mode?
  const wishlist = page === 'wishlist'
  // "All books" back button.
  const back = <button onClick={() => go('home')}>{t('All books','সব বই')}</button>
  // info(b): author, genre, year, price, rating and stock line.
  function info(b) {
    // Markup.
    return <>
      {/* Author · genre · year. */}
      <p>{b.author} · {b.genre} · {b.year}</p>
      {/* Price, rating, stock. */}
      <div className="show-row">
        {/* Price formatted for the current language. */}
        <strong>৳{b.price.toLocaleString(lang)}</strong>
        {/* Average rating and the number of reviews. */}
        {!!b.reviews.length && <span>★ {average(b).toFixed(1)} ({b.reviews.length})</span>}
        {/* Stock or "Sold out". */}
        <span className="show-muted">{b.stock ? b.stock + t(' in stock','টি মজুত') : t('Sold out','মজুত শেষ')}</span>
      </div>
    </>
  }
  // grid(list): book cards (cover + title button, info, actions). Passed to Catalog as a render prop.
  function grid(list) {
    // Card grid.
    return <div className="show-grid">{list.map(b => <article className="show-card show-stack" key={b.id}>
      {/* The whole cover and title is one button that opens the book page. */}
      <h3><button className="browse-open" onClick={() => go('book',b.id)}>
        <Cover book={b} />{b.title}
      </button></h3>
      {/* Details. */}
      {info(b)}
      {/* Cart / wishlist buttons. */}
      <Actions book={b} />
    </article>)}</div>
  }
  // shelf(title, list): a titled row of cards, or nothing if the list is empty.
  function shelf(title, list) {
    // Hidden when empty.
    return list.length ? <section className="show-stack"><h2>{title}</h2>{grid(list)}</section> : null
  }
  // Page markup.
  return <div className="browse show-stack">
    {/* Book detail page, OR (wishlist without sign-in) a sign-in prompt, OR the catalogue. */}
    {page === 'book' ? <>
      {/* Back button. */}
      <div>{back}</div>
      {/* Archived or missing book → message; otherwise the detail view. */}
      {!book ? <h1>{t('Book unavailable','বইটি পাওয়া যায়নি')}</h1> : <>
        {/* Detail card. */}
        <article className="show-card browse-detail" key={book.id}>
          {/* Big cover. */}
          <Cover book={book} />
          {/* Text column. */}
          <div className="show-stack">
            {/* Title. */}
            <h1>{book.title}</h1>
            {/* Author, price, rating, stock. */}
            {info(book)}
            {/* ISBN. */}
            <small>ISBN {book.isbn}</small>
            {/* Cart / wishlist buttons. */}
            <Actions book={book} />
            {/* Description. */}
            <p>{book.description}</p>
            {/* Optional sample text. */}
            {book.sample && <details><summary>{t('Read a sample','একটু পড়ুন')}</summary><p>{book.sample}</p></details>}
          </div>
        </article>
        {/* Reviews; key resets the form when the book or user changes. */}
        <Reviews key={JSON.stringify([book.id,userId])} book={book} />
        {/* Books often bought with this one. */}
        {shelf(t('Frequently bought together','একসঙ্গে কেনা হয়'), together)}
      </>}
    </> : wishlist && !user ?
      <button className="btn btn--red" onClick={() => go('account')}>{t('Sign in for your wishlist','পছন্দের বই দেখতে লগ ইন করুন')}</button> :
      <Catalog key={JSON.stringify([page, queryParam, genreParam])} queryParam={queryParam} genreParam={genreParam} books={wishlist ? books.filter(b => user.wishlist.includes(b.id)) : books}
        favourites={favourites} wishlist={wishlist} grid={grid} />}
    {/* Recommendation shelves (not on the wishlist page). */}
    {!wishlist && <>
      {/* Personal picks. */}
      {shelf(t('Recommended for you','আপনার জন্য'), picks)}
      {/* Recently viewed. */}
      {shelf(t('Recently viewed','সম্প্রতি দেখেছেন'), recent)}
      {/* Best sellers (catalogue page only). */}
      {!book && shelf(t('Trending · Last 30 days','জনপ্রিয় · গত ৩০ দিন'), trending)}
    </>}
  </div>
}

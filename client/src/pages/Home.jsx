// FILE: pages/Home.jsx — the landing page ("/"): hero with search, genre stalls, a few books "on the counter",
//   the store's promises, how order tracking works, and a call to action.
// Design patterns:
//   - Derived data / grouping: books from the store snapshot are grouped by genre into "stalls" with a Map.
//   - Presentational page reading shared state through a Context hook (useStore).
//   - Progressive enhancement: the search <form> also has action="/books" method="get", so it works even without JavaScript.
// Connected to: App.jsx (index route), showcase/store.jsx (db.books, user, t), components/OrderFlags.jsx (ORDER_STAGES),
//   data/catalogue.js (stall colours, money format), HomeStalls.css (stall styles), showcase/Browse.jsx (where searches go).

// Link = in-app links; useNavigate = navigate from code (after search submit).
import { Link, useNavigate } from 'react-router';
// The four order stages (name, Bangla name, colours).
import { ORDER_STAGES } from '../components/OrderFlags.jsx';
// Stall colour helpers and the ৳ formatter.
import { clothStyle, formatBDT, stallFor } from '../data/catalogue.js';
// Store context.
import { useStore } from '../showcase/store.jsx';
// Styles for the home-page stall row.
import './HomeStalls.css';

// slug: "Science Fiction" → "science-fiction" (used to look up stall colours in data/catalogue.js).
const slug = genre => genre.toLowerCase().replace(/\s+/g, '-');

// Home page component.
export default function Home() {
  // Used by the search form.
  const navigate = useNavigate();
  // db = snapshot, user = current store user (or null), t = translate.
  const { db, user, t } = useStore();
  // Only books that are for sale (archived books are hidden from customers).
  const books = db.books.filter(book => !book.archived);
  // genre name → list of books in that genre (Map keeps insertion order).
  const stalls = new Map();
  // Group the books by genre.
  for (const book of books) {
    // Skip books without a genre.
    if (!book.genre) continue;
    // First book of this genre → start a new list.
    if (!stalls.has(book.genre)) stalls.set(book.genre, []);
    // Add the book to its genre list.
    stalls.get(book.genre).push(book);
  }
  // Three example searches built from real data: a title, an author and an ISBN (missing ones are filtered out).
  const suggestions = [books[0]?.title, (books[1] || books[0])?.author, (books[2] || books[0])?.isbn].filter(Boolean);
  // The four promises shown on the notice board: [heading, text], each translated.
  const promises = [
    // Edition check.
    [t('Check the edition', 'সংস্করণ যাচাই করুন'), t('Compare ISBNs and publication years before you choose.', 'বই বাছার আগে ISBN ও প্রকাশের বছর মিলিয়ে নিন।')],
    // Stock visibility.
    [t('See what’s in stock', 'মজুত দেখুন'), t('Check how many copies are available before ordering.', 'অর্ডারের আগে কত কপি আছে দেখে নিন।')],
    // Receipts.
    [t('A receipt for every order', 'প্রতি অর্ডারে রসিদ'), t('Open your orders to view or print a receipt.', 'রসিদ দেখতে বা প্রিন্ট করতে আপনার অর্ডার খুলুন।')],
    // Reviews.
    [t('Reader reviews', 'পাঠকের মতামত'), t('Read ratings and reviews from other readers.', 'অন্য পাঠকদের রেটিং ও মতামত পড়ুন।')],
  ];
  // One sentence per order stage (index matches ORDER_STAGES).
  const stages = [
    // Pending.
    t('Your order is placed and your receipt is ready.', 'অর্ডার দেওয়া হয়েছে, রসিদ প্রস্তুত।'),
    // Processing.
    t('The store is packing your books.', 'আপনার বই প্যাক করা হচ্ছে।'),
    // Shipped.
    t('Your parcel is on its way.', 'আপনার পার্সেল রওনা হয়েছে।'),
    // Delivered.
    t('Your books have arrived. Share your review.', 'বই পৌঁছেছে। আপনার মতামত লিখুন।'),
  ];

  // Search submit: go to /books?q=<text> (or /books if the box is empty).
  const onSearch = (e) => {
    // Handle the search inside the app instead of a full page load.
    e.preventDefault();
    // Read the "q" input and trim spaces.
    const q = new FormData(e.currentTarget).get('q').trim();
    // encodeURIComponent makes spaces and symbols safe in a URL.
    navigate(q ? `/books?q=${encodeURIComponent(q)}` : '/books');
  };

  // Page markup.
  return (
    // Fragment.
    <>
      {/* Browser tab title. */}
      <title>Bookopedia — {t('Online bookstore', 'অনলাইন বইয়ের দোকান')}</title>
      {/* HERO: headline on the left, "information desk" search on the right. */}
      <section className="hero cloth" aria-labelledby="hero-title">
        {/* Two-column grid. */}
        <div className="container hero__grid">
          {/* Left column: copy. */}
          <div className="hero__copy">
            {/* Main page heading. */}
            <h1 id="hero-title" className="hero__title">
              {t('Find the book. Know the edition. Track it to your door.', 'বই খুঁজুন। সংস্করণ মিলিয়ে নিন। ঘরে পৌঁছানো পর্যন্ত অর্ডার ট্র্যাক করুন।')}
            </h1>
            {/* Supporting paragraph. */}
            <p className="hero__lede">
              {t('An online bookstore for readers in Bangladesh. Browse by genre, check stock and follow your order from checkout to delivery.',
                'বাংলাদেশের পাঠকদের জন্য অনলাইন বইয়ের দোকান। ধরন অনুযায়ী বই খুঁজুন, মজুত দেখুন আর ডেলিভারি পর্যন্ত অর্ডার ট্র্যাক করুন।')}
            </p>
          </div>

          {/* Right column: the desk (a board on two poles). */}
          <div className="desk">
            {/* Decorative poles. */}
            <span className="pole pole--left" aria-hidden="true" />
            <span className="pole pole--right" aria-hidden="true" />
            {/* The board. */}
            <div className="desk__board">
              {/* Sign in Bangla and English. */}
              <p className="desk__sign">
                <span lang="bn">তথ্যকেন্দ্র</span>
                <span>Information desk</span>
              </p>
              {/* Search form; role="search" makes it a search landmark for screen readers. */}
              <form className="search" action="/books" method="get" role="search" onSubmit={onSearch}>
                {/* Visible label for the search box. */}
                <label htmlFor="q" className="search__label">{t('Search by title, author or ISBN', 'নাম, লেখক বা ISBN দিয়ে খুঁজুন')}</label>
                {/* Input and button side by side. */}
                <div className="search__row">
                  {/* Search box; the placeholder shows a real title as an example. */}
                  <input id="q" name="q" type="search" className="search__input" placeholder={books[0]?.title || t('Book title', 'বইয়ের নাম')} autoComplete="off" />
                  {/* Submit button. */}
                  <button className="btn btn--marigold" type="submit">{t('Search', 'খুঁজুন')}</button>
                </div>
              </form>
              {/* "Try:" quick links to the example searches. */}
              {suggestions.length > 0 && <p className="desk__asks">
                <span>{t('Try', 'খুঁজে দেখুন')}</span>
                {suggestions.map((q) => (
                  <Link key={q} to={`/books?q=${encodeURIComponent(q)}`} className={/^\d+$/.test(q) ? 'num' : undefined}>{q}</Link>
                ))}
              </p>}
              {/* Store facts: number of books and stalls, and the payment options. */}
              <p className="desk__facts">
                {t(`${books.length} titles across ${stalls.size} stalls`, `${stalls.size}টি স্টলে ${books.length}টি বই`)}
                {' · '}{t('Cash on delivery or simulated online payment', 'ক্যাশ অন ডেলিভারি বা সিমুলেটেড অনলাইন পেমেন্ট')}
              </p>
            </div>
          </div>
        </div>
        {/* Decorative cloth hem along the bottom of the hero. */}
        <span className="cloth__hem" aria-hidden="true" />
      </section>

      {/* STALLS: one stall per genre (target of the "Genres" link: /#stalls). */}
      <section id="stalls" className="lane" aria-labelledby="stalls-title">
        {/* Width-limited wrapper. */}
        <div className="container">
          {/* Section heading. */}
          <div className="lane__head">
            <h2 id="stalls-title" className="section-title">{t('Walk the stalls', 'স্টল ঘুরে দেখুন')}</h2>
            <p className="lane__lede">{t('Pick a stall to browse all its books.', 'সব বই দেখতে একটি স্টল বেছে নিন।')}</p>
          </div>
          {/* Empty catalogue message. */}
          {!books.length && <p className="lane__status">{t('No books available yet.', 'এখনও কোনো বই পাওয়া যাচ্ছে না।')}</p>}
          {/* Row of stall links. */}
          <div className="stall-row home-stalls">
            {/* Array.from(Map) gives [genre, books] pairs. */}
            {Array.from(stalls, ([genre, shelf]) => {
              // Genre slug for colours.
              const key = slug(genre);
              // Bangla name (empty for unknown genres).
              const { bn } = stallFor(key);
              // One stall.
              return (
                // Link to the catalogue filtered by this genre; clothStyle sets the stall colours.
                <Link className="stall" key={genre} style={clothStyle(key)} to={`/books?genre=${encodeURIComponent(genre)}`}>
                  {/* Signboard with Bangla and English names. */}
                  <span className="stall__board">
                    {bn && <span className="stall__bn" lang="bn">{bn}</span>}
                    <span className="stall__name">{genre}</span>
                  </span>
                  {/* Banner with the book count. */}
                  <span className="stall__banner">
                    {t(`${shelf.length} ${shelf.length === 1 ? 'title' : 'titles'}`, `${shelf.length}টি বই`)}
                  </span>
                </Link>
              );
            })}
          </div>
          {/* "On the counter": the first four books as a preview. */}
          {books.length > 0 && (
            <div className="counter">
              {/* Counter heading and "All books" link. */}
              <div className="counter__head">
                <h3 className="counter__title">{t('On the counter', 'কাউন্টারে রাখা বই')}</h3>
                <Link className="link-paint" to="/books">{t('All books', 'সব বই')}</Link>
              </div>
              {/* Book list. */}
              <ul className="counter__list">
                {/* First four books. */}
                {books.slice(0, 4).map(book => (
                  // One book, coloured by its genre.
                  <li className="item" key={book.id} style={clothStyle(slug(book.genre || ''))}>
                    {/* Uploaded cover image, or a typographic stand-in cover. */}
                    {book.cover ? <img className="item__cover" src={book.cover} alt="" loading="lazy" /> : (
                      <span className="item__cover" aria-hidden="true">
                        <span className="item__cover-title">{book.title}</span>
                        <span className="item__cover-author">{book.author}</span>
                      </span>
                    )}
                    {/* Book details. */}
                    <div className="item__label">
                      {/* Title linking to the book page by ISBN. */}
                      <h4 className="item__title"><Link to={`/books/${encodeURIComponent(book.isbn)}`}>{book.title}</Link></h4>
                      {/* Author and year. */}
                      <p className="item__author">{book.author} · {book.year}</p>
                      {/* ISBN. */}
                      <p className="item__desc">ISBN {book.isbn}</p>
                      {/* Price and stock. */}
                      <p className="item__price">{formatBDT(book.price)} · {book.stock
                        ? t(`${book.stock} in stock`, `${book.stock}টি মজুত`) : t('Out of stock', 'মজুত শেষ')}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      {/* PROMISES: a riveted notice board listing what the store guarantees. */}
      <section className="notice-field" aria-labelledby="promises-title">
        {/* Width-limited wrapper. */}
        <div className="container">
          {/* The board. */}
          <div className="notice">
            {/* Decorative screws. */}
            <span className="notice__screw notice__screw--tl" aria-hidden="true" />
            <span className="notice__screw notice__screw--tr" aria-hidden="true" />
            <span className="notice__screw notice__screw--bl" aria-hidden="true" />
            <span className="notice__screw notice__screw--br" aria-hidden="true" />
            {/* Board heading. */}
            <h2 id="promises-title" className="notice__title">
              {t('Buying books online should feel as safe as buying them at the counter.', 'কাউন্টারের মতো অনলাইনেও নিশ্চিন্তে বই কিনুন।')}
            </h2>
            {/* The four promises. */}
            <ul className="notice__rules">
              {promises.map(([title, text]) => (
                <li key={title}>
                  <h3 className="notice__rule-title">{title}</h3>
                  <p>{text}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ORDER ROUTE: explains the four stages using the same flags as the receipt tracker. */}
      <section id="ordering" className="route" aria-labelledby="ordering-title">
        {/* Width-limited wrapper. */}
        <div className="container">
          {/* Section heading. */}
          <div className="route__head">
            <h2 id="ordering-title" className="section-title">{t('Follow your order from stall to doorstep', 'স্টল থেকে ঘর পর্যন্ত অর্ডার ট্র্যাক করুন')}</h2>
            <p className="route__lede">
              {t('Check your order history for updates at each step.', 'প্রতিটি ধাপের খবর পেতে অর্ডারের ইতিহাস দেখুন।')}
            </p>
          </div>
          {/* One flag per stage. */}
          <ol className="flags">
            {ORDER_STAGES.map((stage, i) => (
              // Stage colours come from ORDER_STAGES through CSS variables.
              <li className="flags__stage" key={stage.name} style={{ '--cloth': stage.cloth, '--cloth-ink': stage.ink }}>
                {/* Flag with Bangla and English names. */}
                <span className="flags__flag">
                  <span lang="bn" className="flags__bn">{stage.bn}</span>
                  <span lang="en" className="flags__name">{stage.name}</span>
                </span>
                {/* Translated sentence for this stage. */}
                <p className="flags__text">{stages[i]}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* CALL TO ACTION at the bottom. */}
      <section className="cta cloth" aria-labelledby="cta-title">
        {/* Decorative hem on top. */}
        <span className="cloth__hem cloth__hem--top" aria-hidden="true" />
        {/* Content. */}
        <div className="container cta__inner">
          {/* Text. */}
          <div>
            <h2 id="cta-title" className="cta__title">{t('Find your next book.', 'আপনার পরের বইটি খুঁজুন।')}</h2>
            <p className="cta__text">{t('Explore the catalogue by genre, author or ISBN.', 'ধরন, লেখক বা ISBN দিয়ে বইয়ের তালিকা দেখুন।')}</p>
          </div>
          {/* Buttons: "Create account" only for guests; "Browse books" for everyone. */}
          <div className="cta__actions">
            {!user && <Link to="/register" className="btn btn--marigold">{t('Create account', 'অ্যাকাউন্ট খুলুন')}</Link>}
            <Link to="/books" className="btn btn--line">{t('Browse books', 'বই দেখুন')}</Link>
          </div>
        </div>
      </section>
    </>
  );
}

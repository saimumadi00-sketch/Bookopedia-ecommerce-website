import { Link, useNavigate } from 'react-router';
import { ORDER_STAGES } from '../components/OrderFlags.jsx';
import { clothStyle, formatBDT, stallFor } from '../data/catalogue.js';
import { useStore } from '../showcase/store.jsx';
import './HomeStalls.css';

const slug = genre => genre.toLowerCase().replace(/\s+/g, '-');

export default function Home() {
  const navigate = useNavigate();
  const { db, user, t } = useStore();
  const books = db.books.filter(book => !book.archived);
  const stalls = new Map();
  for (const book of books) {
    if (!book.genre) continue;
    if (!stalls.has(book.genre)) stalls.set(book.genre, []);
    stalls.get(book.genre).push(book);
  }
  const suggestions = [books[0]?.title, (books[1] || books[0])?.author, (books[2] || books[0])?.isbn].filter(Boolean);
  const promises = [
    [t('Check the edition', 'সংস্করণ যাচাই করুন'), t('Compare ISBNs and publication years before you choose.', 'বই বাছার আগে ISBN ও প্রকাশের বছর মিলিয়ে নিন।')],
    [t('See what’s in stock', 'মজুত দেখুন'), t('Check how many copies are available before ordering.', 'অর্ডারের আগে কত কপি আছে দেখে নিন।')],
    [t('A receipt for every order', 'প্রতি অর্ডারে রসিদ'), t('Open your orders to view or print a receipt.', 'রসিদ দেখতে বা প্রিন্ট করতে আপনার অর্ডার খুলুন।')],
    [t('Reader reviews', 'পাঠকের মতামত'), t('Read ratings and reviews from other readers.', 'অন্য পাঠকদের রেটিং ও মতামত পড়ুন।')],
  ];
  const stages = [
    t('Your order is confirmed. You can view your receipt.', 'অর্ডার নিশ্চিত হয়েছে। এখন রসিদ দেখতে পারবেন।'),
    t('The store is packing your books.', 'আপনার বই প্যাক করা হচ্ছে।'),
    t('Your parcel is on its way.', 'আপনার পার্সেল রওনা হয়েছে।'),
    t('Your books have arrived. Share your review.', 'বই পৌঁছেছে। আপনার মতামত লিখুন।'),
  ];

  const onSearch = (e) => {
    e.preventDefault();
    const q = new FormData(e.currentTarget).get('q').trim();
    navigate(q ? `/books?q=${encodeURIComponent(q)}` : '/books');
  };

  return (
    <>
      <title>Bookopedia — {t('Online bookstore', 'অনলাইন বইয়ের দোকান')}</title>
      <section className="hero cloth" aria-labelledby="hero-title">
        <div className="container hero__grid">
          <div className="hero__copy">
            <h1 id="hero-title" className="hero__title">
              {t('Find the book. Know the edition. Track it to your door.', 'বই খুঁজুন। সংস্করণ মিলিয়ে নিন। ঘরে পৌঁছানো পর্যন্ত অর্ডার ট্র্যাক করুন।')}
            </h1>
            <p className="hero__lede">
              {t('An online bookstore for readers in Bangladesh. Browse by genre, check stock and follow your order from checkout to delivery.',
                'বাংলাদেশের পাঠকদের জন্য অনলাইন বইয়ের দোকান। ধরন অনুযায়ী বই খুঁজুন, মজুত দেখুন আর ডেলিভারি পর্যন্ত অর্ডার ট্র্যাক করুন।')}
            </p>
          </div>

          <div className="desk">
            <span className="pole pole--left" aria-hidden="true" />
            <span className="pole pole--right" aria-hidden="true" />
            <div className="desk__board">
              <p className="desk__sign">
                <span lang="bn">তথ্যকেন্দ্র</span>
                <span>Information desk</span>
              </p>
              <form className="search" action="/books" method="get" role="search" onSubmit={onSearch}>
                <label htmlFor="q" className="search__label">{t('Search by title, author or ISBN', 'নাম, লেখক বা ISBN দিয়ে খুঁজুন')}</label>
                <div className="search__row">
                  <input id="q" name="q" type="search" className="search__input" placeholder={books[0]?.title || t('Book title', 'বইয়ের নাম')} autoComplete="off" />
                  <button className="btn btn--marigold" type="submit">{t('Search', 'খুঁজুন')}</button>
                </div>
              </form>
              {suggestions.length > 0 && <p className="desk__asks">
                <span>{t('Try', 'খুঁজে দেখুন')}</span>
                {suggestions.map((q) => (
                  <Link key={q} to={`/books?q=${encodeURIComponent(q)}`} className={/^\d+$/.test(q) ? 'num' : undefined}>{q}</Link>
                ))}
              </p>}
              <p className="desk__facts">
                {t(`${books.length} titles across ${stalls.size} stalls`, `${stalls.size}টি স্টলে ${books.length}টি বই`)}
                {' · '}{t('Cash on delivery or simulated payment', 'ক্যাশ অন ডেলিভারি বা সিমুলেটেড পেমেন্ট')}
              </p>
            </div>
          </div>
        </div>
        <span className="cloth__hem" aria-hidden="true" />
      </section>

      <section id="stalls" className="lane" aria-labelledby="stalls-title">
        <div className="container">
          <div className="lane__head">
            <h2 id="stalls-title" className="section-title">{t('Walk the stalls', 'স্টল ঘুরে দেখুন')}</h2>
            <p className="lane__lede">{t('Pick a stall to browse all its books.', 'সব বই দেখতে একটি স্টল বেছে নিন।')}</p>
          </div>
          {!books.length && <p className="lane__status">{t('No books available yet.', 'এখনও কোনো বই পাওয়া যাচ্ছে না।')}</p>}
          <div className="stall-row home-stalls">
            {Array.from(stalls, ([genre, shelf]) => {
              const key = slug(genre);
              const { bn } = stallFor(key);
              return (
                <Link className="stall" key={genre} style={clothStyle(key)} to={`/books?genre=${encodeURIComponent(genre)}`}>
                  <span className="stall__board">
                    {bn && <span className="stall__bn" lang="bn">{bn}</span>}
                    <span className="stall__name">{genre}</span>
                  </span>
                  <span className="stall__banner">
                    {t(`${shelf.length} ${shelf.length === 1 ? 'title' : 'titles'}`, `${shelf.length}টি বই`)}
                  </span>
                </Link>
              );
            })}
          </div>
          {books.length > 0 && (
            <div className="counter">
              <div className="counter__head">
                <h3 className="counter__title">{t('On the counter', 'কাউন্টারে রাখা বই')}</h3>
                <Link className="link-paint" to="/books">{t('All books', 'সব বই')}</Link>
              </div>
              <ul className="counter__list">
                {books.slice(0, 4).map(book => (
                  <li className="item" key={book.id} style={clothStyle(slug(book.genre || ''))}>
                    {book.cover ? <img className="item__cover" src={book.cover} alt="" loading="lazy" /> : (
                      <span className="item__cover" aria-hidden="true">
                        <span className="item__cover-title">{book.title}</span>
                        <span className="item__cover-author">{book.author}</span>
                      </span>
                    )}
                    <div className="item__label">
                      <h4 className="item__title"><Link to={`/books/${encodeURIComponent(book.isbn)}`}>{book.title}</Link></h4>
                      <p className="item__author">{book.author} · {book.year}</p>
                      <p className="item__desc">ISBN {book.isbn}</p>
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

      <section className="notice-field" aria-labelledby="promises-title">
        <div className="container">
          <div className="notice">
            <span className="notice__screw notice__screw--tl" aria-hidden="true" />
            <span className="notice__screw notice__screw--tr" aria-hidden="true" />
            <span className="notice__screw notice__screw--bl" aria-hidden="true" />
            <span className="notice__screw notice__screw--br" aria-hidden="true" />
            <h2 id="promises-title" className="notice__title">
              {t('Buying books online should feel as safe as buying them at the counter.', 'কাউন্টারের মতো অনলাইনেও নিশ্চিন্তে বই কিনুন।')}
            </h2>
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

      <section id="ordering" className="route" aria-labelledby="ordering-title">
        <div className="container">
          <div className="route__head">
            <h2 id="ordering-title" className="section-title">{t('Follow your order from stall to doorstep', 'স্টল থেকে ঘর পর্যন্ত অর্ডার ট্র্যাক করুন')}</h2>
            <p className="route__lede">
              {t('Check your order history for updates at each step.', 'প্রতিটি ধাপের খবর পেতে অর্ডারের ইতিহাস দেখুন।')}
            </p>
          </div>
          <ol className="flags">
            {ORDER_STAGES.map((stage, i) => (
              <li className="flags__stage" key={stage.name} style={{ '--cloth': stage.cloth, '--cloth-ink': stage.ink }}>
                <span className="flags__flag">
                  <span lang="bn" className="flags__bn">{i === 0 ? 'নিশ্চিত' : stage.bn}</span>
                  <span lang="en" className="flags__name">{i === 0 ? 'Confirmed' : stage.name}</span>
                </span>
                <p className="flags__text">{stages[i]}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="cta cloth" aria-labelledby="cta-title">
        <span className="cloth__hem cloth__hem--top" aria-hidden="true" />
        <div className="container cta__inner">
          <div>
            <h2 id="cta-title" className="cta__title">{t('Find your next book.', 'আপনার পরের বইটি খুঁজুন।')}</h2>
            <p className="cta__text">{t('Explore the catalogue by genre, author or ISBN.', 'ধরন, লেখক বা ISBN দিয়ে বইয়ের তালিকা দেখুন।')}</p>
          </div>
          <div className="cta__actions">
            {!user && <Link to="/register" className="btn btn--marigold">{t('Create account', 'অ্যাকাউন্ট খুলুন')}</Link>}
            <Link to="/books" className="btn btn--line">{t('Browse books', 'বই দেখুন')}</Link>
          </div>
        </div>
      </section>
    </>
  );
}

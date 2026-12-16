import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { Cover, StockNote } from '../components/BookItem.jsx';
import { NoticeBoard } from '../components/NoticeBoard.jsx';
import AddToCartButton from '../components/AddToCartButton.jsx';
import { useAuth } from '../lib/auth.jsx';
import { fetchBook, useApi } from '../lib/api.js';
import { clothStyle, formatBDT, formatISBN, stallFor } from '../data/catalogue.js';

export default function Book() {
  const { canShop } = useAuth();
  const { isbn } = useParams();
  const { data, error } = useApi(`book:${isbn}`, () => fetchBook(isbn));
  const [qty, setQty] = useState(1);

  if (error) {
    const missing = error.status === 404 || error.status === 400;
    return (
      <>
        <title>Book not found — Bookopedia</title>
        <NoticeBoard
          title={missing ? 'No book with this ISBN' : 'The book could not be loaded'}
          lede={missing ? `We could not find ISBN ${isbn} on any stall.` : error.message}
          footer={<Link className="link-paint" to="/books">Browse every book</Link>}
        />
      </>
    );
  }

  if (!data) {
    return (
      <section className="lane book-page">
        <div className="container"><p className="lane__status">Fetching the book…</p></div>
      </section>
    );
  }

  const b = data;
  const stall = stallFor(b.genre);
  const maxStock = Math.max(1, Number(b.stock || 0));

  return (
    <>
      <title>{`${b.title} by ${b.author} — Bookopedia`}</title>
      <meta name="description" content={`${b.title} by ${b.author}, ${b.year}. ISBN ${b.isbn}. ${formatBDT(b.price)}, ${b.stock} in stock.`} />
      <section className="lane book-page" style={clothStyle(b.genre)}>
        <div className="container">
          <nav aria-label="Breadcrumb" className="crumbs">
            <ol>
              <li><Link to="/books">Books</Link></li>
              <li><Link to={`/books?genre=${b.genre}`}>{b.genreName}</Link></li>
              <li aria-current="page">{b.title}</li>
            </ol>
          </nav>

          <article className="counter book">
            <Cover book={b} className="item__cover book__cover" linked={false} />
            <div className="book__body">
              <p className="book__stall">
                {stall.bn && <span lang="bn">{stall.bn}</span>}
                <span>{b.genreName}</span>
              </p>
              <h1 className="book__title">{b.title}</h1>
              <p className="book__author">by {b.author}</p>
              <p className="book__desc">{b.description}</p>

              <dl className="item__facts book__facts">
                <div><dt>ISBN-13</dt><dd className="num">{formatISBN(b.isbn)}</dd></div>
                <div><dt>Published</dt><dd className="num">{b.year}</dd></div>
                <div><dt>Genre</dt><dd>{b.genreName}</dd></div>
                <div><dt>Availability</dt><dd><StockNote stock={b.stock} threshold={b.lowStockThreshold} /></dd></div>
              </dl>

              <div className="book__order">
                <p className="book__price num">{formatBDT(b.price)}</p>
                {canShop && (b.stock > 0 ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', marginTop: '0.75rem' }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                      <span>Qty</span>
                      <input
                        type="number"
                        min={1}
                        max={maxStock}
                        value={qty}
                        onChange={(e) => setQty(Math.min(maxStock, Math.max(1, Number(e.target.value) || 1)))}
                        className="field__input"
                        style={{ width: '4.5rem', padding: '0.35rem 0.5rem' }}
                      />
                    </label>
                    <AddToCartButton book={b} quantity={qty} />
                    <Link className="btn" to="/cart">View cart</Link>
                  </div>
                ) : (
                  <p className="book__order-note">This title is currently out of stock.</p>
                ))}
              </div>
            </div>
          </article>
        </div>
      </section>
    </>
  );
}

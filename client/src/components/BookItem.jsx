import { Link } from 'react-router';
import { formatBDT, formatISBN, LOW_STOCK_THRESHOLD } from '../data/catalogue.js';
import AddToCartButton from './AddToCartButton.jsx';

export function StockNote({ stock, threshold = LOW_STOCK_THRESHOLD }) {
  if (stock === 0) return <span className="stock stock--out">Out of stock</span>;
  if (stock < threshold) return <span className="stock stock--low">Only {stock} left</span>;
  return <span className="stock">{stock} in stock</span>;
}

export function Cover({ book, className = 'item__cover', linked = true }) {
  const inner = (
    <>
      <span className="item__cover-title">{book.title}</span>
      <span className="item__cover-author">{book.author.split(' ').at(-1)}</span>
    </>
  );
  if (!linked) return <span className={className} aria-hidden="true">{inner}</span>;
  return (
    <Link className={className} to={`/books/${book.isbn}`} aria-hidden="true" tabIndex={-1}>
      {inner}
    </Link>
  );
}

/** Cover plus the fixed label grid. The caller supplies the <li className="item"> and its --cloth. */
export default function BookItem({ book: b, headingLevel = 4 }) {
  const Heading = `h${headingLevel}`;
  return (
    <>
      <Cover book={b} />
      <div className="item__label">
        <Heading className="item__title"><Link to={`/books/${b.isbn}`}>{b.title}</Link></Heading>
        <p className="item__author">{b.author}</p>
        <p className="item__desc">{b.description}</p>
        <dl className="item__facts">
          <div><dt>ISBN</dt><dd className="num">{formatISBN(b.isbn)}</dd></div>
          <div><dt>Published</dt><dd className="num">{b.year}</dd></div>
          <div><dt>Price</dt><dd className="num item__price">{formatBDT(b.price)}</dd></div>
          <div><dt>Availability</dt><dd><StockNote stock={b.stock} threshold={b.lowStockThreshold} /></dd></div>
        </dl>
        <AddToCartButton book={b} compact />
      </div>
    </>
  );
}
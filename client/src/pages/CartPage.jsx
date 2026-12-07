import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useCart } from '../lib/cart.jsx';
import { formatBDT, formatISBN } from '../data/catalogue.js';

export default function CartPage() {
  const { items, loading, loaded, error, refreshCart, subtotal, itemCount, updateItemQuantity, removeItem, clearCart } = useCart();
  const [errorMsg, setErrorMsg] = useState('');
  const [busyId, setBusyId] = useState(null);
  // 'idle' → 'confirm' → back to 'idle', or 'cancelled' so focus returns to the Clear cart link
  const [clearStep, setClearStep] = useState('idle');
  const [clearing, setClearing] = useState(false);
  const navigate = useNavigate();

  async function handleClear() {
    setErrorMsg('');
    setClearing(true);
    try {
      await clearCart();
      setClearStep('idle');
    } catch (err) {
      setErrorMsg(err?.message || 'Could not clear your cart. Please try again.');
    } finally {
      setClearing(false);
    }
  }

  async function handleQtyChange(item, nextQty) {
    if (nextQty < 1) return; // removing a book is the Delete button's job
    setErrorMsg('');
    const maxStock = Number(item.books?.stock_qty ?? 99);
    if (nextQty > maxStock) {
      setErrorMsg(`Only ${maxStock} copies of "${item.books?.title}" are available.`);
      return;
    }
    setBusyId(item.cart_item_id);
    try {
      await updateItemQuantity(item.cart_item_id, nextQty);
    } catch (err) {
      setErrorMsg(err?.message || 'Could not update quantity.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(cartItemId) {
    setErrorMsg('');
    setBusyId(cartItemId);
    try {
      await removeItem(cartItemId);
    } catch (err) {
      setErrorMsg(err?.message || 'Could not remove item.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <title>My Cart — Bookopedia</title>
      <section className="section">
        <div className="container">
          <h1>Shopping Cart</h1>
          <p className="board__lede">
            {loaded ? `${itemCount} ${itemCount === 1 ? 'book' : 'books'} in your cart` : 'Your saved cart'}
          </p>

          {errorMsg && <p className="form-alert form-alert--error" role="alert">{errorMsg}</p>}

          {loaded && error && items.length > 0 && (
            <p className="form-alert form-alert--error" role="alert">
              Couldn&apos;t refresh your cart, so it may be out of date.{' '}
              <button type="button" className="link-paint link-paint--button" onClick={refreshCart} disabled={loading}>
                Try again
              </button>
            </p>
          )}

          {!loaded ? (
            <p className="lane__status" role="status">Loading your cart…</p>
          ) : error && items.length === 0 ? (
            <div className="counter cart-empty" role="alert">
              <p>We couldn&apos;t load your cart. Check your connection and try again.</p>
              <button type="button" className="btn btn--red" onClick={refreshCart} disabled={loading}>
                {loading ? 'Trying again…' : 'Try again'}
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="counter cart-empty">
              <p>Your cart is empty.</p>
              <Link className="btn btn--red" to="/books">Browse books</Link>
            </div>
          ) : (
            <div className="counter" aria-busy={loading}>
              <div className="cart-lines">
                {items.map((item) => {
                  const book = item.books;
                  const lineTotal = Number(book.price) * item.quantity;
                  const isBusy = busyId === item.cart_item_id;

                  return (
                    <div key={item.cart_item_id} className="cart-line">
                      <div className="cart-line__meta">
                        <h2 className="cart-line__title">{book.title}</h2>
                        <p className="cart-line__by">by {book.author}</p>
                        <p className="cart-line__edition num">
                          {book.isbn && <>ISBN {formatISBN(book.isbn)} · </>}
                          {book.published_year && <>{book.published_year} · </>}
                          {formatBDT(book.price)} each
                        </p>
                        <small className={`cart-line__stock num${book.stock_qty < 5 ? ' stock--low' : ''}`}>
                          {book.stock_qty < 5 ? `Only ${book.stock_qty} left in stock` : `${book.stock_qty} in stock`}
                        </small>
                      </div>

                      <div className="cart-line__controls">
                        <div className="cart-line__qty">
                        <button
                          type="button"
                          className="btn btn--sm"
                          disabled={isBusy || item.quantity <= 1}
                          onClick={() => handleQtyChange(item, item.quantity - 1)}
                          aria-label={`Decrease quantity of ${book.title}`}
                        >
                          −
                        </button>
                        <span className="num cart-line__count">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          className="btn btn--sm"
                          disabled={isBusy || item.quantity >= book.stock_qty}
                          onClick={() => handleQtyChange(item, item.quantity + 1)}
                          aria-label={`Increase quantity of ${book.title}`}
                        >
                          +
                        </button>
                        </div>

                        <strong className="num cart-line__total">
                          {formatBDT(lineTotal)}
                        </strong>

                        <button
                          type="button"
                          className="btn btn--sm"
                          disabled={isBusy}
                          onClick={() => handleDelete(item.cart_item_id)}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="cart-foot">
                <div className="cart-foot__actions">
                  <Link className="btn" to="/books">Continue shopping</Link>
                  {clearStep === 'confirm' ? (
                    <span className="cart-clear" role="group" aria-label="Confirm clearing the cart">
                      <span>{itemCount === 1 ? 'Remove this book?' : `Remove all ${itemCount} books?`}</span>
                      <button
                        type="button"
                        className="link-paint link-paint--button link-paint--danger"
                        onClick={handleClear}
                        disabled={clearing}
                      >
                        {clearing ? 'Clearing…' : 'Yes, clear cart'}
                      </button>
                      <button
                        type="button"
                        className="link-paint link-paint--button"
                        onClick={() => setClearStep('cancelled')}
                        autoFocus
                      >
                        Keep them
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="link-paint link-paint--button"
                      onClick={() => setClearStep('confirm')}
                      autoFocus={clearStep === 'cancelled'}
                    >
                      Clear cart
                    </button>
                  )}
                </div>

                <div className="cart-foot__total">
                  <p className="cart-foot__sum">
                    Subtotal: <strong className="num">{formatBDT(subtotal)}</strong>
                  </p>
                  <button
                    type="button"
                    className="btn btn--red"
                    onClick={() => navigate('/checkout')}
                  >
                    Proceed to checkout
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
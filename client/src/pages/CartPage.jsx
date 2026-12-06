import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '../lib/auth.jsx';
import { useCart } from '../lib/cart.jsx';
import { formatBDT } from '../data/catalogue.js';

export default function CartPage() {
  const { user } = useAuth();
  const { items, loading, subtotal, itemCount, updateItemQuantity, removeItem, clearCart } = useCart();
  const [errorMsg, setErrorMsg] = useState('');
  const [busyId, setBusyId] = useState(null);
  const navigate = useNavigate();

  async function handleQtyChange(item, nextQty) {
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
            Profile cart for <strong>{user?.name || user?.email}</strong> · {itemCount} {itemCount === 1 ? 'book' : 'books'}
          </p>

          {errorMsg && <p className="form-alert form-alert--error" role="alert">{errorMsg}</p>}

          {loading ? (
            <p className="lane__status">Loading your cart…</p>
          ) : items.length === 0 ? (
            <div className="counter" style={{ padding: '2rem', marginTop: '1.5rem' }}>
              <p>Your cart is currently empty.</p>
              <p style={{ marginTop: '1rem' }}>
                <Link className="btn btn--red" to="/books">Browse books</Link>
              </p>
            </div>
          ) : (
            <div className="counter" style={{ padding: '1.5rem', marginTop: '1.5rem' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {items.map((item) => {
                  const book = item.books;
                  const lineTotal = Number(book.price) * item.quantity;
                  const isBusy = busyId === item.cart_item_id;

                  return (
                    <div
                      key={item.cart_item_id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '1rem',
                        paddingBottom: '1rem',
                        borderBottom: '1px solid rgba(0,0,0,0.12)',
                      }}
                    >
                      <div>
                        <h3 style={{ margin: 0 }}>{book.title}</h3>
                        <p style={{ margin: '0.25rem 0', opacity: 0.8 }}>
                          by {book.author} · Unit price: <span className="num">{formatBDT(book.price)}</span>
                        </p>
                        <small style={{ opacity: 0.75 }}>{book.stock_qty} available in stock</small>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn--sm"
                          disabled={isBusy}
                          onClick={() => handleQtyChange(item, item.quantity - 1)}
                          aria-label={`Decrease quantity of ${book.title}`}
                        >
                          −
                        </button>
                        <span className="num" style={{ minWidth: '1.75rem', textAlign: 'center', fontWeight: 700 }}>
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

                        <strong className="num" style={{ minWidth: '6.5rem', textAlign: 'right' }}>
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

              <div
                style={{
                  marginTop: '1.5rem',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '1rem',
                }}
              >
                <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                  <Link className="btn" to="/books">Continue shopping</Link>
                  <button type="button" className="btn" onClick={clearCart}>
                    Clear cart
                  </button>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <p style={{ fontSize: '1.2rem', margin: '0 0 0.75rem' }}>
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
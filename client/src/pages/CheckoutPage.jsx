import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '../lib/auth.jsx';
import { useCart } from '../lib/cart.jsx';
import { cartService } from '../lib/CartService.js';
import { getPaymentStrategy } from '../lib/PaymentStrategy.js';
import { formatBDT, formatISBN } from '../data/catalogue.js';

// Same rule as process_checkout: digits with optional +, spaces or dashes, 8-20 characters.
const PHONE_PATTERN = '\\+?[0-9][0-9 \\-]{6,18}[0-9]';

export default function CheckoutPage() {
  const { user, role } = useAuth();
  const { items, subtotal, refreshCart, loaded, loading, error } = useCart();
  const navigate = useNavigate();

  const [shippingAddress, setShippingAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [accountNumber, setAccountNumber] = useState('');
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const errorRef = useRef(null);

  // Prefill the address and phone saved from the last order, without overwriting anything typed.
  useEffect(() => {
    if (role !== 'customer') return;
    let active = true;
    cartService.fetchDeliveryDetails(user?.id).then((saved) => {
      if (!active || !saved) return;
      if (saved.default_address) setShippingAddress((cur) => cur || saved.default_address);
      if (saved.phone) setPhone((cur) => cur || saved.phone);
    });
    return () => {
      active = false;
    };
  }, [user?.id, role]);

  // Move focus to a new error so keyboard and screen-reader users land on it.
  useEffect(() => {
    if (errorMsg) errorRef.current?.focus();
  }, [errorMsg]);

  // process_checkout refuses admins too; this only saves them filling in the form.
  if (role === 'admin') {
    return (
      <>
        <title>Checkout — Bookopedia</title>
        <section className="section">
          <div className="container cart-empty">
            <h1>Checkout</h1>
            <p className="board__lede">Store admins can&apos;t place orders in their own store. Sign in with a customer account to buy books.</p>
            <Link className="btn btn--red" to="/admin">Go to store admin</Link>
          </div>
        </section>
      </>
    );
  }

  if (!loaded || (error && items.length === 0)) {
    return (
      <>
        <title>Checkout — Bookopedia</title>
        <section className="section">
          <div className="container">
            <h1>Checkout</h1>
            {!loaded ? (
              <p className="lane__status" role="status">Loading your cart…</p>
            ) : (
              <div className="counter cart-empty" role="alert">
                <p>We couldn&apos;t load your cart. Check your connection and try again.</p>
                <button type="button" className="btn btn--red" onClick={refreshCart} disabled={loading}>
                  {loading ? 'Trying again…' : 'Try again'}
                </button>
              </div>
            )}
          </div>
        </section>
      </>
    );
  }

  if (items.length === 0) {
    return (
      <>
        <title>Checkout — Bookopedia</title>
        <section className="section">
          <div className="container cart-empty">
            <h1>Checkout</h1>
            <p className="board__lede">Your cart is empty. Add books before checking out.</p>
            <Link className="btn btn--red" to="/books">Browse books</Link>
          </div>
        </section>
      </>
    );
  }

  async function handlePlaceOrder(e) {
    e.preventDefault();
    setErrorMsg('');

    if (!shippingAddress.trim()) {
      setErrorMsg('Please enter your delivery address.');
      return;
    }

    setProcessing(true);
    try {
      // 1. Run selected Payment Strategy (Cash or Simulated Online API)
      const strategy = getPaymentStrategy(paymentMethod);
      const paymentResult = await strategy.pay({
        amount: subtotal,
        provider: 'Card or bKash (simulated)',
        accountNumber,
      });

      // 2. Execute atomic Supabase checkout RPC (deducts stock, saves order & invoice, clears cart)
      const receipt = await cartService.checkout({
        paymentMethod: paymentResult.paymentMethod,
        shippingAddress: shippingAddress.trim(),
        transactionId: paymentResult.transactionId,
        phone: phone.trim(),
      });

      // The order is already saved; a failed email must not block the receipt.
      cartService.sendInvoiceEmail(receipt.purchase_code).catch((err) => console.error('Invoice email failed:', err));

      await refreshCart();
      navigate(`/receipt/${receipt.purchase_code}`, { state: { justPlaced: true } });
    } catch (err) {
      setErrorMsg(err?.message || 'Checkout failed. Please try again.');
    } finally {
      setProcessing(false);
    }
  }

  return (
    <>
      <title>Checkout — Bookopedia</title>
      <section className="section">
        <div className="container">
          <h1>Checkout</h1>
          <p className="board__lede">
            Ordering as <strong>{user?.name || user?.email}</strong>
            {user?.name && <> · {user.email}</>}
          </p>

          <div className="checkout">
            <form className="board__form" onSubmit={handlePlaceOrder}>
              <h2>Delivery and payment</h2>

              <div className="field">
                <label className="field__label" htmlFor="checkout-address">Delivery address</label>
                <textarea
                  id="checkout-address"
                  className="field__input"
                  rows={3}
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  placeholder="House, Road, Area, City (e.g. Bashundhara R/A, Dhaka)"
                  autoComplete="street-address"
                  required
                />
              </div>

              <div className="field">
                <label className="field__label" htmlFor="checkout-phone">Phone number</label>
                <input
                  id="checkout-phone"
                  className="field__input"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. 01712 345678"
                  pattern={PHONE_PATTERN}
                  title="Digits only, with an optional + at the start, for example 01712 345678"
                  aria-describedby="checkout-phone-hint"
                  required
                />
                <small id="checkout-phone-hint" className="field__hint">
                  The courier calls this number before delivery. We save it with your address for next time.
                </small>
              </div>

              <fieldset className="pay-options">
                <legend>How will you pay?</legend>

                <label className="pay-option">
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="cash"
                    checked={paymentMethod === 'cash'}
                    onChange={() => setPaymentMethod('cash')}
                  />
                  <span><strong>Cash on delivery</strong> — pay the courier when your books arrive</span>
                </label>

                <label className="pay-option">
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="online"
                    checked={paymentMethod === 'online'}
                    onChange={() => setPaymentMethod('online')}
                  />
                  <span><strong>Card or bKash (demo)</strong> — a simulated payment: no money moves</span>
                </label>

                {paymentMethod === 'online' && (
                  <div className="pay-gateway">
                    <div className="field">
                      <label className="field__label" htmlFor="sim-account">
                        Demo payment number
                      </label>
                      <input
                        id="sim-account"
                        className="field__input"
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        value={accountNumber}
                        onChange={(e) => setAccountNumber(e.target.value)}
                        placeholder="e.g. 01700000001"
                        aria-describedby="sim-account-hint"
                        required={paymentMethod === 'online'}
                      />
                      <small id="sim-account-hint" className="field__hint">
                        Use a made-up number with at least 6 digits. Never enter real payment details.
                      </small>
                    </div>
                  </div>
                )}
              </fieldset>

              {errorMsg && (
                <p className="form-alert form-alert--error" role="alert" tabIndex={-1} ref={errorRef}>
                  {errorMsg}
                </p>
              )}

              <div className="checkout__actions">
                <button className="btn btn--red" type="submit" disabled={processing}>
                  {processing
                    ? paymentMethod === 'online'
                      ? 'Processing payment…'
                      : 'Placing your order…'
                    : `Place order (${formatBDT(subtotal)})`}
                </button>
                <Link className="btn" to="/cart">Back to cart</Link>
              </div>
            </form>

            <div className="counter">
              <h2>Order summary</h2>
              <ul className="summary-list">
                {items.map((item) => (
                  <li key={item.cart_item_id}>
                    <span>
                      {item.books.title} <strong>× {item.quantity}</strong>
                      {item.books.isbn && (
                        <span className="summary-list__edition num">
                          ISBN {formatISBN(item.books.isbn)}
                          {item.books.published_year && ` · ${item.books.published_year}`}
                        </span>
                      )}
                    </span>
                    <span className="num summary-list__price">{formatBDT(Number(item.books.price) * item.quantity)}</span>
                  </li>
                ))}
              </ul>
              <p className="summary-total">
                <span>Total</span>
                <span className="num">{formatBDT(subtotal)}</span>
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

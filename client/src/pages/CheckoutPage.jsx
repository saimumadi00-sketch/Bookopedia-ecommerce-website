import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '../lib/auth.jsx';
import { useCart } from '../lib/cart.jsx';
import { cartService } from '../lib/CartService.js';
import { getPaymentStrategy } from '../lib/PaymentStrategy.js';
import { formatBDT } from '../data/catalogue.js';

export default function CheckoutPage() {
  const { user } = useAuth();
  const { items, subtotal, refreshCart } = useCart();
  const navigate = useNavigate();

  const [shippingAddress, setShippingAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [provider, setProvider] = useState('SSLCommerz Sandbox');
  const [accountNumber, setAccountNumber] = useState('');
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (items.length === 0) {
    return (
      <>
        <title>Checkout — Bookopedia</title>
        <section className="section">
          <div className="container">
            <h1>Checkout</h1>
            <p className="board__lede">Your cart is empty. Add books before checking out.</p>
            <p style={{ marginTop: '1rem' }}>
              <Link className="btn btn--red" to="/books">Browse books</Link>
            </p>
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
        provider,
        accountNumber,
      });

      // 2. Execute atomic Supabase checkout RPC (deducts stock, saves order & invoice, clears cart)
      const receipt = await cartService.checkout({
        paymentMethod: paymentResult.paymentMethod,
        shippingAddress: shippingAddress.trim(),
        transactionId: paymentResult.transactionId,
      });

      await refreshCart();
      navigate(`/receipt/${receipt.purchase_code}`, { state: { receipt } });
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
            Ordering as <strong>{user?.name || user?.email}</strong> ({user?.email})
          </p>

          {errorMsg && <p className="form-alert form-alert--error" role="alert">{errorMsg}</p>}

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
              gap: '2rem',
              marginTop: '1.5rem',
              alignItems: 'start',
            }}
          >
            <form className="board__form" onSubmit={handlePlaceOrder}>
              <h2>Delivery &amp; Payment</h2>

              <div className="field">
                <label className="field__label" htmlFor="checkout-address">Delivery address</label>
                <textarea
                  id="checkout-address"
                  className="field__input"
                  rows={3}
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  placeholder="House, Road, Area, City (e.g. Bashundhara R/A, Dhaka)"
                  required
                />
              </div>

              <fieldset style={{ border: '1px solid rgba(0,0,0,0.18)', padding: '1rem', borderRadius: '6px', marginBottom: '1rem' }}>
                <legend style={{ fontWeight: 700, padding: '0 0.4rem' }}>Payment Option</legend>

                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.65rem', cursor: 'pointer' }}>
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="cash"
                    checked={paymentMethod === 'cash'}
                    onChange={() => setPaymentMethod('cash')}
                  />
                  <span><strong>Cash on Delivery (COD)</strong> — Pay in cash when books arrive</span>
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="online"
                    checked={paymentMethod === 'online'}
                    onChange={() => setPaymentMethod('online')}
                  />
                  <span><strong>Online Payment (Simulated Gateway)</strong> — Instant confirmation</span>
                </label>

                {paymentMethod === 'online' && (
                  <div style={{ marginTop: '1rem', paddingTop: '0.85rem', borderTop: '1px dashed rgba(0,0,0,0.2)' }}>
                    <div className="field">
                      <label className="field__label" htmlFor="sim-provider">Simulated Gateway</label>
                      <select
                        id="sim-provider"
                        className="field__input"
                        value={provider}
                        onChange={(e) => setProvider(e.target.value)}
                      >
                        <option value="SSLCommerz Sandbox">SSLCommerz Sandbox</option>
                        <option value="bKash Merchant Sim">bKash Merchant Sandbox</option>
                        <option value="Nagad Checkout Sim">Nagad Checkout Sandbox</option>
                        <option value="Visa / Mastercard Sim">Visa / Mastercard Sandbox</option>
                      </select>
                    </div>

                    <div className="field">
                      <label className="field__label" htmlFor="sim-account">
                        Test Card / Wallet Number
                      </label>
                      <input
                        id="sim-account"
                        className="field__input"
                        type="text"
                        value={accountNumber}
                        onChange={(e) => setAccountNumber(e.target.value)}
                        placeholder="e.g. 01700000001 or 4111222233334444"
                        required={paymentMethod === 'online'}
                      />
                      <small style={{ display: 'block', marginTop: '0.35rem', opacity: 0.75 }}>
                        Simulated payment API — no real funds are charged. (Numbers ending in 0000 simulate a declined transaction.)
                      </small>
                    </div>
                  </div>
                )}
              </fieldset>

              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <button className="btn btn--red" type="submit" disabled={processing}>
                  {processing
                    ? paymentMethod === 'online'
                      ? 'Contacting Payment API…'
                      : 'Placing Order…'
                    : `Confirm Order (${formatBDT(subtotal)})`}
                </button>
                <Link className="btn" to="/cart">Back to cart</Link>
              </div>
            </form>

            <div className="counter" style={{ padding: '1.5rem' }}>
              <h2 style={{ marginTop: 0 }}>Order Summary</h2>
              <ul style={{ listStyle: 'none', padding: 0, margin: '1rem 0' }}>
                {items.map((item) => (
                  <li
                    key={item.cart_item_id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: '0.75rem',
                      padding: '0.5rem 0',
                      borderBottom: '1px solid rgba(0,0,0,0.08)',
                    }}
                  >
                    <span>
                      {item.books.title} <strong>× {item.quantity}</strong>
                    </span>
                    <span className="num">{formatBDT(Number(item.books.price) * item.quantity)}</span>
                  </li>
                ))}
              </ul>
              <p style={{ fontSize: '1.2rem', display: 'flex', justifyContent: 'space-between', marginBottom: 0 }}>
                <strong>Total Payable</strong>
                <strong className="num">{formatBDT(subtotal)}</strong>
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
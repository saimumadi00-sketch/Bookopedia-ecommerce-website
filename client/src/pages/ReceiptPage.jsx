import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { cartService } from '../lib/CartService.js';
import { formatBDT } from '../data/catalogue.js';
import OrderFlags, { stageIndex } from '../components/OrderFlags.jsx';

export default function ReceiptPage() {
  const { purchaseCode } = useParams();
  const location = useLocation();
  const [receipt, setReceipt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMsg('');
    setReceipt(null);
    cartService
      .fetchOrderByCode(purchaseCode)
      .then((order) => {
        if (!active) return;
        setReceipt({
          ...order,
          items: (order.order_items || []).map((it) => ({
            title: it.book_title,
            unit_price: it.unit_price,
            quantity: it.quantity,
            subtotal: it.subtotal,
          })),
        });
      })
      .catch((err) => {
        if (active) setErrorMsg(err?.message || 'Could not load invoice receipt.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [purchaseCode]);

  if (loading || (receipt && receipt.purchase_code !== purchaseCode)) {
    return (
      <section className="section">
        <div className="container"><p className="lane__status" role="status">Loading your invoice…</p></div>
      </section>
    );
  }

  if (errorMsg || !receipt) {
    if (errorMsg) console.error('Receipt load failed:', errorMsg);
    return (
      <section className="section">
        <div className="container cart-empty">
          <h1>We couldn&apos;t find this invoice</h1>
          <p className="board__lede">Check the order code, or open the order from your dashboard.</p>
          <Link className="btn btn--red" to="/dashboard">Go to my orders</Link>
        </div>
      </section>
    );
  }

  const formattedDate = new Date(receipt.created_at).toLocaleString('en-BD', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const isCash = receipt.payment_method !== 'online';
  const cashPaid = isCash && receipt.payment_status === 'paid';
  const orderStatus = receipt.order_status
    ? receipt.order_status.charAt(0).toUpperCase() + receipt.order_status.slice(1)
    : null;

  return (
    <>
      <title>{`Invoice ${receipt.purchase_code} — Bookopedia`}</title>
      <section className="section">
        <div className="container receipt">
          {location.state?.justPlaced && !cashPaid && (
            <div className="receipt__placed" role="status">
              <p className="receipt__placed-title">Order placed. Thank you, {receipt.customer_name?.split(' ')[0]}.</p>
              <p>
                {isCash
                  ? <>Have <strong className="num">{formatBDT(receipt.total_amount)}</strong> ready for the courier. </>
                  : <>Your demo payment went through. </>}
                You can follow this order from your dashboard.
              </p>
            </div>
          )}
          <div className="counter">
            <div className="receipt__head">
              <div>
                <h1 className="receipt__title">Invoice</h1>
                <p className="receipt__code num">{receipt.purchase_code}</p>
              </div>
              <div className="receipt__meta">
                <p><strong>Ordered:</strong> {formattedDate}</p>
                {orderStatus && <p><strong>Order status:</strong> {orderStatus}</p>}
                <p>
                  <strong>Payment:</strong>{' '}
                  {isCash ? (cashPaid ? 'Paid on delivery' : 'Due on delivery') : 'Paid (simulated)'}
                </p>
              </div>
            </div>

            <div className="receipt__route">
              <h2 className="receipt__label">Where your order is</h2>
              <OrderFlags current={stageIndex(receipt.order_status)} compact label="Order progress" />
            </div>

            <div className="receipt__parties">
              <div>
                <p className="receipt__label">Billed to</p>
                <p className="receipt__name">{receipt.customer_name}</p>
                {receipt.customer_email && <p className="receipt__small">{receipt.customer_email}</p>}
                {receipt.customer_phone && <p className="receipt__small num">{receipt.customer_phone}</p>}
              </div>
              <div>
                <p className="receipt__label">Payment and delivery</p>
                <p className="receipt__small">
                  <strong>{isCash ? 'Cash on delivery' : 'Card or bKash: simulated, no money moved'}</strong>
                </p>
                {receipt.transaction_id && (
                  <p className="receipt__small num">Demo reference: {receipt.transaction_id}</p>
                )}
                {receipt.shipping_address && (
                  <p className="receipt__small">Deliver to: {receipt.shipping_address}</p>
                )}
              </div>
            </div>

            <div className="receipt__scroll">
            <table className="receipt__table">
              <thead>
                <tr>
                  <th>Book</th>
                  <th>Unit price</th>
                  <th>Qty</th>
                  <th>Subtotal</th>
                </tr>
              </thead>
              <tbody>
                {(receipt.items || []).map((item, idx) => (
                  <tr key={idx}>
                    <td>{item.title}</td>
                    <td className="num">{formatBDT(item.unit_price)}</td>
                    <td className="num">{item.quantity}</td>
                    <td className="num">{formatBDT(item.subtotal)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3} className="receipt__total-label">
                    {isCash ? (cashPaid ? 'Total paid' : 'Total due on delivery') : 'Total paid (simulated)'}
                  </td>
                  <td className="num">{formatBDT(receipt.total_amount)}</td>
                </tr>
              </tfoot>
            </table>
            </div>

            <div className="receipt__actions">
              <button type="button" className="btn btn--red" onClick={() => window.print()}>
                Print or save as PDF
              </button>
              <div>
                <Link className="btn" to="/dashboard">View my orders</Link>
                <Link className="btn" to="/books">Continue shopping</Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { cartService } from '../lib/CartService.js';
import { formatBDT } from '../data/catalogue.js';

export default function ReceiptPage() {
  const { purchaseCode } = useParams();
  const location = useLocation();
  const [receipt, setReceipt] = useState(location.state?.receipt || null);
  const [loading, setLoading] = useState(!location.state?.receipt);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (receipt && receipt.purchase_code === purchaseCode) return;
    let active = true;
    setLoading(true);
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
  }, [purchaseCode, receipt]);

  if (loading) {
    return (
      <section className="section">
        <div className="container"><p className="lane__status">Loading invoice receipt…</p></div>
      </section>
    );
  }

  if (errorMsg || !receipt) {
    return (
      <section className="section">
        <div className="container">
          <h1>Invoice Not Found</h1>
          <p className="form-alert form-alert--error">{errorMsg || 'Invalid purchase code.'}</p>
          <Link className="btn btn--red" to="/dashboard">Go to Dashboard</Link>
        </div>
      </section>
    );
  }

  const formattedDate = new Date(receipt.created_at).toLocaleString('en-BD', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  return (
    <>
      <title>{`Invoice ${receipt.purchase_code} — Bookopedia`}</title>
      <section className="section">
        <div className="container" style={{ maxWidth: '720px' }}>
          <div className="counter" style={{ padding: '2rem', background: '#fff' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem', borderBottom: '2px solid #1b1b1b', paddingBottom: '1rem' }}>
              <div>
                <p style={{ margin: 0, textTransform: 'uppercase', letterSpacing: '0.08em', fontSize: '0.8rem', fontWeight: 700 }}>
                  Bookopedia Official Invoice Receipt
                </p>
                <h1 style={{ margin: '0.25rem 0 0', fontSize: '1.75rem' }} className="num">
                  {receipt.purchase_code}
                </h1>
              </div>
              <div style={{ textAlign: 'right' }}>
                <p style={{ margin: 0 }}><strong>Date:</strong> {formattedDate}</p>
                <p style={{ margin: '0.25rem 0 0' }}>
                  <strong>Status:</strong>{' '}
                  <span style={{ textTransform: 'uppercase', fontWeight: 700 }}>
                    {receipt.payment_status === 'paid' ? 'PAID (ONLINE)' : 'CASH ON DELIVERY'}
                  </span>
                </p>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem', margin: '1.25rem 0', paddingBottom: '1rem', borderBottom: '1px solid rgba(0,0,0,0.12)' }}>
              <div>
                <p style={{ margin: 0, fontSize: '0.85rem', opacity: 0.7 }}>Billed To (Customer Name)</p>
                <p style={{ margin: '0.2rem 0 0', fontWeight: 700, fontSize: '1.1rem' }}>{receipt.customer_name}</p>
                {receipt.customer_email && <p style={{ margin: '0.15rem 0 0', fontSize: '0.9rem' }}>{receipt.customer_email}</p>}
              </div>
              <div>
                <p style={{ margin: 0, fontSize: '0.85rem', opacity: 0.7 }}>Payment &amp; Delivery</p>
                <p style={{ margin: '0.2rem 0 0' }}>
                  Method: <strong>{receipt.payment_method === 'online' ? 'Online Payment' : 'Cash on Delivery'}</strong>
                </p>
                {receipt.transaction_id && (
                  <p style={{ margin: '0.15rem 0 0', fontSize: '0.85rem' }} className="num">
                    Txn ID: {receipt.transaction_id}
                  </p>
                )}
                {receipt.shipping_address && (
                  <p style={{ margin: '0.2rem 0 0', fontSize: '0.9rem' }}>Address: {receipt.shipping_address}</p>
                )}
              </div>
            </div>

            <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '1rem' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #1b1b1b', textAlign: 'left' }}>
                  <th style={{ padding: '0.6rem 0.25rem' }}>Book Title</th>
                  <th style={{ padding: '0.6rem 0.25rem', textAlign: 'right' }}>Unit Price</th>
                  <th style={{ padding: '0.6rem 0.25rem', textAlign: 'center' }}>Qty</th>
                  <th style={{ padding: '0.6rem 0.25rem', textAlign: 'right' }}>Subtotal</th>
                </tr>
              </thead>
              <tbody>
                {(receipt.items || []).map((item, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid rgba(0,0,0,0.1)' }}>
                    <td style={{ padding: '0.65rem 0.25rem', fontWeight: 600 }}>{item.title}</td>
                    <td style={{ padding: '0.65rem 0.25rem', textAlign: 'right' }} className="num">{formatBDT(item.unit_price)}</td>
                    <td style={{ padding: '0.65rem 0.25rem', textAlign: 'center' }} className="num">{item.quantity}</td>
                    <td style={{ padding: '0.65rem 0.25rem', textAlign: 'right' }} className="num">{formatBDT(item.subtotal)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3} style={{ padding: '1rem 0.25rem 0.25rem', textAlign: 'right', fontWeight: 700, fontSize: '1.1rem' }}>
                    Grand Total:
                  </td>
                  <td style={{ padding: '1rem 0.25rem 0.25rem', textAlign: 'right', fontWeight: 700, fontSize: '1.2rem' }} className="num">
                    {formatBDT(receipt.total_amount)}
                  </td>
                </tr>
              </tfoot>
            </table>

            <div style={{ marginTop: '2rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap', justifyContent: 'space-between' }}>
              <button type="button" className="btn btn--red" onClick={() => window.print()}>
                Print / Save PDF Invoice
              </button>
              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <Link className="btn" to="/dashboard">View My Orders</Link>
                <Link className="btn" to="/books">Continue Shopping</Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
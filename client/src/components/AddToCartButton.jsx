import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useAuth } from '../lib/auth.jsx';
import { useCart } from '../lib/cart.jsx';

export default function AddToCartButton({ book, quantity = 1, compact = false }) {
  const { user, canShop } = useAuth();
  const { addItem } = useCart();
  const navigate = useNavigate();
  const location = useLocation();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');

  if (!canShop) return null;

  const bookId = book?.book_id ?? book?.id;
  const stock = Number(book?.stock ?? book?.stock_qty ?? 0);
  const outOfStock = stock <= 0;

  async function handleAdd(e) {
    e.preventDefault();
    e.stopPropagation();

    if (!user) {
      navigate('/login', { state: { from: location.pathname + location.search } });
      return;
    }

    if (!bookId || outOfStock) return;

    setBusy(true);
    setFeedback('');
    try {
      await addItem(bookId, quantity);
      setFeedback('Added!');
      setTimeout(() => setFeedback(''), 1800);
    } catch (err) {
      setFeedback(err?.message || 'Error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', marginTop: compact ? '0.6rem' : 0 }}>
      <button
        type="button"
        className={`btn btn--red ${compact ? 'btn--sm' : ''}`}
        disabled={outOfStock || busy}
        onClick={handleAdd}
      >
        {outOfStock ? 'Out of stock' : busy ? 'Adding…' : feedback || 'Add to cart'}
      </button>
    </div>
  );
}

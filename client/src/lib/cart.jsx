import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './auth.jsx';
import { cartService } from './CartService.js';

const CartContext = createContext(null);

export function CartProvider({ children }) {
  const { user, canShop } = useAuth();
  const customer = canShop ? user : null;
  return <AccountCart key={customer?.id} user={customer}>{children}</AccountCart>;
}

function AccountCart({ user, children }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // which user's cart has finished its first fetch: until it matches, "empty" means "not loaded yet"
  const [loadedFor, setLoadedFor] = useState(null);

  const refreshCart = useCallback(async () => {
    if (!user?.id) {
      setItems([]);
      return;
    }
    setLoading(true);
    try {
      const rows = await cartService.fetchCart(user.id);
      setItems(rows);
      setError('');
    } catch (err) {
      console.error('Failed to load cart:', err);
      setError(err?.message || 'Could not load your cart.');
    } finally {
      setLoading(false);
      setLoadedFor(user.id);
    }
  }, [user?.id]);

  // Profile-wise sync: reloads automatically whenever the logged-in profile changes
  useEffect(() => {
    refreshCart();
  }, [refreshCart]);

  const addItem = useCallback(
    async (bookId, quantity = 1) => {
      if (!user?.id) {
        throw new Error('Please sign in to add books to your cart.');
      }
      await cartService.addToCart(user.id, bookId, quantity);
      await refreshCart();
    },
    [user?.id, refreshCart]
  );

  const updateItemQuantity = useCallback(
    async (cartItemId, quantity) => {
      await cartService.updateQuantity(cartItemId, quantity);
      await refreshCart();
    },
    [refreshCart]
  );

  const removeItem = useCallback(
    async (cartItemId) => {
      await cartService.removeFromCart(cartItemId);
      await refreshCart();
    },
    [refreshCart]
  );

  const clearCart = useCallback(async () => {
    if (!user?.id) return;
    await cartService.clearCart(user.id);
    setItems([]);
  }, [user?.id]);

  const itemCount = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items]
  );

  const subtotal = useMemo(
    () => items.reduce((sum, item) => sum + Number(item.books?.price || 0) * item.quantity, 0),
    [items]
  );

  const loaded = Boolean(user?.id) && loadedFor === user.id;
  // stable object: consumers (header count, pages) re-render only when cart state actually changes
  const value = useMemo(
    () => ({
      items,
      loading,
      loaded,
      error,
      itemCount,
      subtotal,
      refreshCart,
      addItem,
      updateItemQuantity,
      removeItem,
      clearCart,
    }),
    [items, loading, loaded, error, itemCount, subtotal, refreshCart, addItem, updateItemQuantity, removeItem, clearCart]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export const useCart = () => useContext(CartContext);

// FILE: lib/CartService.js — the cart and order service (Phase 2 design), kept as the project's Singleton example.
// Design patterns:
//   - Singleton: private static #instance plus getInstance(); the whole app shares one `cartService`.
//   - Service layer / Repository-like: wraps the cart_items and orders tables and the database functions behind methods.
// Connected to: showcase/Checkout.jsx calls cartService.sendInvoiceEmail(...) after a successful checkout.
//   That is the only method the live website still calls. The other methods are the earlier Phase 2 implementation:
//   the live store now goes through showcase/store.jsx, which calls the store_* database functions (store_cart, store_checkout,
//   store_transition). process_checkout was revoked by migration 20261217010000, so checkout() below no longer works if called.
// Documented in docs/demo-report.md §2.1 (Singleton).

// The shared Supabase client.
import { supabase } from './supabase.js';

// CartService class (Singleton).
class CartService {
  // Private static slot for the one instance.
  static #instance = null;

  // Constructor: return the existing instance if there is one (enforces a single object).
  constructor() {
    // Already created?
    if (CartService.#instance) {
      // Give back the existing object.
      return CartService.#instance;
    }
    // First creation: remember it.
    CartService.#instance = this;
  }

  // getInstance: the standard Singleton accessor, creating the instance on first use.
  static getInstance() {
    // Not created yet?
    if (!CartService.#instance) {
      // Create it once.
      CartService.#instance = new CartService();
    }
    // Always the same object.
    return CartService.#instance;
  }

  // fetchCart (Phase 2, not called by live pages): the user's cart lines with each book's details.
  async fetchCart(userId) {
    // Signed out → empty cart.
    if (!userId) return [];
    // SELECT cart lines joined to books (PostgREST embedded join through the book_id foreign key).
    const { data, error } = await supabase
      // The cart table.
      .from('cart_items')
      // Columns to return, plus a nested `books` object for each line.
      .select(`
        cart_item_id,
        book_id,
        quantity,
        created_at,
        books (
          book_id,
          title,
          author,
          isbn,
          published_year,
          price,
          stock_qty
        )
      `)
      // Only this user's lines.
      .eq('user_id', userId)
      // Oldest first, so lines stay in the order they were added.
      .order('created_at', { ascending: true });

    // Turn the database error into a plain Error.
    if (error) throw new Error(error.message);
    // Drop lines whose book no longer exists.
    return (data || []).filter((row) => row.books);
  }

  // addToCart (Phase 2, not called): add `quantity` copies, merging with an existing line.
  async addToCart(userId, bookId, quantity = 1) {
    // Must be signed in.
    if (!userId) throw new Error('Please sign in to add books to your cart.');
    // Must be positive.
    if (quantity <= 0) throw new Error('Quantity must be at least 1.');

    // Is this book already in the cart?
    const { data: existing, error: fetchErr } = await supabase
      // Cart table.
      .from('cart_items')
      // Need the id and the current quantity.
      .select('cart_item_id, quantity')
      // This user…
      .eq('user_id', userId)
      // …and this book.
      .eq('book_id', bookId)
      // 0 or 1 row.
      .maybeSingle();

    // Lookup failed.
    if (fetchErr) throw new Error(fetchErr.message);

    // Already there → increase the quantity.
    if (existing) {
      // Old quantity + added quantity.
      const nextQty = existing.quantity + quantity;
      // UPDATE that line.
      const { error: updateErr } = await supabase
        // Cart table.
        .from('cart_items')
        // New quantity and a fresh timestamp.
        .update({ quantity: nextQty, updated_at: new Date().toISOString() })
        // Only that line.
        .eq('cart_item_id', existing.cart_item_id);

      // Update failed.
      if (updateErr) throw new Error(updateErr.message);
    // Not there → insert a new line.
    } else {
      // INSERT a cart line.
      const { error: insertErr } = await supabase
        // Cart table.
        .from('cart_items')
        // New row.
        .insert({ user_id: userId, book_id: bookId, quantity });

      // Insert failed.
      if (insertErr) throw new Error(insertErr.message);
    }
  }

  // updateQuantity (Phase 2, not called): set a line's quantity; 0 or less removes the line.
  async updateQuantity(cartItemId, quantity) {
    // Zero → remove instead.
    if (quantity <= 0) {
      // Reuse removeFromCart.
      return this.removeFromCart(cartItemId);
    }
    // UPDATE the quantity.
    const { error } = await supabase
      // Cart table.
      .from('cart_items')
      // New values.
      .update({ quantity, updated_at: new Date().toISOString() })
      // That line.
      .eq('cart_item_id', cartItemId);

    // Report failure.
    if (error) throw new Error(error.message);
  }

  // removeFromCart (Phase 2, not called): delete one cart line.
  async removeFromCart(cartItemId) {
    // DELETE the line.
    const { error } = await supabase
      // Cart table.
      .from('cart_items')
      // Delete operation.
      .delete()
      // That line.
      .eq('cart_item_id', cartItemId);

    // Report failure.
    if (error) throw new Error(error.message);
  }

  // clearCart (Phase 2, not called): delete every line for a user.
  async clearCart(userId) {
    // Nothing to do when signed out.
    if (!userId) return;
    // DELETE all of the user's lines.
    const { error } = await supabase
      // Cart table.
      .from('cart_items')
      // Delete operation.
      .delete()
      // All lines of this user.
      .eq('user_id', userId);

    // Report failure.
    if (error) throw new Error(error.message);
  }

  // checkout (Phase 2, not called): called the process_checkout database function. Replaced by store_checkout;
  // process_checkout's EXECUTE permission was revoked in migration 20261217010000.
  async checkout({ paymentMethod, shippingAddress, transactionId = null, phone = null }) {
    // Remote procedure call to the old database function.
    const { data, error } = await supabase.rpc('process_checkout', {
      // 'cash' or 'online'.
      p_payment_method: paymentMethod,
      // Delivery address text.
      p_shipping_address: shippingAddress,
      // Gateway reference (simulated).
      p_transaction_id: transactionId,
      // Contact phone.
      p_phone: phone,
    });

    // Report failure.
    if (error) throw new Error(error.message);
    // The new order's data.
    return data;
  }

  // Saved delivery details from the last order (migration 20261207000000); null when none saved or on error.
  // fetchDeliveryDetails (Phase 2, not called).
  async fetchDeliveryDetails(userId) {
    // No user → nothing saved.
    if (!userId) return null;
    // SELECT phone, default_address FROM profiles WHERE id = userId.
    const { data, error } = await supabase
      // Profiles table.
      .from('profiles')
      // The two saved fields.
      .select('phone, default_address')
      // This user.
      .eq('id', userId)
      // 0 or 1 row.
      .maybeSingle();
    // On error, behave as "nothing saved".
    return error ? null : data;
  }

  // fetchOrders (Phase 2, not called): the user's orders with their line items, newest first.
  async fetchOrders(userId) {
    // No user → none.
    if (!userId) return [];
    // SELECT orders plus nested order_items.
    const { data, error } = await supabase
      // Orders table.
      .from('orders')
      // Every order column and every line-item column.
      .select(`
        *,
        order_items (*)
      `)
      // This user's orders.
      .eq('user_id', userId)
      // Newest first.
      .order('created_at', { ascending: false });

    // Report failure.
    if (error) throw new Error(error.message);
    // Rows or an empty list.
    return data || [];
  }

  // sendInvoiceEmail (LIVE): asks the send-invoice Edge Function to email the receipt for this order.
  async sendInvoiceEmail(purchaseCode) {
    // POST to supabase/functions/send-invoice; the SDK attaches the user's access token automatically.
    const { error } = await supabase.functions.invoke('send-invoice', { body: { purchase_code: purchaseCode } });
    // Checkout.jsx catches this and shows "Invoice email could not be sent" (the order itself is still placed).
    if (error) throw new Error(error.message);
  }

  // fetchOrderByCode (Phase 2, not called): one order by its receipt code (e.g. BKP-20261218-1A2B3C4D).
  async fetchOrderByCode(purchaseCode) {
    // SELECT the order and its lines.
    const { data, error } = await supabase
      // Orders table.
      .from('orders')
      // Order and nested lines.
      .select(`
        *,
        order_items (*)
      `)
      // Match the receipt code.
      .eq('purchase_code', purchaseCode)
      // Exactly one row expected (errors if none).
      .single();

    // Report failure.
    if (error) throw new Error(error.message);
    // The order.
    return data;
  }

  // fetchAllOrders (Phase 2, not called): every order (Row Level Security limits non-admins to their own).
  async fetchAllOrders() {
    // SELECT all orders and their lines.
    const { data, error } = await supabase
      // Orders table.
      .from('orders')
      // Order and nested lines.
      .select(`
        *,
        order_items (*)
      `)
      // Newest first.
      .order('created_at', { ascending: false });

    // Report failure.
    if (error) throw new Error(error.message);
    // Rows or an empty list.
    return data || [];
  }

  // Admin only; the database function checks the role (migration 20261208000000).
  // setOrderStatus (Phase 2, not called): replaced by the store_transition database function.
  async setOrderStatus(orderId, status) {
    // Remote procedure call to the older admin function.
    const { error } = await supabase.rpc('admin_set_order_status', { p_order_id: orderId, p_status: status });
    // Report failure.
    if (error) throw new Error(error.message);
  }
}

// The single shared instance (Singleton), created when this module is first imported.
export const cartService = CartService.getInstance();
// The class itself, exported for documentation and tests.
export default CartService;
import { supabase } from './supabase.js';

class CartService {
  static #instance = null;

  constructor() {
    if (CartService.#instance) {
      return CartService.#instance;
    }
    CartService.#instance = this;
  }

  static getInstance() {
    if (!CartService.#instance) {
      CartService.#instance = new CartService();
    }
    return CartService.#instance;
  }

  async fetchCart(userId) {
    if (!userId) return [];
    const { data, error } = await supabase
      .from('cart_items')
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
      .eq('user_id', userId)
      .order('created_at', { ascending: true });

    if (error) throw new Error(error.message);
    return (data || []).filter((row) => row.books);
  }

  async addToCart(userId, bookId, quantity = 1) {
    if (!userId) throw new Error('Please sign in to add books to your cart.');
    if (quantity <= 0) throw new Error('Quantity must be at least 1.');

    const { data: existing, error: fetchErr } = await supabase
      .from('cart_items')
      .select('cart_item_id, quantity')
      .eq('user_id', userId)
      .eq('book_id', bookId)
      .maybeSingle();

    if (fetchErr) throw new Error(fetchErr.message);

    if (existing) {
      const nextQty = existing.quantity + quantity;
      const { error: updateErr } = await supabase
        .from('cart_items')
        .update({ quantity: nextQty, updated_at: new Date().toISOString() })
        .eq('cart_item_id', existing.cart_item_id);

      if (updateErr) throw new Error(updateErr.message);
    } else {
      const { error: insertErr } = await supabase
        .from('cart_items')
        .insert({ user_id: userId, book_id: bookId, quantity });

      if (insertErr) throw new Error(insertErr.message);
    }
  }

  async updateQuantity(cartItemId, quantity) {
    if (quantity <= 0) {
      return this.removeFromCart(cartItemId);
    }
    const { error } = await supabase
      .from('cart_items')
      .update({ quantity, updated_at: new Date().toISOString() })
      .eq('cart_item_id', cartItemId);

    if (error) throw new Error(error.message);
  }

  async removeFromCart(cartItemId) {
    const { error } = await supabase
      .from('cart_items')
      .delete()
      .eq('cart_item_id', cartItemId);

    if (error) throw new Error(error.message);
  }

  async clearCart(userId) {
    if (!userId) return;
    const { error } = await supabase
      .from('cart_items')
      .delete()
      .eq('user_id', userId);

    if (error) throw new Error(error.message);
  }

  async checkout({ paymentMethod, shippingAddress, transactionId = null, phone = null }) {
    const { data, error } = await supabase.rpc('process_checkout', {
      p_payment_method: paymentMethod,
      p_shipping_address: shippingAddress,
      p_transaction_id: transactionId,
      p_phone: phone,
    });

    if (error) throw new Error(error.message);
    return data;
  }

  // Saved delivery details from the last order (migration 20261207000000); null when none saved or on error.
  async fetchDeliveryDetails(userId) {
    if (!userId) return null;
    const { data, error } = await supabase
      .from('profiles')
      .select('phone, default_address')
      .eq('id', userId)
      .maybeSingle();
    return error ? null : data;
  }

  async fetchOrders(userId) {
    if (!userId) return [];
    const { data, error } = await supabase
      .from('orders')
      .select(`
        *,
        order_items (*)
      `)
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) throw new Error(error.message);
    return data || [];
  }

  async sendInvoiceEmail(purchaseCode) {
    const { error } = await supabase.functions.invoke('send-invoice', { body: { purchase_code: purchaseCode } });
    if (error) throw new Error(error.message);
  }

  async fetchOrderByCode(purchaseCode) {
    const { data, error } = await supabase
      .from('orders')
      .select(`
        *,
        order_items (*)
      `)
      .eq('purchase_code', purchaseCode)
      .single();

    if (error) throw new Error(error.message);
    return data;
  }

  async fetchAllOrders() {
    const { data, error } = await supabase
      .from('orders')
      .select(`
        *,
        order_items (*)
      `)
      .order('created_at', { ascending: false });

    if (error) throw new Error(error.message);
    return data || [];
  }

  // Admin only; the database function checks the role (migration 20261208000000).
  async setOrderStatus(orderId, status) {
    const { error } = await supabase.rpc('admin_set_order_status', { p_order_id: orderId, p_status: status });
    if (error) throw new Error(error.message);
  }
}

export const cartService = CartService.getInstance();
export default CartService;
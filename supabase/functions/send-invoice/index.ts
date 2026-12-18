// Emails the invoice for one order to the customer who placed it.
// Called by the client right after checkout with { purchase_code }.
// Secrets: RESEND_API_KEY (required), INVOICE_FROM, SITE_URL (optional).
// FILE: supabase/functions/send-invoice/index.ts — a Supabase Edge Function (runs on Deno at Supabase, not in the browser).
// Design patterns:
//   - Serverless function / Backend-for-Frontend: a small server endpoint for work the browser must not do itself
//     (it holds the email API key and the service-role key).
//   - Guard clauses: each check returns an error response early (method, token, config, input, role, ownership).
//   - Idempotency: invoice_sent_at is claimed atomically, plus an Idempotency-Key for Resend, so an order gets at most one email.
//   - Compensating action: if sending fails, release() clears the claim so the email can be retried.
// Connected to: client/src/lib/CartService.js sendInvoiceEmail() (called from showcase/Checkout.jsx after checkout),
//   the orders/order_items tables, the store_role() database function, and the Resend email API.

// Supabase client for Deno (loaded from npm).
import { createClient } from 'npm:@supabase/supabase-js@2';

// CORS headers so the browser (on another domain) may call this function.
const cors = {
  // Any origin may call it (it still requires a valid signed-in token).
  'Access-Control-Allow-Origin': '*',
  // Headers the Supabase SDK sends.
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// json: build a JSON HTTP response with the CORS headers.
const json = (body: unknown, status = 200) =>
  // Serialise the body and set the status and headers.
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// esc: HTML-escape text before putting it in the email (prevents HTML injection through names, titles or addresses).
const esc = (s: unknown) =>
  // Replace the five special HTML characters with entities.
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

// bdt: format taka with South Asian digit grouping.
const bdt = (n: number) => `৳${Number(n).toLocaleString('en-IN')}`;

// The HTTP handler: Deno.serve calls this for every request.
Deno.serve(async (req) => {
  // CORS preflight: the browser asks permission first; answer OK.
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  // Only POST is allowed.
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  // Extract the user's access token from "Authorization: Bearer <token>".
  const token = req.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  // No token → not signed in.
  if (!token) return json({ error: 'Sign in required' }, 401);

  // The email provider's secret key (stored as a Supabase secret, never sent to the browser).
  const apiKey = Deno.env.get('RESEND_API_KEY');
  // Not configured → server-side error.
  if (!apiKey) return json({ error: 'Email is not configured' }, 500);

  // Read { purchase_code } from the request body (bad JSON → null).
  const purchase_code = (await req.json().catch(() => null))?.purchase_code;
  // Must be a non-empty string.
  if (typeof purchase_code !== 'string' || !purchase_code.trim()) return json({ error: 'purchase_code is required' }, 400);

  // Admins can read every order. Only the buyer can trigger an invoice.
  // A client acting AS THE USER (their token), so Row Level Security applies to every query below.
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    // Forward the user's Authorization header.
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  // Verify the token with Supabase Auth and get the user.
  const { data: { user }, error: authError } = await supabase.auth.getUser(token);
  // Invalid or expired token.
  if (authError || !user) return json({ error: 'Sign in required' }, 401);
  // store_role() returns 'customer', 'admin', or null for suspended accounts.
  const { data: role, error: roleError } = await supabase.rpc('store_role');
  // Could not check.
  if (roleError) return json({ error: 'Cannot verify account' }, 500);
  // Only active customers get invoices.
  if (role !== 'customer') return json({ error: 'Active customer account required' }, 403);
  // Load the order with its lines — only if it belongs to this user.
  const { data: order, error } = await supabase
    // Orders table.
    .from('orders')
    // Order columns plus nested line items.
    .select('*, order_items (*)')
    // This receipt code…
    .eq('purchase_code', purchase_code)
    // …owned by this user.
    .eq('user_id', user.id)
    // 0 or 1 row.
    .maybeSingle();
  // Database error.
  if (error) return json({ error: 'Cannot load invoice' }, 500);
  // Not found or not theirs.
  if (!order) return json({ error: 'Order not found' }, 404);
  // Extra safety: the order's email must match the account's email.
  if (!user.email || order.customer_email?.toLowerCase() !== user.email.toLowerCase()) {
    // Refuse to email a different address.
    return json({ error: 'Invoice email does not match your account' }, 422);
  }

  // One email per order: claim it atomically; the service role is needed because users cannot update orders.
  // Service-role client (bypasses Row Level Security); used only for this one update.
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  // UPDATE … SET invoice_sent_at = now WHERE order_id = … AND invoice_sent_at IS NULL — only one request can win.
  const { data: claimed, error: claimError } = await admin
    // Orders table.
    .from('orders')
    // Mark as sent.
    .update({ invoice_sent_at: new Date().toISOString() })
    // This order…
    .eq('order_id', order.order_id)
    // …only if not already sent.
    .is('invoice_sent_at', null)
    // Return the updated row, so we can tell if it worked.
    .select('order_id');
  // Database error.
  if (claimError) return json({ error: 'Cannot reserve invoice' }, 500);
  // Someone already sent it → do nothing.
  if (!claimed?.length) return json({ sent: false, reason: 'already sent' });
  // release: undo the claim if sending fails.
  const release = () => admin.from('orders').update({ invoice_sent_at: null }).eq('order_id', order.order_id);

  // Website address for the "view invoice" link.
  const site = Deno.env.get('SITE_URL') ?? 'https://bookopedia-blue.vercel.app';
  // Link to the receipt page (no trailing slash duplication; code URL-encoded).
  const link = `${site.replace(/\/$/, '')}/receipt/${encodeURIComponent(order.purchase_code)}`;
  // Sum of line subtotals.
  const subtotal = order.order_items.reduce((sum: number, item: { subtotal: number }) => sum + Number(item.subtotal), 0);
  // One HTML table row per line item (titles escaped).
  const rows = (order.order_items ?? [])
    // Build each row.
    .map(
      (it: any) =>
        `<tr><td>${esc(it.book_title)}</td><td align="right">${it.quantity}</td><td align="right">${bdt(it.unit_price)}</td><td align="right">${bdt(it.subtotal)}</td></tr>`,
    )
    // Join into one string.
    .join('');

  // The email body (inline styles, because email clients ignore stylesheets). Every user-supplied value goes through esc().
  const html = `
<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#222">
  <h2>Thank you for your order${order.customer_name ? `, ${esc(order.customer_name)}` : ''}!</h2>
  <p>Invoice <strong>${esc(order.purchase_code)}</strong> · ${new Date(order.created_at).toDateString()}</p>
  <table width="100%" cellpadding="6" style="border-collapse:collapse;border-top:1px solid #ddd;border-bottom:1px solid #ddd">
    <tr><th align="left">Book</th><th align="right">Qty</th><th align="right">Price</th><th align="right">Subtotal</th></tr>
    ${rows}
    <tr><td colspan="3" align="right">Subtotal</td><td align="right">${bdt(subtotal)}</td></tr>
    <tr><td colspan="3" align="right">Discount ${esc(order.coupon)}</td><td align="right">−${bdt(order.discount)}</td></tr>
    <tr><td colspan="3" align="right">Delivery ${order.region ? '(' + esc(order.region) + ' Dhaka)' : ''}</td><td align="right">${bdt(order.delivery)}</td></tr>
    <tr><td colspan="3" align="right"><strong>Total</strong></td><td align="right"><strong>${bdt(order.total_amount)}</strong></td></tr>
  </table>
  <p>Order status: ${esc(order.order_status)}<br>
  Payment: ${order.payment_method === 'online' ? esc(order.provider || 'Online') + ' (simulated)' : 'Cash on delivery'} · ${order.payment_status === 'refunded' ? 'Refunded (simulated)' : esc(order.payment_status)}<br>
  Deliver to: ${esc(order.shipping_address)}</p>
  <p><a href="${esc(link)}">View or print your invoice</a></p>
  <p style="color:#777;font-size:12px">Bookopedia</p>
</div>`;

  // Send through the Resend email API.
  const res = await fetch('https://api.resend.com/emails', {
    // Give up after 10 seconds.
    signal: AbortSignal.timeout(10_000),
    // Create an email.
    method: 'POST',
    // Request headers.
    headers: {
      // Resend API key.
      Authorization: `Bearer ${apiKey}`,
      // JSON body.
      'Content-Type': 'application/json',
      // Resend ignores repeats with the same key (a second safety net against duplicate emails).
      'Idempotency-Key': `invoice/${order.order_id}`,
    },
    // The email.
    body: JSON.stringify({
      // Sender (configurable; Resend's test sender by default).
      from: Deno.env.get('INVOICE_FROM') ?? 'Bookopedia <onboarding@resend.dev>',
      // The signed-in customer's own email only.
      to: [user.email],
      // Subject line.
      subject: `Your Bookopedia invoice ${order.purchase_code}`,
      // Body built above.
      html,
    }),
  // A network failure becomes null.
  }).catch(() => null);
  // Sending failed.
  if (!res?.ok) {
    // Undo the claim so it can be retried.
    await release();
    // 502 = the upstream service failed.
    return json({ error: 'Invoice delivery failed' }, 502);
  }

  // Success.
  return json({ sent: true });
});

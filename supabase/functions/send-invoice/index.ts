// Emails the invoice for one order to the customer who placed it.
// Called by the client right after checkout with { purchase_code }.
// Secrets: RESEND_API_KEY (required), INVOICE_FROM, SITE_URL (optional).
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const bdt = (n: number) => `৳${Number(n).toLocaleString('en-IN')}`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const token = req.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return json({ error: 'Sign in required' }, 401);

  const apiKey = Deno.env.get('RESEND_API_KEY');
  if (!apiKey) return json({ error: 'Email is not configured' }, 500);

  const purchase_code = (await req.json().catch(() => null))?.purchase_code;
  if (typeof purchase_code !== 'string' || !purchase_code.trim()) return json({ error: 'purchase_code is required' }, 400);

  // Admins can read every order. Only the buyer can trigger an invoice.
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: { user }, error: authError } = await supabase.auth.getUser(token);
  if (authError || !user) return json({ error: 'Sign in required' }, 401);
  const { data: order, error } = await supabase
    .from('orders')
    .select('*, order_items (*)')
    .eq('purchase_code', purchase_code)
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) return json({ error: error.message }, 500);
  if (!order) return json({ error: 'Order not found' }, 404);
  if (!order.customer_email) return json({ error: 'Order has no email' }, 422);

  // One email per order: claim it atomically; the service role is needed because users cannot update orders.
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: claimed, error: claimError } = await admin
    .from('orders')
    .update({ invoice_sent_at: new Date().toISOString() })
    .eq('order_id', order.order_id)
    .is('invoice_sent_at', null)
    .select('order_id');
  if (claimError) return json({ error: claimError.message }, 500);
  if (!claimed?.length) return json({ sent: false, reason: 'already sent' });
  const release = () => admin.from('orders').update({ invoice_sent_at: null }).eq('order_id', order.order_id);

  const site = Deno.env.get('SITE_URL') ?? 'https://bookopedia-blue.vercel.app';
  const link = `${site}/receipt/${encodeURIComponent(order.purchase_code)}`;
  const rows = (order.order_items ?? [])
    .map(
      (it: any) =>
        `<tr><td>${esc(it.book_title)}</td><td align="right">${it.quantity}</td><td align="right">${bdt(it.unit_price)}</td><td align="right">${bdt(it.subtotal)}</td></tr>`,
    )
    .join('');

  const html = `
<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#222">
  <h2>Thank you for your order${order.customer_name ? `, ${esc(order.customer_name)}` : ''}!</h2>
  <p>Invoice <strong>${esc(order.purchase_code)}</strong> · ${new Date(order.created_at).toDateString()}</p>
  <table width="100%" cellpadding="6" style="border-collapse:collapse;border-top:1px solid #ddd;border-bottom:1px solid #ddd">
    <tr><th align="left">Book</th><th align="right">Qty</th><th align="right">Price</th><th align="right">Subtotal</th></tr>
    ${rows}
    <tr><td colspan="3" align="right"><strong>Total</strong></td><td align="right"><strong>${bdt(order.total_amount)}</strong></td></tr>
  </table>
  <p>Payment: ${order.payment_method === 'online' ? 'Simulated payment (no money charged)' : `Cash on delivery (${esc(order.payment_status)})`}<br>
  Deliver to: ${esc(order.shipping_address)}</p>
  <p><a href="${link}">View or print your invoice</a></p>
  <p style="color:#777;font-size:12px">Bookopedia</p>
</div>`;

  const res = await fetch('https://api.resend.com/emails', {
    signal: AbortSignal.timeout(10_000),
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': `invoice/${order.order_id}`,
    },
    body: JSON.stringify({
      from: Deno.env.get('INVOICE_FROM') ?? 'Bookopedia <onboarding@resend.dev>',
      to: [order.customer_email],
      subject: `Your Bookopedia invoice ${order.purchase_code}`,
      html,
    }),
  }).catch(async (err) => {
    await release();
    throw err;
  });
  if (!res.ok) {
    await release();
    return json({ error: 'Email provider rejected the invoice' }, 502);
  }

  return json({ sent: true });
});

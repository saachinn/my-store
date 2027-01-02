// Checkout and payment.
import { json, UserError, readJson, hmacHex, safeEqual } from './util.js';
import { sendOrderEmails } from './email.js';

export const isDemo = (env) => env.DEMO_MODE === 'true' && !env.RAZORPAY_KEY_ID;

export const shippingFor = (env, subtotal) =>
  subtotal >= Number(env.FREE_SHIPPING_ABOVE) * 100 ? 0 : Math.round(Number(env.SHIPPING_FEE) * 100);

function readCustomer(input = {}) {
  const clean = (v) => String(v ?? '').trim().slice(0, 300);
  const c = Object.fromEntries(
    ['name', 'email', 'phone', 'address', 'city', 'pincode'].map((k) => [k, clean(input[k])]));
  if (Object.values(c).some((v) => !v)) throw new UserError('Please fill in every field.');
  if (!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(c.email)) throw new UserError('Please check your email address.');
  if (!/^\+?[\d\s-]{10,15}$/.test(c.phone)) throw new UserError('Please check your phone number.');
  if (!/^\d{6}$/.test(c.pincode)) throw new UserError('PIN code must be 6 digits.');
  return c;
}

// Prices ALWAYS come from the database, never from the visitor's browser.
async function priceCart(env, cart) {
  if (!Array.isArray(cart) || !cart.length || cart.length > 30) throw new UserError('Your cart is empty.');
  const lines = cart.map((line) => {
    const id = Number(line?.id), qty = Number(line?.qty), size = String(line?.size ?? '');
    if (!Number.isInteger(id) || !Number.isInteger(qty) || qty < 1 || qty > 50)
      throw new UserError('Please check the quantities in your cart.');
    return { id, qty, size };
  });
  const ids = [...new Set(lines.map((l) => l.id))];
  const { results } = await env.DB.prepare(
    `SELECT id, name, price, stock, sizes FROM products
     WHERE active = 1 AND id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all();
  if (results.length !== ids.length)
    throw new UserError('Something in your cart is no longer sold. Please remove it.');
  const used = {};
  return lines.map(({ id, qty, size }) => {
    const p = results.find((r) => r.id === id);
    if (p.sizes ? !p.sizes.split(',').includes(size) : size)
      throw new UserError(`Please choose a size for "${p.name}" again.`);
    used[id] = (used[id] || 0) + qty;
    if (used[id] > p.stock) throw new UserError(`Only ${p.stock} of "${p.name}" left in stock.`);
    return { id, name: size ? `${p.name} (${size})` : p.name, price: p.price, qty };
  });
}

// Step 1: the customer presses "Pay". We save the order and ask Razorpay to expect the money.
export async function checkout(request, env) {
  const body = await readJson(request);
  const customer = readCustomer(body.customer);
  const items = await priceCart(env, body.cart);
  const subtotal = items.reduce((sum, i) => sum + i.price * i.qty, 0);
  const shipping = shippingFor(env, subtotal);
  const total = subtotal + shipping;
  const id = 'ORD-' + crypto.randomUUID().replaceAll('-', '').slice(0, 10).toUpperCase();

  let razorpayOrderId;
  if (isDemo(env)) {
    razorpayOrderId = 'demo_' + crypto.randomUUID();
  } else {
    if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET)
      throw new UserError('Payments are not set up yet.', 503);
    const res = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: 'Basic ' + btoa(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ amount: total, currency: 'INR', receipt: id }),
    });
    if (!res.ok) {
      console.error('Razorpay', res.status, await res.text());
      throw new UserError('Could not start the payment. Please try again.', 502);
    }
    razorpayOrderId = (await res.json()).id;
  }

  const c = customer;
  await env.DB.prepare(
    `INSERT INTO orders (id, name, email, phone, address, city, pincode, items, shipping, total, razorpay_order_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(id, c.name, c.email, c.phone, c.address, c.city, c.pincode,
      JSON.stringify(items), shipping, total, razorpayOrderId).run();

  return json({
    orderId: id, razorpayOrderId, amount: total, demo: isDemo(env),
    keyId: env.RAZORPAY_KEY_ID || null, storeName: env.STORE_NAME,
  });
}

// Marks an order paid exactly once, even if Razorpay tells us twice.
async function markPaid(env, ctx, razorpayOrderId, paymentId) {
  const order = await env.DB.prepare(
    `UPDATE orders SET status = 'paid', payment_id = ?
     WHERE razorpay_order_id = ? AND status = 'pending' RETURNING *`)
    .bind(paymentId, razorpayOrderId).first();
  if (!order) return;

  const short = [];
  for (const item of JSON.parse(order.items)) {
    const p = await env.DB.prepare('UPDATE products SET stock = stock - ? WHERE id = ? RETURNING stock')
      .bind(item.qty, item.id).first();
    if (p && p.stock < 0) short.push(item.name);
  }
  if (short.length) {
    order.note = `Sold more than you had in stock: ${short.join(', ')}. Restock or refund.`;
    await env.DB.prepare('UPDATE orders SET note = ? WHERE id = ?').bind(order.note, order.id).run();
  }

  // Send emails in the background so the customer is not kept waiting.
  ctx.waitUntil((async () => {
    const status = await sendOrderEmails(env, order);
    await env.DB.prepare('UPDATE orders SET email_status = ? WHERE id = ?').bind(status, order.id).run();
  })());
}

// Step 2: the customer's browser reports success. We check Razorpay's signature.
export async function verifyPayment(request, env, ctx) {
  const body = await readJson(request);
  const orderId = String(body.razorpayOrderId ?? '');
  const paymentId = String(body.paymentId ?? '');
  if (isDemo(env) && orderId.startsWith('demo_')) {
    await markPaid(env, ctx, orderId, 'demo_payment');
  } else {
    if (!env.RAZORPAY_KEY_SECRET) throw new UserError('Payments are not set up yet.', 503);
    const expected = await hmacHex(env.RAZORPAY_KEY_SECRET, `${orderId}|${paymentId}`);
    if (!safeEqual(expected, body.signature)) throw new UserError('Payment could not be verified.');
    await markPaid(env, ctx, orderId, paymentId);
  }
  return json({ ok: true });
}

// Backup: Razorpay's server also tells ours, in case the customer closed the tab.
export async function webhook(request, env, ctx) {
  const raw = await request.text();
  if (!env.RAZORPAY_WEBHOOK_SECRET) return json({ error: 'Not set up' }, 503);
  const expected = await hmacHex(env.RAZORPAY_WEBHOOK_SECRET, raw);
  if (!safeEqual(expected, request.headers.get('x-razorpay-signature')))
    return json({ error: 'Bad signature' }, 400);
  const event = JSON.parse(raw);
  if (event.event === 'order.paid') {
    const payment = event.payload.payment.entity;
    await markPaid(env, ctx, payment.order_id, payment.id);
  }
  return json({ ok: true });
}

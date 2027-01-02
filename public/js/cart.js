import { $, api, esc, rupees, getCart, saveCart, config, imageTag } from './common.js';

const form = $('#checkout');
const settings = await config;
const products = await api('/api/products');

function render() {
  // Drop anything that was removed from the shop or sold out.
  const used = {}; // all sizes of a product share its stock
  const cart = getCart().map((l) => {
    const p = products.find((x) => x.id === l.id);
    const sizeOk = p && (p.sizes ? p.sizes.split(',').includes(l.size) : !l.size);
    const qty = sizeOk ? Math.min(l.qty, p.stock - (used[l.id] || 0), 50) : 0;
    used[l.id] = (used[l.id] || 0) + Math.max(qty, 0);
    return { ...l, qty };
  }).filter((l) => l.qty > 0);
  saveCart(cart);
  form.hidden = !cart.length;

  if (!cart.length) {
    $('#lines').innerHTML = '<p>Your cart is empty. <a href="/">Browse the shop</a></p>';
    $('#totals').innerHTML = '';
    return;
  }

  let subtotal = 0;
  $('#lines').innerHTML = cart.map((l, index) => {
    const p = products.find((x) => x.id === l.id);
    subtotal += p.price * l.qty;
    return `<div class="line">
      ${imageTag(p)}
      <div class="grow"><b>${esc(p.name)}</b><br><span class="muted">${l.size ? `Size ${esc(l.size)} · ` : ''}${rupees(p.price)} each</span></div>
      <button class="ghost" data-index="${index}" data-step="-1" aria-label="One less">−</button>
      <span>${l.qty}</span>
      <button class="ghost" data-index="${index}" data-step="1" aria-label="One more">+</button>
    </div>`;
  }).join('');

  const shipping = subtotal >= settings.freeShippingAbove ? 0 : settings.shippingFee;
  $('#totals').innerHTML = `
    <p class="row"><span>Subtotal</span><span>${rupees(subtotal)}</span></p>
    <p class="row"><span>Shipping</span><span>${shipping ? rupees(shipping) : 'Free'}</span></p>
    <p class="row total"><span>Total</span><span>${rupees(subtotal + shipping)}</span></p>`;
  $('#pay').textContent = `Pay ${rupees(subtotal + shipping)}`;
}

$('#lines').addEventListener('click', (event) => {
  const { index, step } = event.target.dataset;
  if (!index) return;
  const cart = getCart();
  const line = cart[Number(index)];
  line.qty += Number(step);
  saveCart(cart);
  render();
});

const loadRazorpay = () => new Promise((resolve, reject) => {
  if (window.Razorpay) return resolve();
  const s = document.createElement('script');
  s.src = 'https://checkout.razorpay.com/v1/checkout.js';
  s.onload = resolve;
  s.onerror = () => reject(new Error('Could not load the payment window.'));
  document.head.append(s);
});

async function finish(orderId, result) {
  await api('/api/verify', result);
  saveCart([]);
  location.href = `/success?order=${encodeURIComponent(orderId)}`;
}

const fail = (message) => {
  $('#error').textContent = message;
  $('#pay').disabled = false;
};

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  $('#error').textContent = '';
  $('#pay').disabled = true;
  const customer = Object.fromEntries(new FormData(form));
  try {
    const order = await api('/api/checkout', { customer, cart: getCart() });

    if (order.demo) {
      if (!confirm(`TEST MODE\n\nPretend to pay ${rupees(order.amount)}?`)) return fail('Payment cancelled.');
      return await finish(order.orderId, { razorpayOrderId: order.razorpayOrderId });
    }

    await loadRazorpay();
    new window.Razorpay({
      key: order.keyId,
      order_id: order.razorpayOrderId,
      amount: order.amount,
      currency: 'INR',
      name: order.storeName,
      description: order.orderId,
      prefill: { name: customer.name, email: customer.email, contact: customer.phone },
      handler: (r) => finish(order.orderId, {
        razorpayOrderId: r.razorpay_order_id,
        paymentId: r.razorpay_payment_id,
        signature: r.razorpay_signature,
      }).catch(() => fail(`Payment received but not yet confirmed. Do not pay again. Contact us with order ${order.orderId}.`)),
      modal: { ondismiss: () => fail('Payment cancelled.') },
    }).open();
  } catch (err) {
    fail(err.message);
  }
});

render();

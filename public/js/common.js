// Things every page needs: the cart, talking to the backend, store name.

export const $ = (selector) => document.querySelector(selector);
export const rupees = (paise) => '₹' + (paise / 100).toLocaleString('en-IN');

// Makes text safe to place inside a page.
export const esc = (text) =>
  String(text ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export async function api(path, body, headers = {}) {
  const res = await fetch(path, body
    ? { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) }
    : { headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Something went wrong.'), { status: res.status });
  return data;
}

// The cart lives in the visitor's own browser.
let memory = [];
export function getCart() {
  try { return JSON.parse(localStorage.getItem('cart')) || memory; } catch { return memory; }
}
export function saveCart(cart) {
  memory = cart;
  try { localStorage.setItem('cart', JSON.stringify(cart)); } catch {}
  updateCount();
}
function updateCount() {
  const el = $('#cart-count');
  if (el) el.textContent = getCart().reduce((n, l) => n + l.qty, 0);
}

export function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(el.timer);
  el.timer = setTimeout(() => el.classList.remove('show'), 2000);
}

export const imageTag = (p) => p.has_image
  ? `<img src="/img/${p.id}?v=${p.updated_at}" alt="${esc(p.name)}" loading="lazy">`
  : `<div class="noimg">${esc(p.name.slice(0, 1))}</div>`;

export const config = api('/api/config').then((c) => {
  document.querySelectorAll('[data-store]').forEach((el) => (el.textContent = c.storeName));
  document.querySelectorAll('[data-email]').forEach((el) => (el.textContent = c.supportEmail));
  document.querySelectorAll('[data-phone]').forEach((el) => (el.textContent = c.supportPhone));
  return c;
});

updateCount();

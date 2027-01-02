// Things every page needs: header, cart, talking to the backend, store name.
import { announcements } from './content.js';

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

// Products without an uploaded photo use the dummy PNG.
export const imageTag = (p) =>
  `<img src="${p.has_image ? `/img/${p.id}?v=${p.updated_at}` : '/images/product.png'}" alt="${esc(p.name)}" loading="lazy">`;

// The top bar, menu and fonts are added here, so every page gets them.
document.head.insertAdjacentHTML('beforeend',
  '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo+Narrow:wght@400;600;700&display=swap">');

const strip = announcements.map((a) => `<span>${esc(a)}</span>`).join('');
document.body.insertAdjacentHTML('afterbegin',
  `<div class="ticker"><div>${strip.repeat(4)}</div></div>`);

document.querySelector('header').innerHTML = `
  <nav><a href="/?c=women">WOMEN</a><a href="/?c=men">MEN</a><a href="/?c=accessories">ACCESSORIES</a></nav>
  <a class="brand" href="/" data-store></a>
  <form class="search" action="/"><input name="q" type="search" placeholder="Search..." aria-label="Search"></form>
  <a class="bag" href="/cart" aria-label="Cart">
    <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2"/></svg>
    <span id="cart-count">0</span>
  </a>`;

export const config = api('/api/config').then((c) => {
  document.querySelectorAll('[data-store]').forEach((el) => (el.textContent = c.storeName));
  document.querySelectorAll('[data-email]').forEach((el) => (el.textContent = c.supportEmail));
  document.querySelectorAll('[data-phone]').forEach((el) => (el.textContent = c.supportPhone));
  return c;
});

updateCount();

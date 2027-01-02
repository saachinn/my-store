import { $, api, esc, rupees, getCart, saveCart, toast, imageTag } from './common.js';
import { slides, tiles } from './content.js';

const params = new URLSearchParams(location.search);
const category = params.get('c');
const query = (params.get('q') || '').trim().toLowerCase();
const browsing = category || query;

// Big banner and the two tiles are only on the plain homepage.
if (browsing) {
  document.body.classList.remove('home');
  $('#hero').remove();
  $('#tiles').remove();
} else {
  $('#hero').innerHTML = slides.map((s, i) => `
    <div class="slide ${i ? '' : 'on'}" style="background-image:url('${s.image}')">
      <p>${esc(s.small)}</p><h2>${esc(s.big)}</h2><a class="button light" href="${s.link}">SHOP NOW</a>
    </div>`).join('') +
    `<div class="dots">${slides.map((_, i) => `<button data-slide="${i}" class="${i ? '' : 'on'}" aria-label="Banner ${i + 1}"></button>`).join('')}</div>`;

  $('#tiles').innerHTML = tiles.map((t) => `
    <a href="${t.link}" style="background-image:url('${t.image}')"><h2>${esc(t.title)}</h2><span>EXPLORE</span></a>`).join('');

  let current = 0;
  const show = (n) => {
    current = n % slides.length;
    document.querySelectorAll('.slide').forEach((el, i) => el.classList.toggle('on', i === current));
    document.querySelectorAll('[data-slide]').forEach((el, i) => el.classList.toggle('on', i === current));
  };
  let timer = setInterval(() => show(current + 1), 5000);
  $('.dots').addEventListener('click', (e) => {
    if (!e.target.dataset.slide) return;
    clearInterval(timer);
    show(Number(e.target.dataset.slide));
    timer = setInterval(() => show(current + 1), 5000);
  });
}

const card = (p) => {
  const save = p.mrp > p.price ? Math.round((1 - p.price / p.mrp) * 100) : 0;
  const action = p.stock < 1 ? '<button disabled>SOLD OUT</button>'
    : p.sizes
      ? `<div class="sizes"><small>ADD SIZE</small>${p.sizes.split(',').map((s) =>
          `<button data-id="${p.id}" data-size="${esc(s)}">${esc(s)}</button>`).join('')}</div>`
      : `<button data-id="${p.id}" data-size="">ADD TO CART</button>`;
  return `<article class="product">
    <div class="photo">
      ${imageTag(p)}
      ${save ? `<span class="save">SAVE ${save}%</span>` : ''}
      <div class="action">${action}</div>
    </div>
    <h3>${esc(p.name)}</h3>
    <p class="price">${save ? `<s>${rupees(p.mrp)}</s> <b>${rupees(p.price)}</b>` : rupees(p.price)}</p>
  </article>`;
};

const box = $('#products');
try {
  const products = await api('/api/products');
  let list = products;
  if (category) list = list.filter((p) => p.category === category);
  if (query) list = list.filter((p) => `${p.name} ${p.description}`.toLowerCase().includes(query));

  const featured = list.filter((p) => p.featured);
  if (!browsing && featured.length) list = featured;
  $('#heading').textContent = query ? `Results for "${query}"`
    : category ? category[0].toUpperCase() + category.slice(1)
    : featured.length ? 'Best Sellers' : 'New Arrivals';

  box.innerHTML = list.map(card).join('') || '<p>Nothing here yet.</p>';

  box.addEventListener('click', (event) => {
    const { id, size } = event.target.dataset;
    if (!id) return;
    const product = products.find((p) => p.id === Number(id));
    const cart = getCart();
    const inCart = cart.filter((l) => l.id === product.id).reduce((n, l) => n + l.qty, 0);
    if (inCart >= Math.min(product.stock, 50)) return toast('No more in stock');
    const line = cart.find((l) => l.id === product.id && (l.size || '') === size);
    if (line) line.qty++;
    else cart.push({ id: product.id, size, qty: 1 });
    saveCart(cart);
    toast(size ? `Added size ${size} to cart` : 'Added to cart');
  });
} catch (err) {
  box.textContent = err.message;
}

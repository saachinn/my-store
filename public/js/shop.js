import { $, api, esc, rupees, getCart, saveCart, toast, imageTag } from './common.js';

const box = $('#products');
try {
  const products = await api('/api/products');
  box.innerHTML = products.map((p) => `
    <article class="card">
      ${imageTag(p)}
      <h3>${esc(p.name)}</h3>
      <p class="muted">${esc(p.description)}</p>
      <p class="price">${rupees(p.price)}</p>
      <button data-id="${p.id}" ${p.stock > 0 ? '' : 'disabled'}>${p.stock > 0 ? 'Add to cart' : 'Sold out'}</button>
    </article>`).join('') || '<p>No products yet.</p>';

  box.addEventListener('click', (event) => {
    const id = Number(event.target.dataset.id);
    if (!id) return;
    const product = products.find((p) => p.id === id);
    const cart = getCart();
    const line = cart.find((l) => l.id === id);
    if ((line?.qty || 0) >= Math.min(product.stock, 50)) return toast('No more in stock');
    if (line) line.qty++;
    else cart.push({ id, qty: 1 });
    saveCart(cart);
    toast('Added to cart');
  });
} catch (err) {
  box.textContent = err.message;
}

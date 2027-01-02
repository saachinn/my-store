import { $, api, esc, rupees, toast, imageTag } from './common.js';

let password = '';
try { password = sessionStorage.getItem('admin') || ''; } catch {}
const call = (path, body) =>
  api('/api/admin/' + path, body, { Authorization: 'Bearer ' + encodeURIComponent(password) });

let products = [];
const form = $('#product-form');

async function loadOrders() {
  const orders = await call('orders');
  const card = (o) => `
    <article class="card">
      <div class="row"><b>${esc(o.id)}</b><span class="badge ${esc(o.status)}">${o.status === 'pending' ? 'not paid' : esc(o.status)}</span></div>
      <p class="muted">${new Date(o.created_at * 1000).toLocaleString('en-IN')}</p>
      <p>${o.items.map((i) => `${esc(i.name)} × ${i.qty}`).join(', ')} - <b>${rupees(o.total)}</b></p>
      <p>${esc(o.name)}, ${esc(o.phone)}, ${esc(o.email)}<br>${esc(o.address)}, ${esc(o.city)} - ${esc(o.pincode)}</p>
      ${o.note ? `<p class="error">${esc(o.note)}</p>` : ''}
      ${o.email_status === 'failed' ? '<p class="error">Order email failed to send.</p>' : ''}
      ${o.payment_id ? `<p class="muted">Payment: ${esc(o.payment_id)}</p>` : ''}
      ${o.status === 'pending' ? '' : `<label>Status <select data-order="${esc(o.id)}">
        ${['paid', 'shipped', 'delivered', 'cancelled'].map((s) => `<option ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}
      </select></label>`}
    </article>`;
  const paid = orders.filter((o) => o.status !== 'pending');
  const unpaid = orders.filter((o) => o.status === 'pending');
  $('#orders').innerHTML =
    (paid.map(card).join('') || '<p>No paid orders yet.</p>') +
    (unpaid.length ? `<details><summary>Unpaid / abandoned checkouts (${unpaid.length})</summary>${unpaid.map(card).join('')}</details>` : '');
}

async function loadProducts() {
  products = await call('products');
  $('#product-list').innerHTML = products.map((p) => `
    <div class="line">
      ${imageTag(p)}
      <div class="grow"><b>${esc(p.name)}</b><br>
        <span class="muted">${rupees(p.price)} · ${p.stock} in stock${p.active ? '' : ' · hidden'}</span></div>
      <button class="ghost" data-edit="${p.id}">Edit</button>
    </div>`).join('');
}

async function open() {
  await loadOrders();
  await loadProducts();
  $('#login').hidden = true;
  $('#panel').hidden = false;
}

$('#login').addEventListener('submit', async (e) => {
  e.preventDefault();
  password = $('#password').value;
  try {
    await open();
    try { sessionStorage.setItem('admin', password); } catch {}
  } catch (err) {
    $('#login-error').textContent = err.message;
  }
});

$('#logout').addEventListener('click', () => {
  try { sessionStorage.removeItem('admin'); } catch {}
  location.reload();
});

document.querySelectorAll('[data-tab]').forEach((button) =>
  button.addEventListener('click', () => {
    document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('ghost', b !== button));
    $('#orders').hidden = button.dataset.tab !== 'orders';
    $('#products').hidden = button.dataset.tab !== 'products';
    (button.dataset.tab === 'orders' ? loadOrders() : loadProducts()).catch((err) => toast(err.message));
  }));

$('#orders').addEventListener('change', async (e) => {
  const id = e.target.dataset.order;
  if (!id) return;
  try {
    await call('orders/' + id, { status: e.target.value });
    await loadOrders();
    toast('Saved');
  } catch (err) {
    toast(err.message);
  }
});

$('#product-list').addEventListener('click', (e) => {
  const p = products.find((x) => x.id === Number(e.target.dataset.edit));
  if (!p) return;
  form.reset();
  form.elements.id.value = p.id;
  form.elements.name.value = p.name;
  form.elements.description.value = p.description;
  form.elements.price.value = p.price / 100;
  form.elements.stock.value = p.stock;
  form.elements.active.checked = !!p.active;
  form.elements.mrp.value = p.mrp ? p.mrp / 100 : '';
  form.elements.category.value = p.category;
  form.elements.sizes.value = p.sizes;
  form.elements.featured.checked = !!p.featured;
  $('#form-title').textContent = 'Edit product';
  form.scrollIntoView({ behavior: 'smooth' });
});

form.addEventListener('reset', () => {
  form.elements.id.value = '';
  $('#form-title').textContent = 'Add a product';
  $('#product-error').textContent = '';
});

// Shrinks a phone photo before upload so the shop stays fast.
async function shrink(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 900 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.8);
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  $('#product-error').textContent = '';
  const f = form.elements;
  try {
    await call('products', {
      id: f.id.value, name: f.name.value, description: f.description.value,
      mrp: f.mrp.value, category: f.category.value, sizes: f.sizes.value, featured: f.featured.checked,
      price: f.price.value, stock: Number(f.stock.value), active: f.active.checked,
      image: f.photo.files[0] ? await shrink(f.photo.files[0]) : null,
    });
    form.reset();
    await loadProducts();
    toast('Product saved');
  } catch (err) {
    $('#product-error').textContent = err.message;
  }
});

if (password) open().catch(() => {});

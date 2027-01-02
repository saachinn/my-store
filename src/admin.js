// Everything behind the /admin page. Every request must carry your password.
import { json, UserError, readJson, safeEqual, hmacHex } from './util.js';

async function requireAdmin(request, env) {
  if (!env.ADMIN_PASSWORD) throw new UserError('Set ADMIN_PASSWORD first.', 503);
  const given = (request.headers.get('authorization') || '').replace(/^Bearer /, '');
  let decoded = '';
  try { decoded = decodeURIComponent(given); } catch {}
  const [a, b] = await Promise.all([hmacHex('compare', decoded), hmacHex('compare', env.ADMIN_PASSWORD)]);
  if (!safeEqual(a, b)) {
    await new Promise((r) => setTimeout(r, 1000)); // slows down password guessing
    throw new UserError('Wrong password.', 401);
  }
}

const STATUSES = ['paid', 'shipped', 'delivered', 'cancelled'];

export async function admin(request, env, path) {
  await requireAdmin(request, env);
  const { method } = request;

  if (path === '/api/admin/orders' && method === 'GET') {
    const { results } = await env.DB.prepare(
      'SELECT * FROM orders ORDER BY created_at DESC LIMIT 200').all();
    return json(results.map((o) => ({ ...o, items: JSON.parse(o.items) })));
  }

  const orderMatch = path.match(/^\/api\/admin\/orders\/([\w-]+)$/);
  if (orderMatch && method === 'POST') {
    const { status } = await readJson(request);
    if (!STATUSES.includes(status)) throw new UserError('Unknown status.');
    // Unpaid orders cannot be marked as shipped by mistake.
    await env.DB.prepare(`UPDATE orders SET status = ? WHERE id = ? AND status != 'pending'`)
      .bind(status, orderMatch[1]).run();
    return json({ ok: true });
  }

  if (path === '/api/admin/products' && method === 'GET') {
    const { results } = await env.DB.prepare(
      `SELECT id, name, description, price, mrp, category, sizes, featured, stock, active, updated_at, image IS NOT NULL AS has_image
       FROM products ORDER BY id DESC`).all();
    return json(results);
  }

  if (path === '/api/admin/products' && method === 'POST') {
    const p = await readJson(request);
    const name = String(p.name ?? '').trim().slice(0, 120);
    const description = String(p.description ?? '').trim().slice(0, 1000);
    const price = Math.round(Number(p.price) * 100);
    const stock = Number(p.stock);
    if (!name) throw new UserError('Give the product a name.');
    if (!(price >= 100)) throw new UserError('Price must be at least ₹1.');
    if (!Number.isInteger(stock) || stock < 0) throw new UserError('Stock must be 0 or more.');
    const mrp = Math.round(Number(p.mrp || 0) * 100);
    if (!(mrp >= 0)) throw new UserError('Check the original price.');
    const category = ['women', 'men', 'accessories'].includes(p.category) ? p.category : '';
    const sizes = String(p.sizes ?? '').toUpperCase().split(',').map((s) => s.trim())
      .filter((s) => /^[A-Z0-9]{1,6}$/.test(s)).slice(0, 12).join(',');
    const values = [name, description, price, stock, p.active ? 1 : 0, mrp, category, sizes, p.featured ? 1 : 0];

    let id = Number(p.id) || null;
    if (id) {
      await env.DB.prepare(
        `UPDATE products SET name=?, description=?, price=?, stock=?, active=?, mrp=?, category=?, sizes=?, featured=?, updated_at=unixepoch()
         WHERE id=?`).bind(...values, id).run();
    } else {
      const row = await env.DB.prepare(
        `INSERT INTO products (name, description, price, stock, active, mrp, category, sizes, featured)
         VALUES (?,?,?,?,?,?,?,?,?) RETURNING id`)
        .bind(...values).first();
      id = row.id;
    }

    if (p.image) { // photo already shrunk by the browser
      const m = String(p.image).match(/^data:(image\/jpeg);base64,([A-Za-z0-9+/=]+)$/);
      if (!m || m[2].length > 900_000) throw new UserError('That photo could not be used.');
      const bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
      await env.DB.prepare('UPDATE products SET image=?, image_type=?, updated_at=unixepoch() WHERE id=?')
        .bind(bytes, m[1], id).run();
    }
    return json({ ok: true, id });
  }

  return json({ error: 'Not found' }, 404);
}

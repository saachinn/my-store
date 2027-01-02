// The front door of the backend: sends each request to the right place.
// (Pages, styles and scripts in /public are served automatically.)
import { json, UserError } from './util.js';
import { checkout, verifyPayment, webhook } from './orders.js';
import { admin } from './admin.js';

async function route(request, env, ctx) {
  const { pathname } = new URL(request.url);
  const is = (method, path) => request.method === method && pathname === path;

  if (is('GET', '/api/config'))
    return json({
      storeName: env.STORE_NAME,
      shippingFee: Number(env.SHIPPING_FEE) * 100,
      freeShippingAbove: Number(env.FREE_SHIPPING_ABOVE) * 100,
      supportEmail: env.OWNER_EMAIL,
      supportPhone: env.SUPPORT_PHONE,
    });

  if (is('GET', '/api/products')) {
    const { results } = await env.DB.prepare(
      `SELECT id, name, description, price, mrp, category, sizes, featured, stock, updated_at,
              image IS NOT NULL AS has_image
       FROM products WHERE active = 1 ORDER BY id DESC`).all();
    return json(results);
  }

  const image = pathname.match(/^\/img\/(\d+)$/);
  if (image) {
    const row = await env.DB.prepare('SELECT image, image_type FROM products WHERE id = ?')
      .bind(Number(image[1])).first();
    if (!row?.image) return new Response('Not found', { status: 404 });
    return new Response(new Uint8Array(row.image), {
      headers: { 'Content-Type': row.image_type, 'Cache-Control': 'public, max-age=31536000' },
    });
  }

  if (is('POST', '/api/checkout')) return checkout(request, env);
  if (is('POST', '/api/verify')) return verifyPayment(request, env, ctx);
  if (is('POST', '/api/webhook')) return webhook(request, env, ctx);
  if (pathname.startsWith('/api/admin/')) return admin(request, env, pathname);

  return json({ error: 'Not found' }, 404);
}

export default {
  async fetch(request, env, ctx) {
    try {
      return await route(request, env, ctx);
    } catch (err) {
      if (err instanceof UserError) return json({ error: err.message }, err.status);
      console.error(err);
      return json({ error: 'Something went wrong. Please try again.' }, 500);
    }
  },
};

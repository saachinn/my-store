// Order emails, sent through Resend (resend.com).
import { escapeHtml as e, rupees } from './util.js';

async function send(env, message) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: `${env.STORE_NAME} <${env.FROM_EMAIL}>`, ...message }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
}

function orderTable(order) {
  const rows = JSON.parse(order.items)
    .map((i) => `<tr><td>${e(i.name)} × ${i.qty}</td><td align="right">${rupees(i.price * i.qty)}</td></tr>`)
    .join('');
  return `<table cellpadding="6" style="border-collapse:collapse">${rows}
    <tr><td>Shipping</td><td align="right">${rupees(order.shipping)}</td></tr>
    <tr><td><b>Total paid</b></td><td align="right"><b>${rupees(order.total)}</b></td></tr></table>
    <p><b>Deliver to</b><br>${e(order.name)}<br>${e(order.address)}<br>
    ${e(order.city)} - ${e(order.pincode)}<br>Phone: ${e(order.phone)}</p>`;
}

export async function sendOrderEmails(env, order) {
  if (!env.RESEND_API_KEY) {
    console.log(`Email not set up. New order ${order.id}, ${rupees(order.total)}`);
    return 'not set up';
  }
  const results = await Promise.allSettled([
    // To you
    send(env, {
      to: env.OWNER_EMAIL,
      reply_to: order.email,
      subject: `New order ${order.id} - ${rupees(order.total)}`,
      html: `<h2>You have a new order</h2><p>${e(order.email)}</p>${orderTable(order)}
             ${order.note ? `<p><b>Check this:</b> ${e(order.note)}</p>` : ''}`,
    }),
    // To the customer
    send(env, {
      to: order.email,
      reply_to: env.OWNER_EMAIL,
      subject: `Your ${env.STORE_NAME} order ${order.id}`,
      html: `<h2>Thank you, ${e(order.name)}!</h2><p>We received your payment.</p>${orderTable(order)}`,
    }),
  ]);
  for (const r of results) if (r.status === 'rejected') console.error(r.reason);
  return results.every((r) => r.status === 'fulfilled') ? 'sent' : 'failed';
}

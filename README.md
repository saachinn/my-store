# My Store

A complete online shop: products, cart, payment (Razorpay), order emails (Resend) and an admin page.

## The tech stack
| Job | What is used |
|---|---|
| Pages you see | HTML, CSS, plain JavaScript (no framework) |
| Backend | JavaScript on Cloudflare Workers |
| Database | Cloudflare D1 |
| Payments | Razorpay |
| Emails | Resend |

## Try it on your computer
1. Install Node.js (LTS version) from nodejs.org.
2. Unzip this folder and open a terminal inside it.
3. Make a copy of `.dev.vars.example`, name it `.dev.vars`, and set your own `ADMIN_PASSWORD`.
4. Run, one line at a time:

       npm install
       npm run setup
       npm run dev

5. Open http://localhost:8787 (shop) and http://localhost:8787/admin (your control panel).

Payments are in **test mode** (no money moves) and emails are only printed in the terminal.

## What to change
| To change | Where |
|---|---|
| Store name, shipping fee, your email, phone | `wrangler.jsonc`, under "vars" |
| Products, prices, stock, photos, order status | the /admin page |
| Colours | first lines of `public/css/style.css` |
| Policy pages (fill in the [brackets]) | `public/policies.html` |

## How an order flows
1. Customer fills the cart and presses Pay.
2. The backend works out the price from the database (so nobody can fake it) and saves the order.
3. Razorpay takes the money.
4. The backend checks Razorpay's signature, marks the order paid, reduces stock and emails you and the customer.
5. If the customer closes the tab too early, Razorpay's "webhook" tells the backend anyway.

## Files
    src/index.js    sends each request to the right place
    src/orders.js   checkout and payment
    src/email.js    order emails
    src/admin.js    admin page actions
    public/         the pages customers see
    schema.sql      database tables

## Deployment checklist (we will do this together)
- [ ] Cloudflare account; move your domain's DNS to Cloudflare
- [ ] `npx wrangler login`, then `npx wrangler d1 create store-db` and paste the id into `wrangler.jsonc`
- [ ] `npm run setup:live`, then `npm run deploy`
- [ ] Add secrets with `npx wrangler secret put NAME` for: ADMIN_PASSWORD, RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET, RESEND_API_KEY. **Never add DEMO_MODE on the live site.**
- [ ] Connect your domain to the Worker
- [ ] Resend: verify your domain, and set FROM_EMAIL to an address on it
- [ ] Razorpay: finish KYC; add a webhook to https://yourdomain.com/api/webhook for the event `order.paid`; check that automatic payment capture is on
- [ ] Do one test-key order, then one small real order

## Limits worth knowing
- Resend's free plan allows 100 emails a day. Each order uses 2, so about 50 orders a day.
- Stock is reduced when payment succeeds. If two people buy the last item at once, the admin page flags it so you can refund one.
- Refunds are made from the Razorpay dashboard; then set the order to "cancelled" in /admin (stock is not added back automatically).
# my-store

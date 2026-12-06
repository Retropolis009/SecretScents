# Secret Scents

A fragrance storefront with a plain HTML, CSS and JavaScript frontend and a Node.js API backed by PostgreSQL. The catalog, product reviews, promotion codes and orders are stored in the database; the customer's cart stays in their browser.

## Project layout

- `frontend/` — storefront, product collection, product pages, checkout and styles.
- `backend/` — API, database setup, admin authentication and tests. The backend also serves the frontend; the browser uses same-origin `/api` URLs.

## Setup with PostgreSQL

1. Install Node.js 20+ and PostgreSQL. Create an empty database and a user allowed to create tables in it.
2. Run `cd backend && npm install`, then copy `backend/.env.example` to `backend/.env`. Set `DATABASE_URL`, `ADMIN_EMAIL`, and a strong, unique `ADMIN_PASSWORD` of at least 12 characters. Never commit `.env`.
3. From `backend/`, run `npm start` and visit `http://localhost:5173`. The app creates its tables and seeds eight placeholder products on the first start. Visit **Admin dashboard** in the footer and sign in using the configured email and password.

The first configured credentials create the initial admin **only if an admin does not already exist**. To explicitly reset the admin and invalidate all sessions, stop the server, update the variables and run `node reset-admin.js` from `backend/`, then restart. Keep credentials and database backups private.

For local development without a separate database server, remove `DATABASE_URL` from `.env` and set `PGLITE_DIR=.data`. This uses an embedded PostgreSQL-compatible database stored locally. Use a managed or self-hosted PostgreSQL server via `DATABASE_URL` for deployment. The embedded database is not a substitute for managed backups and is not intended for multi-process production use.

## Promotions and reviews

Create, deactivate, reactivate or delete percentage-based codes in **Admin dashboard → Promotions**. Codes apply to the product subtotal; the server recalculates prices and validates codes when an order is placed. They have no expiry date or usage limit. No code is created by default in a normal deployment. For an isolated demo database only, `SEED_DEMO_PROMO=true` at first startup creates `WELCOME10` (10% off); deactivate or delete it before accepting real orders.

Visitors can post named, rated reviews on each product page. Reviews are public immediately, are not verified purchases, and are rate-limited. Admins can delete them under **Reviews**. Product deletion also deletes its reviews. For a public launch, add appropriate abuse prevention and moderation policies.

## Operations and limitations

- The checkout records orders with server-calculated product prices and discounts. **No online payment is collected**, and delivery/payment arrangements need to be confirmed separately. The dashboard's order value is not a measure of payments received. Connect a payment provider and implement payment verification before accepting online payments.
- Admin sessions are HTTP-only, same-site cookies; passwords use scrypt and sign-in attempts are rate limited. For deployment, use HTTPS and set `NODE_ENV=production` to require secure cookies. If there is exactly one trusted reverse proxy, set `TRUST_PROXY=1` so login throttling sees the client IP; otherwise configure the proxy and trust settings for your deployment. Secure PostgreSQL and credentials, and arrange regular off-site database backups. JSON backup downloads contain personal customer information. The admin interface has one account and no password recovery or role management.
- The JSON backup includes products, orders, reviews and promotion codes. Restore replaces the saved data in a transaction; make a backup first. Restoring an older backup without reviews removes current reviews; older backups without promotions leave current codes unchanged. Existing browser-local products and orders from the earlier prototype can be imported by exporting its JSON and restoring it in the dashboard.
- Images are stored in the database; each upload is limited to 1.5 MB. Product imagery, information, banner and newsletter signup are placeholders. The newsletter form does not collect subscriptions.
- Shipping, taxes, stock control, email notifications, production monitoring, legal policies and payment integration still need to be configured before launch.

Run `npm test` from `backend/` for API integration tests. The tests use an isolated temporary embedded database.

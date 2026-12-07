# Scentcode

A fragrance storefront with a plain HTML, CSS and JavaScript frontend and a Node.js API backed by PostgreSQL. Catalog, reviews, delivery cities, promotions, social settings and orders live in PostgreSQL; the customer's cart stays in their browser and survives page refreshes and navigation when browser storage is available. The backend serves the frontend and same-origin `/api` endpoints.

## Setup

1. Install Node.js 20+ and PostgreSQL. Create a database and an account with permission to create and alter tables and indexes in its schema. Secure the connection and database credentials.
2. Run `cd backend && npm ci`, copy `.env.example` to `.env`, and set `DATABASE_URL`, `ADMIN_EMAIL`, and a unique `ADMIN_PASSWORD` of at least 12 characters. Never commit `.env`.
3. Run `npm start` from `backend/` and open `http://localhost:5173`. Open **Admin dashboard** in the footer and sign in. The first credentials create an administrator only when one does not already exist. To reset it and invalidate all sessions, stop the server, update the environment variables, run `node reset-admin.js`, and restart.
4. In the dashboard add products and delivery cities, set their rates, and optionally configure promotion codes and social links. A new database starts with no products, cities, promotions, or social links; checkout cannot accept orders until products and active cities are configured.

PostgreSQL is required at runtime; there is no PGlite fallback. Use a durable managed or self-hosted database in production, with appropriate connection security and backups. The temporary preview database, if provided, is for evaluation only and is not durable production storage. `embedded-postgres` is a development dependency used only for isolated tests, not a runtime database.

## Migrating existing data

Back up the existing database before upgrading. An existing PostgreSQL deployment can use the same `DATABASE_URL`: startup applies additive table/column migrations, including conversion of existing percentage codes and single product images. Startup does not reset or seed business data. The new case-insensitive city-name index requires existing city names to be unique regardless of case; resolve duplicates before upgrading. These startup migrations are not versioned rollback scripts, so test on a copy and keep a pre-upgrade backup; rolling back application code may not be compatible with new flat discounts.

For an earlier PGlite installation, **before upgrading**, open its old admin dashboard and download a JSON backup. Start the new application against a fresh PostgreSQL database, sign in, and restore that JSON under **Data**. Verify products, images, reviews, orders, promotions and cities. JSON backups do not transfer admin credentials or sessions: use the credentials configured for the new database. Older backups without promotions, cities or social settings leave those respective current settings unchanged; backups without reviews restore an empty review list. There is no automatic PGlite database-file migration. Existing browser-local prototype data must first be exported from that prototype.

## Store management

- **Products:** Add an optional description (up to 2,000 characters); it appears on product cards and the product page. Existing products and older backups start with an empty description. Add up to five PNG, JPEG, WebP or animated GIF files (1.5 MB each), choose a cover, and see a live card preview. Visitors can post named, rated reviews per product; administrators can delete them. Reviews are public immediately, are not verified purchases and are rate-limited. Plan moderation and abuse prevention for a public launch.
- **Delivery cities:** Add and remove cities, edit fees or disable them. Only active cities can be selected at checkout; the server checks availability and calculates the current fee. Orders snapshot the city and charge so later edits or removal do not change past orders.
- **Promotions:** Create, edit, activate, deactivate or delete percentage and fixed-rupee discounts. Optional start/end times, minimum subtotal, maximum discount and usage limit are enforced by the server when quoting and placing an order. Start/end inputs use the administrator's local time; the end is exclusive. Discounts apply to product subtotal, never delivery, and cannot exceed the subtotal. Uses count successful orders, including orders later cancelled; deleting a code discards its counter.
- **Social links:** Configure HTTPS links for TikTok, Instagram, Facebook and a WhatsApp group invite. Blank entries are hidden. URLs must point to the relevant platform; WhatsApp group links must use `chat.whatsapp.com`.
- **Orders:** Order details include customer, delivery, items and price breakdown. Use **Copy invoice** or **Download invoice** to share a plain-text message with item prices, quantities, discounts, delivery, payment method and order status. Copying requires browser clipboard access (or its fallback); downloads work independently. XLSX export is also available under Data.

The bag is stored in browser local storage, not in an account: clearing browser data, using a different browser/device, or blocked storage prevents persistence. Removed products are pruned when the catalog loads successfully; a failed catalog request leaves the saved bag intact. An open checkout asks for a refresh if another tab changes the bag. A successfully placed order clears the unchanged bag.

Checkout records cash-on-delivery orders. **No online payment is collected or verified**, and payment status is not tracked; the dashboard's order value is not a measure of payments received. A payment provider and payment verification are needed before accepting online payments.

## Backups and operations

Download the admin JSON backup under **Data**. It contains products, images, orders, reviews, promotion settings and usage counts, cities and social links. Restore replaces the sections included in the file in a transaction; download a current backup first. JSON files contain personal customer information: store and transmit them securely. Restore accepts files up to 100 MB and is not a substitute for full database backups.

Use your PostgreSQL provider's backup and recovery facilities, or for self-hosted PostgreSQL take regular off-site backups with `pg_dump` and test restoration with `pg_restore` into a separate database. Protect backups and test disaster recovery. Full PostgreSQL backups also include admin and sessions; credentials and environment configuration still require secure management. Follow your hosting provider's instructions for connection/TLS options.

For deployment use HTTPS and `NODE_ENV=production` for secure cookies. Set `TRUST_PROXY=1` only with exactly one trusted reverse proxy. Admin sessions use HTTP-only same-site cookies, passwords use scrypt, and login attempts are rate-limited. There is one admin account with no password recovery or role management. Carrier integrations, taxes, inventory, email notifications, production monitoring, legal policies and payment integration still need configuration. Banner, fallback imagery and newsletter signup are placeholders; newsletter does not collect subscriptions.

Run `npm test` in `backend/` for frontend behavior tests and API integration tests using an isolated temporary real PostgreSQL instance. The tests require the development dependencies and supported PostgreSQL binaries for the host platform.

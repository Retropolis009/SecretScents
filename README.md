# Scentcode

A fragrance storefront with a plain HTML, CSS and JavaScript frontend and a PHP API backed by PostgreSQL. Catalog, reviews, delivery cities, promotions, social settings and orders live in PostgreSQL; the customer's cart stays in their browser and survives page refreshes and navigation when browser storage is available. The backend serves the frontend and same-origin `/api` endpoints.

## Setup

1. Install PHP 8.1+ with `pdo_pgsql` and `sodium`, and PostgreSQL. Create a database and an account with permission to create and alter tables and indexes. Secure the connection and database credentials. Node.js is **not required to run the application**; it is used only for the optional test suite.
2. Copy `backend/.env.example` to `backend/.env` and set `DATABASE_URL`, `ADMIN_EMAIL` and a unique `ADMIN_PASSWORD` of at least 12 characters. Environment variables take precedence over `.env`. URL-encode special characters in the database username and password. Do not commit `.env`.
3. From `backend/`, run `php migrate.php` before starting or upgrading the application. The migration creates the schema and creates an admin only when one does not already exist; it does not seed products or cities. Back up your database first when upgrading.
4. For local development, from `backend/` run `php -S 0.0.0.0:5173 router.php` and visit `http://localhost:5173`. The PHP built-in server is not a production server. Open **Admin dashboard** in the footer and sign in. To explicitly reset credentials and invalidate sessions, stop the application, update the environment variables, run `php reset-admin.php`, then restart.
5. Add products and delivery cities, set rates and optionally configure promotion codes and social links. A new database has no products, cities, promotions or social links; checkout cannot accept orders until products and active cities are configured.

PostgreSQL is required at runtime. Use a durable managed or self-hosted database, appropriate connection security and backups. `DATABASE_URL` accepts a PostgreSQL URL and `sslmode` (for example `?sslmode=require` or `?sslmode=verify-full`); configure libpq certificates through PostgreSQL's standard environment variables. `embedded-postgres` is used only for isolated development tests.

### Production web-server routing

Serve only `frontend/` as the public document root; **never expose `backend/`, `.env`, migrations or backups as static files**. Route every `/api/` request to `backend/api.php` via PHP-FPM, preserving `REQUEST_URI`, method, headers and body. For example, adapt the following Nginx configuration, replacing paths and socket with your installation:

```nginx
server {
    listen 443 ssl;
    server_name store.example.com;
    # Configure TLS certificates and security policy here.
    root /path/to/SecretScents/frontend;
    index index.html;
    client_max_body_size 100m;
    location ^~ /api/ {
        include fastcgi_params;
        fastcgi_param SCRIPT_FILENAME /path/to/SecretScents/backend/api.php;
        fastcgi_pass unix:/run/php/php-fpm.sock;
    }
    location / { try_files $uri $uri/ =404; }
    location ~ \.php$ { return 404; }
}
```

Set `APP_ENV=production` in the PHP-FPM environment for secure cookies and make sure PHP-FPM can read the database configuration but the web user cannot expose it. Configure PHP/FPM memory limits and request timeouts for large image backups (up to 100 MB) and restrict access to the database. The application rate-limits by `REMOTE_ADDR`; configure a trusted proxy/web server to supply the real client address securely, otherwise all users behind it share a limit. Never blindly trust client-provided forwarding headers.

## Migrating existing data

Back up the existing database before upgrading. Stop the old Node backend, use the same `DATABASE_URL`, and run `php migrate.php` before starting PHP. The additive schema migration retains catalog, orders, reviews, promotions, cities, social settings and existing sessions. Existing Node scrypt admin passwords are verified using PHP sodium and upgraded to PHP's password format on successful login; admin credentials do not need to be reset. If sodium is unavailable, install it before switching or explicitly reset the admin. The case-insensitive city-name index requires existing city names to be unique regardless of case. Migrations are not versioned rollback scripts; test on a copy and retain a pre-upgrade backup. The old Node application cannot verify an upgraded PHP password, so rolling back requires resetting its admin.

For an earlier PGlite installation, **before upgrading**, open its old dashboard and download a JSON backup. Start the PHP application against a fresh PostgreSQL database, sign in, and restore the JSON under **Data**. Verify products, images, reviews, orders, promotions and cities. JSON backups do not transfer admin credentials or sessions. Older backups without promotions, cities or social settings leave those settings unchanged; backups without reviews restore an empty review list. There is no automatic PGlite database-file migration. Existing browser-local prototype data must first be exported from that prototype.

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

For deployment use HTTPS and `APP_ENV=production` for secure cookies. Admin sessions use HTTP-only same-site cookies, passwords use PHP password hashing, and login attempts are rate-limited. There is one admin account with no password recovery or role management. Carrier integrations, taxes, inventory, email notifications, production monitoring, legal policies and payment integration still need configuration. Banner, fallback imagery and newsletter signup are placeholders; newsletter does not collect subscriptions.

For tests, install Node.js 20+ and run `cd backend && npm ci`, then `REQUIRE_PGSQL_TESTS=1 npm test`. Tests cover the frontend, PHP validation and the API against an isolated temporary real PostgreSQL instance; they require PHP CLI with `pdo_pgsql` and `sodium` and a host supported by the `embedded-postgres` development package. `PHP_BIN=/path/to/php` selects a non-default PHP executable. Without `REQUIRE_PGSQL_TESTS=1`, the PostgreSQL API integration test is explicitly skipped if the PHP PostgreSQL driver is missing; that is not a substitute for running the full suite.

# Scentcode

A fragrance storefront with a plain HTML, CSS and JavaScript frontend and a PHP API backed by MySQL. Catalog, reviews, delivery cities, promotions, social settings and orders live in MySQL; the customer's cart stays in their browser and survives page refreshes and navigation when browser storage is available. The backend serves the frontend and same-origin `/api` endpoints.

## Setup

1. Install PHP 8.1+ with `pdo_mysql` and `sodium`, and MySQL 8.0+. Create a database and an account with permission to create and alter tables and indexes. Secure the connection and database credentials. Node.js is **not required to run the application**; it is used only for the optional test suite.
2. Copy `backend/.env.example` to `backend/.env` and set `DATABASE_URL`, `ADMIN_EMAIL` and a unique `ADMIN_PASSWORD` of at least 12 characters. Environment variables take precedence over `.env`. URL-encode special characters in the database username and password. Do not commit `.env`.
3. From `backend/`, run `php migrate.php` before starting or upgrading the application. The migration creates the schema and creates an admin only when one does not already exist; it does not seed products or cities. Back up your database first when upgrading.
4. For local development, from `backend/` run `php -S 0.0.0.0:5173 router.php` and visit `http://localhost:5173`. The PHP built-in server is not a production server. Open **Admin dashboard** in the footer and sign in. To explicitly reset credentials and invalidate sessions, stop the application, update the environment variables, run `php reset-admin.php`, then restart.
5. Add products and delivery cities, set rates and optionally configure promotion codes and social links. A new database has no products, cities, promotions or social links; checkout cannot accept orders until products and active cities are configured.

MySQL is required at runtime. `DATABASE_URL` must use `mysql://` (for example, `mysql://USER:PASSWORD@127.0.0.1:3306/scentcode`); URL-encode special characters in credentials. Query parameters are not supported. Use a durable managed or self-hosted MySQL server and configure verified TLS in production with `MYSQL_SSL_REQUIRED=1` and `MYSQL_SSL_CA=/path/to/ca.pem`. The PDO MySQL driver must support TLS certificate verification. The server and client should allow `max_allowed_packet` of at least 128 MB for large image data. Connections use `utf8mb4`, UTC and strict SQL mode. Data is stored in InnoDB tables.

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

PostgreSQL data is **not** read or migrated automatically by MySQL. Before switching, stop accepting orders on the old site, take a full PostgreSQL backup, and download its JSON backup from **Admin → Data & backup**. Keep both backups private. Set up a new, empty MySQL database and administrator, run `php migrate.php`, sign in, and restore the JSON backup. Restore replaces the included catalog, orders, reviews, promotions, delivery cities and social links in a transaction. Check product images, reviews, order totals, promotion dates and usage counts, cities and social links before directing customers to the new site. Export after disabling writes so changes are not missed. Retain the original PostgreSQL database and backup for rollback.

The dashboard JSON backup **does not contain administrator credentials or sessions**: configure a new admin for MySQL, and existing users must sign in again. Promotion and order dates from the backup are converted to UTC. MySQL's case- and accent-insensitive city-name uniqueness can reject names that PostgreSQL allowed; resolve duplicates in the old dashboard or backup before restoring. A backup without reviews restores an empty review list; older backups without promotions, cities, social links or checkout settings leave those respective MySQL settings unchanged. The 100 MB JSON restore limit still applies. For an earlier PGlite or browser-local installation, export from the old application first. There is no direct PostgreSQL/PGlite database-file import.

`php migrate.php` is idempotent for this MySQL schema and creates the initial admin only if missing. MySQL DDL commits implicitly, so schema creation is not transactional; fix the error and rerun after a partial failure. Schema changes are not versioned rollback scripts, so test on a copy and keep a backup before upgrading.

## Store management

- **Products:** Add an optional description (up to 2,000 characters); it appears on product cards and the product page. Existing products and older backups start with an empty description. Add up to five PNG, JPEG, WebP or animated GIF files (1.5 MB each), choose a cover, and see a live card preview. Visitors can post named, rated reviews per product; administrators can delete them. Reviews are public immediately, are not verified purchases and are rate-limited. Plan moderation and abuse prevention for a public launch.
- **Delivery cities:** Add and remove cities, edit fees or disable them. Only active cities can be selected at checkout; the server checks availability and calculates the current fee. Orders snapshot the city and charge so later edits or removal do not change past orders.
- **Promotions:** Create, edit, activate, deactivate or delete percentage and fixed-rupee discounts. Optional start/end times, minimum subtotal, maximum discount and usage limit are enforced by the server when quoting and placing an order. Start/end inputs use the administrator's local time; the end is exclusive. Discounts apply to product subtotal, never delivery, and cannot exceed the subtotal. Uses count successful orders, including orders later cancelled; deleting a code discards its counter.
- **Social links:** Configure HTTPS links for TikTok, Instagram, Facebook and a WhatsApp group invite. Blank entries are hidden. URLs must point to the relevant platform; WhatsApp group links must use `chat.whatsapp.com`.
- **Orders:** Order details include customer, delivery, items and price breakdown. Use **Copy invoice** or **Download invoice** to share a plain-text message with item prices, quantities, discounts, delivery, payment method and order status. Copying requires browser clipboard access (or its fallback); downloads work independently. XLSX export is also available under Data.

The bag is stored in browser local storage, not in an account: clearing browser data, using a different browser/device, or blocked storage prevents persistence. Removed products are pruned when the catalog loads successfully; a failed catalog request leaves the saved bag intact. An open checkout asks for a refresh if another tab changes the bag. A successfully placed order clears the unchanged bag.

Checkout supports cash on delivery and, when configured, manual **Online transfer**. Run `php migrate.php` after upgrading to add checkout settings without overwriting existing values. In **Admin → Checkout**, edit the checkout and order confirmation messages, enter bank/payment instructions and enable online transfer. Transfer is disabled by default and cannot be enabled without instructions. Instructions appear at checkout and on the order confirmation; if instructions change while checkout is open, the customer must refresh and review them before ordering. The order records the selected method. Transfers take place outside the site: **no payment is collected or verified**, and payment status is not tracked. Check transfers independently before fulfilling orders; the dashboard's order value is not a measure of payments received. This is not a payment gateway.

## Backups and operations

Download the admin JSON backup under **Data**. It contains products, images, orders, reviews, promotion settings and usage counts, cities, social links and checkout settings. Restore replaces the sections included in the file in a transaction; download a current backup first. JSON files contain personal customer information: store and transmit them securely. Restore accepts files up to 100 MB and is not a substitute for full database backups.

Use your MySQL provider's backup and recovery facilities, or take regular off-site backups with `mysqldump --single-transaction` and test restoration using the MySQL client into a separate database. Protect backups and test disaster recovery. Full MySQL backups also include admin and sessions; credentials and environment configuration still require secure management. Follow your hosting provider's instructions for connection and TLS options.

For deployment use HTTPS and `APP_ENV=production` for secure cookies. Admin sessions use HTTP-only same-site cookies, passwords use PHP password hashing, and login attempts are rate-limited. There is one admin account with no password recovery or role management. Carrier integrations, taxes, inventory, email notifications, production monitoring, legal policies and payment integration still need configuration. Banner, fallback imagery and newsletter signup are placeholders; newsletter does not collect subscriptions.

For tests, install Node.js 20+ and run `cd backend && npm ci`. Create an **empty, disposable** MySQL test database whose name starts with `scentcode_test_`, then run:

```sh
MYSQL_TEST_URL='mysql://USER:PASSWORD@127.0.0.1:3306/scentcode_test_local' REQUIRE_MYSQL_TESTS=1 npm test
```

The database is populated by the tests and must be discarded afterwards; the suite refuses databases with existing tables. Never use production data. Tests exercise migrations, API, checkout, reviews, backup/restore and the frontend, using PHP CLI with `pdo_mysql` and `sodium`. `PHP_BIN=/path/to/php` selects a non-default PHP executable. Without `REQUIRE_MYSQL_TESTS=1`, the API integration test is explicitly skipped if PHP's MySQL driver or the test URL is missing; that is not a substitute for running the full suite. CI is configured to run the suite against MySQL 8.

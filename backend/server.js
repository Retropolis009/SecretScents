import "dotenv/config";
import express from "express";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import { Pool } from "pg";
import { PGlite } from "@electric-sql/pglite";
import crypto from "node:crypto";
import { promisify } from "node:util";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const frontend = path.resolve(root, "../frontend");
const scrypt = promisify(crypto.scrypt);
const port = Number(process.env.PORT || 5173);
if (!process.env.DATABASE_URL && !process.env.PGLITE_DIR)
  throw new Error(
    "Set DATABASE_URL to a PostgreSQL connection string (or PGLITE_DIR for local development).",
  );
const db = process.env.DATABASE_URL
  ? new Pool({ connectionString: process.env.DATABASE_URL })
  : new PGlite(process.env.PGLITE_DIR);
const query = (sql, args = []) => db.query(sql, args);
async function transaction(fn) {
  if (db instanceof PGlite) return db.transaction(fn);
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
const initial = [
  [
    "01",
    "Santal",
    "WOODY · WARM",
    "Sandalwood, amber, musk",
    2490,
    "BESTSELLER",
    "Woody",
    "one",
  ],
  [
    "02",
    "Fleur",
    "FLORAL · SOFT",
    "Rose, peony, white musk",
    2290,
    "",
    "Floral",
    "two",
  ],
  [
    "03",
    "Noir",
    "AMBER · DEEP",
    "Oud, vanilla, amber",
    2690,
    "BESTSELLER",
    "Amber",
    "three",
  ],
  [
    "04",
    "Sol",
    "FRESH · BRIGHT",
    "Bergamot, neroli, cedar",
    2290,
    "NEW",
    "Fresh",
    "four",
  ],
  [
    "05",
    "Muse",
    "FLORAL · MODERN",
    "Jasmine, iris, soft musk",
    2490,
    "",
    "Floral",
    "five",
  ],
  [
    "06",
    "Oud",
    "WOODY · RICH",
    "Oud, saffron, sandalwood",
    2890,
    "",
    "Woody",
    "six",
  ],
  [
    "07",
    "Haze",
    "FRESH · AIRY",
    "Fig, vetiver, green tea",
    2390,
    "NEW",
    "Fresh",
    "seven",
  ],
  [
    "08",
    "Afterglow",
    "AMBER · SOFT",
    "Vanilla, tonka, amber",
    2690,
    "",
    "Amber",
    "eight",
  ],
];
await query(
  `CREATE TABLE IF NOT EXISTS products (id text PRIMARY KEY, name text NOT NULL, family text NOT NULL, notes text NOT NULL, price integer NOT NULL CHECK(price >= 0), tag text NOT NULL DEFAULT '', tags jsonb NOT NULL DEFAULT '[]', type text NOT NULL, shade text NOT NULL DEFAULT 'one', image text NOT NULL DEFAULT '')`,
);
await query(
  `ALTER TABLE products ADD COLUMN IF NOT EXISTS images jsonb NOT NULL DEFAULT '[]'`,
);
await query(
  `UPDATE products SET images=jsonb_build_array(image) WHERE image<>'' AND images='[]'::jsonb`,
);
await query(
  `CREATE TABLE IF NOT EXISTS orders (id text PRIMARY KEY, date timestamptz NOT NULL DEFAULT now(), customer text NOT NULL, email text NOT NULL, address text NOT NULL, items jsonb NOT NULL, total integer NOT NULL, status text NOT NULL DEFAULT 'New')`,
);
await query(
  `ALTER TABLE orders ADD COLUMN IF NOT EXISTS phone text NOT NULL DEFAULT ''`,
);
await query(
  `ALTER TABLE orders ADD COLUMN IF NOT EXISTS city text NOT NULL DEFAULT ''`,
);
await query(
  `ALTER TABLE orders ADD COLUMN IF NOT EXISTS postal_code text NOT NULL DEFAULT ''`,
);
await query(
  `ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_fee integer NOT NULL DEFAULT 0`,
);
await query(
  `ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_method text NOT NULL DEFAULT ''`,
);
await query(
  `ALTER TABLE orders ADD COLUMN IF NOT EXISTS order_note text NOT NULL DEFAULT ''`,
);
await query(
  `CREATE TABLE IF NOT EXISTS delivery_cities (id text PRIMARY KEY, name text UNIQUE NOT NULL, fee integer NOT NULL CHECK(fee>=0), active boolean NOT NULL DEFAULT true)`,
);
await query(
  `ALTER TABLE orders ADD COLUMN IF NOT EXISTS subtotal integer NOT NULL DEFAULT 0`,
);
await query(
  `ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount integer NOT NULL DEFAULT 0`,
);
await query(
  `ALTER TABLE orders ADD COLUMN IF NOT EXISTS promo_code text NOT NULL DEFAULT ''`,
);
await query(
  `UPDATE orders SET subtotal=total WHERE subtotal=0 AND total>0 AND discount=0`,
);
await query(
  `CREATE TABLE IF NOT EXISTS promotions (code text PRIMARY KEY, percent integer NOT NULL CHECK(percent BETWEEN 1 AND 100), active boolean NOT NULL DEFAULT true)`,
);
await query(
  `CREATE TABLE IF NOT EXISTS reviews (id text PRIMARY KEY, product_id text NOT NULL REFERENCES products(id) ON DELETE CASCADE, name text NOT NULL, rating integer NOT NULL CHECK(rating BETWEEN 1 AND 5), body text NOT NULL, date timestamptz NOT NULL DEFAULT now())`,
);
await query(
  `CREATE TABLE IF NOT EXISTS admins (id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1), email text UNIQUE NOT NULL, password_hash text NOT NULL)`,
);
await query(
  `CREATE TABLE IF NOT EXISTS sessions (token_hash text PRIMARY KEY, expires_at timestamptz NOT NULL)`,
);
await query("DELETE FROM sessions WHERE expires_at <= now()");
await query(
  `CREATE TABLE IF NOT EXISTS settings (key text PRIMARY KEY, value text NOT NULL)`,
);
await transaction(async (client) => {
  const citySeed = await client.query(
    "INSERT INTO settings(key,value) VALUES ('cities_seeded','1') ON CONFLICT DO NOTHING RETURNING key",
  );
  if (citySeed.rows.length)
    for (const name of [
      "Karachi",
      "Lahore",
      "Islamabad",
      "Rawalpindi",
      "Faisalabad",
      "Multan",
      "Peshawar",
      "Quetta",
      "Hyderabad",
      "Sialkot",
      "Gujranwala",
      "Bahawalpur",
    ])
      await client.query(
        "INSERT INTO delivery_cities(id,name,fee,active) VALUES($1,$2,$3,true) ON CONFLICT DO NOTHING",
        [name.toLowerCase(), name, 250],
      );
  const promoSeed = await client.query(
    "INSERT INTO settings(key,value) VALUES ('promotions_seeded','1') ON CONFLICT DO NOTHING RETURNING key",
  );
  if (promoSeed.rows.length && process.env.SEED_DEMO_PROMO === "true")
    await client.query(
      "INSERT INTO promotions(code,percent,active) VALUES ('WELCOME10',10,true) ON CONFLICT DO NOTHING",
    );
  const seeded = await client.query(
    "INSERT INTO settings(key,value) VALUES ('seeded','1') ON CONFLICT DO NOTHING RETURNING key",
  );
  if (seeded.rows.length)
    for (const [id, name, family, notes, price, tag, type, shade] of initial)
      await client.query(
        "INSERT INTO products(id,name,family,notes,price,tag,tags,type,shade) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)",
        [
          id,
          `No. ${id} — ${name}`,
          family,
          notes,
          price,
          tag,
          JSON.stringify(tag ? [tag] : []),
          type,
          shade,
        ],
      );
});
if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
  if (process.env.ADMIN_PASSWORD.length < 12)
    throw new Error("ADMIN_PASSWORD must contain at least 12 characters.");
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = (await scrypt(process.env.ADMIN_PASSWORD, salt, 64)).toString(
    "hex",
  );
  await query(
    "INSERT INTO admins(id,email,password_hash) VALUES (1,$1,$2) ON CONFLICT (id) DO NOTHING",
    [process.env.ADMIN_EMAIL.trim().toLowerCase(), `${salt}:${hash}`],
  );
}
const app = express();
// Opt in only when exactly one trusted reverse proxy sits in front of the app.
if (process.env.TRUST_PROXY === "1") app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use((req, res, next) => {
  res.set("X-Content-Type-Options", "nosniff");
  res.set("Referrer-Policy", "same-origin");
  if (req.path.startsWith("/api/")) res.set("Cache-Control", "no-store");
  next();
});
app.use(cookieParser());
// Cookies are same-site and every API mutation must be JSON and originate from this host.
app.use("/api", (req, res, next) => {
  if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    const origin = req.get("origin");
    if (
      (origin &&
        (() => {
          try {
            return new URL(origin).host !== req.get("host");
          } catch {
            return true;
          }
        })()) ||
      req.get("sec-fetch-site") === "cross-site" ||
      !req.is("application/json")
    )
      return res
        .status(403)
        .json({ error: "Invalid request origin or content type." });
  }
  next();
});
const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
const digest = (token) =>
  crypto.createHash("sha256").update(token).digest("hex");
async function requireAdmin(req, res, next) {
  try {
    const token = req.cookies.ss_session;
    if (!token) return res.status(401).json({ error: "Please sign in." });
    const result = await query(
      "SELECT token_hash FROM sessions WHERE token_hash=$1 AND expires_at > now()",
      [digest(token)],
    );
    if (!result.rows.length)
      return res
        .status(401)
        .json({ error: "Session expired. Please sign in." });
    req.sessionHash = digest(token);
    next();
  } catch (e) {
    next(e);
  }
}
// Larger backups can contain several images per product. Authenticate before parsing them.
app.use("/api/admin/restore", requireAdmin, express.json({ limit: "100mb" }));
app.use(express.json({ limit: "15mb" }));
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many attempts. Try again later." },
});
app.post(
  "/api/admin/login",
  loginLimiter,
  asyncHandler(async (req, res) => {
    const email = String(req.body.email || "")
        .trim()
        .toLowerCase(),
      password = String(req.body.password || "");
    if (password.length > 1024)
      return res.status(400).json({ error: "Invalid credentials." });
    const result = await query(
      "SELECT email,password_hash FROM admins WHERE email=$1",
      [email],
    );
    let valid = false;
    if (result.rows[0]) {
      const [salt, expected] = result.rows[0].password_hash.split(":");
      const actual = await scrypt(password, salt, 64);
      valid = crypto.timingSafeEqual(actual, Buffer.from(expected, "hex"));
    }
    if (!valid)
      return res.status(401).json({ error: "Invalid email or password." });
    const token = crypto.randomBytes(32).toString("hex");
    await query(
      "INSERT INTO sessions(token_hash,expires_at) VALUES ($1,now() + interval '12 hours')",
      [digest(token)],
    );
    res.cookie("ss_session", token, {
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
      maxAge: 12 * 60 * 60 * 1000,
      path: "/",
    });
    res.json({ email });
  }),
);
app.get(
  "/api/admin/session",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const result = await query("SELECT email FROM admins WHERE id=1");
    res.json({ email: result.rows[0].email });
  }),
);
app.post(
  "/api/admin/logout",
  requireAdmin,
  asyncHandler(async (req, res) => {
    await query("DELETE FROM sessions WHERE token_hash=$1", [req.sessionHash]);
    res.clearCookie("ss_session", { path: "/" });
    res.json({ ok: true });
  }),
);
const validImage = (image) =>
  typeof image === "string" &&
  /^data:image\/(png|jpeg|gif|webp);base64,[a-z0-9+/=]+$/i.test(image) &&
  image.length <= 2100000;
function productImages(p) {
  return p.images === undefined ? (p.image ? [p.image] : []) : p.images;
}
function validProduct(p) {
  const images = p && productImages(p);
  return (
    p &&
    typeof p.id === "string" &&
    p.id.length > 0 &&
    p.id.length <= 100 &&
    typeof p.name === "string" &&
    p.name.trim().length > 0 &&
    p.name.length <= 200 &&
    typeof p.family === "string" &&
    p.family.length <= 150 &&
    typeof p.notes === "string" &&
    p.notes.length <= 500 &&
    Number.isInteger(p.price) &&
    p.price >= 0 &&
    p.price <= 100000000 &&
    typeof p.type === "string" &&
    p.type.length <= 100 &&
    typeof (p.tag || "") === "string" &&
    (p.tag || "").length <= 100 &&
    Array.isArray(p.tags || []) &&
    (p.tags || []).length <= 20 &&
    (p.tags || []).every(
      (t) => typeof t === "string" && t.length > 0 && t.length <= 50,
    ) &&
    typeof (p.shade || "") === "string" &&
    Array.isArray(images) &&
    images.length <= 5 &&
    images.every(validImage)
  );
}
function productValues(p) {
  const images = productImages(p);
  return [
    p.id,
    p.name.trim(),
    p.family,
    p.notes,
    p.price,
    p.tag || "",
    JSON.stringify(p.tags || []),
    p.type,
    p.shade || "one",
    images[0] || "",
    JSON.stringify(images),
  ];
}
const insertProduct =
  "INSERT INTO products(id,name,family,notes,price,tag,tags,type,shade,image,images) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)";
app.get(
  "/api/products",
  asyncHandler(async (req, res) =>
    res.json(
      (
        await query(
          `SELECT p.*, (SELECT count(*)::int FROM reviews r WHERE r.product_id=p.id) AS review_count, (SELECT COALESCE(ROUND(AVG(r.rating)::numeric,1),0)::float FROM reviews r WHERE r.product_id=p.id) AS review_average, (SELECT jsonb_build_object('name',r.name,'body',r.body,'rating',r.rating) FROM reviews r WHERE r.product_id=p.id ORDER BY r.date DESC LIMIT 1) AS latest_review FROM products p ORDER BY p.id`,
        )
      ).rows,
    ),
  ),
);
app.post(
  "/api/admin/products",
  requireAdmin,
  asyncHandler(async (req, res) => {
    if (!validProduct(req.body))
      return res
        .status(400)
        .json({ error: "Invalid product details or image." });
    await query(insertProduct, productValues(req.body));
    res.status(201).json({ ok: true });
  }),
);
app.put(
  "/api/admin/products/:id",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const p = { ...req.body, id: req.params.id };
    if (!validProduct(p))
      return res
        .status(400)
        .json({ error: "Invalid product details or image." });
    const r = await query(
      "UPDATE products SET name=$2,family=$3,notes=$4,price=$5,tag=$6,tags=$7,type=$8,shade=$9,image=$10,images=$11 WHERE id=$1 RETURNING id",
      productValues(p),
    );
    if (!r.rows.length)
      return res.status(404).json({ error: "Product not found." });
    res.json({ ok: true });
  }),
);
app.delete(
  "/api/admin/products/:id",
  requireAdmin,
  asyncHandler(async (req, res) => {
    await query("DELETE FROM products WHERE id=$1", [req.params.id]);
    res.json({ ok: true });
  }),
);
const publicLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests. Please try again later." },
});
const fail = (message) => Object.assign(new Error(message), { status: 400 });
const normalizeCode = (code) =>
  String(code || "")
    .trim()
    .toUpperCase();
function validItems(items) {
  return (
    Array.isArray(items) &&
    items.length > 0 &&
    items.length <= 100 &&
    items.every(
      (i) =>
        i &&
        typeof i.id === "string" &&
        Number.isInteger(i.qty) &&
        i.qty > 0 &&
        i.qty <= 100,
    ) &&
    new Set(items.map((i) => i.id)).size === items.length
  );
}
app.get(
  "/api/delivery-cities",
  asyncHandler(async (req, res) =>
    res.json(
      (
        await query(
          "SELECT id,name,fee FROM delivery_cities WHERE active=true ORDER BY name",
        )
      ).rows,
    ),
  ),
);
app.get(
  "/api/admin/delivery-cities",
  requireAdmin,
  asyncHandler(async (req, res) =>
    res.json(
      (
        await query(
          "SELECT id,name,fee,active FROM delivery_cities ORDER BY name",
        )
      ).rows,
    ),
  ),
);
app.patch(
  "/api/admin/delivery-cities/:id",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { fee, active } = req.body;
    if (
      !Number.isInteger(fee) ||
      fee < 0 ||
      fee > 1000000 ||
      typeof active !== "boolean"
    )
      throw fail("Enter a valid delivery charge and status.");
    const r = await query(
      "UPDATE delivery_cities SET fee=$2,active=$3 WHERE id=$1 RETURNING id",
      [req.params.id, fee, active],
    );
    if (!r.rows.length)
      return res.status(404).json({ error: "City not found." });
    res.json({ ok: true });
  }),
);
async function quote(client, items, code, cityId) {
  if (!validItems(items)) throw fail("Please check your cart.");
  const cities = (
    await client.query(
      "SELECT id,name,fee FROM delivery_cities WHERE id=$1 AND active=true",
      [typeof cityId === "string" ? cityId : ""],
    )
  ).rows;
  if (!cities.length) throw fail("Please select an available delivery city.");
  const products = (
    await client.query(
      "SELECT id,name,price FROM products WHERE id = ANY($1::text[])",
      [items.map((i) => i.id)],
    )
  ).rows;
  if (products.length !== items.length)
    throw fail("One or more products are no longer available.");
  const snapshot = items.map((i) => {
    const p = products.find((p) => p.id === i.id);
    return { id: p.id, name: p.name, price: p.price, qty: i.qty };
  });
  const subtotal = snapshot.reduce((s, i) => s + i.price * i.qty, 0);
  if (subtotal > 2146000000) throw fail("Order total is too large.");
  let discount = 0,
    promoCode = normalizeCode(code);
  if (promoCode) {
    if (!/^[A-Z0-9_-]{3,30}$/.test(promoCode))
      throw fail("Invalid promotion code.");
    const result = await client.query(
      "SELECT percent FROM promotions WHERE code=$1 AND active=true",
      [promoCode],
    );
    if (!result.rows.length)
      throw fail("This promotion code is invalid or inactive.");
    discount = Math.round((subtotal * result.rows[0].percent) / 100);
  }
  const deliveryFee = cities[0].fee;
  return {
    items: snapshot,
    subtotal,
    discount,
    deliveryFee,
    city: cities[0].name,
    total: subtotal - discount + deliveryFee,
    promoCode,
  };
}
app.post(
  "/api/checkout/quote",
  publicLimiter,
  asyncHandler(async (req, res) =>
    res.json(
      await quote(db, req.body.items, req.body.promoCode, req.body.cityId),
    ),
  ),
);
app.post(
  "/api/orders",
  publicLimiter,
  asyncHandler(async (req, res) => {
    const {
      customer,
      email,
      phone,
      address,
      postalCode,
      orderNote,
      items,
      promoCode,
      cityId,
      paymentMethod,
      expectedTotal,
    } = req.body;
    const validText = (v, max) =>
      typeof v === "string" && v.trim().length > 0 && v.length <= max;
    if (
      !validText(customer, 150) ||
      !validText(email, 254) ||
      !/^\S+@\S+\.\S+$/.test(email) ||
      !validText(address, 1000) ||
      !validText(phone, 25) ||
      !/^[+0-9 ()-]{7,25}$/.test(phone) ||
      typeof (postalCode || "") !== "string" ||
      (postalCode || "").length > 20 ||
      typeof (orderNote || "") !== "string" ||
      (orderNote || "").length > 1000 ||
      paymentMethod !== "cod" ||
      !Number.isInteger(expectedTotal) ||
      expectedTotal < 0
    )
      throw fail("Please check your contact and delivery details.");
    const result = await transaction(async (client) => {
      const pricing = await quote(client, items, promoCode, cityId);
      if (pricing.total !== expectedTotal)
        throw fail(
          "Your order total has changed. Please review your updated total.",
        );
      const id = "SS-" + crypto.randomBytes(6).toString("hex").toUpperCase();
      await client.query(
        "INSERT INTO orders(id,customer,email,phone,address,city,postal_code,order_note,payment_method,items,total,status,subtotal,discount,promo_code,delivery_fee) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)",
        [
          id,
          customer.trim(),
          email.trim(),
          phone.trim(),
          address.trim(),
          pricing.city,
          (postalCode || "").trim(),
          (orderNote || "").trim(),
          "Cash on delivery",
          JSON.stringify(pricing.items),
          pricing.total,
          "New",
          pricing.subtotal,
          pricing.discount,
          pricing.promoCode,
          pricing.deliveryFee,
        ],
      );
      return { id, ...pricing };
    });
    res.status(201).json(result);
  }),
);
app.get(
  "/api/admin/promotions",
  requireAdmin,
  asyncHandler(async (req, res) =>
    res.json(
      (await query("SELECT code,percent,active FROM promotions ORDER BY code"))
        .rows,
    ),
  ),
);
app.post(
  "/api/admin/promotions",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const code = normalizeCode(req.body.code),
      percent = Number(req.body.percent);
    if (
      !/^[A-Z0-9_-]{3,30}$/.test(code) ||
      !Number.isInteger(percent) ||
      percent < 1 ||
      percent > 100
    )
      throw fail(
        "Use a 3–30 character code and a discount between 1 and 100%.",
      );
    const r = await query(
      "INSERT INTO promotions(code,percent,active) VALUES($1,$2,true) ON CONFLICT DO NOTHING RETURNING code",
      [code, percent],
    );
    if (!r.rows.length) throw fail("That promotion code already exists.");
    res.status(201).json({ ok: true });
  }),
);
app.patch(
  "/api/admin/promotions/:code",
  requireAdmin,
  asyncHandler(async (req, res) => {
    if (typeof req.body.active !== "boolean")
      throw fail("Invalid promotion status.");
    const r = await query(
      "UPDATE promotions SET active=$2 WHERE code=$1 RETURNING code",
      [normalizeCode(req.params.code), req.body.active],
    );
    if (!r.rows.length)
      return res.status(404).json({ error: "Promotion not found." });
    res.json({ ok: true });
  }),
);
app.delete(
  "/api/admin/promotions/:code",
  requireAdmin,
  asyncHandler(async (req, res) => {
    await query("DELETE FROM promotions WHERE code=$1", [
      normalizeCode(req.params.code),
    ]);
    res.json({ ok: true });
  }),
);
app.get(
  "/api/products/:id/reviews",
  asyncHandler(async (req, res) => {
    const product = await query("SELECT id FROM products WHERE id=$1", [
      req.params.id,
    ]);
    if (!product.rows.length)
      return res.status(404).json({ error: "Product not found." });
    res.json(
      (
        await query(
          "SELECT id,product_id,name,rating,body,date FROM reviews WHERE product_id=$1 ORDER BY date DESC LIMIT 100",
          [req.params.id],
        )
      ).rows,
    );
  }),
);
app.post(
  "/api/products/:id/reviews",
  publicLimiter,
  asyncHandler(async (req, res) => {
    const { name, rating, body } = req.body;
    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.length > 80 ||
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5 ||
      typeof body !== "string" ||
      !body.trim() ||
      body.length > 1000
    )
      throw fail(
        "Please enter your name, a rating and a review (up to 1,000 characters).",
      );
    const product = await query("SELECT id FROM products WHERE id=$1", [
      req.params.id,
    ]);
    if (!product.rows.length)
      return res.status(404).json({ error: "Product not found." });
    const id = crypto.randomUUID();
    await query(
      "INSERT INTO reviews(id,product_id,name,rating,body) VALUES($1,$2,$3,$4,$5)",
      [id, req.params.id, name.trim(), rating, body.trim()],
    );
    res.status(201).json({ ok: true });
  }),
);
app.get(
  "/api/admin/reviews",
  requireAdmin,
  asyncHandler(async (req, res) =>
    res.json(
      (
        await query(
          "SELECT reviews.*,products.name AS product_name FROM reviews JOIN products ON products.id=reviews.product_id ORDER BY reviews.date DESC LIMIT 500",
        )
      ).rows,
    ),
  ),
);
app.delete(
  "/api/admin/reviews/:id",
  requireAdmin,
  asyncHandler(async (req, res) => {
    await query("DELETE FROM reviews WHERE id=$1", [req.params.id]);
    res.json({ ok: true });
  }),
);
app.get(
  "/api/admin/orders",
  requireAdmin,
  asyncHandler(async (req, res) =>
    res.json((await query("SELECT * FROM orders ORDER BY date DESC")).rows),
  ),
);
app.patch(
  "/api/admin/orders/:id",
  requireAdmin,
  asyncHandler(async (req, res) => {
    if (
      !["New", "Processing", "Fulfilled", "Cancelled"].includes(req.body.status)
    )
      return res.status(400).json({ error: "Invalid status." });
    const r = await query(
      "UPDATE orders SET status=$2 WHERE id=$1 RETURNING id",
      [req.params.id, req.body.status],
    );
    if (!r.rows.length)
      return res.status(404).json({ error: "Order not found." });
    res.json({ ok: true });
  }),
);
app.get(
  "/api/admin/backup",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const products = (await query("SELECT * FROM products ORDER BY id")).rows,
      orders = (await query("SELECT * FROM orders ORDER BY date DESC")).rows,
      reviews = (await query("SELECT * FROM reviews ORDER BY date DESC")).rows,
      promotions = (await query("SELECT * FROM promotions ORDER BY code")).rows,
      cities = (await query("SELECT * FROM delivery_cities ORDER BY name"))
        .rows;
    res.json({ version: 4, products, orders, reviews, promotions, cities });
  }),
);
function validOrder(o) {
  return (
    o &&
    typeof o.id === "string" &&
    o.id.length <= 100 &&
    typeof o.customer === "string" &&
    typeof o.email === "string" &&
    typeof o.address === "string" &&
    Array.isArray(o.items) &&
    o.items.length <= 100 &&
    o.items.every(
      (i) =>
        typeof i.name === "string" &&
        Number.isInteger(i.qty) &&
        i.qty > 0 &&
        Number.isInteger(i.price) &&
        i.price >= 0,
    ) &&
    Number.isInteger(o.total) &&
    o.total >= 0 &&
    ["New", "Processing", "Fulfilled", "Cancelled"].includes(o.status) &&
    !Number.isNaN(Date.parse(o.date)) &&
    Number.isInteger(o.subtotal ?? o.total) &&
    Number.isInteger(o.discount ?? 0) &&
    typeof (o.promo_code ?? "") === "string"
  );
}
function validReview(r) {
  return (
    r &&
    typeof r.id === "string" &&
    typeof r.product_id === "string" &&
    typeof r.name === "string" &&
    r.name.length <= 80 &&
    Number.isInteger(r.rating) &&
    r.rating >= 1 &&
    r.rating <= 5 &&
    typeof r.body === "string" &&
    r.body.length <= 1000 &&
    !Number.isNaN(Date.parse(r.date))
  );
}
function validPromotion(p) {
  return (
    p &&
    typeof p.code === "string" &&
    /^[A-Z0-9_-]{3,30}$/.test(p.code) &&
    Number.isInteger(p.percent) &&
    p.percent >= 1 &&
    p.percent <= 100 &&
    typeof p.active === "boolean"
  );
}
app.post(
  "/api/admin/restore",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { products, orders, reviews = [], promotions, cities } = req.body;
    if (
      !Array.isArray(products) ||
      products.length > 1000 ||
      !products.every(validProduct) ||
      !Array.isArray(orders) ||
      orders.length > 10000 ||
      !orders.every(validOrder) ||
      !Array.isArray(reviews) ||
      reviews.length > 10000 ||
      !reviews.every(validReview) ||
      reviews.some((r) => !products.some((p) => p.id === r.product_id)) ||
      (promotions !== undefined &&
        (!Array.isArray(promotions) ||
          promotions.length > 1000 ||
          !promotions.every(validPromotion))) ||
      (cities !== undefined &&
        (!Array.isArray(cities) ||
          cities.length > 100 ||
          !cities.every(
            (c) =>
              c &&
              typeof c.id === "string" &&
              typeof c.name === "string" &&
              Number.isInteger(c.fee) &&
              c.fee >= 0 &&
              c.fee <= 1000000 &&
              typeof c.active === "boolean",
          )))
    )
      return res.status(400).json({ error: "Invalid backup." });
    await transaction(async (client) => {
      await client.query("DELETE FROM products");
      await client.query("DELETE FROM orders");
      for (const p of products)
        await client.query(insertProduct, productValues(p));
      for (const o of orders)
        await client.query(
          "INSERT INTO orders(id,date,customer,email,address,items,total,status,subtotal,discount,promo_code,phone,city,postal_code,delivery_fee,payment_method,order_note) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)",
          [
            o.id,
            o.date,
            o.customer,
            o.email,
            o.address,
            JSON.stringify(o.items),
            o.total,
            o.status,
            o.subtotal ?? o.total,
            o.discount ?? 0,
            o.promo_code ?? "",
            o.phone ?? "",
            o.city ?? "",
            o.postal_code ?? "",
            o.delivery_fee ?? 0,
            o.payment_method ?? "",
            o.order_note ?? "",
          ],
        );
      for (const r of reviews)
        await client.query(
          "INSERT INTO reviews(id,product_id,name,rating,body,date) VALUES($1,$2,$3,$4,$5,$6)",
          [r.id, r.product_id, r.name, r.rating, r.body, r.date],
        );
      if (cities !== undefined) {
        for (const c of cities) {
          await client.query(
            "UPDATE delivery_cities SET fee=$2,active=$3 WHERE id=$1",
            [c.id, c.fee, c.active],
          );
        }
      }
      if (promotions !== undefined) {
        await client.query("DELETE FROM promotions");
        for (const p of promotions)
          await client.query(
            "INSERT INTO promotions(code,percent,active) VALUES($1,$2,$3)",
            [p.code, p.percent, p.active],
          );
      }
    });
    res.json({ ok: true });
  }),
);
for (const file of [
  "index.html",
  "products.html",
  "checkout.html",
  "app.js",
  "checkout.js",
  "style.css",
])
  app.get("/" + file, (req, res) => res.sendFile(path.join(frontend, file)));
app.get("/", (req, res) => res.sendFile(path.join(frontend, "index.html")));
app.use(
  "/public",
  express.static(path.join(frontend, "public"), { fallthrough: false }),
);
app.use((err, req, res, next) => {
  if (!err.status || err.status >= 500) console.error(err);
  if (res.headersSent) return next(err);
  res
    .status(err.status || 500)
    .json({
      error:
        err.status && err.status < 500
          ? err.message
          : "Server error. Please try again.",
    });
});
app.listen(port, "0.0.0.0", () =>
  console.log(`Secret Scents running on port ${port}`),
);

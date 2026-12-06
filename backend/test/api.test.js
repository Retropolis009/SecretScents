import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { once } from "node:events";

test("store API protects admin and persists products, tags, orders and backups", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "secret-scents-test-"));
  const port = 18765;
  let child;
  async function start() {
    child = spawn(process.execPath, ["server.js"], {
      env: {
        ...process.env,
        DATABASE_URL: "",
        PGLITE_DIR: dir,
        ADMIN_EMAIL: "test@example.com",
        ADMIN_PASSWORD: "test-password-12345",
        PORT: String(port),
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error("Server startup timeout")),
        30000,
      );
      child.stdout.on("data", (d) => {
        if (String(d).includes("running on port")) {
          clearTimeout(timeout);
          resolve();
        }
      });
      child.stderr.on("data", (d) => process.stderr.write(d));
      child.once("exit", (code) => {
        clearTimeout(timeout);
        reject(Error("Server exited " + code));
      });
    });
  }
  async function stop() {
    if (child && child.exitCode === null) {
      child.kill();
      await once(child, "exit");
    }
  }
  async function request(url, options = {}) {
    const res = await fetch(`http://127.0.0.1:${port}${url}`, options);
    return { res, data: await res.json() };
  }
  const json = (method, body, cookie) => ({
    method,
    headers: {
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(body),
  });
  try {
    await start();
    let r = await request("/api/products");
    assert.equal(r.data.length, 8);
    r = await request("/api/admin/orders");
    assert.equal(r.res.status, 401);
    r = await request(
      "/api/admin/login",
      json("POST", { email: "test@example.com", password: "wrong" }),
    );
    assert.equal(r.res.status, 401);
    r = await request(
      "/api/admin/login",
      json("POST", {
        email: "test@example.com",
        password: "test-password-12345",
      }),
    );
    assert.equal(r.res.status, 200);
    const cookie = r.res.headers.get("set-cookie").split(";")[0];
    assert.match(r.res.headers.get("set-cookie"), /HttpOnly/);
    const product = {
      id: "test-product",
      name: "Test scent",
      family: "FRESH",
      notes: "Citrus",
      price: 1234,
      type: "Fresh",
      tag: "NEW",
      tags: ["gift", "summer"],
      shade: "one",
      images: [
        "data:image/gif;base64,R0lGODlhAQABAAAAACw=",
        "data:image/png;base64,aGVsbG8=",
      ],
    };
    r = await request("/api/admin/products", json("POST", product, cookie));
    assert.equal(r.res.status, 201);
    r = await request("/api/products");
    assert.deepEqual(r.data.find((p) => p.id === product.id).tags, [
      "gift",
      "summer",
    ]);
    assert.deepEqual(
      r.data.find((p) => p.id === product.id).images,
      product.images,
    );
    r = await request("/api/delivery-cities");
    assert.ok(r.data.some((c) => c.id === "karachi" && c.fee === 250));
    r = await request(
      "/api/admin/delivery-cities/karachi",
      json("PATCH", { fee: 425, active: true }),
    );
    assert.equal(r.res.status, 401);
    r = await request(
      "/api/admin/delivery-cities/karachi",
      json("PATCH", { fee: 425, active: true }, cookie),
    );
    assert.equal(r.res.status, 200);
    r = await request(
      "/api/checkout/quote",
      json("POST", {
        items: [{ id: product.id, qty: 2 }],
        cityId: "not-a-city",
      }),
    );
    assert.equal(r.res.status, 400);
    r = await request(
      "/api/admin/promotions",
      json("POST", { code: "SAVE20", percent: 20 }),
    );
    assert.equal(r.res.status, 401);
    r = await request(
      "/api/admin/promotions",
      json("POST", { code: "SAVE20", percent: 20 }, cookie),
    );
    assert.equal(r.res.status, 201);
    r = await request(
      "/api/checkout/quote",
      json("POST", {
        items: [{ id: product.id, qty: 2, price: 1 }],
        promoCode: "save20",
        cityId: "karachi",
      }),
    );
    assert.equal(r.data.subtotal, 2468);
    assert.equal(r.data.discount, 494);
    assert.equal(r.data.total, 2399);
    r = await request(
      "/api/checkout/quote",
      json("POST", {
        items: [{ id: product.id, qty: 2 }],
        promoCode: "INVALID",
        cityId: "karachi",
      }),
    );
    assert.equal(r.res.status, 400);
    r = await request(
      "/api/products/" + product.id + "/reviews",
      json("POST", { name: "Reader", rating: 5, body: "Wonderful scent" }),
    );
    assert.equal(r.res.status, 201);
    r = await request("/api/products/" + product.id + "/reviews");
    assert.equal(r.data.length, 1);
    assert.equal(r.data[0].body, "Wonderful scent");
    r = await request("/api/products");
    assert.equal(r.data.find((p) => p.id === product.id).review_count, 1);
    assert.equal(r.data.find((p) => p.id === "01").review_count, 0);
    r = await request(
      "/api/products/" + product.id + "/reviews",
      json("POST", { name: "Reader", rating: 9, body: "Invalid" }),
    );
    assert.equal(r.res.status, 400);
    r = await request(
      "/api/orders",
      json("POST", {
        customer: "Customer",
        email: "customer@example.com",
        address: "Address",
        phone: "03001234567",
        paymentMethod: "cod",
        expectedTotal: 1,
        items: [{ id: product.id, qty: 2 }],
        promoCode: "save20",
        cityId: "karachi",
      }),
    );
    assert.equal(r.res.status, 400);
    r = await request(
      "/api/orders",
      json("POST", {
        customer: "Customer",
        email: "customer@example.com",
        address: "Address",
        phone: "03001234567",
        paymentMethod: "cod",
        expectedTotal: 2399,
        items: [{ id: product.id, qty: 2, price: 1 }],
        promoCode: "save20",
        cityId: "karachi",
      }),
    );
    assert.equal(r.res.status, 201);
    assert.equal(r.data.total, 2399);
    assert.equal(r.data.discount, 494);
    const order = r.data.id;
    r = await request(
      "/api/admin/promotions/SAVE20",
      json("PATCH", { active: false }, cookie),
    );
    assert.equal(r.res.status, 200);
    r = await request(
      "/api/orders",
      json("POST", {
        customer: "Customer",
        email: "customer@example.com",
        address: "Address",
        phone: "03001234567",
        paymentMethod: "cod",
        expectedTotal: 2399,
        items: [{ id: product.id, qty: 2 }],
        promoCode: "SAVE20",
        cityId: "karachi",
      }),
    );
    assert.equal(r.res.status, 400);
    r = await request(
      "/api/admin/delivery-cities/karachi",
      json("PATCH", { fee: 425, active: false }, cookie),
    );
    assert.equal(r.res.status, 200);
    r = await request(
      "/api/checkout/quote",
      json("POST", { items: [{ id: product.id, qty: 1 }], cityId: "karachi" }),
    );
    assert.equal(r.res.status, 400);
    r = await request(
      "/api/admin/delivery-cities/karachi",
      json("PATCH", { fee: 425, active: true }, cookie),
    );
    r = await request(
      "/api/admin/orders/" + order,
      json("PATCH", { status: "Fulfilled" }, cookie),
    );
    assert.equal(r.res.status, 200);
    r = await request("/api/admin/backup", { headers: { cookie } });
    assert.equal(r.data.orders[0].status, "Fulfilled");
    assert.equal(r.data.orders[0].discount, 494);
    assert.equal(r.data.orders[0].delivery_fee, 425);
    assert.equal(r.data.orders[0].phone, "03001234567");
    assert.equal(r.data.orders[0].city, "Karachi");
    assert.equal(r.data.reviews.length, 1);
    assert.ok(r.data.cities.some((c) => c.id === "karachi" && c.fee === 425));
    assert.ok(r.data.promotions.some((p) => p.code === "SAVE20" && !p.active));
    const backup = r.data;
    r = await request(
      "/api/admin/delivery-cities/karachi",
      json("PATCH", { fee: 999, active: true }, cookie),
    );
    assert.equal(r.res.status, 200);
    r = await request(
      "/api/admin/products/" + product.id,
      json("DELETE", {}, cookie),
    );
    assert.equal(r.res.status, 200);
    r = await request("/api/admin/restore", json("POST", backup, cookie));
    assert.equal(r.res.status, 200);
    r = await request("/api/delivery-cities");
    assert.equal(r.data.find((c) => c.id === "karachi").fee, 425);
    r = await request(
      "/api/admin/restore",
      json("POST", { products: [{}], orders: [] }, cookie),
    );
    assert.equal(r.res.status, 400);
    r = await request("/api/products");
    assert.ok(r.data.some((p) => p.id === product.id));
    assert.deepEqual(r.data.find((p) => p.id === product.id).images, product.images);
    r = await request("/api/products/" + product.id + "/reviews");
    assert.equal(r.data.length, 1);
    r = await request("/api/admin/products", {
      ...json("POST", product, cookie),
      headers: {
        "content-type": "application/json",
        cookie,
        origin: "https://evil.example",
      },
    });
    assert.equal(r.res.status, 403);
    await stop();
    await start();
    r = await request("/api/products");
    assert.ok(r.data.some((p) => p.id === product.id));
    r = await request("/api/admin/orders", { headers: { cookie } });
    assert.equal(r.data[0].id, order);
    r = await request("/api/products/" + product.id + "/reviews");
    assert.equal(r.data.length, 1);
    const reviewId = r.data[0].id;
    r = await request("/api/admin/reviews/" + reviewId, json("DELETE", {}));
    assert.equal(r.res.status, 401);
    r = await request(
      "/api/admin/reviews/" + reviewId,
      json("DELETE", {}, cookie),
    );
    assert.equal(r.res.status, 200);
    r = await request("/api/products/" + product.id + "/reviews");
    assert.equal(r.data.length, 0);
    r = await request("/api/admin/logout", json("POST", {}, cookie));
    assert.equal(r.res.status, 200);
    r = await request("/api/admin/orders", { headers: { cookie } });
    assert.equal(r.res.status, 401);
  } finally {
    await stop();
    await rm(dir, { recursive: true, force: true });
  }
});

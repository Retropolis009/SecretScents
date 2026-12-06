const $ = (s) => document.querySelector(s);
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const money = (n) => "Rs. " + Number(n || 0).toLocaleString("en-PK");
let cart = [];
try {
  cart = JSON.parse(localStorage.getItem("ss-cart")) || [];
} catch {}
let theme = "system";
try {
  theme = JSON.parse(localStorage.getItem("ss-theme")) || "system";
} catch {}
document.documentElement.dataset.theme = theme;
const image = (p) =>
  p.image && /^data:image\/(png|jpeg|gif|webp);base64,/i.test(p.image)
    ? p.image
    : "public/images/product.png";
async function request(url, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok)
    throw Error(data.error || "Unable to process your request.");
  return data;
}
async function start() {
  try {
    const response = await fetch("/api/products");
    if (!response.ok)
      throw Error("Could not load your bag. Please try again later.");
    const products = await response.json();
    const items = cart.map((c) => ({
      ...c,
      product: products.find((p) => p.id === c.id),
    }));
    if (!items.length) {
      $("#checkout-content").innerHTML =
        '<div class="empty">Your bag is empty. <a href="/products.html">Explore the collection →</a></div>';
      return;
    }
    if (items.some((i) => !i.product)) {
      $("#checkout-content").innerHTML =
        '<div class="empty">An item in your bag is no longer available. Please return to the store and update your bag. <a href="/">Return to store →</a></div>';
      return;
    }
    const cartItems = cart.map(({ id, qty }) => ({ id, qty }));
    const subtotal = items.reduce((s, i) => s + i.qty * i.product.price, 0);
    let appliedCode = "";
    $("#checkout-content").className = "checkout-layout";
    $("#checkout-content").innerHTML =
      `<section><div class="eyebrow">01 / CONTACT & DELIVERY</div><h2>Your <em>details.</em></h2><form class="checkout" id="order-form"><label>FULL NAME<input name="customer" autocomplete="name" maxlength="150" required></label><label>EMAIL ADDRESS<input type="email" name="email" autocomplete="email" maxlength="254" required></label><label>DELIVERY ADDRESS<textarea name="address" autocomplete="street-address" maxlength="1000" required></textarea></label><p class="checkout-note">No online payment is collected. Delivery and payment arrangements will be confirmed separately. Prices and codes are confirmed when your order is placed.</p><p class="form-error" role="alert" id="order-error"></p><button class="button black wide" id="place-order">PLACE ORDER →</button></form></section><aside class="checkout-summary"><div class="eyebrow">02 / YOUR BAG</div><h2>Order <em>summary.</em></h2>${items.map((i) => `<div class="cart-item"><img src="${esc(image(i.product))}" alt=""><div><div class="eyebrow">${esc(i.product.family)}</div><h3>${esc(i.product.name)}</h3><p>50 ML · QTY ${i.qty}</p></div><strong>${money(i.product.price * i.qty)}</strong></div>`).join("")}<div class="promo-box"><label for="promo-code">PROMOTION CODE</label><div class="promo-input"><input id="promo-code" maxlength="30" placeholder="Enter code" autocomplete="off"><button type="button" id="apply-promo">APPLY</button></div><p id="promo-message" aria-live="polite"></p></div><div class="price-breakdown"><div><span>Subtotal</span><b id="subtotal">${money(subtotal)}</b></div><div><span>Discount</span><b id="discount">− ${money(0)}</b></div><div class="cart-total"><span>Total</span><b id="total">${money(subtotal)}</b></div></div><p class="checkout-note">Delivery charges, if any, will be confirmed separately.</p></aside>`;
    const input = $("#promo-code"),
      apply = $("#apply-promo"),
      place = $("#place-order");
    function clearPromo() {
      appliedCode = "";
      $("#subtotal").textContent = money(subtotal);
      $("#discount").textContent = "− " + money(0);
      $("#total").textContent = money(subtotal);
      $("#promo-message").textContent = "";
    }
    input.addEventListener("input", clearPromo);
    apply.addEventListener("click", async () => {
      const code = input.value.trim().toUpperCase();
      if (!code) {
        clearPromo();
        return;
      }
      apply.disabled = true;
      input.disabled = true;
      place.disabled = true;
      try {
        const q = await request("/api/checkout/quote", {
          items: cartItems,
          promoCode: code,
        });
        appliedCode = q.promoCode;
        input.value = appliedCode;
        $("#subtotal").textContent = money(q.subtotal);
        $("#discount").textContent = "− " + money(q.discount);
        $("#total").textContent = money(q.total);
        $("#promo-message").textContent = "Code applied.";
      } catch (err) {
        clearPromo();
        $("#promo-message").textContent = err.message;
      } finally {
        apply.disabled = false;
        input.disabled = false;
        place.disabled = false;
      }
    });
    $("#order-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = e.currentTarget,
        button = place;
      $("#order-error").textContent = "";
      if (input.value.trim().toUpperCase() !== appliedCode) {
        $("#order-error").textContent =
          "Apply or clear your promotion code before placing your order.";
        return;
      }
      button.disabled = true;
      apply.disabled = true;
      input.disabled = true;
      try {
        const f = new FormData(form);
        const data = await request("/api/orders", {
          customer: f.get("customer"),
          email: f.get("email"),
          address: f.get("address"),
          items: cartItems,
          promoCode: appliedCode,
        });
        try {
          localStorage.removeItem("ss-cart");
        } catch {}
        $("#checkout-content").className = "order-success";
        $("#checkout-content").innerHTML =
          `<div class="eyebrow">ORDER RECEIVED</div><h2>Thank <em>you.</em></h2><p>Your order <strong>${esc(data.id)}</strong> has been recorded. Subtotal: <strong>${money(data.subtotal)}</strong>${data.discount ? `, promotion discount: <strong>− ${money(data.discount)}</strong>` : ""}; total: <strong>${money(data.total)}</strong>. No payment has been collected. Delivery and payment arrangements will be confirmed separately.</p><a href="/products.html" class="button black">BACK TO THE COLLECTION →</a>`;
      } catch (error) {
        $("#order-error").textContent = error.message;
        button.disabled = false;
        apply.disabled = false;
        input.disabled = false;
      }
    });
  } catch (error) {
    $("#checkout-content").textContent = error.message;
  }
}
start();

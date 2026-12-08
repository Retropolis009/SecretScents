const $ = (s) => document.querySelector(s);
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const money = (n) => "Rs. " + Number(n || 0).toLocaleString("en-PK");
let cart = [];
let cartSnapshot = null;
let cartChanged = false;
try {
  cartSnapshot = localStorage.getItem("ss-cart");
  const saved = JSON.parse(cartSnapshot);
  if (Array.isArray(saved)) cart = saved.filter(item => item && typeof item.id === "string" && Number.isInteger(item.qty) && item.qty > 0 && item.qty <= 100);
} catch {}
function showCartChanged() {
  const error = $("#order-error"), place = $("#place-order");
  if (place) place.disabled = true;
  if (error) {
    error.textContent = "Your bag changed in another tab. Refresh checkout to review it before ordering.";
  }
}
window.addEventListener("storage", (event) => {
  if ((event.key === "ss-cart" || event.key === null) && event.newValue !== cartSnapshot) {
    cartChanged = true;
    showCartChanged();
  }
});
let theme = "system";
try {
  theme = JSON.parse(localStorage.getItem("ss-theme")) || "system";
} catch {}
document.documentElement.dataset.theme = theme;
const image = (p) => {
  const src = p.images?.[0] || p.image;
  return src && /^data:image\/(png|jpeg|gif|webp);base64,/i.test(src)
    ? src
    : "public/images/product.png";
};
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
    const [productResponse, cityResponse, settingsResponse] = await Promise.all([
      fetch("/api/products"),
      fetch("/api/delivery-cities"),
      fetch("/api/checkout-settings"),
    ]);
    if (!productResponse.ok || !cityResponse.ok || !settingsResponse.ok)
      throw Error("Could not load checkout. Please try again later.");
    const products = await productResponse.json(),
      cities = await cityResponse.json(),
      settings = await settingsResponse.json();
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
        '<div class="empty">An item is no longer available. <a href="/">Return to the store and update your bag →</a></div>';
      return;
    }
    const cartItems = cart.map(({ id, qty }) => ({ id, qty })),
      subtotal = items.reduce((s, i) => s + i.qty * i.product.price, 0);
    let appliedCode = "",
      requestId = 0,
      validQuote = false,
      currentTotal = null;
    $("#checkout-content").className = "checkout-layout";
    $("#checkout-content").innerHTML =
      `<section><div class="eyebrow">01 / CONTACT & DELIVERY</div><h2>Your <em>details.</em></h2><form class="checkout" id="order-form">
  <label>FULL NAME<input name="customer" autocomplete="name" maxlength="150" required></label>
  <label>PHONE NUMBER<input name="phone" type="tel" autocomplete="tel" maxlength="25" pattern="[+0-9 ()-]{7,25}" placeholder="03XX XXXXXXX" required></label>
  <label>EMAIL ADDRESS<input type="email" name="email" autocomplete="email" maxlength="254" required></label>
  <label>COUNTRY<input value="Pakistan" disabled></label>
  <label>DELIVERY CITY<select id="city" name="cityId" required><option value="">Select your city</option>${cities.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("")}</select></label>
  ${cities.length ? "" : '<p class="form-error">Delivery is not currently available. Please contact the store.</p>'}
  <label>STREET ADDRESS<input name="address" autocomplete="street-address" maxlength="1000" placeholder="House, street and area" required></label>
  <label>POSTAL CODE <small>(OPTIONAL)</small><input name="postalCode" autocomplete="postal-code" maxlength="20"></label>
  <label>ORDER NOTES <small>(OPTIONAL)</small><textarea name="orderNote" maxlength="1000" placeholder="Delivery instructions"></textarea></label>
  <label>PAYMENT METHOD<select name="paymentMethod" required><option value="cod">Cash on delivery</option>${settings.transfer_enabled ? '<option value="transfer">Online transfer</option>' : ''}</select></label>
  <div id="transfer-details" class="checkout-note checkout-copy" hidden><strong>Online transfer instructions</strong><p>${esc(settings.transfer_instructions)}</p><p>Transfer is made outside this site. Payment is not collected or verified by this site.</p></div>
  ${settings.checkout_message ? `<p class="checkout-note checkout-copy">${esc(settings.checkout_message)}</p>` : ""}
  <p class="checkout-note">Your delivery charge and final order total are confirmed when you place the order. Payment status is not tracked by this site.</p><p class="form-error" role="alert" id="order-error"></p><button class="button black wide" id="place-order" disabled>PLACE ORDER →</button></form></section>
  <aside class="checkout-summary"><div class="eyebrow">02 / YOUR BAG</div><h2>Order <em>summary.</em></h2>${items.map((i) => `<div class="cart-item"><img src="${esc(image(i.product))}" alt=""><div><div class="eyebrow">${esc(i.product.family)}</div><h3>${esc(i.product.name)}</h3><p>50 ML · QTY ${i.qty}</p></div><strong>${money(i.product.price * i.qty)}</strong></div>`).join("")}
  <div class="promo-box"><label for="promo-code">PROMOTION CODE</label><div class="promo-input"><input id="promo-code" maxlength="30" placeholder="Enter code" autocomplete="off"><button type="button" id="apply-promo">APPLY</button></div><p id="promo-message" aria-live="polite"></p></div>
  <div class="price-breakdown"><div><span>Subtotal</span><b id="subtotal">${money(subtotal)}</b></div><div><span>Discount</span><b id="discount">− ${money(0)}</b></div><div><span>Delivery</span><b id="delivery">Select a city</b></div><div class="cart-total"><span>Total</span><b id="total">—</b></div></div></aside>`;
    if (cartChanged) showCartChanged();
    const input = $("#promo-code"),
      apply = $("#apply-promo"),
      place = $("#place-order"),
      city = $("#city");
    async function updateQuote(code) {
      if (cartChanged) { showCartChanged(); return; }
      const current = ++requestId;
      validQuote = false;
      place.disabled = true;
      $("#order-error").textContent = "";
      if (!city.value) {
        $("#delivery").textContent = "Select a city";
        $("#total").textContent = "—";
        if (code)
          $("#promo-message").textContent =
            "Please select a delivery city first.";
        return;
      }
      try {
        const q = await request("/api/checkout/quote", {
          items: cartItems,
          promoCode: code,
          cityId: city.value,
        });
        if (current !== requestId) return;
        if (cartChanged) { showCartChanged(); return; }
        appliedCode = q.promoCode;
        $("#subtotal").textContent = money(q.subtotal);
        $("#discount").textContent = "− " + money(q.discount);
        $("#delivery").textContent = money(q.deliveryFee);
        $("#total").textContent = money(q.total);
        $("#promo-message").textContent = appliedCode ? "Code applied." : "";
        validQuote = true;
        currentTotal = q.total;
        place.disabled = false;
      } catch (e) {
        if (current !== requestId) return;
        if (cartChanged) { showCartChanged(); return; }
        appliedCode = "";
        $("#discount").textContent = "− " + money(0);
        $("#delivery").textContent = "—";
        $("#total").textContent = "—";
        $("#promo-message").textContent = code ? e.message : "";
        $("#order-error").textContent = e.message;
      }
    }
    const payment = $("[name=paymentMethod]");
    payment.addEventListener("change", () => { $("#transfer-details").hidden = payment.value !== "transfer"; });
    city.addEventListener("change", () => updateQuote(appliedCode));
    input.addEventListener("input", () => {
      const hadCode = !!appliedCode;
      appliedCode = "";
      $("#promo-message").textContent = "";
      if (hadCode) updateQuote("");
    });
    apply.addEventListener("click", () =>
      updateQuote(input.value.trim().toUpperCase()),
    );
    $("#order-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      $("#order-error").textContent = "";
      if (cartChanged) { showCartChanged(); return; }
      if (!validQuote) {
        $("#order-error").textContent =
          "Please select a delivery city and wait for the total.";
        return;
      }
      if (input.value.trim().toUpperCase() !== appliedCode) {
        $("#order-error").textContent =
          "Apply or clear your promotion code before placing your order.";
        return;
      }
      place.disabled = true;
      apply.disabled = true;
      city.disabled = true;
      input.disabled = true;
      try {
        const f = new FormData(form);
        const data = await request("/api/orders", {
          customer: f.get("customer"),
          email: f.get("email"),
          phone: f.get("phone"),
          address: f.get("address"),
          postalCode: f.get("postalCode"),
          orderNote: f.get("orderNote"),
          paymentMethod: f.get("paymentMethod"),
          transferVersion: settings.transfer_version || "",
          cityId: city.value,
          items: cartItems,
          promoCode: appliedCode,
          expectedTotal: currentTotal,
        });
        try {
          if (!cartChanged && localStorage.getItem("ss-cart") === cartSnapshot) localStorage.removeItem("ss-cart");
        } catch {}
        $("#checkout-content").className = "order-success";
        $("#checkout-content").innerHTML =
          `<div class="eyebrow">ORDER RECEIVED</div><h2>Thank <em>you.</em></h2><p>Your order <strong>${esc(data.id)}</strong> is recorded for ${esc(data.city)}. Subtotal: <strong>${money(data.subtotal)}</strong>; discount: <strong>− ${money(data.discount)}</strong>; delivery: <strong>${money(data.deliveryFee)}</strong>; total: <strong>${money(data.total)}</strong>. Payment method: ${esc(data.paymentMethod || 'Cash on delivery')}. ${data.paymentMethod === 'Online transfer' ? 'Transfer is external; payment is not collected or verified by this site.' : 'Payment is due on delivery.'}</p>${data.transferInstructions ? `<div class="checkout-copy"><strong>Transfer instructions</strong><p>${esc(data.transferInstructions)}</p></div>` : ''}${data.successMessage ? `<p class="checkout-copy">${esc(data.successMessage)}</p>` : ''}<a href="/products.html" class="button black">BACK TO THE COLLECTION →</a>`;
      } catch (error) {
        $("#order-error").textContent = error.message;
        place.disabled = cartChanged;
        apply.disabled = false;
        city.disabled = false;
        input.disabled = false;
        if (cartChanged) showCartChanged();
        else if (error.message.includes("changed")) {
          await updateQuote(appliedCode);
          $("#order-error").textContent =
            "Your total changed. Please review it before placing your order.";
        }
      }
    });
  } catch (error) {
    $("#checkout-content").textContent = error.message;
  }
}
start();

fetch('/api/store-profile').then(r=>r.ok?r.json():{}).then(profile=>{const labels={tiktok:'TikTok',instagram:'Instagram',facebook:'Facebook',whatsapp:'WhatsApp group'};const target=document.querySelector('#social-links');if(!target)return;target.innerHTML=Object.entries(labels).map(([key,label])=>{try{const u=new URL(profile[key]);if(u.protocol!=='https:')return '';return `<a href="${esc(u.href)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`}catch{return ''}}).join('')}).catch(()=>{});

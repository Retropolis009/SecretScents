/* Scentcode storefront, written in vanilla JavaScript. */
const load = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
const normalizeCart = (cart) => {
  if (!Array.isArray(cart)) return [];
  const seen = new Set();
  return cart.filter(item => item && typeof item.id === "string" && item.id.length > 0 &&
    Number.isInteger(item.qty) && item.qty > 0 && item.qty <= 100 &&
    !seen.has(item.id) && seen.add(item.id)).map(({id, qty}) => ({id, qty}));
};
const state = {
  products: [],
  cart: normalizeCart(load("ss-cart", [])),
  orders: [],
  cities: [],
  orderId: null,
  galleryIndex: 0,
  theme: load("ss-theme", "system"),
  filter: new URLSearchParams(location.search).get("category") || "All scents",
  sort: "Featured",
  query: new URLSearchParams(location.search).get("tag") || "",
  tab: "Overview",
  drawer: false,
  editing: null,
  zoom: false,
  admin: null,
  promotions: [],
  editingPromotion: null,
  checkoutSettings: { checkout_message: "", success_message: "", transfer_enabled: false, transfer_instructions: "" },
  profile: { tiktok: "", instagram: "", facebook: "", whatsapp: "" },
  adminReviews: [],
  reviews: [],
  reviewProduct: "",
  reviewsLoading: false,
  reviewsError: false,
  productsLoading: true,
  productsError: "",
};
async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  let data = {};
  try {
    data = await response.json();
  } catch {}
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}
async function refreshProducts() {
  state.products = await api("/api/products");
  state.cart = state.cart.filter((item) =>
    state.products.some((p) => p.id === item.id),
  );
  persist("cart", state.cart);
  state.productsError = "";
  state.productsLoading = false;
}
async function refreshAdmin() {
  try {
    state.admin = await api("/api/admin/session");
    state.orders = await api("/api/admin/orders");
    state.promotions = await api("/api/admin/promotions");
    state.adminReviews = await api("/api/admin/reviews");
    state.cities = await api("/api/admin/delivery-cities");
    state.profile = await api("/api/store-profile");
    state.checkoutSettings = await api("/api/admin/checkout-settings");
  } catch {
    state.admin = null;
    state.orders = [];
  }
}
const $ = (selector) => document.querySelector(selector);
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const money = (n) => "Rs. " + Number(n || 0).toLocaleString("en-PK");
const socialLabels = { tiktok:'TikTok', instagram:'Instagram', facebook:'Facebook', whatsapp:'WhatsApp group' };
function socialMarkup(profile){return Object.entries(socialLabels).map(([key,label])=>{const link=profile?.[key];if(!link)return '';try{const u=new URL(link);if(u.protocol!=='https:')return '';return `<a href="${esc(u.href)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`}catch{return ''}}).join('')}
function renderSocialLinks(){const target=$('#social-links');if(target)target.innerHTML=socialMarkup(state.profile)}
const productImages = (p) =>
  Array.isArray(p.images) && p.images.length
    ? p.images
    : p.image
      ? [p.image]
      : [];
const image = (p, index = 0) => {
  const src = productImages(p)[index];
  return src && /^data:image\/(png|jpeg|gif|webp);base64,/i.test(src)
    ? src
    : "public/images/product.png";
};
const route = () =>
  decodeURIComponent(
    location.hash.slice(1) ||
      (document.body.dataset.page === "collection" ? "collection" : "home"),
  );
const collectionUrl = (params = "") => "/products.html" + params;
async function loadReviews() {
  const p = state.products.find((x) => "product/" + x.id === route());
  if (!p) return;
  state.reviewProduct = p.id;
  state.reviewsLoading = true;
  state.reviewsError = false;
  state.reviews = [];
  render();
  try {
    const data = await api(
      "/api/products/" + encodeURIComponent(p.id) + "/reviews",
    );
    if (state.reviewProduct === p.id) {
      state.reviews = data;
      state.reviewsLoading = false;
      render();
    }
  } catch {
    if (state.reviewProduct === p.id) {
      state.reviewsLoading = false;
      state.reviewsError = true;
      render();
      notify("Could not load reviews.");
    }
  }
}
const items = () =>
  state.cart
    .map((c) => ({ ...c, product: state.products.find((p) => p.id === c.id) }))
    .filter((c) => c.product);
const total = () =>
  items().reduce((sum, x) => sum + x.qty * Number(x.product.price), 0);
function persist(key, value) {
  try {
    localStorage.setItem("ss-" + key, JSON.stringify(value));
    return true;
  } catch {
    notify(key === "cart" ? "Your bag could not be saved in this browser. It may not survive a refresh." : "Browser storage is unavailable.");
    return false;
  }
}
let toastTimer;
function notify(text) {
  $("#toast-area").innerHTML = `<div class="toast">${esc(text)}</div>`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("#toast-area").innerHTML = ""), 3000);
}
function go(page) {
  if (document.body.dataset.page === "collection") {
    location.href = page === "home" ? "/" : "/#" + page;
    return;
  }
  if (route() === page) {
    render();
    window.scrollTo(0, 0);
  } else location.hash = page;
  $("#nav").classList.remove("open");
}
function scrollToSection(id) {
  $("#nav").classList.remove("open");
  if (id === "shop") {
    location.href = collectionUrl();
    return;
  }
  if (document.body.dataset.page === "collection") {
    location.href = "/#story";
    return;
  }
  if (route() !== "home" && route() !== "story") {
    location.hash = "story";
    setTimeout(
      () => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" }),
      50,
    );
  } else document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
}
function render() {
  document.documentElement.dataset.theme = state.theme;
  renderSocialLinks();
  document.body.classList.toggle(
    "admin-mode",
    route() === "admin" && !!state.admin,
  );
  $("#theme-button").title = "Theme: " + state.theme;
  $("#bag-count").textContent = `(${state.cart.reduce((s, x) => s + x.qty, 0)})`;
  const p = state.products.find((x) => "product/" + x.id === route());
  $("#page").innerHTML =
    route() === "admin"
      ? state.admin
        ? adminPage()
        : loginPage()
      : p
        ? productPage(p)
        : route() === "collection"
          ? collectionPage()
          : homePage();
  renderModal();
}
function homePage() {
  return `<main><section class="hero"><img src="public/images/hero.png" alt="A perfume bottle in an atmospheric monochrome setting"><div class="hero-shade"></div><div class="hero-content"><div class="hero-kicker"><span></span> THE ART OF BEING YOU</div><h1>A scent that<br><em>speaks for you.</em></h1><p>For the moments, the memories, and everything in between. Find the fragrance that feels like you.</p><button class="button light" data-action="shop">EXPLORE THE COLLECTION <span>→</span></button></div><div class="hero-bottom"><span>SCENT IS A PERSONAL STORY.</span><span>01 / 01</span></div></section><div class="ticker" aria-label="Scent is a personal story. Made for your every mood. The little details matter."><div class="ticker-track">${[0, 1].map(() => `<div class="ticker-group"><span>SCENT IS A PERSONAL STORY</span><i>✳</i><span>MADE FOR YOUR EVERY MOOD</span><i>✳</i><span>THE LITTLE DETAILS MATTER</span><i>✳</i></div>`).join("")}</div></div>${shopSection(false)}<section id="story" class="story"><div class="story-mark">✳</div><div><div class="eyebrow">A NOTE FROM US</div><h2>More than a fragrance.<br><em>A feeling.</em></h2><p>We believe the most memorable thing you can wear is confidence. Discover scents made to become a part of your story, one beautiful moment at a time.</p><button data-action="shop" class="text-link">FIND YOUR SCENT ↗</button></div><div class="story-number">THE SECRET<br>IS YOU. <span>®</span></div></section></main>`;
}
function shopSection(isCollection) {
  return `<section id="shop" class="shop wrap ${isCollection ? "collection-shop" : ""}"><div class="section-intro"><div><div class="eyebrow"><span class="dot"></span> THE COLLECTION</div><h2>Your next <em>signature scent.</em></h2><p>Consider this your invitation to leave a lasting impression.</p></div>${isCollection ? "" : `<button class="text-link" data-action="all">VIEW ALL SCENTS ↗</button>`}</div><div class="shop-tools"><div class="filters">${["All scents", "Woody", "Floral", "Fresh", "Amber"].map((f) => `<button class="${state.filter === f ? "active" : ""}" data-action="filter" data-value="${f}">${f}</button>`).join("")}</div><label class="sort">SORT BY: <select id="sort">${["Featured", "Price: low to high", "Price: high to low"].map((s) => `<option ${state.sort === s ? "selected" : ""}>${s}</option>`).join("")}</select>⌄</label></div>${state.query ? `<div class="active-tag">TAG: ${esc(state.query)} <button data-action="clear-tag">CLEAR ×</button></div>` : ""}<div id="product-list">${productList(isCollection)}</div><div class="collection-end"><span>THOUGHTFULLY MADE. UNIQUELY YOU.</span><button data-action="top">BACK TO TOP ↑</button></div></section>`;
}
function collectionPage() {
  return `<main>${shopSection(true)}</main>`;
}
function productList(isCollection = route() === "collection") {
  if (state.productsLoading)
    return '<div class="empty">Loading the collection…</div>';
  if (state.productsError)
    return `<div class="empty">${esc(state.productsError)}</div>`;
  let list = state.products.filter(
    (p) =>
      (state.filter === "All scents" || p.type === state.filter) &&
      `${p.name} ${p.family} ${p.notes} ${(p.tags || []).join(" ")}`
        .toLowerCase()
        .includes(state.query.toLowerCase()),
  );
  if (state.sort === "Price: low to high")
    list.sort((a, b) => a.price - b.price);
  if (state.sort === "Price: high to low")
    list.sort((a, b) => b.price - a.price);
  if (!isCollection) list = list.slice(0, 4);
  return list.length
    ? `<div class="product-grid">${list.map((p) => `<article class="product-card"><div class="product-image ${esc(p.shade || "one")}" data-action="product" data-id="${esc(p.id)}"><img src="${esc(image(p))}" alt="${esc(p.name)}">${p.tag ? `<span class="product-tag">${esc(p.tag)}</span>` : ""}<button class="quick-add" data-action="add" data-id="${esc(p.id)}" aria-label="Add ${esc(p.name)} to bag">＋</button></div><div class="product-meta"><span>${esc(p.family)}</span><span>50 ML</span></div><button class="product-title" data-action="product" data-id="${esc(p.id)}">${esc(p.name)} <span>↗</span></button><div class="product-bottom"><span>${esc(p.notes)}</span><strong>${money(p.price)}</strong></div>${p.description ? `<p class="card-description">${esc(p.description)}</p>` : ""}${p.review_count ? `<div class="card-review"><span>★ ${Number(p.review_average).toFixed(1)} · ${p.review_count} review${p.review_count === 1 ? "" : "s"}</span><p>“${esc(p.latest_review?.body || "")}”</p><small>— ${esc(p.latest_review?.name || "Customer")}</small></div>` : `<div class="card-review muted">No reviews yet</div>`}${(p.tags || []).length ? `<div class="tag-list">${p.tags.map((tag) => `<button data-action="tag" data-value="${esc(tag)}">${esc(tag)}</button>`).join("")}</div>` : ""}</article>`).join("")}</div>`
    : '<div class="empty">No scents found. Try another filter.</div>';
}
function productPage(p) {
  return `<main class="product-page wrap"><button class="back" data-action="shop">← BACK TO THE COLLECTION</button><div class="product-detail"><div class="gallery"><div class="detail-image ${esc(p.shade || "one")}" data-action="zoom"><img src="${esc(image(p, state.galleryIndex))}" alt="${esc(p.name)}"><button class="zoom-button">⌕ &nbsp; ZOOM IMAGE</button></div>${
    productImages(p).length > 1
      ? `<div class="gallery-thumbs">${productImages(p)
          .map(
            (src, i) =>
              `<button class="${i === state.galleryIndex ? "active" : ""}" data-action="gallery" data-value="${i}" aria-label="View image ${i + 1}"><img src="${esc(src)}" alt=""></button>`,
          )
          .join("")}</div>`
      : ""
  }</div><div class="detail-copy"><div class="eyebrow">SCENTCODE / EAU DE PARFUM</div><h1>${esc(p.name)}</h1><div class="stars">${p.review_count ? "★".repeat(Math.round(p.review_average)) + "☆".repeat(5 - Math.round(p.review_average)) : "☆ ☆ ☆ ☆ ☆"} <span>${p.review_count || 0} CUSTOMER REVIEWS</span></div><p class="detail-price">${money(p.price)}</p>${p.description ? `<p class="detail-description">${esc(p.description)}</p>` : ""}<div class="detail-line"><span>SCENT FAMILY</span><b>${esc(p.family)}</b></div><div class="detail-line"><span>NOTES</span><b>${esc(p.notes)}</b></div><div class="detail-line"><span>TAGS</span><b>${esc((p.tags || []).join(", ") || "—")}</b></div><div class="detail-line"><span>SIZE</span><b>50 ML / 1.7 FL OZ</b></div><button class="button black wide" data-action="add" data-id="${esc(p.id)}">ADD TO BAG — ${money(p.price)} <span>→</span></button><p class="detail-foot">✳ &nbsp; Crafted for the moments worth remembering.</p></div></div>${reviewSection(p)}</main>`;
}
function reviewSection(p) {
  const reviews = state.reviewProduct === p.id ? state.reviews : [];
  return `<section class="review-section"><div class="section-intro"><div><div class="eyebrow"><span class="dot"></span> SHARED EXPERIENCES</div><h2>Notes from <em>you.</em></h2><p>Tell us what you think of ${esc(p.name)}.</p></div></div><div class="review-layout"><div class="review-list">${state.reviewsLoading ? "<p>Loading reviews…</p>" : state.reviewsError ? '<p class="review-empty">Reviews are temporarily unavailable.</p>' : reviews.length ? reviews.map((r) => `<article class="review-card"><div class="review-stars" aria-label="${r.rating} out of 5 stars">${"★".repeat(r.rating)}${"☆".repeat(5 - r.rating)}</div><p>${esc(r.body)}</p><small>${esc(r.name)} &nbsp; · &nbsp; ${esc(new Date(r.date).toLocaleDateString())}</small></article>`).join("") : '<p class="review-empty">Be the first to leave a review.</p>'}</div><form class="review-form" id="review-form" data-id="${esc(p.id)}"><h3>Leave a <em>review.</em></h3><label>YOUR NAME<input name="name" maxlength="80" required></label><label>YOUR RATING<select name="rating" required><option value="">Select a rating</option>${[5, 4, 3, 2, 1].map((n) => `<option value="${n}">${n} out of 5</option>`).join("")}</select></label><label>YOUR REVIEW<textarea name="body" maxlength="1000" required></textarea></label><p class="form-error" id="review-error" role="alert"></p><button class="button black wide">POST REVIEW →</button></form></div></section>`;
}
function orderTable(orders) {
  return orders.length
    ? `<div class="table-wrap"><table><thead><tr><th>ORDER / DATE</th><th>CUSTOMER</th><th>DELIVERY</th><th>ITEMS</th><th>TOTAL</th><th>STATUS</th><th></th></tr></thead><tbody>${orders.map((o) => `<tr><td><strong>${esc(o.id)}</strong><small>${esc(new Date(o.date).toLocaleString())}</small></td><td>${esc(o.customer)}<small>${esc(o.phone || "—")}<br>${esc(o.email)}</small></td><td>${esc(o.city || "Not recorded")}<small>${esc(o.payment_method || "Not recorded")}</small></td><td>${o.items.reduce((n, i) => n + i.qty, 0)} item(s)</td><td><strong>${money(o.total)}</strong></td><td><select class="order-status" data-id="${esc(o.id)}">${["New", "Processing", "Fulfilled", "Cancelled"].map((s) => `<option ${o.status === s ? "selected" : ""}>${s}</option>`).join("")}</select></td><td><button class="outline-btn" data-action="order-detail" data-id="${esc(o.id)}">VIEW</button></td></tr>`).join("")}</tbody></table></div>`
    : '<div class="empty">No orders yet. New orders will appear here.</div>';
}
function orderDetails(o) {
  return `<div class="overlay" data-action="close-order"><div class="order-modal"><div class="panel-heading"><div><div class="eyebrow">ORDER DETAILS</div><h2>${esc(o.id)}</h2><p class="muted">${esc(new Date(o.date).toLocaleString())} · ${esc(o.status)}</p></div><button class="icon" data-action="close-order" aria-label="Close order">×</button></div><div class="order-info-grid"><div><h3>Customer</h3><p>${esc(o.customer)}<br>${esc(o.email)}<br>${esc(o.phone || "Phone not recorded")}</p></div><div><h3>Delivery</h3><p>${esc(o.address)}<br>${esc(o.city || "City not recorded")}${o.postal_code ? ", " + esc(o.postal_code) : ""}<br>Pakistan</p></div><div><h3>Payment</h3><p>${esc(o.payment_method || "Not recorded")}<br>Payment status is not tracked or verified by the site.</p></div></div>${o.order_note ? `<p class="order-note"><strong>Delivery notes:</strong> ${esc(o.order_note)}</p>` : ""}<div class="invoice-actions"><button class="outline-btn" data-action="copy-invoice">COPY INVOICE</button><button class="button black" data-action="download-invoice">DOWNLOAD INVOICE ↓</button></div><h3>Items ordered</h3><div class="order-items">${o.items.map((i) => `<div><span>${esc(i.name)} <small>× ${i.qty}</small></span><strong>${money(i.price * i.qty)}</strong></div>`).join("")}</div><div class="order-totals"><div><span>Subtotal</span><b>${money(o.subtotal ?? o.total)}</b></div><div><span>Discount ${o.promo_code ? "(" + esc(o.promo_code) + ")" : ""}</span><b>− ${money(o.discount || 0)}</b></div><div><span>Delivery</span><b>${money(o.delivery_fee || 0)}</b></div><div class="order-grand"><span>Total</span><b>${money(o.total)}</b></div></div></div></div>`;
}
function invoiceText(o){
  const lines=['SCENTCODE — ORDER INVOICE','────────────────────────────','Invoice / Order: '+o.id,'Order date: '+new Date(o.date).toLocaleString('en-PK',{timeZone:'Asia/Karachi',dateStyle:'medium',timeStyle:'short'})+' (Pakistan time)','Order status: '+o.status,'','CUSTOMER','Name: '+o.customer,'Phone: '+(o.phone||'Not recorded'),'Email: '+o.email,'','DELIVERY','Address: '+o.address,'City: '+(o.city||'Not recorded'),'Postal code: '+(o.postal_code||'Not provided'),'Country: Pakistan','Delivery instructions: '+(o.order_note||'None'),'','ITEMS'];
  o.items.forEach((i,n)=>lines.push(`${n+1}. ${i.name} — ${i.qty} × ${money(i.price)} = ${money(i.qty*i.price)}`));
  lines.push('','PRICING','Product subtotal: '+money(o.subtotal??o.total),'Promotion: '+(o.promo_code||'None'),'Discount: − '+money(o.discount||0),'Delivery charge: '+money(o.delivery_fee||0),'ORDER TOTAL: '+money(o.total),'','PAYMENT','Method: '+(o.payment_method||'Not recorded'),'Payment status: Not tracked in store','Transfers are external; payment is not verified by the site.','','Thank you for shopping with Scentcode.');
  return lines.join('\n');
}
async function copyInvoice(text){if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);return}const area=document.createElement('textarea');area.value=text;area.style.position='fixed';area.style.opacity='0';document.body.append(area);area.select();const ok=document.execCommand('copy');area.remove();if(!ok)throw Error('Could not copy. Please download the invoice instead.')}
function localDateInput(value){if(!value)return '';const d=new Date(value);if(Number.isNaN(d.getTime()))return '';return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
function promoStatus(p){if(!p.active)return 'Inactive';const now=Date.now();if(p.starts_at&&Date.parse(p.starts_at)>now)return 'Scheduled';if(p.ends_at&&Date.parse(p.ends_at)<=now)return 'Expired';if(p.usage_limit!=null&&p.used_count>=p.usage_limit)return 'Limit reached';return 'Active'}
function editorGallery() {
  const p = state.editing;
  $("#editor-gallery").innerHTML = (p.images || [])
    .map(
      (src, i) =>
        `<div class="editor-thumb"><img src="${esc(src)}" alt="Product image ${i + 1}"><button type="button" data-action="remove-image" data-value="${i}" aria-label="Remove image ${i + 1}">×</button>${i === 0 ? "<span>COVER</span>" : `<button type="button" class="set-cover" data-action="make-cover" data-value="${i}">SET COVER</button>`}</div>`,
    )
    .join("");
  updateProductPreview();
}
function updateProductPreview() {
  const form = $("#product-form"),
    preview = $("#live-preview");
  if (!form || !preview) return;
  const f = new FormData(form),
    p = {
      ...state.editing,
      name: f.get("name"),
      family: f.get("family"),
      notes: f.get("notes"),
      description: f.get("description"),
      price: Number(f.get("price")),
      tag: f.get("tag"),
    };
  preview.innerHTML = `<div class="eyebrow">LIVE PREVIEW · PRODUCT CARD</div><div class="preview-card"><div class="product-image"><img src="${esc(image(p))}" alt="Preview">${p.tag ? `<span class="product-tag">${esc(p.tag)}</span>` : ""}</div><div class="product-meta"><span>${esc(p.family || "SCENT FAMILY")}</span><span>50 ML</span></div><div class="product-title">${esc(p.name || "Your product name")} ↗</div><div class="product-bottom"><span>${esc(p.notes || "Fragrance notes")}</span><strong>${money(p.price)}</strong></div>${p.description ? `<p class="card-description">${esc(p.description)}</p>` : ""}</div><p class="muted">Your first image is the cover. Save to publish your changes.</p>`;
}
function loginPage() {
  return `<main class="admin wrap"><div class="login-card"><div class="eyebrow"><span class="dot"></span> ADMINISTRATION</div><h1>Welcome <em>back.</em></h1><p>Sign in to manage your store, orders, and collection.</p><form class="checkout" id="login-form"><label>EMAIL<input name="email" type="email" autocomplete="username" required></label><label>PASSWORD<input name="password" type="password" autocomplete="current-password" required></label><p class="form-error" id="login-error" role="alert"></p><button class="button black wide">SIGN IN →</button></form></div></main>`;
}
function adminPage() {
  const revenue = state.orders
    .filter((o) => o.status !== "Cancelled")
    .reduce((s, o) => s + Number(o.total || 0), 0);
  let content = "";
  if (state.tab === "Overview")
    content = `<div class="stats"><div><span>ORDER VALUE</span><strong>${money(revenue)}</strong><small>Excludes cancelled orders</small></div><div><span>TOTAL ORDERS</span><strong>${state.orders.length}</strong><small>All time</small></div><div><span>PRODUCTS</span><strong>${state.products.length}</strong><small>In your collection</small></div><div><span>NEW ORDERS</span><strong>${state.orders.filter((o) => o.status === "New").length}</strong><small>Awaiting your attention</small></div></div><div class="admin-panel"><div class="panel-heading"><div><div class="eyebrow">THE LATEST</div><h2>Recent <em>orders.</em></h2></div><button class="text-link" data-action="tab" data-value="Orders">VIEW ALL ↗</button></div>${orderTable(state.orders.slice(0, 5))}</div>`;
  if (state.tab === "Products")
    content = `<div class="admin-panel"><div class="panel-heading"><div><div class="eyebrow">YOUR COLLECTION</div><h2>Manage <em>products.</em></h2></div><button class="button black" data-action="new-product">ADD PRODUCT ＋</button></div><div class="admin-products">${state.products.map((p) => `<div class="admin-product"><img src="${esc(image(p))}" alt=""><div><strong>${esc(p.name)}</strong><small>${esc(p.family)} · ${money(p.price)}</small></div><button class="outline-btn" data-action="edit" data-id="${esc(p.id)}">EDIT</button><button class="icon" data-action="delete" data-id="${esc(p.id)}" aria-label="Delete ${esc(p.name)}">×</button></div>`).join("")}</div></div>`;
  if (state.tab === "Orders")
    content = `<div class="admin-panel"><div class="panel-heading"><div><div class="eyebrow">YOUR CUSTOMERS</div><h2>All <em>orders.</em></h2></div></div>${orderTable(state.orders)}</div>`;
  if (state.tab === "Promotions") {
    const p=state.editingPromotion||{};
    content = `<div class="admin-panel"><div class="panel-heading"><div><div class="eyebrow">SPECIAL OFFERS</div><h2>Promotion <em>codes.</em></h2></div></div><p class="admin-explainer">Schedule offers, choose a fixed amount or percentage, and set optional conditions. Times use your device’s local time.</p><form id="promotion-form" class="promo-editor"><label>CODE<input name="code" value="${esc(p.code||'')}" placeholder="e.g. SUMMER10" pattern="[A-Za-z0-9_-]{3,30}" ${p.code?'readonly':''} required></label><label>DISCOUNT TYPE<select name="discount_type"><option value="percent" ${p.discount_type!=='flat'?'selected':''}>Percentage (%)</option><option value="flat" ${p.discount_type==='flat'?'selected':''}>Flat amount (Rs.)</option></select></label><label>VALUE<input name="discount_value" type="number" min="1" max="100000000" value="${esc(p.discount_value??'')}" required></label><label>START (OPTIONAL)<input name="starts_at" type="datetime-local" value="${localDateInput(p.starts_at)}"></label><label>END (OPTIONAL)<input name="ends_at" type="datetime-local" value="${localDateInput(p.ends_at)}"></label><label>MINIMUM SUBTOTAL (RS.)<input name="min_subtotal" type="number" min="0" max="100000000" value="${esc(p.min_subtotal??0)}"></label><label>MAX DISCOUNT (RS., OPTIONAL)<input name="max_discount" type="number" min="1" max="100000000" value="${esc(p.max_discount??'')}"></label><label>USAGE LIMIT (OPTIONAL)<input name="usage_limit" type="number" min="1" max="10000000" value="${esc(p.usage_limit??'')}"></label><div class="promo-actions"><button class="button black">${p.code?'SAVE CHANGES':'CREATE CODE ＋'}</button>${p.code?'<button type="button" class="outline-btn" data-action="cancel-promo">CANCEL</button>':''}</div></form><div class="table-wrap"><table><thead><tr><th>CODE</th><th>DISCOUNT</th><th>VALIDITY / USES</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>${state.promotions.map(p=>`<tr><td><strong>${esc(p.code)}</strong></td><td>${p.discount_type==='flat'?money(p.discount_value):p.discount_value+'%'}</td><td><small>From: ${p.starts_at?esc(new Date(p.starts_at).toLocaleString()):'Immediately'}<br>Until: ${p.ends_at?esc(new Date(p.ends_at).toLocaleString()):'No expiry'}<br>Uses: ${p.used_count}${p.usage_limit!=null?' / '+p.usage_limit:''}</small></td><td>${promoStatus(p)}</td><td><button class="outline-btn" data-action="edit-promo" data-id="${esc(p.code)}">EDIT</button> <button class="outline-btn" data-action="toggle-promo" data-id="${esc(p.code)}" data-active="${p.active}">${p.active?'DEACTIVATE':'ACTIVATE'}</button> <button class="outline-btn" data-action="delete-promo" data-id="${esc(p.code)}">DELETE</button></td></tr>`).join('')}</tbody></table></div></div>`;
  }
  if (state.tab === "Reviews")
    content = `<div class="admin-panel"><div class="panel-heading"><div><div class="eyebrow">CUSTOMER FEEDBACK</div><h2>Customer <em>reviews.</em></h2></div></div>${state.adminReviews.length ? state.adminReviews.map((r) => `<article class="admin-review"><div><strong>${esc(r.product_name)} · ${"★".repeat(r.rating)}</strong><p>${esc(r.body)}</p><small>${esc(r.name)} · ${esc(new Date(r.date).toLocaleDateString())}</small></div><button class="outline-btn" data-action="delete-review" data-id="${esc(r.id)}">DELETE</button></article>`).join("") : '<div class="empty">No reviews yet.</div>'}</div>`;
  if (state.tab === "Delivery cities")
    content = `<div class="admin-panel"><div class="panel-heading"><div><div class="eyebrow">PAKISTAN DELIVERY</div><h2>Cities &amp; <em>rates.</em></h2></div></div><p class="admin-explainer">Add the Pakistani cities you serve and set their delivery charges in rupees. Checkout calculates the charge on the server.</p><form id="city-create" class="promotion-form"><label>CITY NAME<input name="name" maxlength="100" placeholder="e.g. Karachi" required></label><label>DELIVERY FEE (RS.)<input name="fee" type="number" min="0" max="1000000" required></label><button class="button black">ADD CITY ＋</button></form><div class="city-list">${state.cities.map((c) => `<form class="city-row" data-id="${esc(c.id)}"><strong>${esc(c.name)}</strong><label>DELIVERY FEE (RS.)<input name="fee" type="number" min="0" max="1000000" value="${c.fee}" required></label><label class="city-active"><input name="active" type="checkbox" ${c.active ? "checked" : ""}> Enabled</label><div class="city-actions"><button class="outline-btn">SAVE</button><button type="button" class="outline-btn" data-action="delete-city" data-id="${esc(c.id)}">REMOVE</button></div></form>`).join("")}</div></div>`;
  if(state.tab==='Social links') content=`<div class="admin-panel data-panel"><div class="eyebrow">STAY CONNECTED</div><h2>Your social <em>links.</em></h2><p>Add your public profile URLs and WhatsApp group invite. Empty fields are hidden from the storefront.</p><form id="social-form" class="social-form">${Object.entries(socialLabels).map(([key,label])=>`<label>${esc(label.toUpperCase())}<input name="${key}" type="url" maxlength="500" value="${esc(state.profile[key]||'')}" placeholder="https://"></label>`).join('')}<p class="muted">Use HTTPS links to the relevant platform. WhatsApp groups must use chat.whatsapp.com.</p><button class="button black">SAVE LINKS ✓</button></form></div>`;
  if (state.tab === "Checkout") {
    const c = state.checkoutSettings;
    content = `<div class="admin-panel data-panel"><div class="eyebrow">PAYMENT &amp; MESSAGES</div><h2>Checkout <em>settings.</em></h2><p>Customize the messages shown to customers. Online transfers happen outside this site; the site does not collect or verify payment.</p><form id="checkout-settings-form" class="checkout-settings-form"><label>CHECKOUT MESSAGE <small>(OPTIONAL)</small><textarea name="checkout_message" maxlength="2000" rows="4">${esc(c.checkout_message)}</textarea></label><label>ORDER CONFIRMATION MESSAGE <small>(OPTIONAL)</small><textarea name="success_message" maxlength="2000" rows="4">${esc(c.success_message)}</textarea></label><label class="transfer-toggle"><input type="checkbox" name="transfer_enabled" ${c.transfer_enabled ? 'checked' : ''}> Offer online transfer</label><label>TRANSFER INSTRUCTIONS <small>(REQUIRED WHEN ENABLED)</small><textarea name="transfer_instructions" maxlength="4000" rows="6" placeholder="Bank name, account details and how to send a payment reference">${esc(c.transfer_instructions)}</textarea></label><p class="muted">Instructions are public when enabled and appear again after the order. Check transfer receipts independently before fulfilling orders.</p><button class="button black">SAVE CHECKOUT SETTINGS ✓</button></form></div>`;
  }
  if (state.tab === "Data & backup")
    content = `<div class="admin-panel data-panel"><div class="eyebrow">KEEP IT SAFE</div><h2>Your store <em>data.</em></h2><p>Download a JSON backup of your products, orders, reviews, promotions, checkout settings, social links and delivery rates, including uploaded images. Restore it to the database when you need it. Export an Excel workbook for a spreadsheet-friendly view.</p><div class="data-actions"><button class="button black" data-action="backup">DOWNLOAD JSON BACKUP ↓</button><label class="outline-btn upload-label">RESTORE BACKUP<input id="restore" type="file" accept="application/json,.json"></label><button class="outline-btn" data-action="xlsx">DOWNLOAD XLSX</button></div></div>`;
  const nav = [
    ["Overview", "◫"],
    ["Orders", "▤"],
    ["Products", "◈"],
    ["Delivery cities", "⌖"],
    ["Promotions", "％"],
    ["Reviews", "☆"],
    ["Social links", "↗"],
    ["Checkout", "◉"],
    ["Data & backup", "⇩"],
  ];
  return `<main class="dashboard"><aside class="admin-sidebar"><div class="admin-logo">SCENTCODE<small>STORE MANAGER</small></div><div class="sidebar-label">WORKSPACE</div><nav aria-label="Admin navigation">${nav.map(([t, icon]) => `<button class="${state.tab === t ? "active" : ""}" data-action="tab" data-value="${t}"><span>${icon}</span>${t}${t === "Orders" && state.orders.filter((o) => o.status === "New").length ? `<b>${state.orders.filter((o) => o.status === "New").length}</b>` : ""}</button>`).join("")}</nav><div class="sidebar-bottom"><div><strong>Administrator</strong><small>${esc(state.admin.email)}</small></div><button data-action="logout">SIGN OUT ↗</button><button data-action="home">← VIEW STOREFRONT</button></div></aside><div class="admin-workspace"><header class="admin-topbar"><div><span>SCENTCODE</span><b> / ${esc(state.tab)}</b></div><div class="topbar-actions"><button class="outline-btn" data-action="backup">BACKUP ↓</button><button class="button black" data-action="xlsx">EXPORT XLSX ↓</button></div></header><div class="admin-main"><div class="admin-heading"><div><div class="eyebrow"><span class="dot"></span> STORE OVERVIEW</div><h1>${state.tab === "Overview" ? "Welcome <em>back.</em>" : esc(state.tab) + "."}</h1><p>Everything you need to manage your little corner of the world.</p></div><div class="admin-date">${esc(new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }))}</div></div>${content}</div></div></main>`;
}
function renderModal() {
  let html = "";
  const product = state.products.find((p) => "product/" + p.id === route());
  if (state.zoom && product)
    html = `<div class="zoom-overlay" data-action="close-zoom"><button class="zoom-close" aria-label="Close zoom">×</button><img src="${esc(image(product, state.galleryIndex))}" alt="${esc(product.name)}"><span>CLICK ANYWHERE TO CLOSE</span></div>`;
  else if (state.orderId) {
    const o = state.orders.find((o) => o.id === state.orderId);
    if (o) html = orderDetails(o);
  } else if (state.editing) {
    const p = state.editing;
    html = `<div class="overlay" data-action="close-edit"><div class="edit-modal editor-wide"><div class="panel-heading"><h2>Edit <em>product.</em></h2><button class="icon" data-action="close-edit" aria-label="Close">×</button></div><div class="editor-layout"><form id="product-form"><div class="form-grid"><label>PRODUCT NAME<input name="name" value="${esc(p.name)}" required></label><label>PRICE (RS.)<input name="price" type="number" min="0" value="${esc(p.price)}" required></label><label>SCENT FAMILY LABEL<input name="family" value="${esc(p.family)}" placeholder="WOODY · WARM" required></label><label>CATEGORY<select name="type">${["Woody", "Floral", "Fresh", "Amber"].map((t) => `<option ${p.type === t ? "selected" : ""}>${t}</option>`).join("")}</select></label><label>NOTES<input name="notes" value="${esc(p.notes)}" required></label><label>DISPLAY BADGE<input name="tag" value="${esc(p.tag)}" placeholder="e.g. NEW"></label><label>PRODUCT TAGS <small>(comma separated)</small><input name="tags" value="${esc((p.tags || []).join(", "))}" placeholder="e.g. gift, floral, summer"></label></div><label>DESCRIPTION <small>(optional, up to 2,000 characters)</small><textarea name="description" maxlength="2000" rows="4">${esc(p.description || "")}</textarea></label><label>PRODUCT IMAGES OR GIFS <small>(up to 5 files; 1.5 MB each)</small><input type="file" id="product-image" accept="image/png,image/jpeg,image/gif,image/webp" multiple></label><div id="editor-gallery" class="editor-gallery"></div><button class="button black wide">SAVE PRODUCT ✓</button></form><aside id="live-preview" class="live-preview"></aside></div></div></div>`;
  } else if (state.drawer) {
    let body;
    if (state.cart.length && (state.productsLoading || state.productsError))
      body = `<div class="empty-bag"><h3>Your bag is saved.</h3><p>${state.productsLoading ? "Loading your items…" : "We couldn't load your items. Please refresh and try again."}</p></div>`;
    else if (!items().length)
      body = `<div class="empty-bag"><svg class="empty-bag-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="M4 8h16l-1 13H5L4 8Z"/><path d="M8 9V6a4 4 0 0 1 8 0v3"/></svg><h3>Your bag is waiting.</h3><p>Let’s find your signature scent.</p><button class="button black" data-action="shop-close">EXPLORE SCENTS →</button></div>`;
    else
      body = `<div class="cart-list">${items()
        .map(
          (x) =>
            `<div class="cart-item"><img src="${esc(image(x.product))}" alt=""><div><div class="eyebrow">${esc(x.product.family)}</div><h3>${esc(x.product.name)}</h3><p>50 ML</p><div class="qty"><button data-action="minus" data-id="${esc(x.id)}">−</button>${x.qty}<button data-action="plus" data-id="${esc(x.id)}">＋</button></div></div><strong>${money(x.product.price * x.qty)}</strong></div>`,
        )
        .join(
          "",
        )}</div><div class="cart-footer"><div class="cart-total"><span>Subtotal</span><b>${money(total())}</b></div><p>Delivery is calculated at checkout. Cash on delivery available.</p><button class="button black wide" data-action="checkout">CHECKOUT →</button><button class="continue" data-action="close-bag">CONTINUE SHOPPING</button></div>`;
    html = `<div class="overlay" data-action="close-bag"><aside class="drawer"><div class="drawer-head"><div><div class="eyebrow">A LITTLE SOMETHING FOR YOU</div><h2>Your bag <em>(${state.cart.reduce((s, x) => s + x.qty, 0)})</em></h2></div><button class="icon" data-action="close-bag" aria-label="Close bag">×</button></div>${body}</aside></div>`;
  }
  $("#modal-area").innerHTML = html;
  if (state.editing && $("#editor-gallery")) editorGallery();
}
function changeQty(id, delta) {
  const entry = state.cart.find((x) => x.id === id);
  if (entry && entry.qty + delta > 100) { notify("A maximum of 100 of each product can be ordered."); return; }
  if (entry) entry.qty += delta;
  else if (delta > 0) state.cart.push({ id, qty: delta });
  state.cart = state.cart.filter((x) => x.qty > 0);
  persist("cart", state.cart);
  render();
}
function download(name, blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function backup() {
  const data = await api("/api/admin/backup");
  download(
    "scentcode-backup.json",
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
}
/* XLSX is a ZIP of XML files. This small writer exports text and numbers only; it never evaluates formulas. */
function xlsx() {
  const sheets = [
    [
      "Orders",
      [
        [
          "Order",
          "Date",
          "Customer",
          "Email",
          "Phone",
          "Address",
          "City",
          "Postal code",
          "Payment",
          "Notes",
          "Items",
          "Subtotal",
          "Discount",
          "Promotion",
          "Delivery",
          "Total",
          "Status",
        ],
        ...state.orders.map((o) => [
          o.id,
          o.date,
          o.customer,
          o.email,
          o.phone || "",
          o.address,
          o.city || "",
          o.postal_code || "",
          o.payment_method || "",
          o.order_note || "",
          o.items.map((i) => `${i.name} x${i.qty}`).join(", "),
          Number(o.subtotal ?? o.total),
          Number(o.discount ?? 0),
          o.promo_code || "",
          Number(o.delivery_fee || 0),
          Number(o.total),
          o.status,
        ]),
      ],
    ],
    [
      "Products",
      [
        ["ID", "Name", "Family", "Notes", "Price", "Category", "Badge", "Tags"],
        ...state.products.map((p) => [
          p.id,
          p.name,
          p.family,
          p.notes,
          Number(p.price),
          p.type,
          p.tag,
          (p.tags || []).join(", "),
        ]),
      ],
    ],
  ];
  const xml = (s) =>
    esc(String(s ?? "").replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, ""));
  const files = {
    "[Content_Types].xml":
      '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      sheets
        .map(
          (_, i) =>
            `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
        )
        .join("") +
      "</Types>",
    "_rels/.rels":
      '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    "xl/workbook.xml":
      '<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
      sheets
        .map(
          ([name], i) =>
            `<sheet name="${xml(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`,
        )
        .join("") +
      "</sheets></workbook>",
    "xl/_rels/workbook.xml.rels":
      '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      sheets
        .map(
          (_, i) =>
            `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
        )
        .join("") +
      "</Relationships>",
  };
  sheets.forEach(([, rows], i) => {
    files[`xl/worksheets/sheet${i + 1}.xml`] =
      '<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' +
      rows
        .map(
          (row, r) =>
            `<row r="${r + 1}">` +
            row
              .map((value, c) => {
                let n = c + 1,
                  col = "";
                while (n) {
                  n--;
                  col = String.fromCharCode(65 + (n % 26)) + col;
                  n = Math.floor(n / 26);
                }
                const ref = col + (r + 1);
                return typeof value === "number" && Number.isFinite(value)
                  ? `<c r="${ref}"><v>${value}</v></c>`
                  : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
              })
              .join("") +
            "</row>",
        )
        .join("") +
      "</sheetData></worksheet>";
  });
  download("scentcode-data.xlsx", zip(files));
}
function zip(files) {
  const enc = new TextEncoder(),
    parts = [],
    central = [];
  let offset = 0;
  const u16 = (n) => [n & 255, (n >>> 8) & 255],
    u32 = (n) => [...u16(n), ...u16(n >>> 16)];
  function crc32(bytes) {
    let crc = 0xffffffff;
    for (const b of bytes) {
      crc ^= b;
      for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (-(crc & 1) & 0xedb88320);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }
  for (const [name, text] of Object.entries(files)) {
    const filename = enc.encode(name),
      data = enc.encode(text),
      crc = crc32(data);
    const header = new Uint8Array([
      ...u32(0x04034b50),
      ...u16(20),
      ...u16(0x800),
      ...u16(0),
      ...u16(0),
      ...u16(0),
      ...u32(crc),
      ...u32(data.length),
      ...u32(data.length),
      ...u16(filename.length),
      ...u16(0),
    ]);
    parts.push(header, filename, data);
    central.push(
      new Uint8Array([
        ...u32(0x02014b50),
        ...u16(20),
        ...u16(20),
        ...u16(0x800),
        ...u16(0),
        ...u16(0),
        ...u16(0),
        ...u32(crc),
        ...u32(data.length),
        ...u32(data.length),
        ...u16(filename.length),
        ...u16(0),
        ...u16(0),
        ...u16(0),
        ...u16(0),
        ...u32(0),
        ...u32(offset),
      ]),
      filename,
    );
    offset += header.length + filename.length + data.length;
  }
  const size = central.reduce((s, p) => s + p.length, 0),
    count = Object.keys(files).length;
  return new Blob(
    [
      ...parts,
      ...central,
      new Uint8Array([
        ...u32(0x06054b50),
        ...u16(0),
        ...u16(0),
        ...u16(count),
        ...u16(count),
        ...u32(size),
        ...u32(offset),
        ...u16(0),
      ]),
    ],
    {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    },
  );
}

document.addEventListener("click", async (e) => {
  const button = e.target.closest("[data-action]");
  if (!button) return;
  if (button.classList.contains("overlay") && e.target !== button) return;
  const action = button.dataset.action,
    id = button.dataset.id,
    value = button.dataset.value;
  try {
    if (action === "home") go("home");
    else if (action === "admin") {
      await refreshAdmin();
      go("admin");
    } else if (action === "menu") $("#nav").classList.toggle("open");
    else if (action === "shop") scrollToSection("shop");
    else if (action === "story") scrollToSection("story");
    else if (action === "woody") {
      location.href = collectionUrl("?category=Woody");
    } else if (action === "theme") {
      state.theme =
        state.theme === "system"
          ? "dark"
          : state.theme === "dark"
            ? "light"
            : "system";
      persist("theme", state.theme);
      render();
    } else if (action === "all") {
      location.href = collectionUrl();
    } else if (action === "filter") {
      state.filter = value;
      state.query = "";
      render();
    } else if (action === "clear-tag") {
      state.query = "";
      render();
    } else if (action === "tag") {
      location.href = collectionUrl("?tag=" + encodeURIComponent(value));
    } else if (action === "top")
      window.scrollTo({ top: 0, behavior: "smooth" });
    else if (action === "product") go("product/" + encodeURIComponent(id));
    else if (action === "gallery") {
      state.galleryIndex = Number(value);
      render();
    } else if (action === "order-detail") {
      state.orderId = id;
      renderModal();
    } else if (action === "close-order") {
      state.orderId = null;
      renderModal();
    } else if (action === "copy-invoice") {
      const o=state.orders.find(o=>o.id===state.orderId); if(o){await copyInvoice(invoiceText(o));notify('Invoice copied.');}
    } else if (action === "download-invoice") {
      const o=state.orders.find(o=>o.id===state.orderId); if(o)download('scentcode-invoice-'+o.id.replace(/[^A-Za-z0-9_-]/g,'')+'.txt',new Blob([invoiceText(o)],{type:'text/plain;charset=utf-8'}));
    } else if (action === "zoom") {
      state.zoom = true;
      renderModal();
    } else if (action === "close-zoom") {
      state.zoom = false;
      renderModal();
    } else if (action === "bag") {
      state.drawer = true;
      renderModal();
    } else if (action === "close-bag") {
      state.drawer = false;
      renderModal();
    } else if (action === "shop-close") {
      state.drawer = false;
      renderModal();
      scrollToSection("shop");
    } else if (action === "add") {
      state.drawer = true;
      changeQty(id, 1);
    } else if (action === "minus") changeQty(id, -1);
    else if (action === "plus") changeQty(id, 1);
    else if (action === "checkout") location.href = "checkout.html";
    else if (action === "tab") {
      state.tab = value;
      render();
    } else if (action === "new-product") {
      state.editing = {
        id: globalThis.crypto?.randomUUID?.() || String(Date.now()),
        name: "",
        family: "",
        notes: "",
        description: "",
        price: 0,
        type: "Woody",
        tag: "",
        tags: [],
        shade: "one",
        image: "",
        images: [],
      };
      renderModal();
    } else if (action === "edit") {
      const selected = state.products.find((p) => p.id === id);
      state.editing = { ...selected, images: [...productImages(selected)] };
      renderModal();
    } else if (action === "close-edit") {
      state.editing = null;
      renderModal();
    } else if (action === "make-cover") {
      const selected = state.editing.images.splice(Number(value), 1)[0];
      state.editing.images.unshift(selected);
      state.editing.image = selected;
      editorGallery();
    } else if (action === "remove-image") {
      state.editing.images.splice(Number(value), 1);
      state.editing.image = state.editing.images[0] || "";
      editorGallery();
    } else if (action === "delete") {
      if (
        confirm(
          "Delete this product and its reviews? Existing orders will be kept.",
        )
      ) {
        await api("/api/admin/products/" + encodeURIComponent(id), {
          method: "DELETE",
          body: "{}",
        });
        await refreshProducts();
        render();
      }
    } else if (action === "backup") await backup();
    else if (action === "xlsx") xlsx();
    else if (action === "edit-promo") {state.editingPromotion=state.promotions.find(p=>p.code===id);render()}
    else if (action === "cancel-promo") {state.editingPromotion=null;render()}
    else if (action === "delete-city") {if(confirm('Remove this delivery city? Existing orders will retain their delivery details.')){await api('/api/admin/delivery-cities/'+encodeURIComponent(id),{method:'DELETE',body:'{}'});state.cities=await api('/api/admin/delivery-cities');render();notify('City removed.')}}
    else if (action === "toggle-promo") {
      await api("/api/admin/promotions/" + encodeURIComponent(id), {
        method: "PATCH",
        body: JSON.stringify({ active: button.dataset.active !== "true" }),
      });
      state.promotions = await api("/api/admin/promotions");
      render();
    } else if (action === "delete-promo") {
      if (confirm("Delete this promotion code?")) {
        await api("/api/admin/promotions/" + encodeURIComponent(id), {
          method: "DELETE",
          body: "{}",
        });
        state.promotions = await api("/api/admin/promotions");
        render();
      }
    } else if (action === "delete-review") {
      if (confirm("Delete this review?")) {
        await api("/api/admin/reviews/" + encodeURIComponent(id), {
          method: "DELETE",
          body: "{}",
        });
        state.adminReviews = await api("/api/admin/reviews");
        state.cities = await api("/api/admin/delivery-cities");
        state.profile = await api("/api/store-profile");
        render();
      }
    } else if (action === "logout") {
      await api("/api/admin/logout", { method: "POST", body: "{}" });
      state.admin = null;
      state.orders = [];
      render();
    }
  } catch (err) {
    notify(err.message);
  }
});
document.addEventListener("input", (e) => {
  if (e.target.closest("#product-form")) updateProductPreview();
});
document.addEventListener("change", async (e) => {
  const el = e.target;
  try {
    if (el.id === "sort") {
      state.sort = el.value;
      render();
    } else if (el.classList.contains("order-status")) {
      await api("/api/admin/orders/" + encodeURIComponent(el.dataset.id), {
        method: "PATCH",
        body: JSON.stringify({ status: el.value }),
      });
      state.orders = await api("/api/admin/orders");
      render();
    } else if (el.id === "product-image") {
      const files = [...el.files],
        editing = state.editing,
        save = el.form.querySelector(".button.black");
      if (!files.length) return;
      if (
        editing.images.length + files.length > 5 ||
        files.some(
          (f) =>
            f.size > 1500000 ||
            !["image/png", "image/jpeg", "image/gif", "image/webp"].includes(
              f.type,
            ),
        )
      ) {
        notify(
          "Choose up to 5 PNG, JPEG, GIF or WebP files, each under 1.5 MB.",
        );
        el.value = "";
        return;
      }
      save.disabled = true;
      try {
        const images = await Promise.all(
          files.map(
            (file) =>
              new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result);
                reader.onerror = () =>
                  reject(new Error("Could not read image."));
                reader.readAsDataURL(file);
              }),
          ),
        );
        if (state.editing === editing) {
          editing.images.push(...images);
          editing.image = editing.images[0] || "";
          editorGallery();
        }
      } finally {
        save.disabled = false;
        el.value = "";
      }
    } else if (el.id === "restore") {
      const data = JSON.parse(await el.files[0].text());
      if (
        confirm(
          "Replace products, orders, reviews, and any promotion codes and delivery rates included in this backup?",
        )
      ) {
        await api("/api/admin/restore", {
          method: "POST",
          body: JSON.stringify(data),
        });
        await refreshProducts();
        state.orders = await api("/api/admin/orders");
        state.promotions = await api("/api/admin/promotions");
        state.adminReviews = await api("/api/admin/reviews");
        state.cities = await api("/api/admin/delivery-cities");
        state.profile = await api("/api/store-profile");
        render();
        notify("Backup restored.");
      }
      el.value = "";
    }
  } catch (err) {
    notify(err.message || "Invalid backup file.");
    if (el.classList.contains("order-status")) render();
  }
});
document.addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target;
  const button = form.querySelector(
    'button[type="submit"], button:not([type])',
  );
  if (button) button.disabled = true;
  try {
    if (form.id === "newsletter") {
      form.reset();
      notify("Thanks for your interest! Newsletter signup is coming soon.");
    } else if (form.id === "login-form") {
      const f = new FormData(form);
      state.admin = await api("/api/admin/login", {
        method: "POST",
        body: JSON.stringify({
          email: f.get("email"),
          password: f.get("password"),
        }),
      });
      await refreshAdmin();
      await refreshProducts();
      render();
    } else if (form.id === "promotion-form") {
      const f=new FormData(form),code=String(f.get('code')).trim().toUpperCase(),toIso=v=>v?new Date(v).toISOString():null;
      const payload={code,discount_type:f.get('discount_type'),discount_value:Number(f.get('discount_value')),starts_at:toIso(f.get('starts_at')),ends_at:toIso(f.get('ends_at')),min_subtotal:Number(f.get('min_subtotal')||0),max_discount:f.get('max_discount')?Number(f.get('max_discount')):null,usage_limit:f.get('usage_limit')?Number(f.get('usage_limit')):null};
      const existing=!!state.editingPromotion;
      await api('/api/admin/promotions'+(existing?'/'+encodeURIComponent(code):''),{method:existing?'PUT':'POST',body:JSON.stringify(payload)});
      state.editingPromotion=null;state.promotions=await api('/api/admin/promotions');render();notify('Promotion saved.');
    } else if (form.id === 'city-create') {
      const f=new FormData(form);await api('/api/admin/delivery-cities',{method:'POST',body:JSON.stringify({name:f.get('name'),fee:Number(f.get('fee'))})});state.cities=await api('/api/admin/delivery-cities');render();notify('Delivery city added.');
    } else if (form.id === 'checkout-settings-form') {
      const f = new FormData(form);
      const settings = { checkout_message: f.get('checkout_message'), success_message: f.get('success_message'), transfer_instructions: f.get('transfer_instructions'), transfer_enabled: form.elements.transfer_enabled.checked };
      await api('/api/admin/checkout-settings', { method:'PUT', body:JSON.stringify(settings) });
      state.checkoutSettings = await api('/api/admin/checkout-settings'); render(); notify('Checkout settings saved.');
    } else if (form.id === 'social-form') {
      const f=new FormData(form),profile=Object.fromEntries(Object.keys(socialLabels).map(k=>[k,String(f.get(k)||'').trim()]));await api('/api/admin/store-profile',{method:'PUT',body:JSON.stringify(profile)});state.profile=await api('/api/store-profile');render();notify('Social links saved.');
    } else if (form.id === "review-form") {
      const f = new FormData(form);
      await api(
        "/api/products/" + encodeURIComponent(form.dataset.id) + "/reviews",
        {
          method: "POST",
          body: JSON.stringify({
            name: f.get("name"),
            rating: Number(f.get("rating")),
            body: f.get("body"),
          }),
        },
      );
      await refreshProducts();
      await loadReviews();
      notify("Thank you for your review.");
    } else if (form.classList.contains("city-row")) {
      const f = new FormData(form);
      await api(
        "/api/admin/delivery-cities/" + encodeURIComponent(form.dataset.id),
        {
          method: "PATCH",
          body: JSON.stringify({
            fee: Number(f.get("fee")),
            active: form.elements.active.checked,
          }),
        },
      );
      state.cities = await api("/api/admin/delivery-cities");
      render();
      notify("Delivery settings saved.");
    } else if (form.id === "product-form") {
      const f = new FormData(form),
        p = {
          ...state.editing,
          name: f.get("name"),
          family: f.get("family"),
          notes: f.get("notes"),
          description: f.get("description"),
          price: Number(f.get("price")),
          type: f.get("type"),
          tag: f.get("tag"),
          tags: f
            .get("tags")
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
        };
      const existing = state.products.some((x) => x.id === p.id);
      await api(
        "/api/admin/products" +
          (existing ? "/" + encodeURIComponent(p.id) : ""),
        { method: existing ? "PUT" : "POST", body: JSON.stringify(p) },
      );
      await refreshProducts();
      state.editing = null;
      render();
      notify("Product saved.");
    }
  } catch (err) {
    if (form.id === "login-form") $("#login-error").textContent = err.message;
    else if (form.id === "review-form")
      $("#review-error").textContent = err.message;
    else notify(err.message);
  } finally {
    if (button) button.disabled = false;
  }
});
window.addEventListener("storage", (event) => {
  if (event.key !== "ss-cart" && event.key !== null) return;
  state.cart = normalizeCart(load("ss-cart", []));
  $("#bag-count").textContent = `(${state.cart.reduce((s, x) => s + x.qty, 0)})`;
  if (state.drawer && !state.editing && !state.orderId && !state.zoom) renderModal();
});
window.addEventListener("hashchange", async () => {
  state.zoom = false;
  state.galleryIndex = 0;
  state.orderId = null;
  state.editing = null;
  if (route() === "admin") await refreshAdmin();
  state.reviewProduct = "";
  render();
  if (route().startsWith("product/")) await loadReviews();
  if (route() === "story") document.getElementById("story")?.scrollIntoView();
  else window.scrollTo(0, 0);
});
(async () => {
  render();
  try { state.profile = await api("/api/store-profile"); } catch {}
  try {
    await refreshProducts();
  } catch {
    state.productsLoading = false;
    state.productsError = "Unable to load products. Please try again later.";
  }
  if (route() === "admin") await refreshAdmin();
  render();
  if (route().startsWith("product/")) await loadReviews();
  if (route() === "story") document.getElementById("story")?.scrollIntoView();
})();

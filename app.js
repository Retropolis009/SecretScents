/* Secret Scents: a browser-only storefront prototype, written in vanilla JavaScript. */
const defaults = [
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
].map(([id, name, family, notes, price, tag, type, shade]) => ({
  id,
  name: `No. ${id} — ${name}`,
  family,
  notes,
  price,
  tag,
  type,
  shade,
}));
const load = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
const state = {
  products: load("ss-products", defaults),
  cart: load("ss-cart", []),
  orders: load("ss-orders", []),
  theme: load("ss-theme", "system"),
  filter: "All scents",
  sort: "Featured",
  query: "",
  tab: "Overview",
  drawer: false,
  checkout: false,
  search: false,
  editing: null,
  zoom: false,
};
const $ = (selector) => document.querySelector(selector);
const html = (parts, ...values) =>
  parts.reduce(
    (result, part, index) =>
      result + part + (index < values.length ? values[index] : ""),
    "",
  );
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const money = (n) => "Rs. " + Number(n || 0).toLocaleString("en-PK");
const image = (p) =>
  p.image && /^data:image\/(png|jpeg|gif|webp);base64,/i.test(p.image)
    ? p.image
    : "public/images/product.png";
const route = () => decodeURIComponent(location.hash.slice(1) || "home");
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
    notify("Browser storage is full. Remove an image or download a backup.");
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
  if (route() === page) {
    render();
    window.scrollTo(0, 0);
  } else location.hash = page;
  $("#nav").classList.remove("open");
}
function scrollToSection(id) {
  state.search = false;
  renderSearch();
  $("#nav").classList.remove("open");
  if (route() !== "home") {
    location.hash = "home";
    setTimeout(
      () => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" }),
      50,
    );
  } else document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
}
function render() {
  document.documentElement.dataset.theme = state.theme;
  $("#theme-button").title = "Theme: " + state.theme;
  $("#bag-count").textContent = `(${items().reduce((s, x) => s + x.qty, 0)})`;
  renderSearch();
  const p = state.products.find((x) => "product/" + x.id === route());
  $("#page").innerHTML =
    route() === "admin" ? adminPage() : p ? productPage(p) : homePage();
  renderModal();
}
function renderSearch() {
  $("#search-area").innerHTML = state.search
    ? html`<div class="search-bar">
        <span>⌕</span
        ><input
          id="search-input"
          placeholder="Search scents, notes, moods..."
          value="${esc(state.query)}"
        /><button data-action="results">VIEW RESULTS →</button
        ><button class="icon" data-action="search" aria-label="Close search">
          ×
        </button>
      </div>`
    : "";
}
function homePage() {
  return html`<main>
    <section class="hero">
      <img
        src="public/images/hero.png"
        alt="A perfume bottle in an atmospheric monochrome setting"
      />
      <div class="hero-shade"></div>
      <div class="hero-content">
        <div class="hero-kicker"><span></span> THE ART OF BEING YOU</div>
        <h1>A scent that<br /><em>speaks for you.</em></h1>
        <p>
          For the moments, the memories, and everything in between. Find the
          fragrance that feels like you.
        </p>
        <button class="button light" data-action="shop">
          EXPLORE THE COLLECTION <span>→</span>
        </button>
      </div>
      <div class="hero-bottom">
        <span>SCENT IS A PERSONAL STORY.</span><span>01 / 01</span>
      </div>
    </section>
    <div class="ticker">
      <span>SCENT IS A PERSONAL STORY</span><i>✳</i
      ><span>MADE FOR YOUR EVERY MOOD</span><i>✳</i
      ><span>THE LITTLE DETAILS MATTER</span><i>✳</i
      ><span>SCENT IS A PERSONAL STORY</span><i>✳</i>
    </div>
    <section id="shop" class="shop wrap">
      <div class="section-intro">
        <div>
          <div class="eyebrow"><span class="dot"></span> THE COLLECTION</div>
          <h2>Your next <em>signature scent.</em></h2>
          <p>Consider this your invitation to leave a lasting impression.</p>
        </div>
        <button class="text-link" data-action="all">VIEW ALL SCENTS ↗</button>
      </div>
      <div class="shop-tools">
        <div class="filters">
          ${["All scents", "Woody", "Floral", "Fresh", "Amber"].map((f) => `<button class="${state.filter === f ? "active" : ""}" data-action="filter" data-value="${f}">${f}</button>`).join("")}
        </div>
        <label class="sort"
          >SORT BY:
          <select id="sort">
            ${["Featured", "Price: low to high", "Price: high to low"].map((s) => `<option ${state.sort === s ? "selected" : ""}>${s}</option>`).join("")}</select
          >⌄</label
        >
      </div>
      <div id="product-list">${productList()}</div>
      <div class="collection-end">
        <span>THOUGHTFULLY MADE. UNIQUELY YOU.</span
        ><button data-action="top">BACK TO TOP ↑</button>
      </div>
    </section>
    <section id="story" class="story">
      <div class="story-mark">✳</div>
      <div>
        <div class="eyebrow">A NOTE FROM US</div>
        <h2>More than a fragrance.<br /><em>A feeling.</em></h2>
        <p>
          We believe the most memorable thing you can wear is confidence.
          Discover scents made to become a part of your story, one beautiful
          moment at a time.
        </p>
        <button data-action="shop" class="text-link">FIND YOUR SCENT ↗</button>
      </div>
      <div class="story-number">THE SECRET<br />IS YOU. <span>®</span></div>
    </section>
  </main>`;
}
function productList() {
  let list = state.products.filter(
    (p) =>
      (state.filter === "All scents" || p.type === state.filter) &&
      `${p.name} ${p.family} ${p.notes}`
        .toLowerCase()
        .includes(state.query.toLowerCase()),
  );
  if (state.sort === "Price: low to high")
    list.sort((a, b) => a.price - b.price);
  if (state.sort === "Price: high to low")
    list.sort((a, b) => b.price - a.price);
  return list.length
    ? html`<div class="product-grid">
        ${list
          .map(
            (p) =>
              html`<article class="product-card">
                <div
                  class="product-image ${esc(p.shade || "one")}"
                  data-action="product"
                  data-id="${esc(p.id)}"
                >
                  <img
                    src="${esc(image(p))}"
                    alt="${esc(p.name)}"
                  />${p.tag ? `<span class="product-tag">${esc(p.tag)}</span>` : ""}<button
                    class="quick-add"
                    data-action="add"
                    data-id="${esc(p.id)}"
                    aria-label="Add ${esc(p.name)} to bag"
                  >
                    ＋
                  </button>
                </div>
                <div class="product-meta">
                  <span>${esc(p.family)}</span><span>50 ML</span>
                </div>
                <button
                  class="product-title"
                  data-action="product"
                  data-id="${esc(p.id)}"
                >
                  ${esc(p.name)} <span>↗</span>
                </button>
                <div class="product-bottom">
                  <span>${esc(p.notes)}</span><strong>${money(p.price)}</strong>
                </div>
              </article>`,
          )
          .join("")}
      </div>`
    : '<div class="empty">No scents found. Try another search or filter.</div>';
}
function productPage(p) {
  return html`<main class="product-page wrap">
    <button class="back" data-action="shop">← BACK TO THE COLLECTION</button>
    <div class="product-detail">
      <div class="detail-image ${esc(p.shade || "one")}" data-action="zoom">
        <img src="${esc(image(p))}" alt="${esc(p.name)}" /><button
          class="zoom-button"
        >
          ⌕ &nbsp; ZOOM IMAGE
        </button>
      </div>
      <div class="detail-copy">
        <div class="eyebrow">SECRET SCENTS / EAU DE PARFUM</div>
        <h1>${esc(p.name)}</h1>
        <div class="stars">★★★★★ <span>AN EVERYDAY SIGNATURE</span></div>
        <p class="detail-price">${money(p.price)}</p>
        <p class="detail-description">
          A scent that stays with you, long after the moment has passed.
          Thoughtfully composed to feel like you, only a little more
          unforgettable.
        </p>
        <div class="detail-line">
          <span>SCENT FAMILY</span><b>${esc(p.family)}</b>
        </div>
        <div class="detail-line"><span>NOTES</span><b>${esc(p.notes)}</b></div>
        <div class="detail-line"><span>SIZE</span><b>50 ML / 1.7 FL OZ</b></div>
        <button
          class="button black wide"
          data-action="add"
          data-id="${esc(p.id)}"
        >
          ADD TO BAG — ${money(p.price)} <span>→</span>
        </button>
        <p class="detail-foot">
          ✳ &nbsp; Crafted for the moments worth remembering.
        </p>
      </div>
    </div>
  </main>`;
}
function orderTable(orders) {
  return orders.length
    ? html`<div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>ORDER</th>
              <th>DATE</th>
              <th>CUSTOMER</th>
              <th>ITEMS</th>
              <th>TOTAL</th>
              <th>STATUS</th>
            </tr>
          </thead>
          <tbody>
            ${orders
              .map(
                (o) =>
                  html`<tr>
                    <td>${esc(o.id)}</td>
                    <td>${esc(new Date(o.date).toLocaleDateString())}</td>
                    <td>
                      ${esc(o.customer)}<small
                        >${esc(o.email)}<br />${esc(o.address)}</small
                      >
                    </td>
                    <td>
                      ${o.items.map((i) => `${esc(i.name)} × ${esc(i.qty)}`).join(", ")}
                    </td>
                    <td>${money(o.total)}</td>
                    <td>
                      <select class="order-status" data-id="${esc(o.id)}">
                        ${["New", "Processing", "Fulfilled", "Cancelled"].map((s) => `<option ${o.status === s ? "selected" : ""}>${s}</option>`).join("")}
                      </select>
                    </td>
                  </tr>`,
              )
              .join("")}
          </tbody>
        </table>
      </div>`
    : '<div class="empty">No orders yet. Your demo orders will appear here.</div>';
}
function adminPage() {
  const revenue = state.orders.reduce((s, o) => s + Number(o.total || 0), 0);
  let content = "";
  if (state.tab === "Overview")
    content = html`<div class="stats">
        <div>
          <span>TOTAL SALES</span><strong>${money(revenue)}</strong
          ><small>From demo orders</small>
        </div>
        <div>
          <span>TOTAL ORDERS</span><strong>${state.orders.length}</strong
          ><small>All time</small>
        </div>
        <div>
          <span>PRODUCTS</span><strong>${state.products.length}</strong
          ><small>In your collection</small>
        </div>
        <div>
          <span>NEW ORDERS</span
          ><strong
            >${state.orders.filter((o) => o.status === "New").length}</strong
          ><small>Awaiting your attention</small>
        </div>
      </div>
      <div class="admin-panel">
        <div class="panel-heading">
          <div>
            <div class="eyebrow">THE LATEST</div>
            <h2>Recent <em>orders.</em></h2>
          </div>
          <button class="text-link" data-action="tab" data-value="Orders">
            VIEW ALL ↗
          </button>
        </div>
        ${orderTable(state.orders.slice(0, 5))}
      </div>`;
  if (state.tab === "Products")
    content = html`<div class="admin-panel">
      <div class="panel-heading">
        <div>
          <div class="eyebrow">YOUR COLLECTION</div>
          <h2>Manage <em>products.</em></h2>
        </div>
        <button class="button black" data-action="new-product">
          ADD PRODUCT ＋
        </button>
      </div>
      <div class="admin-products">
        ${state.products
          .map(
            (p) =>
              html`<div class="admin-product">
                <img src="${esc(image(p))}" alt="" />
                <div>
                  <strong>${esc(p.name)}</strong
                  ><small>${esc(p.family)} · ${money(p.price)}</small>
                </div>
                <button
                  class="outline-btn"
                  data-action="edit"
                  data-id="${esc(p.id)}"
                >
                  EDIT</button
                ><button
                  class="icon"
                  data-action="delete"
                  data-id="${esc(p.id)}"
                  aria-label="Delete ${esc(p.name)}"
                >
                  ×
                </button>
              </div>`,
          )
          .join("")}
      </div>
    </div>`;
  if (state.tab === "Orders")
    content = html`<div class="admin-panel">
      <div class="panel-heading">
        <div>
          <div class="eyebrow">YOUR CUSTOMERS</div>
          <h2>All <em>orders.</em></h2>
        </div>
      </div>
      ${orderTable(state.orders)}
    </div>`;
  if (state.tab === "Data & backup")
    content = html`<div class="admin-panel data-panel">
      <div class="eyebrow">KEEP IT SAFE</div>
      <h2>Your store <em>data.</em></h2>
      <p>
        Download a JSON backup of your products and orders, including uploaded
        images. Restore it in this browser when you need it. Export an Excel
        workbook for a spreadsheet-friendly view.
      </p>
      <div class="data-actions">
        <button class="button black" data-action="backup">
          DOWNLOAD JSON BACKUP ↓</button
        ><label class="outline-btn upload-label"
          >RESTORE BACKUP<input
            id="restore"
            type="file"
            accept="application/json,.json" /></label
        ><button class="outline-btn" data-action="xlsx">DOWNLOAD XLSX</button>
      </div>
    </div>`;
  return html`<main class="admin wrap">
    <div class="admin-heading">
      <div>
        <div class="eyebrow">
          <span class="dot"></span> YOUR STORE, AT A GLANCE
        </div>
        <h1>Welcome <em>back.</em></h1>
        <p>Everything you need to manage your little corner of the world.</p>
      </div>
      <div class="admin-actions">
        <button class="outline-btn" data-action="backup">DOWNLOAD BACKUP</button
        ><button class="button black" data-action="xlsx">EXPORT XLSX ↓</button>
      </div>
    </div>
    <div class="admin-warning">
      DEMO MODE &nbsp;·&nbsp; Data and orders are stored only in this browser.
      This dashboard is not password-protected and is not ready for real
      payments or production use.
    </div>
    <div class="admin-tabs">
      ${["Overview", "Products", "Orders", "Data & backup"].map((t) => `<button class="${state.tab === t ? "active" : ""}" data-action="tab" data-value="${t}">${t}</button>`).join("")}
    </div>
    ${content}
  </main>`;
}
function renderModal() {
  let modalMarkup = "";
  const product = state.products.find((p) => "product/" + p.id === route());
  if (state.zoom && product)
    modalMarkup = html`<div class="zoom-overlay" data-action="close-zoom">
      <button class="zoom-close" aria-label="Close zoom">×</button
      ><img src="${esc(image(product))}" alt="${esc(product.name)}" /><span
        >CLICK ANYWHERE TO CLOSE</span
      >
    </div>`;
  else if (state.editing) {
    const p = state.editing;
    modalMarkup = html`<div class="overlay" data-action="close-edit">
      <div class="edit-modal">
        <div class="panel-heading">
          <h2>Edit <em>product.</em></h2>
          <button class="icon" data-action="close-edit" aria-label="Close">
            ×
          </button>
        </div>
        <form id="product-form">
          <div class="form-grid">
            <label
              >PRODUCT NAME<input
                name="name"
                value="${esc(p.name)}"
                required /></label
            ><label
              >PRICE (RS.)<input
                name="price"
                type="number"
                min="0"
                value="${esc(p.price)}"
                required /></label
            ><label
              >SCENT FAMILY LABEL<input
                name="family"
                value="${esc(p.family)}"
                placeholder="WOODY · WARM"
                required /></label
            ><label
              >CATEGORY<select name="type">
                ${["Woody", "Floral", "Fresh", "Amber"].map((t) => `<option ${p.type === t ? "selected" : ""}>${t}</option>`).join("")}
              </select></label
            ><label
              >NOTES<input
                name="notes"
                value="${esc(p.notes)}"
                required /></label
            ><label
              >BADGE<input
                name="tag"
                value="${esc(p.tag)}"
                placeholder="e.g. NEW"
            /></label>
          </div>
          <label
            >PRODUCT IMAGE OR GIF
            <small>(stored in this browser; keep files small)</small
            ><input
              type="file"
              id="product-image"
              accept="image/png,image/jpeg,image/gif,image/webp" /></label
          ><button type="button" class="back" data-action="remove-image">
            REMOVE CUSTOM IMAGE</button
          ><button class="button black wide">SAVE PRODUCT ✓</button>
        </form>
      </div>
    </div>`;
  } else if (state.drawer) {
    let body;
    if (state.checkout)
      body = html`<form class="checkout" id="checkout">
        <p>
          This is a demo checkout. No payment will be collected and orders are
          saved only in this browser.
        </p>
        <label>Full name<input name="name" required /></label
        ><label>Email<input type="email" name="email" required /></label
        ><label
          >Delivery address<textarea name="address" required></textarea>
        </label>
        <div class="cart-total"><span>Total</span><b>${money(total())}</b></div>
        <button class="button black wide">PLACE DEMO ORDER →</button
        ><button type="button" class="back" data-action="back-bag">
          ← BACK TO BAG
        </button>
      </form>`;
    else if (!items().length)
      body = html`<div class="empty-bag">
        <span style="font-size:32px">♧</span>
        <h3>Your bag is waiting.</h3>
        <p>Let’s find your signature scent.</p>
        <button class="button black" data-action="shop-close">
          EXPLORE SCENTS →
        </button>
      </div>`;
    else
      body = html`<div class="cart-list">
          ${items()
            .map(
              (x) =>
                html`<div class="cart-item">
                  <img src="${esc(image(x.product))}" alt="" />
                  <div>
                    <div class="eyebrow">${esc(x.product.family)}</div>
                    <h3>${esc(x.product.name)}</h3>
                    <p>50 ML</p>
                    <div class="qty">
                      <button data-action="minus" data-id="${esc(x.id)}">
                        −</button
                      >${x.qty}<button
                        data-action="plus"
                        data-id="${esc(x.id)}"
                      >
                        ＋
                      </button>
                    </div>
                  </div>
                  <strong>${money(x.product.price * x.qty)}</strong>
                </div>`,
            )
            .join("")}
        </div>
        <div class="cart-footer">
          <div class="cart-total">
            <span>Subtotal</span><b>${money(total())}</b>
          </div>
          <p>Shipping is calculated at checkout.</p>
          <button class="button black wide" data-action="checkout">
            CHECKOUT →</button
          ><button class="continue" data-action="close-bag">
            CONTINUE SHOPPING
          </button>
        </div>`;
    modalMarkup = html`<div class="overlay" data-action="close-bag">
      <aside class="drawer">
        <div class="drawer-head">
          <div>
            <div class="eyebrow">A LITTLE SOMETHING FOR YOU</div>
            <h2>
              ${state.checkout ? "Your details" : "Your bag"}
              <em>(${items().reduce((s, x) => s + x.qty, 0)})</em>
            </h2>
          </div>
          <button class="icon" data-action="close-bag" aria-label="Close bag">
            ×
          </button>
        </div>
        ${body}
      </aside>
    </div>`;
  }
  $("#modal-area").innerHTML = modalMarkup;
}
function changeQty(id, delta) {
  const entry = state.cart.find((x) => x.id === id);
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
function backup() {
  download(
    "secret-scents-backup.json",
    new Blob(
      [
        JSON.stringify(
          { version: 1, products: state.products, orders: state.orders },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    ),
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
          "Address",
          "Items",
          "Total",
          "Status",
        ],
        ...state.orders.map((o) => [
          o.id,
          o.date,
          o.customer,
          o.email,
          o.address,
          o.items.map((i) => `${i.name} x${i.qty}`).join(", "),
          Number(o.total),
          o.status,
        ]),
      ],
    ],
    [
      "Products",
      [
        ["ID", "Name", "Family", "Notes", "Price", "Category", "Badge"],
        ...state.products.map((p) => [
          p.id,
          p.name,
          p.family,
          p.notes,
          Number(p.price),
          p.type,
          p.tag,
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
  download("secret-scents-data.xlsx", zip(files));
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

document.addEventListener("click", (e) => {
  const button = e.target.closest("[data-action]");
  if (!button) return;
  if (button.classList.contains("overlay") && e.target !== button) return;
  const action = button.dataset.action,
    id = button.dataset.id,
    value = button.dataset.value;
  if (action === "home") go("home");
  else if (action === "admin") go("admin");
  else if (action === "menu") $("#nav").classList.toggle("open");
  else if (action === "shop") scrollToSection("shop");
  else if (action === "story") scrollToSection("story");
  else if (action === "woody") {
    state.filter = "Woody";
    if (route() === "home") render();
    scrollToSection("shop");
  } else if (action === "theme") {
    state.theme =
      state.theme === "system"
        ? "dark"
        : state.theme === "dark"
          ? "light"
          : "system";
    persist("theme", state.theme);
    render();
  } else if (action === "search") {
    state.search = !state.search;
    renderSearch();
    if (state.search) $("#search-input").focus();
  } else if (action === "results") scrollToSection("shop");
  else if (action === "all") {
    state.filter = "All scents";
    state.query = "";
    render();
  } else if (action === "filter") {
    state.filter = value;
    render();
  } else if (action === "top") window.scrollTo({ top: 0, behavior: "smooth" });
  else if (action === "product") go("product/" + encodeURIComponent(id));
  else if (action === "zoom") {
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
    state.checkout = false;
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
  else if (action === "checkout") {
    state.checkout = true;
    renderModal();
  } else if (action === "back-bag") {
    state.checkout = false;
    renderModal();
  } else if (action === "tab") {
    state.tab = value;
    render();
  } else if (action === "new-product") {
    state.editing = {
      id: globalThis.crypto?.randomUUID?.() || String(Date.now()),
      name: "",
      family: "",
      notes: "",
      price: 0,
      type: "Woody",
      tag: "",
      shade: "one",
    };
    renderModal();
  } else if (action === "edit") {
    state.editing = { ...state.products.find((p) => p.id === id) };
    renderModal();
  } else if (action === "close-edit") {
    state.editing = null;
    renderModal();
  } else if (action === "remove-image") {
    state.editing.image = "";
    notify("Custom image removed when you save.");
  } else if (action === "delete") {
    if (confirm("Delete this product?")) {
      const next = state.products.filter((p) => p.id !== id);
      if (persist("products", next)) {
        state.products = next;
        render();
      }
    }
  } else if (action === "backup") backup();
  else if (action === "xlsx") xlsx();
});
document.addEventListener("input", (e) => {
  if (e.target.id === "search-input") {
    state.query = e.target.value;
    if (route() !== "home") {
      location.hash = "home";
    } else if ($("#product-list")) $("#product-list").innerHTML = productList();
  }
});
document.addEventListener("change", async (e) => {
  const el = e.target;
  if (el.id === "sort") {
    state.sort = el.value;
    render();
  } else if (el.classList.contains("order-status")) {
    const next = state.orders.map((o) =>
      o.id === el.dataset.id ? { ...o, status: el.value } : o,
    );
    if (persist("orders", next)) state.orders = next;
    render();
  } else if (el.id === "product-image") {
    const file = el.files[0];
    if (!file) return;
    if (file.size > 1500000) {
      notify("Please choose an image under 1.5 MB.");
      el.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (state.editing) state.editing.image = reader.result;
    };
    reader.readAsDataURL(file);
  } else if (el.id === "restore") {
    try {
      const data = JSON.parse(await el.files[0].text());
      if (
        !Array.isArray(data.products) ||
        !Array.isArray(data.orders) ||
        !data.products.every(
          (p) => p.id && p.name && Number.isFinite(Number(p.price)),
        ) ||
        !data.orders.every((o) => o.id && Array.isArray(o.items))
      )
        throw Error("Invalid");
      if (confirm("Replace current products and orders with this backup?")) {
        const oldProducts = state.products;
        if (!persist("products", data.products)) return;
        if (!persist("orders", data.orders)) {
          persist("products", oldProducts);
          return;
        }
        state.products = data.products;
        state.orders = data.orders;
        render();
        notify("Backup restored.");
      }
    } catch {
      notify("Invalid backup file. Please choose a Secret Scents backup.");
    }
    el.value = "";
  }
});
document.addEventListener("submit", (e) => {
  e.preventDefault();
  const form = e.target;
  if (form.id === "newsletter") {
    form.reset();
    notify("Thanks for your interest! Newsletter signup is coming soon.");
  } else if (form.id === "product-form") {
    const f = new FormData(form),
      p = {
        ...state.editing,
        name: f.get("name"),
        family: f.get("family"),
        notes: f.get("notes"),
        price: Number(f.get("price")),
        type: f.get("type"),
        tag: f.get("tag"),
      };
    const next = state.products.some((x) => x.id === p.id)
      ? state.products.map((x) => (x.id === p.id ? p : x))
      : [...state.products, p];
    if (persist("products", next)) {
      state.products = next;
      state.editing = null;
      render();
      notify("Product saved.");
    }
  } else if (form.id === "checkout") {
    const f = new FormData(form),
      order = {
        id: "SS-" + Date.now().toString().slice(-6),
        date: new Date().toISOString(),
        customer: f.get("name"),
        email: f.get("email"),
        address: f.get("address"),
        items: items().map((x) => ({
          name: x.product.name,
          qty: x.qty,
          price: x.product.price,
        })),
        total: total(),
        status: "New",
      };
    const next = [order, ...state.orders];
    if (persist("orders", next)) {
      state.orders = next;
      state.cart = [];
      persist("cart", state.cart);
      state.checkout = false;
      state.drawer = false;
      render();
      notify("Demo order placed! View it in the admin dashboard.");
    }
  }
});
window.addEventListener("hashchange", () => {
  state.zoom = false;
  state.editing = null;
  render();
  window.scrollTo(0, 0);
});
render();


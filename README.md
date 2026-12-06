# Secret Scents

A monochrome storefront prototype built with plain HTML, CSS, and JavaScript. No framework, build step, or package installation is required.

## Run locally

From this directory, start a static server:

```sh
python3 -m http.server 5173 --bind 0.0.0.0
```

Open `http://localhost:5173`. Visit **Admin dashboard** in the footer (or `/#admin`) to manage products and demo orders, export an XLSX spreadsheet, or back up and restore data as JSON. Product images and GIFs are stored in browser localStorage, so keep them small and back up regularly. The bundled imagery and product details are placeholders.

**This is a prototype, not a production commerce system.** Data is only stored in the current browser. There is no authentication, server-side database, payment processing, real fulfillment, inventory control, or shared order storage. Anyone with access to the browser can change its data. Connect a secure backend, authenticated admin, real checkout/payment provider, and appropriate privacy and shipping policies before accepting real orders. Newsletter signup is a placeholder.

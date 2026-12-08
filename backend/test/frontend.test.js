import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
const read = file => readFileSync(new URL('../../frontend/' + file, import.meta.url), 'utf8');
const tick = () => new Promise(resolve => setTimeout(resolve, 15));
const product = { id: 'p', name: 'Test scent', family: 'Fresh', notes: 'Citrus', description: 'Bright & <fresh>\nLong lasting', price: 1000, type: 'Fresh', images: [], tags: [], review_count: 0 };
const reply = data => ({ ok: true, json: async () => data });
function store(savedCart = null, failProducts = false, hash = '') {
  const dom = new JSDOM(read('index.html'), { url: 'https://store.example/' + hash, runScripts: 'outside-only' });
  const w = dom.window; w.scrollTo = () => {};
  if (savedCart !== null) w.localStorage.setItem('ss-cart', savedCart);
  w.fetch = async url => {
    if (url === '/api/products') { if (failProducts) throw Error('offline'); return reply([product]); }
    if (url === '/api/store-profile') return reply({});
    if (url === '/api/admin/checkout-settings') return reply({checkout_message:'',success_message:'',transfer_enabled:false,transfer_instructions:''});
    if (url === '/api/admin/session') return reply({ email: 'admin@example.com' });
    if (url === '/api/admin/orders' || url === '/api/admin/promotions' || url === '/api/admin/reviews' || url === '/api/admin/delivery-cities' || url.endsWith('/reviews')) return reply([]);
    throw Error(url);
  };
  w.eval(read('app.js')); return dom;
}
test('bag survives reload and fetch failure, updates across tabs, and descriptions render safely', async () => {
  let dom = store(); let w = dom.window; await tick();
  assert.equal(w.document.querySelector('.card-description').textContent, product.description);
  assert.equal(w.document.querySelector('.card-description').querySelector('fresh'), null);
  w.document.querySelector('[data-action="add"]').click();
  const saved = w.localStorage.getItem('ss-cart'); assert.deepEqual(JSON.parse(saved), [{id:'p',qty:1}]);
  dom.window.close(); dom = store(saved); w = dom.window; await tick();
  assert.equal(w.document.querySelector('#bag-count').textContent, '(1)');
  w.document.querySelector('[data-action="bag"]').click();
  w.document.querySelector('[data-action="plus"]').click();
  assert.deepEqual(JSON.parse(w.localStorage.getItem('ss-cart')), [{id:'p',qty:2}]);
  w.localStorage.setItem('ss-cart', JSON.stringify([{id:'p',qty:3}]));
  w.dispatchEvent(new w.StorageEvent('storage',{key:'ss-cart',newValue:w.localStorage.getItem('ss-cart')}));
  assert.equal(w.document.querySelector('#bag-count').textContent,'(3)');
  assert.match(w.document.querySelector('.qty').textContent,/3/);
  w.localStorage.removeItem('ss-cart');w.dispatchEvent(new w.StorageEvent('storage',{key:'ss-cart',newValue:null}));
  assert.equal(w.document.querySelector('#bag-count').textContent,'(0)');
  dom.window.close(); dom=store(saved,true);w=dom.window;await tick();
  assert.equal(w.localStorage.getItem('ss-cart'),saved);assert.equal(w.document.querySelector('#bag-count').textContent,'(1)');w.document.querySelector('[data-action="bag"]').click();assert.match(w.document.querySelector('.drawer').textContent,/Your bag is saved/); dom.window.close();
  dom=store(saved,false,'#product/p');w=dom.window;await tick();assert.equal(w.document.querySelector('.detail-description').textContent,product.description);dom.window.close();
  dom=store('{broken');w=dom.window;await tick();assert.equal(w.document.querySelector('#bag-count').textContent,'(0)');dom.window.close();
});
test('product editor saves and previews descriptions without overwriting admin form on cart changes', async () => {
  const dom=store(null,false,'#admin'),w=dom.window;let payload;
  const oldFetch=w.fetch;w.fetch=async (url,options={})=>{if(url==='/api/admin/products/p' && options.method==='PUT'){payload=JSON.parse(options.body);return reply({ok:true})}return oldFetch(url,options)};
  await tick();w.document.querySelector('[data-action="tab"][data-value="Products"]').click();w.document.querySelector('[data-action="edit"]').click();
  const form=w.document.querySelector('#product-form'),desc=form.querySelector('[name="description"]');assert.equal(desc.value,product.description);
  desc.value='New description';desc.dispatchEvent(new w.Event('input',{bubbles:true}));assert.equal(w.document.querySelector('#live-preview .card-description').textContent,'New description');
  w.localStorage.setItem('ss-cart',JSON.stringify([{id:'p',qty:1}]));w.dispatchEvent(new w.StorageEvent('storage',{key:'ss-cart',newValue:w.localStorage.getItem('ss-cart')}));assert.equal(w.document.querySelector('[name="description"]').value,'New description');
  form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await tick();assert.equal(payload.description,'New description');dom.window.close();
});
function checkout(settings = {checkout_message:'',transfer_enabled:false,transfer_instructions:'',transfer_version:''}) {
  const dom=new JSDOM(read('checkout.html'),{url:'https://store.example/checkout.html',runScripts:'outside-only'}),w=dom.window;
  w.localStorage.setItem('ss-cart',JSON.stringify([{id:'p',qty:2}]));let orderData,completeOrder;
  w.fetch=async(url,opts={})=>{
    if(url==='/api/products') return reply([product]);if(url==='/api/delivery-cities')return reply([{id:'c',name:'Karachi',fee:250}]);if(url==='/api/store-profile')return reply({});if(url==='/api/checkout-settings')return reply(settings);
    if(url==='/api/checkout/quote')return reply({subtotal:2000,discount:0,deliveryFee:250,total:2250,promoCode:'',city:'Karachi'});
    if(url==='/api/orders'){orderData=JSON.parse(opts.body);return new Promise(resolve=>{completeOrder=()=>resolve(reply({id:'order-1',subtotal:2000,discount:0,deliveryFee:250,total:2250,city:'Karachi',paymentMethod:orderData.paymentMethod==='transfer'?'Online transfer':'Cash on delivery',transferInstructions:orderData.paymentMethod==='transfer'?settings.transfer_instructions:'',successMessage:'Thank you <friend>'}))})}throw Error(url);
  };
  w.eval(read('checkout.js'));return {dom,w,orderData:()=>orderData,complete:()=>completeOrder()};
}
test('checkout refresh uses saved bag, invalidates stale quotes across tabs and preserves newer cart during order',async()=>{
  let c=checkout(),w=c.w;await tick();let city=w.document.querySelector('#city');city.value='c';city.dispatchEvent(new w.Event('change'));await tick();assert.equal(w.document.querySelector('#total').textContent,'Rs. 2,250');assert.equal(w.document.querySelector('#place-order').disabled,false);
  let updated=JSON.stringify([{id:'p',qty:3}]);w.localStorage.setItem('ss-cart',updated);w.dispatchEvent(new w.StorageEvent('storage',{key:'ss-cart',newValue:updated}));assert.equal(w.document.querySelector('#place-order').disabled,true);assert.match(w.document.querySelector('#order-error').textContent,/changed in another tab/);w.document.querySelector('#order-form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));assert.equal(c.orderData(),undefined);c.dom.window.close();
  c=checkout();w=c.w;await tick();city=w.document.querySelector('#city');city.value='c';city.dispatchEvent(new w.Event('change'));await tick();w.document.querySelector('#order-form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));assert.equal(c.orderData().items[0].qty,2);updated=JSON.stringify([{id:'p',qty:4}]);w.localStorage.setItem('ss-cart',updated);w.dispatchEvent(new w.StorageEvent('storage',{key:'ss-cart',newValue:updated}));c.complete();await tick();assert.equal(w.localStorage.getItem('ss-cart'),updated);assert.match(w.document.querySelector('#checkout-content').textContent,/ORDER RECEIVED/);c.dom.window.close();
  c=checkout();w=c.w;await tick();city=w.document.querySelector('#city');city.value='c';city.dispatchEvent(new w.Event('change'));await tick();w.document.querySelector('#order-form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));c.complete();await tick();assert.equal(w.localStorage.getItem('ss-cart'),null);c.dom.window.close();
});

test('checkout displays editable text and external transfer instructions safely',async()=>{
  const settings={checkout_message:'Welcome <script>\nPlease review',transfer_enabled:true,transfer_instructions:'Bank <b>\nAccount 123',transfer_version:'current-hash'};
  let c=checkout(settings),w=c.w;await tick();
  assert.equal(w.document.querySelector('.checkout-copy:not(#transfer-details)').textContent,settings.checkout_message);
  const payment=w.document.querySelector('[name="paymentMethod"]');assert.equal(payment.value,'cod');assert.equal(w.document.querySelector('#transfer-details').hidden,true);
  payment.value='transfer';payment.dispatchEvent(new w.Event('change'));assert.equal(w.document.querySelector('#transfer-details').hidden,false);assert.match(w.document.querySelector('#transfer-details').textContent,/Bank <b>/);assert.equal(w.document.querySelector('#transfer-details b'),null);
  const city=w.document.querySelector('#city');city.value='c';city.dispatchEvent(new w.Event('change'));await tick();
  w.document.querySelector('#order-form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));assert.equal(c.orderData().paymentMethod,'transfer');assert.equal(c.orderData().transferVersion,'current-hash');c.complete();await tick();
  assert.match(w.document.querySelector('#checkout-content').textContent,/Online transfer/);assert.match(w.document.querySelector('#checkout-content').textContent,/not collected or verified/);assert.match(w.document.querySelector('#checkout-content').textContent,/Bank <b>/);assert.equal(w.document.querySelector('#checkout-content b'),null);assert.match(w.document.querySelector('#checkout-content').textContent,/Thank you <friend>/);c.dom.window.close();
  c=checkout();w=c.w;await tick();assert.equal(w.document.querySelector('option[value="transfer"]'),null);c.dom.window.close();
});
test('admin checkout settings can be edited and saved',async()=>{
  const dom=store(null,false,'#admin'),w=dom.window;let saved;
  const original=w.fetch;w.fetch=async(url,options={})=>{if(url==='/api/admin/checkout-settings'&&options.method==='PUT'){saved=JSON.parse(options.body);return reply({ok:true})}if(url==='/api/admin/checkout-settings'&&saved)return reply(saved);return original(url,options)};
  await tick();w.document.querySelector('[data-action="tab"][data-value="Checkout"]').click();const form=w.document.querySelector('#checkout-settings-form');
  form.elements.checkout_message.value='Welcome';form.elements.success_message.value='Thanks';form.elements.transfer_enabled.checked=true;form.elements.transfer_instructions.value='Bank details\nAccount 123';form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await tick();assert.equal(saved.transfer_enabled,true);assert.equal(saved.transfer_instructions,'Bank details\nAccount 123');assert.equal(w.document.querySelector('[name="success_message"]').value,'Thanks');dom.window.close();
});

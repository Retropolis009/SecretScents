import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import net from 'node:net';
import mysql from 'mysql2/promise';

async function freePort() { const s=net.createServer(); s.listen(0,'127.0.0.1'); await once(s,'listening'); const p=s.address().port; s.close(); await once(s,'close'); return p; }
const php = process.env.PHP_BIN || 'php';
const check = spawnSync(php, ['-r', 'exit(in_array("mysql", PDO::getAvailableDrivers(), true) ? 0 : 1);']);
const testUrl=process.env.MYSQL_TEST_URL;
if (process.env.REQUIRE_MYSQL_TESTS === '1' && (check.status !== 0 || !testUrl)) throw new Error('PHP CLI with pdo_mysql and MYSQL_TEST_URL are required for API integration tests.');
test('MySQL checkout, administration and persistence', { skip: check.status !== 0 || !testUrl ? 'PHP CLI with pdo_mysql and MYSQL_TEST_URL are required' : false }, async () => {
  const url=new URL(testUrl);
  if (url.protocol !== 'mysql:' || !/^\/scentcode_test_[a-z0-9_]+$/.test(url.pathname)) throw new Error('MYSQL_TEST_URL must name a dedicated database starting with scentcode_test_.');
  const port=await freePort();
  const db=await mysql.createConnection({host:url.hostname,port:Number(url.port||3306),user:decodeURIComponent(url.username),password:decodeURIComponent(url.password),database:url.pathname.slice(1),dateStrings:true});
  let child, peer;
  const env={...process.env,DATABASE_URL:testUrl,ADMIN_EMAIL:'test@example.com',ADMIN_PASSWORD:'test-password-12345',PORT:String(port)};
  async function start() {
    const migration=spawnSync(php,['migrate.php'],{env,encoding:'utf8'}); if(migration.status!==0) throw Error('Migration failed: '+migration.stderr);
    child=spawn(php,['-S',`127.0.0.1:${port}`,'router.php'],{env,stdio:['ignore','pipe','pipe']});
    await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Server startup timeout')),30000);child.stderr.on('data',d=>{if(String(d).includes('Development Server')){clearTimeout(timer);resolve()}});child.once('exit',code=>{clearTimeout(timer);reject(Error('Server exited '+code))})});
  }
  async function stopProcess(p){if(p&&p.exitCode===null){p.kill();await once(p,'exit')}}
  async function stop(){await stopProcess(child)}
  async function request(url,opts={},targetPort=port){const res=await fetch(`http://127.0.0.1:${targetPort}${url}`,opts);return {res,data:await res.json()}}
  const json=(method,body,cookie)=>({method,headers:{'content-type':'application/json',...(cookie?{cookie}:{})},body:JSON.stringify(body)});
  try {
    const [tables]=await db.query('SHOW TABLES'); if(tables.length) throw new Error('MYSQL_TEST_URL must point to an empty, disposable database.');
    await start();let r=await request('/api/products');assert.equal(r.data.length,0);r=await request('/api/delivery-cities');assert.equal(r.data.length,0);
    r=await request('/api/admin/orders');assert.equal(r.res.status,401);
    r=await request('/api/admin/login',json('POST',{email:'test@example.com',password:'test-password-12345'}));assert.equal(r.res.status,200);const cookie=r.res.headers.get('set-cookie').split(';')[0];
    r=await request('/api/admin/products/old',{...json('DELETE',{},cookie),headers:{'content-type':'application/json',cookie,origin:'https://evil.example'}});assert.equal(r.res.status,403);
    r=await request('/api/admin/promotions',json('POST',{code:'LEGACY',percent:10},cookie));assert.equal(r.res.status,201);
    const product={id:'test-product',name:'Test scent',family:'FRESH',notes:'Citrus',description:'A fresh scent.\nLong lasting.',price:1234,type:'Fresh',tag:'NEW',tags:['gift'],shade:'one',images:['data:image/gif;base64,R0lGODlhAQABAAAAACw=','data:image/png;base64,aGVsbG8=']};
    r=await request('/api/admin/products',json('POST',product,cookie));assert.equal(r.res.status,201);
    r=await request('/api/products');assert.equal(r.data[0].description,product.description);
    r=await request('/api/admin/products/'+product.id,json('PUT',product,cookie));assert.equal(r.res.status,200);
    r=await request('/api/admin/products/'+product.id,json('PUT',{...product,description:'x'.repeat(2001)},cookie));assert.equal(r.res.status,400);
    r=await request('/api/admin/products/'+product.id,json('PUT',{...product,description:'Updated description'},cookie));assert.equal(r.res.status,200);product.description='Updated description';
    r=await request('/api/admin/delivery-cities',json('POST',{name:'Karachi',fee:425}));assert.equal(r.res.status,401);
    r=await request('/api/admin/delivery-cities',json('POST',{name:'Karachi',fee:425},cookie));assert.equal(r.res.status,201);const cityId=r.data.id;
    r=await request('/api/admin/delivery-cities',json('POST',{name:'karachi',fee:300},cookie));assert.equal(r.res.status,400);
    r=await request('/api/admin/delivery-cities/'+cityId,json('PATCH',{fee:425,active:false},cookie));assert.equal(r.res.status,200);
    r=await request('/api/checkout/quote',json('POST',{items:[{id:product.id,qty:1}],cityId}));assert.equal(r.res.status,400);
    r=await request('/api/admin/delivery-cities/'+cityId,json('PATCH',{fee:425,active:true},cookie));assert.equal(r.res.status,200);
    r=await request('/api/admin/delivery-cities/'+cityId,json('PATCH',{fee:425,active:true},cookie));assert.equal(r.res.status,200);
    const profile={tiktok:'https://tiktok.com/@scentcode',instagram:'https://instagram.com/scentcode',facebook:'https://facebook.com/scentcode',whatsapp:'https://chat.whatsapp.com/group'};
    r=await request('/api/admin/store-profile',json('PUT',profile,cookie));assert.equal(r.res.status,200);r=await request('/api/store-profile');assert.deepEqual(r.data,profile);
    r=await request('/api/admin/store-profile',json('PUT',{...profile,instagram:'https://evil.example'},cookie));assert.equal(r.res.status,400);
    r=await request('/api/admin/promotions',{headers:{cookie}});assert.equal(r.data.find(p=>p.code==='LEGACY').discount_value,10);
    r=await request('/api/admin/promotions',json('POST',{code:'SAVE20',discount_type:'percent',discount_value:20,min_subtotal:1000,max_discount:300},cookie));assert.equal(r.res.status,201);
    r=await request('/api/admin/promotions',json('POST',{code:'save20',discount_type:'percent',discount_value:20},cookie));assert.equal(r.res.status,400);
    r=await request('/api/admin/promotions/MISSING',json('PATCH',{active:true},cookie));assert.equal(r.res.status,404);
    const items=[{id:product.id,qty:2,price:1}];
    r=await request('/api/checkout/quote',json('POST',{items:[{id:product.id,qty:1}],cityId,promoCode:'LEGACY'}));assert.equal(r.data.discount,123);
    r=await request('/api/checkout/quote',json('POST',{items:[{id:product.id,qty:1}],cityId,promoCode:'SAVE20'}));assert.equal(r.data.discount,247);
    r=await request('/api/checkout/quote',json('POST',{items,cityId,promoCode:'save20'}));assert.equal(r.data.subtotal,2468);assert.equal(r.data.discount,300);assert.equal(r.data.total,2593);
    r=await request('/api/admin/promotions',json('POST',{code:'FUTURE',discount_type:'flat',discount_value:500,starts_at:new Date(Date.now()+3600000).toISOString()},cookie));assert.equal(r.res.status,201);
    r=await request('/api/checkout/quote',json('POST',{items,cityId,promoCode:'FUTURE'}));assert.equal(r.res.status,400);
    r=await request('/api/admin/promotions',json('POST',{code:'EXPIRED',discount_type:'flat',discount_value:500,ends_at:new Date(Date.now()-3600000).toISOString()},cookie));assert.equal(r.res.status,201);
    r=await request('/api/checkout/quote',json('POST',{items,cityId,promoCode:'EXPIRED'}));assert.equal(r.res.status,400);
    r=await request('/api/admin/promotions',json('POST',{code:'FLAT',discount_type:'flat',discount_value:500,usage_limit:1},cookie));assert.equal(r.res.status,201);
    r=await request('/api/checkout/quote',json('POST',{items,cityId,promoCode:'FLAT'}));assert.equal(r.data.total,2393);
    r=await request('/api/admin/promotions',json('POST',{code:'BIG',discount_type:'flat',discount_value:99999,min_subtotal:3000},cookie));assert.equal(r.res.status,201);
    r=await request('/api/checkout/quote',json('POST',{items,cityId,promoCode:'BIG'}));assert.equal(r.res.status,400);
    r=await request('/api/admin/promotions/BIG',json('PUT',{discount_type:'flat',discount_value:99999},cookie));assert.equal(r.res.status,200);
    r=await request('/api/checkout/quote',json('POST',{items,cityId,promoCode:'BIG'}));assert.equal(r.data.discount,2468);assert.equal(r.data.total,425);
    const order={customer:'Customer',email:'customer@example.com',address:'Street',phone:'03001234567',paymentMethod:'cod',expectedTotal:2393,items,cityId,promoCode:'FLAT'};
    r=await request('/api/orders',json('POST',{...order,expectedTotal:1}));assert.equal(r.res.status,400);
    const peerPort=await freePort();
    peer=spawn(php,['-S',`127.0.0.1:${peerPort}`,'router.php'],{env,stdio:['ignore','pipe','pipe']});
    await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Peer startup timeout')),30000);peer.stderr.on('data',d=>{if(String(d).includes('Development Server')){clearTimeout(timer);resolve()}});peer.once('exit',code=>{clearTimeout(timer);reject(Error('Peer exited '+code))})});
    const concurrent=await Promise.all([request('/api/orders',json('POST',order)),request('/api/orders',json('POST',order),peerPort)]);assert.deepEqual(concurrent.map(x=>x.res.status).sort(),[201,400]);const orderId=concurrent.find(x=>x.res.status===201).data.id;
    r=await request('/api/admin/promotions',{headers:{cookie}});assert.equal(r.data.find(p=>p.code==='FLAT').used_count,1);
    r=await request('/api/admin/promotions/FLAT',json('PUT',{discount_type:'flat',discount_value:800,usage_limit:2},cookie));assert.equal(r.res.status,200);
    r=await request('/api/checkout/quote',json('POST',{items,cityId,promoCode:'FLAT'}));assert.equal(r.data.discount,800);
    r=await request('/api/products/'+product.id+'/reviews',json('POST',{name:'Reader',rating:5,body:'Wonderful scent'}));assert.equal(r.res.status,201);
    r=await request('/api/products');assert.equal(r.data[0].review_count,1);assert.deepEqual(r.data[0].images,product.images);
    r=await request('/api/admin/backup',{headers:{cookie}});const backup=r.data;assert.equal(backup.products[0].description,product.description);assert.match(backup.orders[0].date,/Z$/);assert(!Number.isNaN(Date.parse(backup.orders[0].date)));assert.deepEqual(backup.profile,profile);assert.equal(backup.promotions.find(p=>p.code==='FLAT').used_count,1);
    const duplicateCity={...backup.cities[0],id:'another-city',name:'karachi'};
    r=await request('/api/admin/restore',json('POST',{...backup,cities:[...backup.cities,duplicateCity]},cookie));assert.equal(r.res.status,400);
    r=await request('/api/products');assert.equal(r.data[0].description,product.description);
    r=await request('/api/admin/orders',{headers:{cookie}});assert.equal(r.data[0].id,orderId);
    const legacyProduct={...backup.products[0]};delete legacyProduct.description;
    const oldOrder={...backup.orders[0],date:'2024-01-01T12:45:00+05:00'};
    r=await request('/api/admin/restore',json('POST',{...backup,orders:[oldOrder],products:[legacyProduct],promotions:[{code:'OLD',percent:15,active:true}]},cookie));assert.equal(r.res.status,200);
    r=await request('/api/admin/orders',{headers:{cookie}});assert.equal(r.data[0].date,'2024-01-01T07:45:00.000000Z');
    r=await request('/api/products');assert.equal(r.data[0].description,'');
    r=await request('/api/checkout/quote',json('POST',{items,cityId,promoCode:'OLD'}));assert.equal(r.data.discount,370);
    r=await request('/api/admin/restore',json('POST',{products:[{}],orders:[]},cookie));assert.equal(r.res.status,400);
    r=await request('/api/products');assert.equal(r.data.length,1);
    r=await request('/api/admin/store-profile',json('PUT',{tiktok:'',instagram:'',facebook:'',whatsapp:''},cookie));assert.equal(r.res.status,200);
    r=await request('/api/admin/delivery-cities/'+cityId,json('DELETE',{},cookie));assert.equal(r.res.status,200);r=await request('/api/checkout/quote',json('POST',{items,cityId}));assert.equal(r.res.status,400);
    r=await request('/api/admin/orders/'+orderId,json('PATCH',{status:'Fulfilled'},cookie));assert.equal(r.res.status,200);
    r=await request('/api/admin/orders',{headers:{cookie}});assert.equal(r.data.find(o=>o.id===orderId).city,'Karachi');assert.equal(r.data.find(o=>o.id===orderId).delivery_fee,425);
    r=await request('/api/admin/restore',json('POST',backup,cookie));assert.equal(r.res.status,200);r=await request('/api/store-profile');assert.deepEqual(r.data,profile);r=await request('/api/delivery-cities');assert.equal(r.data[0].name,'Karachi');
    await stop();await start();r=await request('/api/products');assert.equal(r.data[0].description,product.description);
    r=await request('/api/admin/products/'+product.id,json('PUT',product,cookie));assert.equal(r.res.status,200);r=await request('/api/admin/orders',{headers:{cookie}});assert.equal(r.data[0].id,orderId);r=await request('/api/store-profile');assert.deepEqual(r.data,profile);
    r=await request('/api/admin/logout',json('POST',{},cookie));assert.equal(r.res.status,200);r=await request('/api/admin/orders',{headers:{cookie}});assert.equal(r.res.status,401);
  } finally {await stopProcess(peer);await stop();await db.end()}
});

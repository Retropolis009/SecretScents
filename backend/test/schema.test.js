import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { once } from 'node:events';
import EmbeddedPostgres from 'embedded-postgres';
async function freePort(){const s=net.createServer();s.listen(0,'127.0.0.1');await once(s,'listening');const p=s.address().port;s.close();await once(s,'close');return p;}
test('PHP migration SQL preserves legacy PostgreSQL products and percentage promotions', async()=>{
  const dir=await mkdtemp(path.join(tmpdir(),'scentcode-schema-')),port=await freePort();let started=false,client;
  const db=new EmbeddedPostgres({databaseDir:path.join(dir,'pg'),user:'testuser',password:'test-database-password',port,persistent:true,initdbFlags:['--encoding=UTF8'],autoRehydrateSymlinks:true,onLog:()=>{},onError:()=>{}});
  try {
    await db.initialise();await db.start();started=true;client=db.getPgClient();await client.connect();
    await client.query("CREATE TABLE products (id text PRIMARY KEY,name text NOT NULL,family text NOT NULL,notes text NOT NULL,price integer NOT NULL,tag text NOT NULL DEFAULT '',tags jsonb NOT NULL DEFAULT '[]',type text NOT NULL,shade text NOT NULL DEFAULT 'one',image text NOT NULL DEFAULT '')");
    await client.query("INSERT INTO products(id,name,family,notes,price,type,image) VALUES ('old','Old','Fresh','Citrus',500,'Fresh','data:image/png;base64,YQ==')");
    await client.query('CREATE TABLE promotions (code text PRIMARY KEY, percent integer NOT NULL CHECK(percent BETWEEN 1 AND 100), active boolean NOT NULL DEFAULT true)');
    await client.query("INSERT INTO promotions VALUES ('LEGACY',10,true)");
    const schema=await readFile(new URL('../schema.sql',import.meta.url),'utf8');await client.query(schema);await client.query(schema);
    let r=await client.query('SELECT description,images FROM products WHERE id=$1',['old']);assert.equal(r.rows[0].description,'');assert.deepEqual(r.rows[0].images,['data:image/png;base64,YQ==']);
    r=await client.query('SELECT discount_type,discount_value FROM promotions WHERE code=$1',['LEGACY']);assert.deepEqual(r.rows[0],{discount_type:'percent',discount_value:10});
    await client.query("INSERT INTO promotions(code,percent,discount_type,discount_value) VALUES('FLAT',null,'flat',500)");
    r=await client.query('SELECT count(*)::int AS n FROM delivery_cities');assert.equal(r.rows[0].n,0);
    r=await client.query('SELECT tiktok,instagram,facebook,whatsapp FROM store_profile WHERE id=1');assert.deepEqual(r.rows[0],{tiktok:'',instagram:'',facebook:'',whatsapp:''});
  }finally{if(client)await client.end();if(started)await db.stop();await rm(dir,{recursive:true,force:true});}
});

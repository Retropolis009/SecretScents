// Reset the one admin account explicitly; this also invalidates all sessions.
import 'dotenv/config';
import {Pool} from 'pg';
import {PGlite} from '@electric-sql/pglite';
import crypto from 'node:crypto';
import {promisify} from 'node:util';
if (!process.env.DATABASE_URL && !process.env.PGLITE_DIR) throw new Error('Set DATABASE_URL or PGLITE_DIR.');
if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD.length < 12) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 12 characters).');
const db=process.env.DATABASE_URL?new Pool({connectionString:process.env.DATABASE_URL}):new PGlite(process.env.PGLITE_DIR);
const salt=crypto.randomBytes(16).toString('hex');
const hash=(await promisify(crypto.scrypt)(process.env.ADMIN_PASSWORD,salt,64)).toString('hex');
const run=async client=>{await client.query('INSERT INTO admins(id,email,password_hash) VALUES(1,$1,$2) ON CONFLICT(id) DO UPDATE SET email=excluded.email,password_hash=excluded.password_hash',[process.env.ADMIN_EMAIL.trim().toLowerCase(),`${salt}:${hash}`]);await client.query('DELETE FROM sessions')};
try{if(db instanceof PGlite)await db.transaction(run);else{const client=await db.connect();try{await client.query('BEGIN');await run(client);await client.query('COMMIT')}catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}}console.log('Admin credentials updated; all sessions signed out.')}finally{await db.end?.();await db.close?.()}

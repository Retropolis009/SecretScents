// Reset the admin explicitly; this invalidates all sessions.
import 'dotenv/config';
import { Pool } from 'pg';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL to a PostgreSQL server.');
if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD.length < 12) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 12 characters).');
const db = new Pool({ connectionString: process.env.DATABASE_URL });
const salt = crypto.randomBytes(16).toString('hex');
const hash = (await promisify(crypto.scrypt)(process.env.ADMIN_PASSWORD, salt, 64)).toString('hex');
const client = await db.connect();
try {
  await client.query('BEGIN');
  await client.query('INSERT INTO admins(id,email,password_hash) VALUES(1,$1,$2) ON CONFLICT(id) DO UPDATE SET email=excluded.email,password_hash=excluded.password_hash',[process.env.ADMIN_EMAIL.trim().toLowerCase(),`${salt}:${hash}`]);
  await client.query('DELETE FROM sessions');
  await client.query('COMMIT');
  console.log('Admin credentials updated; all sessions signed out.');
} catch (error) { await client.query('ROLLBACK'); throw error; }
finally { client.release(); await db.end(); }

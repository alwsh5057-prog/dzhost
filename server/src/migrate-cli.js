import pg from 'pg';
import { migrate } from './migrate.js';
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: false } : undefined });
await migrate(pool);
await pool.end();

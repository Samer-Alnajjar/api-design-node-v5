import {drizzle} from 'drizzle-orm/node-postgres';
import {Pool} from 'pg';
import * as schema from './schema.ts';
import {env} from '../../env.ts';

export const pool = new Pool({
    connectionString: env.DATABASE_URL,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
});

// Without this listener, an error on an idle client (e.g. Postgres restart) crashes the process.
pool.on('error', (err) => {
    console.error('Idle database client failed:', err.message);
});

export const db = drizzle({client: pool, schema});

// Used by /health/ready. Cheapest possible round trip to the database.
export const checkDatabase = async () => {
    await pool.query('SELECT 1');
};

export default db;

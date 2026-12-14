import {drizzle} from 'drizzle-orm/node-postgres';
import {Pool} from 'pg';
import * as schema from './schema.ts';
import {env, isProd} from '../../env.ts';
import {remember} from '@epic-web/remember';

const createPool = () => {
    return new Pool({
        connectionString: env.DATABASE_URL,
    })
}

// In dev, `node --watch` re-imports this file on every change. remember() keeps one
// pool across reloads instead of opening a new set of connections each time.
export const pool = isProd ? createPool() : remember('dbPool', createPool);

export const db = drizzle({client: pool, schema});

// Used by /health/ready. Cheapest possible round trip to the database.
export const checkDatabase = async () => {
    await pool.query('SELECT 1');
}

export default db;

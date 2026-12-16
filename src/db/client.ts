import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

export type Db = NodePgDatabase<typeof schema>;

export function createDb(connectionString: string, poolSize = 10): { db: Db; pool: Pool } {
  const pool = new Pool({ connectionString, max: poolSize });
  return { db: drizzle(pool, { schema }), pool };
}

let singleton: { db: Db; pool: Pool } | undefined;

/**
 * The app-wide database handle. It connects as `app_user` (see DATABASE_URL),
 * a role that is subject to row-level security. Created lazily so that
 * importing this module (e.g. during `next build`) never opens a connection.
 */
export function getDb(): Db {
  if (!singleton) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL is not set. Copy .env.example to .env.');
    singleton = createDb(url);
  }
  return singleton.db;
}

import 'dotenv/config';
import { Client } from 'pg';
import { runMigrations } from './migrate';
import { seed } from './seed';

/** Local development only: drops all data, re-applies migrations and seeds. */
const url = process.env.MIGRATION_DATABASE_URL;
if (!url) throw new Error('MIGRATION_DATABASE_URL is not set');
if (process.env.NODE_ENV === 'production') throw new Error('Refusing to reset in production');

const client = new Client({ connectionString: url });
await client.connect();
await client.query('DROP SCHEMA IF EXISTS drizzle CASCADE');
await client.query('DROP SCHEMA public CASCADE');
await client.query('CREATE SCHEMA public');
await client.end();

await runMigrations(url, process.env.APP_DB_PASSWORD);
await seed(url);
console.log('Database reset, migrated and seeded.');

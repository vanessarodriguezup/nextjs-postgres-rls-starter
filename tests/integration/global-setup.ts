import { Client } from 'pg';
import { runMigrations } from '../../src/db/migrate';
import { seed } from '../../src/db/seed';
import { TEST_DB_NAME, testDatabaseEnv } from './test-env';

/** Recreates the test database from scratch: migrations + seed. */
export default async function setup(): Promise<void> {
  const env = testDatabaseEnv();
  const admin = new Client({ connectionString: env.TEST_ADMIN_DATABASE_URL });
  try {
    await admin.connect();
  } catch (error) {
    throw new Error(
      `Cannot reach Postgres for integration tests. Start it with "docker compose up -d". (${String(error)})`,
    );
  }
  await admin.query(`DROP DATABASE IF EXISTS ${TEST_DB_NAME} WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${TEST_DB_NAME}`);
  await admin.end();

  await runMigrations(env.TEST_OWNER_DATABASE_URL, env.APP_DB_PASSWORD);
  await seed(env.TEST_OWNER_DATABASE_URL);
}

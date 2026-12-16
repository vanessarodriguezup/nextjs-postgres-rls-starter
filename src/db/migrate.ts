import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Client } from 'pg';

/**
 * Applies migrations as the owner role, then lets `app_user` log in with the
 * configured password. The password is set here rather than in a migration so
 * that no credential is ever committed to the repository.
 */
export async function runMigrations(ownerUrl: string, appUserPassword?: string): Promise<void> {
  const client = new Client({ connectionString: ownerUrl });
  await client.connect();
  try {
    await migrate(drizzle(client), { migrationsFolder: './drizzle' });
    if (appUserPassword) {
      await client.query(
        `ALTER ROLE app_user WITH LOGIN PASSWORD ${client.escapeLiteral(appUserPassword)}`,
      );
    }
  } finally {
    await client.end();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const url = process.env.MIGRATION_DATABASE_URL;
  if (!url) throw new Error('MIGRATION_DATABASE_URL is not set');
  await runMigrations(url, process.env.APP_DB_PASSWORD);
  console.log('Migrations applied.');
}

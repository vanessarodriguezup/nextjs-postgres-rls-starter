import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import { Client } from 'pg';
import { SEED_PROJECTS, SEED_TENANTS, SEED_USERS } from './seed-data';

/**
 * Seeds demo data as the owner role (superusers bypass RLS, which is what an
 * administrative seed needs). Idempotent: safe to run repeatedly.
 */
export async function seed(ownerUrl: string): Promise<void> {
  const client = new Client({ connectionString: ownerUrl });
  await client.connect();
  try {
    await client.query('BEGIN');
    for (const t of SEED_TENANTS) {
      await client.query(
        'INSERT INTO tenants (id, name, slug) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING',
        [t.id, t.name, t.slug],
      );
    }
    for (const u of SEED_USERS) {
      await client.query(
        'INSERT INTO users (id, name, email) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING',
        [u.id, u.name, u.email],
      );
      await client.query(
        'INSERT INTO memberships (tenant_id, user_id, role) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
        [u.tenantId, u.id, u.role],
      );
    }
    for (const p of SEED_PROJECTS) {
      await client.query(
        `INSERT INTO projects (id, tenant_id, name, description) VALUES ($1, $2, $3, $4)
         ON CONFLICT (id) DO NOTHING`,
        [p.id, p.tenantId, p.name, p.description],
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const url = process.env.MIGRATION_DATABASE_URL;
  if (!url) throw new Error('MIGRATION_DATABASE_URL is not set');
  await seed(url);
  console.log(`Seeded ${SEED_TENANTS.length} tenants and ${SEED_USERS.length} users.`);
}

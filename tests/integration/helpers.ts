import { Client, type QueryResultRow } from 'pg';
import { createDb } from '@/db/client';
import { SEED_PROJECTS, SEED_TENANTS, SEED_USERS } from '@/db/seed-data';

export const [ACME, HARBOR] = SEED_TENANTS;
export const user = (email: string) => {
  const u = SEED_USERS.find((x) => x.email === email);
  if (!u) throw new Error(`No seed user ${email}`);
  return u;
};
export const ACME_OWNER = user('jane.doe@acme.example.com');
export const ACME_MEMBER = user('john.smith@acme.example.com');
export const ACME_VIEWER = user('sam.viewer@acme.example.com');
export const HARBOR_OWNER = user('maria.lopez@blueharbor.example.com');

const harborProject = SEED_PROJECTS.find((p) => p.tenantId === HARBOR.id);
if (!harborProject) throw new Error('Seed must include a Blue Harbor project');
export const HARBOR_PROJECT = harborProject;

/** A Drizzle handle connected as `app_user` (subject to RLS). */
export function appDb(poolSize = 5) {
  return createDb(process.env.DATABASE_URL!, poolSize);
}

/** Owner connection (bypasses RLS) used only to verify ground truth. */
export async function asOwner<T>(fn: (client: Client) => Promise<T>): Promise<T> {
  const client = new Client({ connectionString: process.env.TEST_OWNER_DATABASE_URL });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

/** Postgres SQLSTATE of a thrown error (drizzle wraps the pg error in `cause`). */
export function sqlState(error: unknown): string | undefined {
  const e = error as { code?: string; cause?: { code?: string } };
  return e.code ?? e.cause?.code;
}

/** Runs one query as the owner and returns typed rows. */
export function ownerRows<T extends QueryResultRow>(text: string, params: unknown[] = []) {
  return asOwner(async (c) => (await c.query<T>(text, params)).rows);
}

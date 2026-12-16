import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, type Db } from './client';

/** A transaction whose `app.*` settings are bound for its whole lifetime. */
export type ContextTx = Parameters<Parameters<Db['transaction']>[0]>[0];

export interface ContextOptions {
  /** The authenticated user. Required for writes: policies check their role. */
  userId?: string | null;
  /** Override the default `app_user` connection (used by tests). */
  db?: Db;
}

const uuid = z.uuid();

/**
 * Runs `fn` in a transaction bound to one tenant (and optionally one user).
 *
 * `set_config(..., true)` is transaction-local: the settings vanish at COMMIT
 * or ROLLBACK, so a pooled connection can never carry one request's tenant
 * into the next request. Every query that should see tenant data must go
 * through here; a query outside it sees zero tenant rows (fail closed).
 */
export async function withTenant<T>(
  tenantId: string,
  fn: (tx: ContextTx) => Promise<T>,
  options: ContextOptions = {},
): Promise<T> {
  return withContext({ tenantId, userId: options.userId ?? null }, fn, options.db);
}

/**
 * Runs `fn` bound to a user but no tenant. Used before a tenant is chosen,
 * e.g. to list the tenants the user belongs to. Tenant tables stay empty.
 */
export async function withUser<T>(
  userId: string,
  fn: (tx: ContextTx) => Promise<T>,
  options: Pick<ContextOptions, 'db'> = {},
): Promise<T> {
  return withContext({ tenantId: null, userId }, fn, options.db);
}

async function withContext<T>(
  context: { tenantId: string | null; userId: string | null },
  fn: (tx: ContextTx) => Promise<T>,
  db: Db = getDb(),
): Promise<T> {
  // Validate before the values reach Postgres: a malformed id would otherwise
  // surface as a cast error inside a policy.
  const tenantId = context.tenantId === null ? '' : uuid.parse(context.tenantId);
  const userId = context.userId === null ? '' : uuid.parse(context.userId);

  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('app.tenant_id', ${tenantId}, true), set_config('app.user_id', ${userId}, true)`,
    );
    return fn(tx);
  });
}

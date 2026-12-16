import { eq, sql } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { auditLog, memberships, projects, tenants, users } from '@/db/schema';
import { withTenant, withUser } from '@/db/tenant-db';
import {
  ACME,
  ACME_MEMBER,
  ACME_OWNER,
  ACME_VIEWER,
  appDb,
  HARBOR,
  HARBOR_OWNER,
  HARBOR_PROJECT,
  ownerRows,
  sqlState,
} from './helpers';

const { db, pool } = appDb();
afterAll(() => pool.end());

const asAcme = <T>(fn: Parameters<typeof withTenant<T>>[1], userId: string = ACME_OWNER.id) =>
  withTenant(ACME.id, fn, { userId, db });

const INSUFFICIENT_PRIVILEGE = '42501';

describe('tenant A cannot touch tenant B rows', () => {
  it('select returns only the active tenant rows', async () => {
    const rows = await asAcme((tx) => tx.select().from(projects));
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.tenantId === ACME.id)).toBe(true);
  });

  it('select by a foreign id returns zero rows, not an error', async () => {
    const rows = await asAcme((tx) =>
      tx.select().from(projects).where(eq(projects.id, HARBOR_PROJECT.id)),
    );
    expect(rows).toEqual([]);
  });

  it('update of a foreign row affects zero rows', async () => {
    const updated = await asAcme((tx) =>
      tx
        .update(projects)
        .set({ name: 'hijacked' })
        .where(eq(projects.id, HARBOR_PROJECT.id))
        .returning(),
    );
    expect(updated).toHaveLength(0);

    const truth = await ownerRows<{ name: string }>('select name from projects where id = $1', [
      HARBOR_PROJECT.id,
    ]);
    expect(truth[0]?.name).toBe(HARBOR_PROJECT.name);
  });

  it('delete of a foreign row affects zero rows', async () => {
    const deleted = await asAcme((tx) =>
      tx.delete(projects).where(eq(projects.id, HARBOR_PROJECT.id)).returning(),
    );
    expect(deleted).toHaveLength(0);

    const truth = await ownerRows<{ n: number }>(
      'select count(*)::int as n from projects where id = $1',
      [HARBOR_PROJECT.id],
    );
    expect(truth[0]?.n).toBe(1);
  });

  it('insert into a foreign tenant is rejected by the policy', async () => {
    const attempt = asAcme((tx) =>
      tx.insert(projects).values({ tenantId: HARBOR.id, name: 'smuggled' }),
    );
    await expect(attempt).rejects.toSatisfy((e) => sqlState(e) === INSUFFICIENT_PRIVILEGE);
  });

  it('moving a row to another tenant is rejected', async () => {
    const [own] = await asAcme((tx) => tx.select().from(projects).limit(1));
    const attempt = asAcme((tx) =>
      tx.update(projects).set({ tenantId: HARBOR.id }).where(eq(projects.id, own!.id)),
    );
    await expect(attempt).rejects.toSatisfy((e) => sqlState(e) === INSUFFICIENT_PRIVILEGE);
  });

  it('cannot read the foreign audit log, memberships, tenant or users', async () => {
    const result = await asAcme(async (tx) => ({
      audit: await tx.select().from(auditLog).where(eq(auditLog.tenantId, HARBOR.id)),
      members: await tx.select().from(memberships).where(eq(memberships.tenantId, HARBOR.id)),
      tenant: await tx.select().from(tenants).where(eq(tenants.id, HARBOR.id)),
      user: await tx.select().from(users).where(eq(users.id, HARBOR_OWNER.id)),
    }));
    expect(result).toEqual({ audit: [], members: [], tenant: [], user: [] });
  });
});

describe('fail closed without a tenant context', () => {
  it('a query outside withTenant sees zero rows in every table', async () => {
    const counts = await db.execute<{ t: string; n: number }>(sql`
      select 'projects' as t, count(*)::int as n from projects
      union all select 'audit_log', count(*)::int from audit_log
      union all select 'memberships', count(*)::int from memberships
      union all select 'tenants', count(*)::int from tenants
      union all select 'users', count(*)::int from users`);
    expect(counts.rows.every((r) => r.n === 0)).toBe(true);
  });

  it('a user context without a tenant sees no tenant data', async () => {
    const rows = await withUser(ACME_OWNER.id, (tx) => tx.select().from(projects), { db });
    expect(rows).toEqual([]);
  });

  it('a user context lists only that user’s tenants', async () => {
    const rows = await withUser(ACME_OWNER.id, (tx) => tx.select().from(tenants), { db });
    expect(rows.map((t) => t.id)).toEqual([ACME.id]);
  });

  it('settings do not leak to the next transaction on a pooled connection', async () => {
    const single = appDb(1); // one connection: the next query reuses it
    try {
      const inside = await withTenant(ACME.id, (tx) => tx.select().from(projects), {
        db: single.db,
      });
      expect(inside.length).toBeGreaterThan(0);
      const after = await single.db.select().from(projects);
      expect(after).toEqual([]);
    } finally {
      await single.pool.end();
    }
  });

  it('rejects a malformed tenant id before it reaches SQL', async () => {
    await expect(withTenant("' or 1=1 --", () => Promise.resolve(1), { db })).rejects.toThrow();
  });
});

describe('roles are enforced by the database too', () => {
  it('a viewer cannot insert', async () => {
    const attempt = asAcme(
      (tx) => tx.insert(projects).values({ name: 'viewer attempt' }),
      ACME_VIEWER.id,
    );
    await expect(attempt).rejects.toSatisfy((e) => sqlState(e) === INSUFFICIENT_PRIVILEGE);
  });

  it('a viewer update affects zero rows', async () => {
    const updated = await asAcme(
      (tx) => tx.update(projects).set({ name: 'viewer edit' }).returning(),
      ACME_VIEWER.id,
    );
    expect(updated).toHaveLength(0);
  });

  it('a member can insert but not delete', async () => {
    const [created] = await asAcme(
      (tx) => tx.insert(projects).values({ name: 'member project' }).returning(),
      ACME_MEMBER.id,
    );
    expect(created?.tenantId).toBe(ACME.id); // filled by the column default
    const deleted = await asAcme(
      (tx) => tx.delete(projects).where(eq(projects.id, created!.id)).returning(),
      ACME_MEMBER.id,
    );
    expect(deleted).toHaveLength(0);
  });

  it('the audit log is append-only and cannot be forged', async () => {
    const update = asAcme((tx) => tx.update(auditLog).set({ action: 'x' }));
    await expect(update).rejects.toSatisfy((e) => sqlState(e) === INSUFFICIENT_PRIVILEGE);

    const forged = asAcme((tx) =>
      tx.insert(auditLog).values({
        actorUserId: ACME_MEMBER.id, // not the current user
        action: 'project.created',
        entityType: 'project',
        entityId: HARBOR_PROJECT.id,
      }),
    );
    await expect(forged).rejects.toSatisfy((e) => sqlState(e) === INSUFFICIENT_PRIVILEGE);
  });
});

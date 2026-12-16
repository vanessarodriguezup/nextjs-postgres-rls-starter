import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { auditLog } from '@/db/schema';
import { withTenant } from '@/db/tenant-db';
import { ForbiddenError } from '@/lib/authz';
import {
  createProject,
  deleteProject,
  getProject,
  listProjects,
  updateProject,
  type TenantContext,
} from '@/server/projects';
import { ACME, ACME_OWNER, ACME_VIEWER, appDb, HARBOR_PROJECT } from './helpers';

const { db, pool } = appDb();
afterAll(() => pool.end());

const owner: TenantContext = { tenantId: ACME.id, userId: ACME_OWNER.id, role: 'owner' };
const viewer: TenantContext = { tenantId: ACME.id, userId: ACME_VIEWER.id, role: 'viewer' };

async function auditFor(entityId: string) {
  return withTenant(
    ACME.id,
    (tx) =>
      tx.select().from(auditLog).where(eq(auditLog.entityId, entityId)).orderBy(auditLog.createdAt),
    { db },
  );
}

describe('project service', () => {
  it('creates a project in the active tenant and audits it', async () => {
    const created = await createProject(
      owner,
      { name: 'Service test', description: '', status: 'active' },
      { db },
    );
    expect(created.tenantId).toBe(ACME.id);
    expect(created.createdBy).toBe(ACME_OWNER.id);

    const entries = await auditFor(created.id);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ action: 'project.created', actorUserId: ACME_OWNER.id });
  });

  it('updates a project and records a field-level diff', async () => {
    const created = await createProject(
      owner,
      { name: 'Before', description: 'd', status: 'active' },
      { db },
    );
    const updated = await updateProject(
      owner,
      created.id,
      { name: 'After', description: 'd', status: 'paused' },
      { db },
    );
    expect(updated).toMatchObject({ name: 'After', status: 'paused' });

    const entries = await auditFor(created.id);
    expect(entries.map((e) => e.action)).toEqual(['project.created', 'project.updated']);
    expect(entries[1]?.changes).toEqual({
      changed: {
        name: { from: 'Before', to: 'After' },
        status: { from: 'active', to: 'paused' },
      },
    });
  });

  it('treats another tenant’s project as not found', async () => {
    expect(await getProject(owner, HARBOR_PROJECT.id, { db })).toBeNull();
    expect(
      await updateProject(
        owner,
        HARBOR_PROJECT.id,
        { name: 'x', description: '', status: 'active' },
        { db },
      ),
    ).toBeNull();
    expect(await deleteProject(owner, HARBOR_PROJECT.id, { db })).toBe(false);
  });

  it('lets an owner delete and lists only own-tenant projects', async () => {
    const created = await createProject(
      owner,
      { name: 'To delete', description: '', status: 'active' },
      { db },
    );
    expect(await deleteProject(owner, created.id, { db })).toBe(true);
    const all = await listProjects(owner, { db });
    expect(all.find((p) => p.id === created.id)).toBeUndefined();
    expect(all.every((p) => p.tenantId === ACME.id)).toBe(true);
  });

  it('rejects writes from a viewer before reaching the database', async () => {
    await expect(
      createProject(viewer, { name: 'nope', description: '', status: 'active' }, { db }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});

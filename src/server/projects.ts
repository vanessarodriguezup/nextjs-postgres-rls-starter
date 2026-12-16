import { desc, eq } from 'drizzle-orm';
import type { Db } from '@/db/client';
import { auditLog, projects, type AuditEntry, type MemberRole, type Project } from '@/db/schema';
import { withTenant, type ContextTx } from '@/db/tenant-db';
import { assertCan } from '@/lib/authz';
import type { ProjectInput } from '@/lib/validation';

/** Who is acting, in which tenant, with which role. Built once per request. */
export interface TenantContext {
  tenantId: string;
  userId: string;
  role: MemberRole;
}

interface Options {
  db?: Db;
}

/*
 * Note what is NOT here: no `where tenant_id = ...` filters. Row-level
 * security scopes every query to the tenant bound by `withTenant`, so
 * forgetting a filter cannot leak data. Lookups by id use the id alone.
 */

export function listProjects(ctx: TenantContext, opts: Options = {}): Promise<Project[]> {
  return run(ctx, opts, (tx) => tx.select().from(projects).orderBy(desc(projects.createdAt)));
}

export function getProject(
  ctx: TenantContext,
  id: string,
  opts: Options = {},
): Promise<Project | null> {
  return run(ctx, opts, async (tx) => {
    const [row] = await tx.select().from(projects).where(eq(projects.id, id));
    return row ?? null;
  });
}

export async function createProject(
  ctx: TenantContext,
  input: ProjectInput,
  opts: Options = {},
): Promise<Project> {
  assertCan(ctx.role, 'project:create');
  return run(ctx, opts, async (tx) => {
    // tenant_id is filled by the column default current_tenant_id().
    const [created] = await tx
      .insert(projects)
      .values({ ...input, createdBy: ctx.userId })
      .returning();
    if (!created) throw new Error('Insert returned no row');
    await writeAudit(tx, ctx, 'project.created', created.id, { after: input });
    return created;
  });
}

/** Returns null when the project does not exist in the active tenant. */
export async function updateProject(
  ctx: TenantContext,
  id: string,
  input: ProjectInput,
  opts: Options = {},
): Promise<Project | null> {
  assertCan(ctx.role, 'project:update');
  return run(ctx, opts, async (tx) => {
    const [before] = await tx.select().from(projects).where(eq(projects.id, id));
    if (!before) return null;
    const [updated] = await tx
      .update(projects)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(projects.id, id))
      .returning();
    if (!updated) return null;
    await writeAudit(tx, ctx, 'project.updated', id, { changed: diff(before, input) });
    return updated;
  });
}

/** Returns false when nothing was deleted (unknown id or other tenant). */
export async function deleteProject(
  ctx: TenantContext,
  id: string,
  opts: Options = {},
): Promise<boolean> {
  assertCan(ctx.role, 'project:delete');
  return run(ctx, opts, async (tx) => {
    const deleted = await tx
      .delete(projects)
      .where(eq(projects.id, id))
      .returning({ id: projects.id, name: projects.name });
    if (deleted.length === 0) return false;
    await writeAudit(tx, ctx, 'project.deleted', id, { name: deleted[0]?.name });
    return true;
  });
}

export function listAuditLog(
  ctx: TenantContext,
  limit = 10,
  opts: Options = {},
): Promise<AuditEntry[]> {
  return run(ctx, opts, (tx) =>
    tx.select().from(auditLog).orderBy(desc(auditLog.createdAt)).limit(limit),
  );
}

function run<T>(ctx: TenantContext, opts: Options, fn: (tx: ContextTx) => Promise<T>): Promise<T> {
  return withTenant(ctx.tenantId, fn, { userId: ctx.userId, db: opts.db });
}

/** Written in the same transaction as the change, so both commit or neither. */
async function writeAudit(
  tx: ContextTx,
  ctx: TenantContext,
  action: string,
  entityId: string,
  changes: Record<string, unknown>,
): Promise<void> {
  await tx.insert(auditLog).values({
    actorUserId: ctx.userId,
    action,
    entityType: 'project',
    entityId,
    changes,
  });
}

/** Field-level diff of the editable columns, as { field: { from, to } }. */
export function diff(
  before: Pick<Project, 'name' | 'description' | 'status'>,
  after: ProjectInput,
): Record<string, { from: unknown; to: unknown }> {
  const changed: Record<string, { from: unknown; to: unknown }> = {};
  for (const key of ['name', 'description', 'status'] as const) {
    if (before[key] !== after[key]) changed[key] = { from: before[key], to: after[key] };
  }
  return changed;
}

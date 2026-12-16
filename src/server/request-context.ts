import 'server-only';
import { eq } from 'drizzle-orm';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { memberships, tenants, users, type MemberRole } from '@/db/schema';
import { withUser } from '@/db/tenant-db';
import { ACTIVE_TENANT_COOKIE } from '@/lib/auth/config';
import { getCurrentUserId } from '@/lib/auth/current-user';
import type { TenantContext } from './projects';

export interface TenantSummary {
  id: string;
  name: string;
  role: MemberRole;
}

export interface RequestContext extends TenantContext {
  user: { id: string; name: string; email: string };
  tenants: TenantSummary[];
  activeTenant: TenantSummary;
}

/**
 * Resolves user, memberships and the active tenant once per request.
 *
 * Membership is read *as the user* (withUser), so RLS only returns tenants
 * the user belongs to. The active-tenant cookie is a preference, not a grant:
 * a cookie naming a foreign tenant is ignored because it is not in that list.
 */
export const getRequestContext = cache(async (): Promise<RequestContext> => {
  const userId = await getCurrentUserId();
  if (!userId) redirect('/login');

  const { user, tenantList } = await withUser(userId, async (tx) => {
    const [user] = await tx
      .select({ id: users.id, name: users.name, email: users.email })
      .from(users)
      .where(eq(users.id, userId));
    const tenantList = await tx
      .select({ id: tenants.id, name: tenants.name, role: memberships.role })
      .from(memberships)
      .innerJoin(tenants, eq(tenants.id, memberships.tenantId))
      .where(eq(memberships.userId, userId))
      .orderBy(tenants.name);
    return { user, tenantList };
  });

  if (!user) redirect('/login');
  const preferred = (await cookies()).get(ACTIVE_TENANT_COOKIE)?.value;
  const activeTenant = tenantList.find((t) => t.id === preferred) ?? tenantList[0];
  if (!activeTenant) redirect('/login?error=no-tenant');

  return {
    user,
    tenants: tenantList,
    activeTenant,
    tenantId: activeTenant.id,
    userId: user.id,
    role: activeTenant.role,
  };
});

import type { MemberRole } from '@/db/schema';

export type Action = 'project:read' | 'project:create' | 'project:update' | 'project:delete';

const PERMISSIONS: Record<MemberRole, ReadonlySet<Action>> = {
  owner: new Set(['project:read', 'project:create', 'project:update', 'project:delete']),
  member: new Set(['project:read', 'project:create', 'project:update']),
  viewer: new Set(['project:read']),
};

/**
 * App-level permission check, used to shape the UI and fail fast with a clear
 * message. The same rules are enforced again by RLS write policies, so this is
 * a convenience layer, not the security boundary.
 */
export function can(role: MemberRole, action: Action): boolean {
  return PERMISSIONS[role].has(action);
}

export class ForbiddenError extends Error {
  constructor(role: MemberRole, action: Action) {
    super(`Role "${role}" is not allowed to ${action.replace(':', ' ')}`);
    this.name = 'ForbiddenError';
  }
}

export function assertCan(role: MemberRole, action: Action): void {
  if (!can(role, action)) throw new ForbiddenError(role, action);
}

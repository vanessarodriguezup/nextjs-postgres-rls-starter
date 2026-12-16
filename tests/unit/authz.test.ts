import { describe, expect, it } from 'vitest';
import { assertCan, can, ForbiddenError, type Action } from '@/lib/authz';
import type { MemberRole } from '@/db/schema';

const matrix: Array<[MemberRole, Action, boolean]> = [
  ['owner', 'project:create', true],
  ['owner', 'project:delete', true],
  ['member', 'project:create', true],
  ['member', 'project:update', true],
  ['member', 'project:delete', false],
  ['viewer', 'project:read', true],
  ['viewer', 'project:create', false],
  ['viewer', 'project:update', false],
];

describe('authz', () => {
  it.each(matrix)('%s may %s: %s', (role, action, allowed) => {
    expect(can(role, action)).toBe(allowed);
  });

  it('assertCan throws a ForbiddenError with a readable message', () => {
    expect(() => assertCan('viewer', 'project:delete')).toThrow(ForbiddenError);
    expect(() => assertCan('viewer', 'project:delete')).toThrow(
      'Role "viewer" is not allowed to project delete',
    );
  });
});

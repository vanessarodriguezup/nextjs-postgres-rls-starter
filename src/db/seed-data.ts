import type { MemberRole } from './schema';

/**
 * Deterministic, obviously fake seed data: 2 tenants x 3 users (owner, member,
 * viewer). Fixed ids keep tests and the Playwright smoke test reproducible.
 */
export const SEED_TENANTS = [
  { id: '0b1f8a52-5f39-4c3e-9a51-6d6f3f0a0001', name: 'Acme Corp', slug: 'acme' },
  { id: '0b1f8a52-5f39-4c3e-9a51-6d6f3f0a0002', name: 'Blue Harbor Studio', slug: 'blue-harbor' },
] as const;

const [ACME, HARBOR] = SEED_TENANTS;

export const SEED_USERS = [
  {
    id: '5d0c2e1a-7a1b-4f7e-8c2d-1e1a00000001',
    name: 'Jane Doe',
    email: 'jane.doe@acme.example.com',
    tenantId: ACME.id,
    role: 'owner',
  },
  {
    id: '5d0c2e1a-7a1b-4f7e-8c2d-1e1a00000002',
    name: 'John Smith',
    email: 'john.smith@acme.example.com',
    tenantId: ACME.id,
    role: 'member',
  },
  {
    id: '5d0c2e1a-7a1b-4f7e-8c2d-1e1a00000003',
    name: 'Sam Viewer',
    email: 'sam.viewer@acme.example.com',
    tenantId: ACME.id,
    role: 'viewer',
  },
  {
    id: '5d0c2e1a-7a1b-4f7e-8c2d-1e1a00000004',
    name: 'Maria Lopez',
    email: 'maria.lopez@blueharbor.example.com',
    tenantId: HARBOR.id,
    role: 'owner',
  },
  {
    id: '5d0c2e1a-7a1b-4f7e-8c2d-1e1a00000005',
    name: 'Alex Kim',
    email: 'alex.kim@blueharbor.example.com',
    tenantId: HARBOR.id,
    role: 'member',
  },
  {
    id: '5d0c2e1a-7a1b-4f7e-8c2d-1e1a00000006',
    name: 'Robin Park',
    email: 'robin.park@blueharbor.example.com',
    tenantId: HARBOR.id,
    role: 'viewer',
  },
] as const satisfies ReadonlyArray<{
  id: string;
  name: string;
  email: string;
  tenantId: string;
  role: MemberRole;
}>;

export const SEED_PROJECTS = [
  {
    id: '9a7e4c3b-2d1f-4e5a-8b6c-7d8e00000001',
    tenantId: ACME.id,
    name: 'Website redesign',
    description: 'Refresh the marketing site.',
  },
  {
    id: '9a7e4c3b-2d1f-4e5a-8b6c-7d8e00000002',
    tenantId: ACME.id,
    name: 'Billing migration',
    description: 'Move invoices to the new provider.',
  },
  {
    id: '9a7e4c3b-2d1f-4e5a-8b6c-7d8e00000003',
    tenantId: HARBOR.id,
    name: 'Podcast season 2',
    description: 'Plan and record ten episodes.',
  },
] as const;

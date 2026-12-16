import { describe, expect, it } from 'vitest';
import {
  createSessionToken,
  SESSION_TTL_SECONDS,
  verifySessionToken,
} from '@/lib/auth/session-token';

const SECRET = 'test-secret-that-is-at-least-32-chars-long';
const OTHER_SECRET = 'another-secret-that-is-at-least-32-chars';
const USER = '5d0c2e1a-7a1b-4f7e-8c2d-1e1a00000001';
const NOW = 1_700_000_000;

describe('session token', () => {
  it('round-trips a user id', () => {
    const token = createSessionToken(USER, SECRET, NOW);
    expect(verifySessionToken(token, SECRET, NOW + 1)).toBe(USER);
  });

  it('rejects a token signed with another secret', () => {
    const token = createSessionToken(USER, OTHER_SECRET, NOW);
    expect(verifySessionToken(token, SECRET, NOW)).toBeNull();
  });

  it('rejects a tampered user id', () => {
    const token = createSessionToken(USER, SECRET, NOW);
    const tampered = token.replace(USER, '5d0c2e1a-7a1b-4f7e-8c2d-1e1a00000004');
    expect(verifySessionToken(tampered, SECRET, NOW)).toBeNull();
  });

  it('rejects an expired token', () => {
    const token = createSessionToken(USER, SECRET, NOW);
    expect(verifySessionToken(token, SECRET, NOW + SESSION_TTL_SECONDS)).toBeNull();
  });

  it.each([undefined, '', 'garbage', 'v1.a.b', 'v2.x.y.z'])('rejects malformed input %j', (t) => {
    expect(verifySessionToken(t, SECRET, NOW)).toBeNull();
  });

  it('refuses short secrets and non-uuid user ids', () => {
    expect(() => createSessionToken(USER, 'short', NOW)).toThrow(/32 characters/);
    expect(() => createSessionToken('not-a-uuid', SECRET, NOW)).toThrow();
  });
});

import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

/**
 * A minimal signed session token for the dev-login fallback:
 *   v1.<userId>.<expiresAtEpochSeconds>.<base64url HMAC-SHA256>
 * Stateless and tamper-evident. Not encrypted (the user id is not secret).
 */
const VERSION = 'v1';
export const SESSION_TTL_SECONDS = 60 * 60 * 8;

function sign(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

function assertSecret(secret: string): void {
  if (secret.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters');
}

export function createSessionToken(
  userId: string,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): string {
  assertSecret(secret);
  const payload = `${VERSION}.${z.uuid().parse(userId)}.${nowSeconds + SESSION_TTL_SECONDS}`;
  return `${payload}.${sign(payload, secret)}`;
}

/** Returns the user id when the token is authentic and unexpired, else null. */
export function verifySessionToken(
  token: string | undefined,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): string | null {
  if (!token) return null;
  assertSecret(secret);
  const parts = token.split('.');
  if (parts.length !== 4) return null;
  const [version, userId, expires, signature] = parts as [string, string, string, string];
  if (version !== VERSION) return null;

  const expected = Buffer.from(sign(`${version}.${userId}.${expires}`, secret));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;

  if (!/^\d+$/.test(expires) || Number(expires) <= nowSeconds) return null;
  return z.uuid().safeParse(userId).success ? userId : null;
}

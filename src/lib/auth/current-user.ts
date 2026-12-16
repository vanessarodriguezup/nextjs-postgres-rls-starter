import 'server-only';
import { sql, type SQL } from 'drizzle-orm';
import { cookies } from 'next/headers';
import { getDb } from '@/db/client';
import { isClerkEnabled, isDevLoginEnabled, SESSION_COOKIE, sessionSecret } from './config';
import { verifySessionToken } from './session-token';

/**
 * Resolves the internal user id for the current request, from Clerk when it is
 * configured, otherwise from the signed dev-login cookie. Returns null when
 * nobody is signed in or the identity is not linked to a local user.
 */
export async function getCurrentUserId(): Promise<string | null> {
  if (isClerkEnabled()) {
    const { auth } = await import('@clerk/nextjs/server');
    const { userId: clerkUserId } = await auth();
    if (!clerkUserId) return null;
    return lookupUserId(sql`select find_user_id_by_external_auth_id(${clerkUserId}) as id`);
  }
  if (!isDevLoginEnabled()) return null;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return verifySessionToken(token, sessionSecret());
}

export async function findUserIdByEmail(email: string): Promise<string | null> {
  return lookupUserId(sql`select find_user_id_by_email(${email}) as id`);
}

async function lookupUserId(query: SQL): Promise<string | null> {
  const result = await getDb().execute<{ id: string | null }>(query);
  return result.rows[0]?.id ?? null;
}

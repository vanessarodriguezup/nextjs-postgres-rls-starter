/** Clerk is used only when both keys are present; otherwise dev login is used. */
export function isClerkEnabled(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY);
}

/** The dev-login fallback is never available in production unless explicitly allowed. */
export function isDevLoginEnabled(): boolean {
  if (isClerkEnabled()) return false;
  return process.env.NODE_ENV !== 'production' || process.env.ALLOW_DEV_LOGIN === 'true';
}

export const SESSION_COOKIE = 'session';
export const ACTIVE_TENANT_COOKIE = 'active_tenant';

export function sessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error('SESSION_SECRET is not set. Copy .env.example to .env.');
  return secret;
}

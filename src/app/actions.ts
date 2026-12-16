'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import {
  ACTIVE_TENANT_COOKIE,
  isDevLoginEnabled,
  SESSION_COOKIE,
  sessionSecret,
} from '@/lib/auth/config';
import { findUserIdByEmail } from '@/lib/auth/current-user';
import { createSessionToken, SESSION_TTL_SECONDS } from '@/lib/auth/session-token';
import { ForbiddenError } from '@/lib/authz';
import {
  firstIssue,
  formToObject,
  idSchema,
  loginSchema,
  projectInputSchema,
} from '@/lib/validation';
import { createProject, deleteProject, updateProject } from '@/server/projects';
import { getRequestContext } from '@/server/request-context';

const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
} as const;

function fail(path: string, message: string): never {
  redirect(`${path}?error=${encodeURIComponent(message)}`);
}

export async function loginAction(form: FormData): Promise<void> {
  if (!isDevLoginEnabled()) fail('/login', 'Dev login is disabled');
  const parsed = loginSchema.safeParse(formToObject(form));
  if (!parsed.success) fail('/login', firstIssue(parsed.error));

  const userId = await findUserIdByEmail(parsed.data.email);
  if (!userId) fail('/login', 'No user with that email. Did you run pnpm db:seed?');

  (await cookies()).set(SESSION_COOKIE, createSessionToken(userId, sessionSecret()), {
    ...cookieOptions,
    maxAge: SESSION_TTL_SECONDS,
  });
  redirect('/projects');
}

export async function logoutAction(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  jar.delete(ACTIVE_TENANT_COOKIE);
  redirect('/login');
}

export async function switchTenantAction(form: FormData): Promise<void> {
  const ctx = await getRequestContext();
  const tenantId = idSchema.safeParse(form.get('tenantId'));
  // Only accept a tenant the user is actually a member of.
  if (tenantId.success && ctx.tenants.some((t) => t.id === tenantId.data)) {
    (await cookies()).set(ACTIVE_TENANT_COOKIE, tenantId.data, cookieOptions);
  }
  redirect('/projects');
}

export async function createProjectAction(form: FormData): Promise<void> {
  const ctx = await getRequestContext();
  const parsed = projectInputSchema.safeParse(formToObject(form));
  if (!parsed.success) fail('/projects', firstIssue(parsed.error));
  await guard('/projects', () => createProject(ctx, parsed.data));
  revalidatePath('/projects');
  redirect('/projects');
}

export async function updateProjectAction(id: string, form: FormData): Promise<void> {
  const ctx = await getRequestContext();
  const path = `/projects/${id}`;
  const parsed = projectInputSchema.safeParse(formToObject(form));
  if (!parsed.success) fail(path, firstIssue(parsed.error));
  const updated = await guard(path, () => updateProject(ctx, idSchema.parse(id), parsed.data));
  if (!updated) fail('/projects', 'Project not found');
  revalidatePath('/projects');
  redirect('/projects');
}

export async function deleteProjectAction(id: string): Promise<void> {
  const ctx = await getRequestContext();
  const deleted = await guard(`/projects/${id}`, () => deleteProject(ctx, idSchema.parse(id)));
  if (!deleted) fail('/projects', 'Project not found');
  revalidatePath('/projects');
  redirect('/projects');
}

/** Maps permission errors to a friendly message; anything else propagates. */
async function guard<T>(path: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof ForbiddenError) fail(path, error.message);
    throw error;
  }
}

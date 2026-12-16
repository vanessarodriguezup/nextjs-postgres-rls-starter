import { SignIn } from '@clerk/nextjs';
import { loginAction } from '@/app/actions';
import { buttonClass, Card, ErrorBanner, inputClass } from '@/app/ui';
import { SEED_USERS } from '@/db/seed-data';
import { isClerkEnabled, isDevLoginEnabled } from '@/lib/auth/config';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  if (isClerkEnabled()) {
    return (
      <div className="flex justify-center pt-10">
        <SignIn routing="hash" forceRedirectUrl="/projects" />
      </div>
    );
  }

  if (!isDevLoginEnabled()) {
    return <ErrorBanner message="No authentication provider is configured." />;
  }

  return (
    <div className="mx-auto max-w-md pt-10">
      <h1 className="mb-6 text-2xl font-bold">Sign in</h1>
      <ErrorBanner
        message={error === 'no-tenant' ? 'You are not a member of any tenant.' : error}
      />
      <Card title="Dev login (no password)">
        <form action={loginAction} className="space-y-3">
          <label className="block text-sm font-medium" htmlFor="email">
            Email
          </label>
          <input id="email" name="email" type="email" required className={inputClass} />
          <button type="submit" className={buttonClass}>
            Sign in
          </button>
        </form>
        <p className="mt-4 text-xs text-slate-500">
          Local development only. Configure Clerk keys to use real authentication. Seeded users:
        </p>
        <ul className="mt-2 space-y-1 text-xs text-slate-600">
          {SEED_USERS.map((u) => (
            <li key={u.id}>
              <code>{u.email}</code> ({u.role})
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

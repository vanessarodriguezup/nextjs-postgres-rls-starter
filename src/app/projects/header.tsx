import { logoutAction, switchTenantAction } from '@/app/actions';
import type { RequestContext } from '@/server/request-context';

export function Header({ ctx }: { ctx: RequestContext }) {
  return (
    <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
      <div>
        <h1 className="text-2xl font-bold">{ctx.activeTenant.name}</h1>
        <p className="text-sm text-slate-600">
          {ctx.user.name} · <span data-testid="role">{ctx.role}</span>
        </p>
      </div>
      <div className="flex items-center gap-3">
        {ctx.tenants.length > 1 && (
          <form action={switchTenantAction} className="flex gap-2">
            <select
              name="tenantId"
              defaultValue={ctx.tenantId}
              aria-label="Active tenant"
              className="rounded border border-slate-300 px-2 py-1 text-sm"
            >
              {ctx.tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.role})
                </option>
              ))}
            </select>
            <button type="submit" className="text-sm underline">
              Switch
            </button>
          </form>
        )}
        <form action={logoutAction}>
          <button type="submit" className="text-sm underline">
            Sign out
          </button>
        </form>
      </div>
    </header>
  );
}

import Link from 'next/link';
import { createProjectAction } from '@/app/actions';
import { buttonClass, Card, ErrorBanner } from '@/app/ui';
import { can } from '@/lib/authz';
import { listAuditLog, listProjects } from '@/server/projects';
import { getRequestContext } from '@/server/request-context';
import { Header } from './header';
import { ProjectFields } from './project-fields';

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const ctx = await getRequestContext();
  const { error } = await searchParams;
  const [projects, audit] = await Promise.all([listProjects(ctx), listAuditLog(ctx, 8)]);

  return (
    <>
      <Header ctx={ctx} />
      <ErrorBanner message={error} />

      {can(ctx.role, 'project:create') && (
        <Card title="New project">
          <form action={createProjectAction} className="space-y-4">
            <ProjectFields />
            <button type="submit" className={buttonClass}>
              Create project
            </button>
          </form>
        </Card>
      )}

      <Card title={`Projects (${projects.length})`}>
        {projects.length === 0 ? (
          <p className="text-sm text-slate-500">No projects yet.</p>
        ) : (
          <table className="w-full text-left text-sm" data-testid="projects-table">
            <thead className="text-slate-500">
              <tr>
                <th className="py-2">Name</th>
                <th>Status</th>
                <th>Updated</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((p) => (
                <tr key={p.id} className="border-t border-slate-100">
                  <td className="py-2">
                    {can(ctx.role, 'project:update') ? (
                      <Link href={`/projects/${p.id}`} className="underline">
                        {p.name}
                      </Link>
                    ) : (
                      p.name
                    )}
                  </td>
                  <td>{p.status}</td>
                  <td>{p.updatedAt.toISOString().slice(0, 16).replace('T', ' ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Card title="Recent activity">
        {audit.length === 0 ? (
          <p className="text-sm text-slate-500">Nothing yet.</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {audit.map((a) => (
              <li key={a.id}>
                <code>{a.action}</code> · {a.createdAt.toISOString().slice(0, 19).replace('T', ' ')}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

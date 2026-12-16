import Link from 'next/link';
import { notFound } from 'next/navigation';
import { deleteProjectAction, updateProjectAction } from '@/app/actions';
import { buttonClass, Card, ErrorBanner } from '@/app/ui';
import { can } from '@/lib/authz';
import { idSchema } from '@/lib/validation';
import { getProject } from '@/server/projects';
import { getRequestContext } from '@/server/request-context';
import { ProjectFields } from '../project-fields';

export default async function EditProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const [{ id }, { error }] = await Promise.all([params, searchParams]);
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) notFound();

  const ctx = await getRequestContext();
  // A project from another tenant is invisible under RLS, so it 404s here.
  const project = await getProject(ctx, parsedId.data);
  if (!project) notFound();

  return (
    <>
      <Link href="/projects" className="text-sm underline">
        ← Back to projects
      </Link>
      <h1 className="my-4 text-2xl font-bold">{project.name}</h1>
      <ErrorBanner message={error} />
      <Card title="Edit project">
        <form action={updateProjectAction.bind(null, project.id)} className="space-y-4">
          <ProjectFields project={project} />
          <button type="submit" className={buttonClass} disabled={!can(ctx.role, 'project:update')}>
            Save
          </button>
        </form>
      </Card>
      {can(ctx.role, 'project:delete') && (
        <form action={deleteProjectAction.bind(null, project.id)}>
          <button type="submit" className="text-sm text-red-700 underline">
            Delete project
          </button>
        </form>
      )}
    </>
  );
}

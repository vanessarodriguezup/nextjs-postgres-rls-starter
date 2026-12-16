import { inputClass } from '@/app/ui';
import { projectStatusEnum, type Project } from '@/db/schema';

export function ProjectFields({ project }: { project?: Project }) {
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-sm font-medium" htmlFor="name">
          Name
        </label>
        <input
          id="name"
          name="name"
          required
          maxLength={120}
          defaultValue={project?.name}
          className={inputClass}
        />
      </div>
      <div>
        <label className="block text-sm font-medium" htmlFor="description">
          Description
        </label>
        <textarea
          id="description"
          name="description"
          rows={2}
          maxLength={2000}
          defaultValue={project?.description}
          className={inputClass}
        />
      </div>
      <div>
        <label className="block text-sm font-medium" htmlFor="status">
          Status
        </label>
        <select
          id="status"
          name="status"
          defaultValue={project?.status ?? 'active'}
          className={inputClass}
        >
          {projectStatusEnum.enumValues.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

import { z } from 'zod';
import { projectStatusEnum } from '@/db/schema';

export const projectInputSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120, 'Name is too long'),
  description: z.string().trim().max(2000, 'Description is too long').default(''),
  status: z.enum(projectStatusEnum.enumValues).default('active'),
});

export type ProjectInput = z.infer<typeof projectInputSchema>;

export const idSchema = z.uuid();

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email('Enter a valid email')),
});

/** Turns FormData into a plain object, dropping empty optional fields. */
export function formToObject(form: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of form.entries()) {
    if (typeof value === 'string' && value !== '') out[key] = value;
  }
  return out;
}

export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'Invalid input';
}

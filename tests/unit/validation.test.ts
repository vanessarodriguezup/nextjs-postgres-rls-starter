import { describe, expect, it } from 'vitest';
import { diff } from '@/server/projects';
import { formToObject, loginSchema, projectInputSchema } from '@/lib/validation';

describe('projectInputSchema', () => {
  it('trims and applies defaults', () => {
    expect(projectInputSchema.parse({ name: '  Alpha  ' })).toEqual({
      name: 'Alpha',
      description: '',
      status: 'active',
    });
  });

  it.each([{}, { name: '   ' }, { name: 'x'.repeat(121) }, { name: 'ok', status: 'deleted' }])(
    'rejects %j',
    (input) => {
      expect(projectInputSchema.safeParse(input).success).toBe(false);
    },
  );
});

describe('loginSchema', () => {
  it('normalizes the email', () => {
    expect(loginSchema.parse({ email: ' Jane.Doe@Example.com ' }).email).toBe(
      'jane.doe@example.com',
    );
  });
});

describe('formToObject', () => {
  it('drops empty fields so defaults apply', () => {
    const form = new FormData();
    form.set('name', 'Alpha');
    form.set('description', '');
    expect(formToObject(form)).toEqual({ name: 'Alpha' });
  });
});

describe('diff', () => {
  it('reports only changed fields', () => {
    expect(
      diff(
        { name: 'A', description: 'same', status: 'active' },
        { name: 'B', description: 'same', status: 'active' },
      ),
    ).toEqual({ name: { from: 'A', to: 'B' } });
  });
});

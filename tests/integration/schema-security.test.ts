import { beforeAll, describe, expect, it } from 'vitest';
import { ownerRows } from './helpers';

/**
 * Guards against regressions in future migrations: a new table without RLS,
 * or a privilege change on app_user, fails CI here.
 */
interface TableInfo {
  name: string;
  rls: boolean;
  forced: boolean;
  owner: string;
  policies: number;
}

let tables: TableInfo[];

beforeAll(async () => {
  tables = await ownerRows<TableInfo>(`
    select c.relname as name, c.relrowsecurity as rls, c.relforcerowsecurity as forced,
           pg_get_userbyid(c.relowner) as owner,
           (select count(*)::int from pg_policies p
             where p.schemaname = 'public' and p.tablename = c.relname) as policies
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
    order by 1`);
});

describe('schema security invariants', () => {
  it('covers every table in the public schema', () => {
    expect(tables.map((t) => t.name)).toEqual([
      'audit_log',
      'memberships',
      'projects',
      'tenants',
      'users',
    ]);
  });

  it('every table has RLS enabled and forced, with at least one policy', () => {
    for (const t of tables) {
      expect({ table: t.name, rls: t.rls, forced: t.forced }).toEqual({
        table: t.name,
        rls: true,
        forced: true,
      });
      expect(t.policies, `${t.name} has no policies`).toBeGreaterThan(0);
    }
  });

  it('every tenant table has a NOT NULL uuid tenant_id', async () => {
    const cols = await ownerRows<{ table_name: string; data_type: string; is_nullable: string }>(`
      select table_name, data_type, is_nullable from information_schema.columns
      where table_schema = 'public' and column_name = 'tenant_id' order by table_name`);
    expect(cols).toEqual(
      ['audit_log', 'memberships', 'projects'].map((table_name) => ({
        table_name,
        data_type: 'uuid',
        is_nullable: 'NO',
      })),
    );
  });

  it('app_user owns nothing and cannot bypass RLS', async () => {
    expect(tables.every((t) => t.owner !== 'app_user')).toBe(true);
    const [role] = await ownerRows<Record<string, boolean>>(`
      select rolsuper, rolbypassrls, rolcreaterole, rolcreatedb, rolcanlogin
      from pg_roles where rolname = 'app_user'`);
    expect(role).toEqual({
      rolsuper: false,
      rolbypassrls: false,
      rolcreaterole: false,
      rolcreatedb: false,
      rolcanlogin: true,
    });
  });

  it('app_user has only the intended table privileges', async () => {
    const grants = await ownerRows<{ table_name: string; privs: string }>(`
      select table_name, string_agg(privilege_type, ',' order by privilege_type) as privs
      from information_schema.role_table_grants
      where grantee = 'app_user' and table_schema = 'public'
      group by table_name order by table_name`);
    expect(grants).toEqual([
      { table_name: 'audit_log', privs: 'INSERT,SELECT' },
      { table_name: 'memberships', privs: 'SELECT' },
      { table_name: 'projects', privs: 'DELETE,INSERT,SELECT,UPDATE' },
      { table_name: 'tenants', privs: 'SELECT' },
      { table_name: 'users', privs: 'SELECT' },
    ]);
  });
});

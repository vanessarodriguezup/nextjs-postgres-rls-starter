-- Row-level security: the database, not app code, enforces tenant isolation.
--
-- Model
--   * Migrations run as the table owner. The app connects as `app_user`, which
--     owns nothing, has NOBYPASSRLS, and only gets the grants below.
--   * Every table has RLS ENABLED and FORCED (FORCE also applies policies to
--     the table owner, should a non-superuser owner ever be used by mistake).
--   * Reads on tenant tables: tenant_id = current_tenant_id().
--   * Writes on tenant tables additionally check the caller's role in that
--     tenant, so a bug in app-level role checks still cannot let a viewer write.
--   * Calls are wrapped in (SELECT ...) so Postgres evaluates them once per
--     statement (an InitPlan) instead of once per row.

-- 1. Runtime role ------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
    CREATE ROLE app_user NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT;
  END IF;
END
$$;
--> statement-breakpoint

GRANT USAGE ON SCHEMA public TO app_user;
--> statement-breakpoint
GRANT SELECT ON users, tenants, memberships TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON projects TO app_user;
--> statement-breakpoint
-- The audit log is append-only for the app: no UPDATE or DELETE grant.
GRANT SELECT, INSERT ON audit_log TO app_user;
--> statement-breakpoint

-- 2. Role of the current user in the current tenant ---------------------------
CREATE OR REPLACE FUNCTION current_member_role() RETURNS member_role
  LANGUAGE sql STABLE
  AS $$
    SELECT m.role
    FROM memberships m
    WHERE m.tenant_id = current_tenant_id()
      AND m.user_id = current_app_user_id()
  $$;
--> statement-breakpoint

-- 3. Pre-authentication lookups ---------------------------------------------
-- Login happens before any user context exists, so RLS would hide every user.
-- These SECURITY DEFINER functions expose exactly one narrow question
-- ("which user id has this email / external id?") and nothing else.
CREATE OR REPLACE FUNCTION find_user_id_by_email(p_email text) RETURNS uuid
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$ SELECT id FROM users WHERE email = lower(trim(p_email)) $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION find_user_id_by_external_auth_id(p_external_id text) RETURNS uuid
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$ SELECT id FROM users WHERE external_auth_id = p_external_id $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION find_user_id_by_email(text), find_user_id_by_external_auth_id(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION find_user_id_by_email(text), find_user_id_by_external_auth_id(text) TO app_user;
--> statement-breakpoint

-- 4. Enable and force RLS everywhere -----------------------------------------
ALTER TABLE users       ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE users       FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE tenants     ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE tenants     FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE memberships FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE projects    ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE projects    FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE audit_log   ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE audit_log   FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

-- 5. Policies ----------------------------------------------------------------

-- users: yourself, plus people who share the active tenant.
CREATE POLICY users_select ON users FOR SELECT
  USING (
    id = (SELECT current_app_user_id())
    OR EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.user_id = users.id AND m.tenant_id = (SELECT current_tenant_id())
    )
  );
--> statement-breakpoint

-- memberships: your own (to build the tenant switcher) and the active tenant's.
CREATE POLICY memberships_select ON memberships FOR SELECT
  USING (
    tenant_id = (SELECT current_tenant_id())
    OR user_id = (SELECT current_app_user_id())
  );
--> statement-breakpoint

-- tenants: only tenants you belong to.
CREATE POLICY tenants_select ON tenants FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.tenant_id = tenants.id AND m.user_id = (SELECT current_app_user_id())
    )
  );
--> statement-breakpoint

-- projects
CREATE POLICY projects_select ON projects FOR SELECT
  USING (tenant_id = (SELECT current_tenant_id()));
--> statement-breakpoint
CREATE POLICY projects_insert ON projects FOR INSERT
  WITH CHECK (
    tenant_id = (SELECT current_tenant_id())
    AND (SELECT current_member_role()) IN ('owner', 'member')
  );
--> statement-breakpoint
CREATE POLICY projects_update ON projects FOR UPDATE
  USING (
    tenant_id = (SELECT current_tenant_id())
    AND (SELECT current_member_role()) IN ('owner', 'member')
  )
  WITH CHECK (tenant_id = (SELECT current_tenant_id()));
--> statement-breakpoint
CREATE POLICY projects_delete ON projects FOR DELETE
  USING (
    tenant_id = (SELECT current_tenant_id())
    AND (SELECT current_member_role()) = 'owner'
  );
--> statement-breakpoint

-- audit_log: tenant-scoped reads; inserts must be attributed to the caller.
CREATE POLICY audit_log_select ON audit_log FOR SELECT
  USING (tenant_id = (SELECT current_tenant_id()));
--> statement-breakpoint
CREATE POLICY audit_log_insert ON audit_log FOR INSERT
  WITH CHECK (
    tenant_id = (SELECT current_tenant_id())
    AND actor_user_id = (SELECT current_app_user_id())
  );

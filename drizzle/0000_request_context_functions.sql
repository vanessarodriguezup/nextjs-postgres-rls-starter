-- Request context helpers.
--
-- The app binds the active tenant and user to each transaction with
--   select set_config('app.tenant_id', '<uuid>', true)  -- true = transaction-local
-- These functions read those settings back for column defaults and RLS policies.
--
-- `current_setting(name, true)` returns NULL when the setting was never defined
-- and '' when it was defined earlier on the same pooled connection and then
-- reset at transaction end. `nullif(..., '')` maps both cases to NULL, and
-- `tenant_id = NULL` is never true, so a missing context matches zero rows
-- (fail closed) instead of raising a cast error.

CREATE OR REPLACE FUNCTION current_tenant_id() RETURNS uuid
  LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.tenant_id', true), '')::uuid $$;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION current_app_user_id() RETURNS uuid
  LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.user_id', true), '')::uuid $$;

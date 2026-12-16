# nextjs-postgres-rls-starter

[![CI](https://github.com/vanessarodriguezup/nextjs-postgres-rls-starter/actions/workflows/ci.yml/badge.svg)](https://github.com/vanessarodriguezup/nextjs-postgres-rls-starter/actions/workflows/ci.yml)

Multi-tenant SaaS starter where **PostgreSQL row-level security** enforces tenant data isolation, so the database, not app code, keeps tenants apart.

## Why it exists

Most multi-tenant apps isolate tenants with a `where tenant_id = ?` on every query. One forgotten filter, one raw query or one new endpoint leaks another customer's data. This repo moves that guarantee into Postgres:

- The app connects as `app_user`, a role that **owns no tables and cannot bypass RLS**.
- Each request runs in a transaction bound to one tenant with `set_config('app.tenant_id', …, true)`.
- Policies on every table compare `tenant_id` with that setting. A query with no tenant bound sees **zero rows** (fail closed).
- Integration tests against a real Postgres prove all of the above, and a schema test fails CI if a future table ships without RLS.

## Architecture

```mermaid
flowchart LR
  B[Browser] -->|server action / RSC| N[Next.js 15 App Router]
  subgraph N[Next.js server]
    A[auth: Clerk or signed dev cookie] --> C[getRequestContext<br/>user + memberships + active tenant]
    C --> S[project service<br/>assertCan role]
    S --> W["withTenant(tenantId, fn)"]
  end
  W -->|"BEGIN<br/>set_config('app.tenant_id', …, true)<br/>set_config('app.user_id', …, true)<br/>queries…<br/>COMMIT"| P[(PostgreSQL 16)]
  subgraph P[PostgreSQL]
    R[role app_user<br/>NOBYPASSRLS, owns nothing] --> T[tables with<br/>ENABLE + FORCE RLS]
    T --> POL[policies:<br/>tenant_id = current_tenant_id&#40;&#41;<br/>writes also check member role]
  end
```

Request flow for "create project":

1. `getRequestContext()` resolves the user (Clerk, or the HMAC-signed dev cookie), then reads their memberships **as that user**, so RLS returns only their tenants. The active-tenant cookie only picks one of those.
2. `createProject()` checks the role in app code (`assertCan`) for a fast, friendly error.
3. `withTenant()` opens a transaction, binds tenant and user, inserts the project (with `tenant_id` filled by the column default `current_tenant_id()`) and writes an `audit_log` row in the **same transaction**.
4. Postgres re-checks everything: the insert policy requires `tenant_id = current_tenant_id()` and a role of `owner` or `member`. The audit policy requires `actor_user_id = current_app_user_id()`.

### Data model

| Table         | Scope       | `app_user` grants              | Read policy                                    | Write policy                                |
| ------------- | ----------- | ------------------------------ | ---------------------------------------------- | ------------------------------------------- |
| `users`       | global      | SELECT                         | yourself + members of the active tenant        | none (admin only)                           |
| `tenants`     | registry    | SELECT                         | tenants you are a member of                    | none (admin only)                           |
| `memberships` | `tenant_id` | SELECT                         | active tenant's members + your own memberships | none (admin only)                           |
| `projects`    | `tenant_id` | SELECT, INSERT, UPDATE, DELETE | `tenant_id = current_tenant_id()`              | insert/update: owner, member; delete: owner |
| `audit_log`   | `tenant_id` | SELECT, INSERT (append-only)   | `tenant_id = current_tenant_id()`              | insert only, attributed to the caller       |

The policies live in plain SQL in [`drizzle/0002_rls_policies.sql`](drizzle/0002_rls_policies.sql), with comments.

## Stack

| Concern        | Choice                                                              |
| -------------- | ------------------------------------------------------------------- |
| Framework      | Next.js 15 (App Router, Server Components, Server Actions)          |
| UI             | React 19, Tailwind CSS 4                                            |
| Language       | TypeScript (`strict`, `noUncheckedIndexedAccess`)                   |
| Database       | PostgreSQL 16 (Docker Compose locally, service container in CI)     |
| ORM/migrations | Drizzle ORM + drizzle-kit (generated schema + hand-written RLS SQL) |
| Validation     | zod                                                                 |
| Auth           | Clerk when keys are set; otherwise a signed cookie "dev login"      |
| Tests          | Vitest (unit + integration against real Postgres), Playwright       |
| Tooling        | pnpm, ESLint (typed rules), Prettier, GitHub Actions                |

## Run locally

Prerequisites: Node 22+, pnpm 9, Docker.

```bash
# 1. Install dependencies
pnpm install

# 2. Configure environment (all values are local, fake defaults)
cp .env.example .env

# 3. Start Postgres 16
docker compose up -d

# 4. Create tables, the app_user role, RLS policies; then seed demo data
pnpm db:migrate
pnpm db:seed

# 5. Start the app
pnpm dev
```

Open http://localhost:3000 and sign in with a seeded email (no password in dev-login mode):

| Tenant             | Owner                                | Member                            | Viewer                              |
| ------------------ | ------------------------------------ | --------------------------------- | ----------------------------------- |
| Acme Corp          | `jane.doe@acme.example.com`          | `john.smith@acme.example.com`     | `sam.viewer@acme.example.com`       |
| Blue Harbor Studio | `maria.lopez@blueharbor.example.com` | `alex.kim@blueharbor.example.com` | `robin.park@blueharbor.example.com` |

`pnpm db:reset` drops and rebuilds the local database.

### Using Clerk (optional)

Set `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` in `.env`. The login page then shows Clerk's sign-in, and dev login is disabled. Clerk identities map to local users through `users.external_auth_id`. Link one as the owner role:

```sql
update users set external_auth_id = 'user_xxx' where email = 'jane.doe@acme.example.com';
```

## Tests

```bash
pnpm test:unit         # no database needed
pnpm test              # unit + integration (needs `docker compose up -d`)
pnpm test:e2e          # Playwright smoke test (needs a migrated + seeded DB)
pnpm lint && pnpm typecheck
```

The integration suite creates a fresh `rls_starter_test` database on every run (migrations + seed), then connects as `app_user`:

- **Isolation:** tenant A gets 0 rows when it selects, updates or deletes tenant B rows by id. Inserting into tenant B, or moving a row to tenant B, is rejected by the policy. B's audit log, memberships, tenant row and users are invisible.
- **Fail closed:** with no context bound, every table returns zero rows. A user context with no tenant sees no tenant data. Settings do **not** leak to the next transaction on a reused pooled connection. Malformed ids are rejected before they reach SQL.
- **Roles in the database:** a viewer cannot insert or update and a member cannot delete, even when app-level checks are bypassed. The audit log rejects UPDATE and forged actors.
- **Schema invariants:** every public table has RLS enabled **and forced** with at least one policy. Every `tenant_id` is `uuid not null`. `app_user` owns nothing, has no `BYPASSRLS` and holds exactly the intended grants.

## Design decisions and tradeoffs

- **Transaction-local settings (`set_config(…, true)`), not `SET`.** Session-level settings survive on pooled connections and would hand one request's tenant to the next. Transaction-local settings vanish at commit or rollback, and a test proves it. The cost is that every tenant query runs inside a transaction, which is cheap in Postgres.
- **`nullif(current_setting('app.tenant_id', true), '')::uuid` in a helper function.** `current_setting` returns `NULL` if the setting was never set and `''` after a reset on a reused connection. Normalising both to `NULL` makes `tenant_id = NULL` match nothing (fail closed) instead of raising a cast error. Calls are wrapped as `(SELECT current_tenant_id())` so Postgres evaluates them once per statement, not per row.
- **A separate `app_user` role, plus `FORCE ROW LEVEL SECURITY`.** Table owners and superusers skip RLS. The app role owns nothing and has `NOBYPASSRLS`, and FORCE also covers a non-superuser owner if one is ever misconfigured as the app role. Migrations run as the owner; the `app_user` password is set by `db:migrate` from env, so no credential is ever committed.
- **Role checks in both places.** `assertCan()` in app code gives clear errors and shapes the UI. The RLS write policies enforce the same rules, so a missing check in a new server action cannot let a viewer write.
- **Pre-auth lookups via two narrow `SECURITY DEFINER` functions** (`find_user_id_by_email`, `find_user_id_by_external_auth_id`), not a privileged connection. They have a pinned `search_path` and `EXECUTE` revoked from `PUBLIC`.
- **Column default `tenant_id DEFAULT current_tenant_id()`.** App code never has to pass a tenant id on insert, so it cannot pass the wrong one.
- **Audit in the same transaction as the change**, not in a trigger. It is explicit and easy to read, and records the field-level diff. A trigger would also catch writes made outside the service layer; that is a reasonable next step.
- **Hand-written SQL for policies** next to Drizzle-generated DDL. Policies are the security boundary and are easier to review as SQL than through an ORM DSL.

## Known limitations / what I'd do next

- Dev login is passwordless by design, for local demos and tests only. It is disabled in production builds unless `ALLOW_DEV_LOGIN=true` (used only by the Playwright run).
- Clerk users must be linked to a local user by hand. Next step: a Clerk webhook that provisions users and an invitation flow for memberships.
- No UI for tenant or membership management (seed and SQL only).
- RLS adds a membership lookup to write policies. At high write volume, benchmark it and consider caching the role in another transaction-local setting.
- Next steps: per-tenant rate limits, an audit trigger for out-of-band writes, and `pgTAP` tests for the policies.

## License

[MIT](LICENSE)

/**
 * Integration tests run against a dedicated database (`rls_starter_test`) in
 * the same Postgres server as local development, recreated on every run.
 *
 * TEST_ADMIN_DATABASE_URL must point to a superuser connection; the defaults
 * match docker-compose.yml.
 */
export const TEST_DB_NAME = 'rls_starter_test';

export function testDatabaseEnv() {
  const admin = new URL(
    process.env.TEST_ADMIN_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/postgres',
  );
  const password = process.env.APP_DB_PASSWORD ?? 'app_user_local_password';

  const owner = new URL(admin);
  owner.pathname = `/${TEST_DB_NAME}`;

  const app = new URL(owner);
  app.username = 'app_user';
  app.password = password;

  return {
    TEST_ADMIN_DATABASE_URL: admin.toString(),
    TEST_OWNER_DATABASE_URL: owner.toString(),
    DATABASE_URL: app.toString(),
    APP_DB_PASSWORD: password,
  };
}

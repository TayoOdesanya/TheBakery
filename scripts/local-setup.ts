import { existsSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { adaptRoles, localBootstrap } from '../src/lib/local/schema';
async function setup() {
  if (process.env.NODE_ENV === 'production')
    throw new Error('Local setup is disabled in production.');
  const settings = existsSync('.env.local') ? parseEnv(readFileSync('.env.local', 'utf8')) : {};
  const legacy = existsSync('backend/.env') ? parseEnv(readFileSync('backend/.env', 'utf8')) : {};
  const raw =
    process.env.LOCAL_DATABASE_URL ||
    settings.LOCAL_DATABASE_URL ||
    process.env.DATABASE_URL ||
    legacy.DATABASE_URL;
  if (!raw)
    throw new Error('Set LOCAL_DATABASE_URL to your local PostgreSQL connection before setup.');
  const target = new URL(raw);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(target.hostname))
    throw new Error('Only PostgreSQL on this computer is allowed.');
  target.pathname = '/bakery_local';
  target.searchParams.delete('schema');
  const adminUrl = new URL(target);
  adminUrl.pathname = '/postgres';
  const admin = new pg.Client({ connectionString: adminUrl.toString() });
  await admin.connect();
  try {
    if (!(await admin.query("select 1 from pg_database where datname='bakery_local'")).rowCount)
      await admin.query('create database bakery_local');
    for (const role of [
      'bakery_local_anon',
      'bakery_local_authenticated',
      'bakery_local_service',
    ]) {
      if (!(await admin.query('select 1 from pg_roles where rolname=$1', [role])).rowCount)
        await admin.query(
          `create role ${role} nologin ${role.endsWith('_service') ? 'bypassrls' : ''}`
        );
    }
  } finally {
    await admin.end();
  }
  const db = new pg.Client({ connectionString: target.toString() });
  await db.connect();
  try {
    await db.query('begin');
    await db.query(localBootstrap);
    for (const name of readdirSync('supabase/migrations')
      .filter((f) => f.endsWith('.sql'))
      .sort()) {
      if ((await db.query('select 1 from local_dev.migrations where name=$1', [name])).rowCount)
        continue;
      await db.query(adaptRoles(readFileSync(`supabase/migrations/${name}`, 'utf8')));
      await db.query('insert into local_dev.migrations(name) values($1)', [name]);
    }
    if (!(await db.query('select 1 from public.products limit 1')).rowCount)
      await db.query(readFileSync('supabase/seed.sql', 'utf8'));
    for (const [email, name, staff] of [
      ['customer@bakery.test', 'Local customer', false],
      ['admin@bakery.test', 'Local administrator', true],
    ] as const) {
      const result = await db.query(
        'insert into auth.users(email) values($1) on conflict(email) do update set email=excluded.email returning id',
        [email]
      );
      const id = result.rows[0].id;
      if (staff)
        await db.query(
          "insert into public.staff(user_id,role) values($1,'admin') on conflict(user_id) do nothing",
          [id]
        );
      else
        await db.query(
          "insert into public.customers(auth_user_id,email,name,status) values($1,$2,$3,'approved') on conflict(email) do nothing",
          [id, email, name]
        );
    }
    await db.query('commit');
  } catch (error) {
    await db.query('rollback');
    throw error;
  } finally {
    await db.end();
  }
  const values = {
    ...settings,
    BAKERY_RUNTIME: 'local',
    NEXT_PUBLIC_BAKERY_RUNTIME: 'local',
    NEXT_TELEMETRY_DISABLED: '1',
    LOCAL_DATABASE_URL: target.toString(),
    LOCAL_AUTH_SECRET: settings.LOCAL_AUTH_SECRET || randomBytes(32).toString('hex'),
    APP_URL: 'http://127.0.0.1:3000',
    PAYMENT_PROVIDER: 'simulated',
    ALLOW_SIMULATED_PAYMENTS: 'true',
    PAYMENT_WEBHOOK_SECRET: settings.PAYMENT_WEBHOOK_SECRET || randomBytes(32).toString('hex'),
  };
  writeFileSync(
    '.env.local',
    Object.entries(values)
      .map(([k, v]) => `${k}=${JSON.stringify(v)}`)
      .join('\n') + '\n',
    { mode: 0o600 }
  );
  console.log(
    'Local setup complete: dedicated bakery_local database, sample products and test accounts. Credentials were saved to .env.local without being printed. No containers or cloud services are used.'
  );
}
setup().catch((error) => {
  console.error(
    'Local setup failed:',
    error instanceof Error && !String(error.message).includes('postgresql:')
      ? error.message
      : 'Check local PostgreSQL credentials.'
  );
  process.exitCode = 1;
});

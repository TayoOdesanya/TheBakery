import { localPool } from '../src/lib/local/database';
try {
  const db = localPool();
  const result = await db.query(
    'select current_database() as database,(select count(*)::integer from public.products) as products,(select count(*)::integer from public.orders) as orders'
  );
  console.log('Local PostgreSQL:', result.rows[0]);
  console.log('Development inbox: http://127.0.0.1:3000/dev/inbox');
  await db.end();
} catch {
  console.error('Local database is unavailable. Run npm run local:setup with PostgreSQL running.');
  process.exitCode = 1;
}

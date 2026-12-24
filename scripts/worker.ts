import { createClient } from '@supabase/supabase-js';
import { runJobs } from '../src/lib/jobs/runner';
import { localMode } from '../src/lib/local/config';
import { localClient, localPool } from '../src/lib/local/database';
const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
  key = process.env.SUPABASE_SECRET_KEY;
if (!localMode() && (!url || !key))
  throw new Error('Run npm run local:setup before starting background tasks.');
const db = localMode()
  ? localClient(null, true)
  : createClient(url!, key!, { auth: { persistSession: false, autoRefreshToken: false } });
const capture = localMode()
  ? async (message: { to: string; subject: string; text: string }) => {
      await localPool().query(
        'insert into local_dev.inbox(recipient,subject,body) values($1,$2,$3)',
        [message.to, message.subject, message.text]
      );
    }
  : undefined;
async function run() {
  try {
    console.log('Background tasks:', await runJobs(db, capture));
  } catch {
    console.error('Background tasks failed. Check local database configuration.');
    if (!process.argv.includes('--watch')) process.exitCode = 1;
  }
}
if (process.argv.includes('--watch')) {
  let stopped = false;
  process.on('SIGINT', () => {
    stopped = true;
    process.exit(0);
  });
  while (!stopped) {
    await run();
    await new Promise((resolve) => setTimeout(resolve, 30000));
  }
} else {
  await run();
  if (localMode()) await localPool().end();
}

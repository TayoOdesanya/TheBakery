import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
try {
  // Capture keys without printing them to the terminal or chat.
  const output = JSON.parse(
    execFileSync(
      process.execPath,
      ['node_modules/supabase/dist/supabase.js', 'status', '-o', 'json'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
    )
  );
  const result = output.env || output;
  let content = existsSync('.env.local')
    ? readFileSync('.env.local', 'utf8')
    : readFileSync('.env.example', 'utf8');
  const values: Record<string, string> = {
    NEXT_PUBLIC_SUPABASE_URL: result.API_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: result.PUBLISHABLE_KEY || result.ANON_KEY,
    SUPABASE_SECRET_KEY: result.SECRET_KEY || result.SERVICE_ROLE_KEY,
  };
  if (!Object.values(values).every(Boolean)) throw new Error('Local keys missing');
  if (!['localhost', '127.0.0.1'].includes(new URL(values.NEXT_PUBLIC_SUPABASE_URL).hostname))
    throw new Error('Expected a local Supabase instance');
  for (const [key, value] of Object.entries(values)) {
    const line = `${key}=${value}`;
    content = new RegExp(`^${key}=.*$`, 'm').test(content)
      ? content.replace(new RegExp(`^${key}=.*$`, 'm'), () => line)
      : `${content}\n${line}\n`;
  }
  if (!/^PAYMENT_WEBHOOK_SECRET=.+$/m.test(content))
    content = content.replace(
      /^PAYMENT_WEBHOOK_SECRET=.*$/m,
      `PAYMENT_WEBHOOK_SECRET=${randomBytes(32).toString('hex')}`
    );
  writeFileSync('.env.local', content, { mode: 0o600 });
  console.log(
    'Local environment saved to .env.local. No keys were printed. Restart the development server if already running.'
  );
} catch {
  console.error(
    'Unable to read local Supabase status. Start Docker and run npm run db:start first.'
  );
  process.exitCode = 1;
}

import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { localPool, localClient } from './database';
import { assertLocalRequest, assertLocalRuntime } from './config';
import { emailSchema } from '@/lib/validation';
const cookieName = 'bakery-local-session';
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
function codeHash(email: string, kind: string, code: string) {
  const secret = process.env.LOCAL_AUTH_SECRET;
  if (!secret) throw new Error('Run npm run local:setup to create local credentials.');
  return createHmac('sha256', secret).update(`${email}:${kind}:${code}`).digest('hex');
}
export async function localIdentity() {
  assertLocalRuntime();
  const token = (await cookies()).get(cookieName)?.value;
  if (!token) return null;
  const { rows } = await localPool().query(
    `select u.id,u.email,s.aal from local_dev.sessions s join auth.users u on u.id=s.user_id where s.token_hash=$1 and s.expires_at>now()`,
    [hash(token)]
  );
  const session = rows[0];
  if (!session) return null;
  const aal = session.aal === 'aal2' ? ('aal2' as const) : ('aal1' as const);
  const db = localClient({ userId: session.id, aal });
  const [{ data: customer }, { data: staff }] = await Promise.all([
    db
      .from('customers')
      .select('id,email,name,status')
      .eq('auth_user_id', session.id)
      .maybeSingle(),
    db.from('staff').select('role,active').eq('user_id', session.id).maybeSingle(),
  ]);
  return { user: { id: session.id, email: session.email }, customer, staff, aal, db };
}
async function eligible(email: string) {
  const { rows } = await localPool().query(
    `select u.id,exists(select 1 from public.staff s where s.user_id=u.id and s.active) as staff from auth.users u where u.email=$1 and (exists(select 1 from public.customers c where c.auth_user_id=u.id and c.status='approved') or exists(select 1 from public.staff s where s.user_id=u.id and s.active))`,
    [email]
  );
  return rows[0];
}
async function limit(scope: string, value: string, max: number, seconds: number) {
  const { data, error } = await localClient(null, true).rpc('consume_rate_limit', {
    p_key: hash(`${scope}:${value}`),
    p_limit: max,
    p_seconds: seconds,
  });
  if (error) throw new Error('Local rate limiting unavailable');
  return data === true;
}
async function issue(email: string, kind: 'login' | 'mfa') {
  const code = String(randomInt(0, 1000000)).padStart(6, '0');
  const client = await localPool().connect();
  try {
    await client.query('begin');
    await client.query(
      `insert into local_dev.codes(email,kind,code_hash,expires_at) values($1,$2,$3,now()+interval '5 minutes') on conflict(email,kind) do update set code_hash=excluded.code_hash,attempts=0,expires_at=excluded.expires_at`,
      [email, kind, codeHash(email, kind, code)]
    );
    await client.query(`insert into local_dev.inbox(recipient,subject,body) values($1,$2,$3)`, [
      email,
      kind === 'login' ? 'Your local sign-in code' : 'Your local staff verification code',
      `LOCAL TEST ONLY. Your ${kind === 'login' ? 'sign-in' : 'simulated second-factor'} code is ${code}. It expires in five minutes. No email was sent.`,
    ]);
    await client.query('commit');
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}
async function consume(email: string, kind: string, code: string) {
  const client = await localPool().connect();
  try {
    await client.query('begin');
    const { rows } = await client.query(
      'select * from local_dev.codes where email=$1 and kind=$2 for update',
      [email, kind]
    );
    const row = rows[0];
    if (!row || new Date(row.expires_at).getTime() <= Date.now() || row.attempts >= 5) {
      await client.query('commit');
      return false;
    }
    await client.query(
      'update local_dev.codes set attempts=attempts+1 where email=$1 and kind=$2',
      [email, kind]
    );
    const expected = Buffer.from(row.code_hash, 'hex'),
      actual = Buffer.from(codeHash(email, kind, code), 'hex');
    const valid = expected.length === actual.length && timingSafeEqual(expected, actual);
    if (valid)
      await client.query('delete from local_dev.codes where email=$1 and kind=$2', [email, kind]);
    await client.query('commit');
    return valid;
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}
export async function handleLocalAuth(
  request: Request,
  input: Record<string, unknown>
): Promise<{ data: unknown; status?: number }> {
  assertLocalRequest(request);
  const store = await cookies();
  if (input.action === 'logout') {
    const token = store.get(cookieName)?.value;
    if (token)
      await localPool().query('delete from local_dev.sessions where token_hash=$1', [hash(token)]);
    store.delete(cookieName);
    return { data: { ok: true } };
  }
  if (input.action === 'mfa_send' || input.action === 'mfa_verify') {
    const actor = await localIdentity();
    if (!actor?.staff?.active) return { data: { error: 'Staff sign-in required.' }, status: 403 };
    if (input.action === 'mfa_send') {
      if (await limit('local-mfa-send', actor.user.email, 1, 60))
        await issue(actor.user.email, 'mfa');
      return {
        data: { message: 'A local staff verification code is available in the development inbox.' },
      };
    }
    const code = z
      .string()
      .regex(/^\d{6}$/)
      .parse(input.code);
    if (!(await consume(actor.user.email, 'mfa', code)))
      return { data: { error: 'The code is invalid or expired.' }, status: 400 };
    await localPool().query("update local_dev.sessions set aal='aal2' where token_hash=$1", [
      hash(store.get(cookieName)!.value),
    ]);
    return { data: { ok: true } };
  }
  const email = emailSchema.parse(input.email);
  if (input.action === 'send') {
    const start = Date.now();
    if (await limit('local-login-send', email, 1, 60)) {
      if (await eligible(email)) await issue(email, 'login');
    }
    await new Promise((resolve) => setTimeout(resolve, Math.max(0, 300 - (Date.now() - start))));
    return {
      data: {
        message:
          'If this email is approved, a code is available in the local development inbox. It expires in five minutes.',
      },
    };
  }
  if (input.action === 'verify') {
    const code = z
      .string()
      .regex(/^\d{6}$/)
      .parse(input.code);
    if (!(await limit('local-login-verify', email, 5, 300)))
      return { data: { error: 'Too many attempts. Please wait five minutes.' }, status: 429 };
    if (!(await consume(email, 'login', code)))
      return { data: { error: 'The code is invalid or expired.' }, status: 400 };
    const user = await eligible(email);
    if (!user) return { data: { error: 'Unable to sign in with these details.' }, status: 403 };
    const previous = store.get(cookieName)?.value;
    if (previous)
      await localPool().query('delete from local_dev.sessions where token_hash=$1', [
        hash(previous),
      ]);
    const token = randomBytes(32).toString('hex');
    await localPool().query(
      "insert into local_dev.sessions(token_hash,user_id,expires_at) values($1,$2,now()+interval '12 hours')",
      [hash(token), user.id]
    );
    store.set(cookieName, token, {
      httpOnly: true,
      sameSite: 'strict',
      secure: false,
      path: '/',
      maxAge: 43200,
    });
    return { data: { ok: true, staff: user.staff } };
  }
  return { data: { error: 'Invalid authentication action.' }, status: 400 };
}
export async function approveLocalCustomer(email: string, name: string, actorId: string) {
  const client = await localPool().connect();
  try {
    await client.query('begin');
    const { rows } = await client.query(
      'insert into auth.users(email) values($1) on conflict(email) do update set email=excluded.email returning id',
      [email]
    );
    const record = await client.query(
      "insert into public.customers(email,name,auth_user_id,status) values($1,$2,$3,'approved') on conflict(email) do nothing returning id",
      [email, name, rows[0].id]
    );
    if (!record.rowCount)
      throw new Error('This customer already exists. Use the account status controls.');
    await client.query(
      "insert into public.audit_log(actor_id,action,entity_id) values($1,'customer.approved',$2)",
      [actorId, record.rows[0].id]
    );
    await client.query('commit');
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}

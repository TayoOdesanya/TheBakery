import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { publicConfig } from './config';
import { localMode } from '@/lib/local/config';
import { localClient } from '@/lib/local/database';
import { localIdentity } from '@/lib/local/auth';
export async function sessionClient() {
  if (localMode()) {
    const actor = await localIdentity();
    return localClient(actor ? { userId: actor.user.id, aal: actor.aal } : null);
  }
  const { url, key } = publicConfig();
  const store = await cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (values) => {
        try {
          values.forEach(({ name, value, options }) =>
            store.set(name, value, {
              ...options,
              sameSite: 'lax',
              secure: process.env.NODE_ENV === 'production',
            })
          );
        } catch {
          /* Server components cannot write cookies. Routes refresh the session. */
        }
      },
    },
  });
}
export function serviceClient() {
  if (localMode()) return localClient(null, true);
  const { url } = publicConfig();
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error('Supabase server credentials are not configured');
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

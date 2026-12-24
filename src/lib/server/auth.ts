import 'server-only';
import { sessionClient } from '@/lib/supabase/server';
import { isConfigured } from '@/lib/supabase/config';
import { localMode } from '@/lib/local/config';
import { localIdentity } from '@/lib/local/auth';
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}
export async function identity() {
  if (!isConfigured()) return null;
  if (localMode()) return localIdentity();
  const db = await sessionClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) return null;
  const [{ data: customer }, { data: staff }, { data: assurance }] = await Promise.all([
    db.from('customers').select('id,email,name,status').eq('auth_user_id', user.id).maybeSingle(),
    db.from('staff').select('role,active').eq('user_id', user.id).maybeSingle(),
    db.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);
  return { user, customer, staff, aal: assurance?.currentLevel ?? 'aal1', db };
}
export async function requireCustomer() {
  const actor = await identity();
  if (!actor) throw new HttpError(401, 'Please sign in to continue.');
  if (actor.customer?.status !== 'approved')
    throw new HttpError(403, 'Your account is not currently approved for ordering.');
  return actor;
}
export async function requireStaff(adminOnly = false) {
  const actor = await identity();
  if (!actor) throw new HttpError(401, 'Please sign in to continue.');
  if (!actor.staff?.active || (adminOnly && actor.staff.role !== 'admin'))
    throw new HttpError(403, 'Staff access required.');
  if (actor.aal !== 'aal2')
    throw new HttpError(403, 'Complete administrator MFA before continuing.');
  return actor;
}

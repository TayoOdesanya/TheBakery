import { createClient } from '@supabase/supabase-js';
const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
  key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key || !['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname))
  throw new Error('This script may only provision accounts in a local Supabase instance.');
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
async function user(email: string) {
  const { data, error } = await db.auth.admin.listUsers({ perPage: 1000 });
  if (error) throw error;
  const existing = data.users.find((u) => u.email === email);
  if (existing) return existing;
  const result = await db.auth.admin.createUser({ email, email_confirm: true });
  if (result.error) throw result.error;
  return result.data.user;
}
async function main() {
  const customerEmail = process.env.LOCAL_CUSTOMER_EMAIL || 'customer@bakery.test';
  const adminEmail = process.env.LOCAL_ADMIN_EMAIL || 'admin@bakery.test';
  const customer = await user(customerEmail),
    admin = await user(adminEmail);
  const c = await db.from('customers').upsert(
    {
      email: customerEmail,
      auth_user_id: customer.id,
      name: 'Local customer',
      status: 'approved',
    },
    { onConflict: 'email' }
  );
  if (c.error) throw c.error;
  const s = await db.from('staff').upsert({ user_id: admin.id, role: 'admin', active: true });
  if (s.error) throw s.error;
  console.log(
    'Local customer and staff accounts are ready. Sign in with the configured LOCAL_CUSTOMER_EMAIL or LOCAL_ADMIN_EMAIL. Read OTPs in the local email inbox. Staff must enrol MFA.'
  );
}
main().catch(() => {
  console.error('Local provisioning failed. Start Supabase and check the local configuration.');
  process.exitCode = 1;
});

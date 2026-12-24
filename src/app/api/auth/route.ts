import { z } from 'zod';
import { api, body, json } from '@/lib/server/http';
import { identity } from '@/lib/server/auth';
import { serviceClient, sessionClient } from '@/lib/supabase/server';
import { isConfigured } from '@/lib/supabase/config';
import { emailSchema } from '@/lib/validation';
import { rateLimit, requestIp } from '@/lib/server/rate-limit';
import { localMode } from '@/lib/local/config';
import { handleLocalAuth } from '@/lib/local/auth';
export const GET = api(async () => {
  const actor = await identity();
  return json({
    user: actor
      ? { email: actor.user.email, customer: actor.customer, staff: actor.staff, aal: actor.aal }
      : null,
    configured: isConfigured(),
    local: localMode(),
  });
});
export const POST = api(async (request) => {
  if (!isConfigured())
    return json({ error: 'Run npm run local:setup to configure local development services.' }, 503);
  const input = await body(request);
  if (localMode()) {
    const result = await handleLocalAuth(request, input);
    return json(result.data, result.status);
  }
  if (input.action === 'logout') {
    await (await sessionClient()).auth.signOut();
    return json({ ok: true });
  }
  const email = emailSchema.parse(input.email);
  const db = await sessionClient();
  if (input.action === 'send') {
    const generic = {
      message:
        'If this email is approved, a verification code has been sent. It expires in five minutes.',
    };
    const started = Date.now();
    const allowed = await rateLimit('otp-email', email, 1, 60);
    const ipAllowed = await rateLimit('otp-send-ip', requestIp(request), 20, 300);
    if (allowed && ipAllowed) {
      const service = serviceClient();
      const { data: customer } = await service
        .from('customers')
        .select('auth_user_id,status')
        .eq('email', email)
        .maybeSingle();
      // Staff may sign in without a customer record. Do not expose this distinction.
      let staff = false;
      if (customer?.status !== 'approved') {
        const { data: isStaff } = await service.rpc('is_staff_email', { p_email: email });
        staff = isStaff === true;
      }
      if (customer?.status === 'approved' || staff)
        await db.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
    }
    await new Promise((resolve) => setTimeout(resolve, Math.max(0, 700 - (Date.now() - started))));
    return json(generic);
  }
  if (input.action === 'verify') {
    const token = z
      .string()
      .regex(/^\d{6}$/)
      .parse(input.code);
    if (
      !(await rateLimit('otp-verify-email', email, 5, 300)) ||
      !(await rateLimit('otp-verify-ip', requestIp(request), 30, 300))
    )
      return json(
        { error: 'Too many attempts. Please wait five minutes before trying again.' },
        429
      );
    const { error } = await db.auth.verifyOtp({ email, token, type: 'email' });
    if (error)
      return json({ error: 'The code is invalid or expired. Please request a new code.' }, 400);
    const actor = await identity();
    if (actor?.customer?.status !== 'approved' && !actor?.staff?.active) {
      await db.auth.signOut();
      return json({ error: 'Unable to sign in with these details.' }, 403);
    }
    return json({ ok: true, staff: !!actor?.staff?.active });
  }
  return json({ error: 'Invalid authentication action.' }, 400);
}, true);

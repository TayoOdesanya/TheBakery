import 'server-only';
import { createHash } from 'node:crypto';
import { serviceClient } from '@/lib/supabase/server';
export async function rateLimit(scope: string, value: string, limit: number, seconds: number) {
  const key = createHash('sha256').update(`${scope}:${value}`).digest('hex');
  const { data, error } = await serviceClient().rpc('consume_rate_limit', {
    p_key: key,
    p_limit: limit,
    p_seconds: seconds,
  });
  if (error) throw new Error('Rate limiting unavailable');
  return data === true;
}
// Do not trust arbitrary forwarded IPs on a server without an explicitly configured proxy.
export function requestIp(request: Request) {
  return process.env.TRUST_PROXY === 'true'
    ? request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown'
    : 'local';
}

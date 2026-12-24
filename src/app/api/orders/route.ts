import { z } from 'zod';
import { api, body, dbCheck, json } from '@/lib/server/http';
import { requireCustomer } from '@/lib/server/auth';
export const GET = api(async () => {
  const { db } = await requireCustomer();
  const { data, error } = await db
    .from('orders')
    .select('*,order_items(*),payment_attempts(*),order_status_history(*)')
    .order('created_at', { ascending: false });
  dbCheck(error);
  return json({ orders: data });
});
export const POST = api(async (request) => {
  const { db } = await requireCustomer();
  const input = z
    .object({
      orderId: z.uuid(),
      kind: z.enum(['cancellation', 'refund']),
      reason: z.string().trim().min(5).max(1000),
    })
    .parse(await body(request));
  const { data, error } = await db.rpc('request_order_review', {
    p_order: input.orderId,
    p_kind: input.kind,
    p_reason: input.reason,
  });
  dbCheck(error);
  return json({ requestId: data });
}, true);

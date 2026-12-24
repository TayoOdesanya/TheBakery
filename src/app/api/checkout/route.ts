import { api, body, dbCheck, json } from '@/lib/server/http';
import { requireCustomer } from '@/lib/server/auth';
import { checkoutSchema } from '@/lib/validation';
export const POST = api(async (request) => {
  const actor = await requireCustomer();
  const input = checkoutSchema.parse(await body(request));
  const { data, error } = await actor.db.rpc('create_order', {
    p_items: input.items,
    p_address: input.address,
    p_date: input.deliveryDate,
    p_key: input.idempotencyKey,
  });
  dbCheck(error);
  return json({ orderId: data }, 201);
}, true);

import { validSignature } from '@/lib/payments/signature';
import { api, json } from '@/lib/server/http';
import { HttpError } from '@/lib/server/auth';
import { paymentEventSchema, simulationEnabled } from '@/lib/payments/provider';
import { applyPaymentEvent } from '@/lib/server/payments';
export const POST = api(async (request) => {
  if (!simulationEnabled()) throw new HttpError(404, 'Not found.');
  const secret = process.env.PAYMENT_WEBHOOK_SECRET;
  if (!secret) throw new HttpError(503, 'The local webhook secret has not been configured.');
  const raw = await request.text();
  if (raw.length > 65536) throw new HttpError(413, 'Request too large.');
  const signature = request.headers.get('x-bakery-signature') || '';
  if (!validSignature(raw, signature, secret)) throw new HttpError(401, 'Invalid signature.');
  const event = paymentEventSchema.parse(JSON.parse(raw));
  return json({ result: await applyPaymentEvent(event) });
});

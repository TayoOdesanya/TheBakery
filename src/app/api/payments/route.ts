import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { api, body, dbCheck, json } from '@/lib/server/http';
import { requireCustomer, HttpError } from '@/lib/server/auth';
import { serviceClient } from '@/lib/supabase/server';
import { simulationEnabled } from '@/lib/payments/provider';
import { applyPaymentEvent } from '@/lib/server/payments';
export const POST = api(async (request) => {
  const actor = await requireCustomer();
  if (!simulationEnabled())
    throw new HttpError(
      503,
      'Live payments are not configured. Simulation is available only in local development.'
    );
  const input = z
    .object({
      orderId: z.uuid().optional(),
      paymentId: z.uuid().optional(),
      outcome: z.enum(['confirmed', 'partial', 'overpaid', 'failed']).optional(),
    })
    .parse(await body(request));
  if (input.orderId) {
    const { data, error } = await serviceClient().rpc('begin_simulated_payment', {
      p_order: input.orderId,
      p_customer: actor.customer!.id,
    });
    dbCheck(error);
    return json({ checkoutUrl: `/pay/${data}` });
  }
  if (!input.paymentId || !input.outcome) throw new HttpError(400, 'Choose a simulation outcome.');
  const { data: payment, error } = await actor.db
    .from('payment_attempts')
    .select('*')
    .eq('id', input.paymentId)
    .single();
  dbCheck(error);
  if (!payment || payment.provider !== 'simulated')
    throw new HttpError(404, 'Test payment not found.');
  // Simulate only test asset amounts. Never use floating point to validate real crypto.
  const base = payment.amount_pence;
  const actual =
    input.outcome === 'partial' ? base - 1 : input.outcome === 'overpaid' ? base + 1 : base;
  const result = await applyPaymentEvent({
    paymentId: payment.id,
    reference: payment.provider_reference,
    eventId: randomUUID(),
    status: input.outcome === 'overpaid' ? 'confirmed' : input.outcome,
    amountPence: base,
    currency: 'GBP',
    actualCrypto: `${Math.floor(actual / 100)}.${String(actual % 100).padStart(2, '0')}`,
    asset: 'TEST',
    network: 'simulation',
  });
  return json({ result, orderId: payment.order_id });
}, true);

import 'server-only';
import { serviceClient } from '@/lib/supabase/server';
import { paymentEventSchema, type PaymentEvent } from '@/lib/payments/provider';
import { dbCheck } from './http';
export async function applyPaymentEvent(event: PaymentEvent) {
  const e = paymentEventSchema.parse(event);
  const { data, error } = await serviceClient().rpc('apply_payment_event', {
    p_payment: e.paymentId,
    p_reference: e.reference,
    p_event: e.eventId,
    p_status: e.status,
    p_pence: e.amountPence,
    p_currency: e.currency,
    p_actual: e.actualCrypto,
    p_asset: e.asset,
    p_network: e.network,
    p_payload: e,
  });
  dbCheck(error);
  return data;
}

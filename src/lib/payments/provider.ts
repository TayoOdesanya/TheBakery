import { z } from 'zod';
import type { PaymentAttempt } from '@/lib/types';
export const paymentEventSchema = z.object({
  paymentId: z.uuid(),
  reference: z.string().min(1).max(200),
  eventId: z.string().min(1).max(200),
  status: z.enum(['pending', 'confirmed', 'partial', 'failed', 'expired', 'refunded']),
  amountPence: z.number().int().positive(),
  currency: z.literal('GBP'),
  actualCrypto: z.string().regex(/^\d{1,18}(\.\d{1,18})?$/),
  asset: z.string().min(1).max(20),
  network: z.string().min(1).max(50),
});
export type PaymentEvent = z.infer<typeof paymentEventSchema>;
export interface PaymentProvider {
  name: string;
  checkout(payment: PaymentAttempt): Promise<string>;
  reconcile(payment: PaymentAttempt): Promise<PaymentEvent | null>;
}
// No live provider is selected. TEST units have no monetary value.
export const simulatedProvider: PaymentProvider = {
  name: 'simulated',
  async checkout(payment) {
    return `/pay/${payment.id}`;
  },
  async reconcile() {
    return null;
  },
};
export function simulationEnabled() {
  return (
    process.env.NODE_ENV !== 'production' &&
    process.env.ALLOW_SIMULATED_PAYMENTS === 'true' &&
    process.env.PAYMENT_PROVIDER === 'simulated'
  );
}

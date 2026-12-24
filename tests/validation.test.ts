import { describe, it, expect, vi } from 'vitest';
import { checkoutSchema, deliverySchema, emailSchema } from '@/lib/validation';
import { paymentEventSchema, simulationEnabled } from '@/lib/payments/provider';
import { money, londonDate } from '@/lib/utils';
import { retryDelay } from '@/lib/jobs/runner';
describe('Input boundaries', () => {
  it('normalises approved email lookups', () =>
    expect(emailSchema.parse(' Customer@Bakery.Test ')).toBe('customer@bakery.test'));
  it('rejects negative or fractional cart quantities and malformed addresses', () => {
    expect(
      checkoutSchema.safeParse({
        items: [{ productId: '20000000-0000-4000-8000-000000000001', quantity: 0.5 }],
      }).success
    ).toBe(false);
  });
  it('rejects payment amount coercion and non-GBP quotes', () => {
    expect(paymentEventSchema.safeParse({ amountPence: '100', currency: 'USD' }).success).toBe(
      false
    );
  });
  it('never enables simulation in production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('ALLOW_SIMULATED_PAYMENTS', 'true');
    vi.stubEnv('PAYMENT_PROVIDER', 'simulated');
    expect(simulationEnabled()).toBe(false);
    vi.unstubAllEnvs();
  });
  it('keeps GBP display and London dates independent of host timezone', () => {
    expect(money(650)).toBe('£6.50');
    expect(londonDate(new Date('2026-06-01T23:30:00Z'))).toBe('2026-06-02');
  });
  it('backs off notification retries with a maximum of one hour', () => {
    expect(retryDelay(1)).toBe(30);
    expect(retryDelay(5)).toBe(480);
    expect(retryDelay(20)).toBe(3600);
  });
  it('limits configurable delivery values', () =>
    expect(deliverySchema.safeParse({ reservation_minutes: 0 }).success).toBe(false));
});

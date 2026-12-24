import { createHmac } from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { validSignature } from '@/lib/payments/signature';
describe('Signed local webhook integration', () => {
  const raw = '{"eventId":"test-event"}',
    secret = 'test-only-secret';
  it('accepts the signed raw payload', () =>
    expect(
      validSignature(raw, createHmac('sha256', secret).update(raw).digest('hex'), secret)
    ).toBe(true));
  it('rejects a modified payload and malformed headers', () => {
    const signature = createHmac('sha256', secret).update(raw).digest('hex');
    expect(validSignature(`${raw} `, signature, secret)).toBe(false);
    expect(validSignature(raw, 'invalid', secret)).toBe(false);
    expect(validSignature(raw, signature, '')).toBe(false);
  });
});

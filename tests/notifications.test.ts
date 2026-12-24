import { describe, it, expect, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { runJobs } from '@/lib/jobs/runner';
function fakeDb(attempts = 1) {
  const updates: Record<string, unknown>[] = [];
  const filters: string[] = [];
  const filter = {
    eq: (key: string) => {
      filters.push(key);
      return filter;
    },
    then: (resolve: (value: { error: null }) => unknown) =>
      Promise.resolve({ error: null }).then(resolve),
  };
  const db = {
    rpc: vi.fn(async (name: string) => ({
      data:
        name === 'expire_reservations'
          ? 0
          : [
              {
                id: 'message',
                lock_token: 'lease',
                recipient: 'test@bakery.test',
                subject: 'Order',
                body: 'Confirmed',
                attempts,
              },
            ],
      error: null,
    })),
    from: (table: string) =>
      table === 'payment_attempts'
        ? {
            select: () => ({
              in: () => ({ order: () => ({ limit: async () => ({ data: [], error: null }) }) }),
            }),
          }
        : {
            update: (value: Record<string, unknown>) => {
              updates.push(value);
              return filter;
            },
          },
  };
  return { db: db as unknown as SupabaseClient, updates, filters };
}
describe('Persistent email retries', () => {
  it('acknowledges successful delivery against the current lease', async () => {
    const { db, updates, filters } = fakeDb();
    const send = vi.fn(async () => {});
    const result = await runJobs(db, send);
    expect(result.delivered).toBe(1);
    expect(send).toHaveBeenCalledOnce();
    expect(updates[0].status).toBe('sent');
    expect(filters).toContain('lock_token');
  });
  it('schedules failures for retry without leaking SMTP errors', async () => {
    const { db, updates } = fakeDb();
    const result = await runJobs(db, async () => {
      throw new Error('private SMTP details');
    });
    expect(result.failed).toBe(1);
    expect(updates[0].status).toBe('pending');
    expect(String(updates[0].last_error)).not.toContain('private');
  });
  it('stops automatic retry after five attempts', async () => {
    const { db, updates } = fakeDb(5);
    await runJobs(db, async () => {
      throw new Error('Unavailable');
    });
    expect(updates[0].status).toBe('failed');
  });
});

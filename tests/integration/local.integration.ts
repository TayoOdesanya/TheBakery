import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
  key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !key || !secret || !['localhost', '127.0.0.1'].includes(new URL(url).hostname))
  throw new Error(
    'Integration tests require local Supabase keys. Hosted projects are never allowed.'
  );
const service = createClient(url, secret, { auth: { persistSession: false } }),
  clients: SupabaseClient[] = [],
  users: string[] = [],
  customerIds: string[] = [];
const product = crypto.randomUUID(),
  date = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
let previousRules: Record<string, unknown> | null = null;
const address = {
  recipient: 'Integration Test',
  line1: '12 Test Street',
  line2: '',
  city: 'London',
  postcode: 'SW1A 1AA',
  phone: '07700 900000',
};
beforeAll(async () => {
  const rules = await service.from('delivery_rules').select('*').eq('id', true).single();
  if (rules.error) throw rules.error;
  previousRules = rules.data;
  const update = await service
    .from('delivery_rules')
    .update({
      enabled: true,
      postcode_prefixes: ['SW1'],
      delivery_days: [0, 1, 2, 3, 4, 5, 6],
      lead_days: 1,
      minimum_pence: 0,
    })
    .eq('id', true);
  if (update.error) throw update.error;
  for (let i = 0; i < 2; i++) {
    const email = `integration-${crypto.randomUUID()}@bakery.test`;
    const created = await service.auth.admin.createUser({ email, email_confirm: true });
    if (created.error) throw created.error;
    users.push(created.data.user.id);
    const customer = await service
      .from('customers')
      .insert({
        email,
        auth_user_id: created.data.user.id,
        status: 'approved',
        name: 'Integration test',
      })
      .select('id')
      .single();
    if (customer.error) throw customer.error;
    customerIds.push(customer.data.id);
    const link = await service.auth.admin.generateLink({ type: 'magiclink', email });
    if (link.error) throw link.error;
    const client = createClient(url!, key!, { auth: { persistSession: false } });
    const verified = await client.auth.verifyOtp({
      email,
      token: link.data.properties.email_otp,
      type: 'email',
    });
    if (verified.error) throw verified.error;
    clients.push(client);
  }
  const p = await service
    .from('products')
    .insert({ id: product, name: 'Integration-only loaf', price_pence: 1000, active: true });
  if (p.error) throw p.error;
  const s = await service
    .from('daily_stock')
    .insert({ product_id: product, delivery_date: date, quantity: 3 });
  if (s.error) throw s.error;
});
afterAll(async () => {
  // Clean up only rows belonging to this test's randomly generated accounts/product.
  const orders = await service.from('orders').select('id').in('customer_id', customerIds);
  const ids = orders.data?.map((o) => o.id) || [];
  if (ids.length) {
    for (const table of [
      'order_status_history',
      'order_requests',
      'notifications',
      'payment_attempts',
      'order_items',
    ])
      await service.from(table).delete().in('order_id', ids);
    await service.from('orders').delete().in('id', ids);
  }
  await service.from('daily_stock').delete().eq('product_id', product);
  await service.from('products').delete().eq('id', product);
  await service.from('customers').delete().in('id', customerIds);
  for (const id of users) await service.auth.admin.deleteUser(id);
  if (previousRules) await service.from('delivery_rules').update(previousRules).eq('id', true);
});
describe('Real local Supabase boundaries', () => {
  it('rejects public self-registration', async () => {
    const anonymous = createClient(url!, key!);
    const result = await anonymous.auth.signUp({
      email: `unapproved-${crypto.randomUUID()}@bakery.test`,
      password: crypto.randomUUID(),
    });
    expect(result.error).not.toBeNull();
  });
  it('serializes competing stock reservations across independent authenticated connections', async () => {
    const results = await Promise.all(
      clients.map((client) =>
        client.rpc('create_order', {
          p_items: [{ productId: product, quantity: 2 }],
          p_address: address,
          p_date: date,
          p_key: crypto.randomUUID(),
        })
      )
    );
    expect(results.filter((r) => !r.error)).toHaveLength(1);
    expect(results.filter((r) => r.error)).toHaveLength(1);
    const stock = await service
      .from('daily_stock')
      .select('reserved,sold')
      .eq('product_id', product)
      .single();
    expect(stock.data?.reserved).toBe(2);
    expect(stock.data?.sold).toBe(0);
  });
  it('blocks privileged RPC and cross-account order access', async () => {
    const privileged = await clients[0].rpc('expire_reservations');
    expect(privileged.error).not.toBeNull();
    const orders = await clients[0].from('orders').select('customer_id');
    expect(orders.error).toBeNull();
    expect(orders.data?.every((o) => o.customer_id === customerIds[0])).toBe(true);
  });
  it('immediately revokes ordering access for a suspended session', async () => {
    await service.from('customers').update({ status: 'suspended' }).eq('id', customerIds[0]);
    const result = await clients[0].rpc('create_order', {
      p_items: [{ productId: product, quantity: 1 }],
      p_address: address,
      p_date: date,
      p_key: crypto.randomUUID(),
    });
    expect(result.error?.message).toContain('Approved customer');
  });
});

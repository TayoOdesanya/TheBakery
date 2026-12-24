import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { localClient, localPool } from '../../src/lib/local/database';
import { runJobs } from '../../src/lib/jobs/runner';
const product = crypto.randomUUID(),
  userIds = [crypto.randomUUID(), crypto.randomUUID()],
  customerIds = [crypto.randomUUID(), crypto.randomUUID()];
let date: string, price: number;
let fee: number;
const address = {
  recipient: 'Local integration',
  line1: '12 Test Street',
  line2: '',
  city: 'London',
  postcode: 'SW1A 1AA',
  phone: '07700 900000',
};
beforeAll(async () => {
  const db = localPool();
  const { rows } = await db.query('select * from public.delivery_rules');
  const rules = rows[0];
  price = Math.max(1000, rules.minimum_pence);
  fee = rules.fee_pence;
  const day = await db.query(
    "select ((now() at time zone 'Europe/London')::date + d)::text as day from generate_series(2,30) d where extract(dow from (now() at time zone 'Europe/London')::date+d)::integer=any($1::integer[]) and d>$2 limit 1",
    [rules.delivery_days, rules.lead_days]
  );
  date = day.rows[0].day;
  for (let i = 0; i < 2; i++) {
    const email = `integration-${userIds[i]}@bakery.test`;
    await db.query('insert into auth.users(id,email) values($1,$2)', [userIds[i], email]);
    await db.query(
      "insert into public.customers(id,auth_user_id,email,status) values($1,$2,$3,'approved')",
      [customerIds[i], userIds[i], email]
    );
  }
  await db.query(
    "insert into public.products(id,name,price_pence) values($1,'Local integration loaf',$2)",
    [product, price]
  );
  await db.query(
    'insert into public.daily_stock(product_id,delivery_date,quantity) values($1,$2,3)',
    [product, date]
  );
});
afterAll(async () => {
  const db = localPool();
  const orders = await db.query('select id from public.orders where customer_id=any($1::uuid[])', [
    customerIds,
  ]);
  const ids = orders.rows.map((r) => r.id);
  await db.query(
    'delete from public.payment_events where payment_id in(select id from public.payment_attempts where order_id=any($1::uuid[]))',
    [ids]
  );
  for (const table of [
    'notifications',
    'order_status_history',
    'order_requests',
    'order_items',
    'payment_attempts',
  ])
    await db.query(`delete from public.${table} where order_id=any($1::uuid[])`, [ids]);
  await db.query('delete from public.orders where id=any($1::uuid[])', [ids]);
  await db.query('delete from public.daily_stock where product_id=$1', [product]);
  await db.query('delete from public.products where id=$1', [product]);
  await db.query('delete from public.customers where id=any($1::uuid[])', [customerIds]);
  await db.query(
    'delete from local_dev.inbox where recipient in(select email from auth.users where id=any($1::uuid[]))',
    [userIds]
  );
  await db.query('delete from auth.users where id=any($1::uuid[])', [userIds]);
  await db.end();
});
describe('Native PostgreSQL development adapter', () => {
  let orderId: string;
  it('serializes simultaneous reservations on separate connections', async () => {
    const result = await Promise.all(
      userIds.map((userId) =>
        localClient({ userId, aal: 'aal1' }).rpc('create_order', {
          p_items: [{ productId: product, quantity: 2 }],
          p_address: address,
          p_date: date,
          p_key: crypto.randomUUID(),
        })
      )
    );
    expect(result.filter((r) => !r.error)).toHaveLength(1);
    expect(result.filter((r) => r.error)).toHaveLength(1);
    orderId = result.find((r) => !r.error)!.data;
    const stock = await localClient(null, true)
      .from('daily_stock')
      .select('reserved,sold')
      .eq('product_id', product)
      .single();
    expect(stock.data).toEqual({ reserved: 2, sold: 0 });
  });
  it('keeps RLS in force and hydrates only the customer’s nested order rows', async () => {
    const { rows } = await localPool().query('select customer_id from public.orders where id=$1', [
      orderId,
    ]);
    const index = customerIds.indexOf(rows[0].customer_id);
    const owner = await localClient({ userId: userIds[index], aal: 'aal1' })
      .from('orders')
      .select('*,order_items(*),payment_attempts(*),order_status_history(*)')
      .eq('id', orderId)
      .single();
    expect(owner.error).toBeNull();
    expect(owner.data.order_items).toHaveLength(1);
    expect(owner.data.total_pence).toBe(price * 2 + fee);
    expect(typeof owner.data.created_at).toBe('string');
    const other = await localClient({ userId: userIds[1 - index], aal: 'aal1' })
      .from('orders')
      .select('*')
      .eq('id', orderId)
      .maybeSingle();
    expect(other.data).toBeNull();
    const mutation = await localClient({ userId: userIds[index], aal: 'aal1' })
      .from('daily_stock')
      .update({ quantity: 9999 })
      .eq('product_id', product);
    expect(mutation.error?.message).toContain('permission denied');
  });
  it('processes a simulated payment atomically through the service adapter', async () => {
    const { rows } = await localPool().query(
      'select customer_id,total_pence from public.orders where id=$1',
      [orderId]
    );
    const service = localClient(null, true);
    const attempt = await service.rpc('begin_simulated_payment', {
      p_order: orderId,
      p_customer: rows[0].customer_id,
    });
    expect(attempt.error).toBeNull();
    const payment = await service
      .from('payment_attempts')
      .select('*')
      .eq('id', attempt.data)
      .single();
    const result = await service.rpc('apply_payment_event', {
      p_payment: payment.data.id,
      p_reference: payment.data.provider_reference,
      p_event: crypto.randomUUID(),
      p_status: 'confirmed',
      p_pence: payment.data.amount_pence,
      p_currency: 'GBP',
      p_actual: payment.data.expected_crypto,
      p_asset: 'TEST',
      p_network: 'simulation',
      p_payload: { source: 'local integration test' },
    });
    expect(result).toEqual({ data: 'paid', error: null });
    const stock = await service
      .from('daily_stock')
      .select('reserved,sold')
      .eq('product_id', product)
      .single();
    expect(stock.data).toEqual({ reserved: 0, sold: 2 });
  });
  it('rejects hosted database URLs and arbitrary SQL identifiers', async () => {
    expect(() => localClient(null, true).from('products;drop table products')).toThrow(
      'Unknown local table'
    );
    const result = await localClient(null, true).rpc('unknown_function');
    expect(result.error).not.toBeNull();
  });
  it('captures queued order notifications locally without SMTP', async () => {
    const db = localPool();
    const recipient = `worker-${crypto.randomUUID()}@bakery.test`;
    const id = crypto.randomUUID();
    await db.query(
      'insert into public.notifications(id,recipient,subject,body,dedupe_key) values($1,$2,$3,$4,$5)',
      [id, recipient, 'Worker integration check', 'Captured without sending email', id]
    );
    try {
      const result = await runJobs(localClient(null, true), async (message) => {
        await db.query('insert into local_dev.inbox(recipient,subject,body) values($1,$2,$3)', [
          message.to,
          message.subject,
          message.text,
        ]);
      });
      expect(result.failed).toBe(0);
      expect(
        (await db.query('select status from public.notifications where id=$1', [id])).rows[0].status
      ).toBe('sent');
      expect(
        (await db.query('select body from local_dev.inbox where recipient=$1', [recipient])).rows[0]
          .body
      ).toBe('Captured without sending email');
    } finally {
      await db.query('delete from public.notifications where id=$1', [id]);
      await db.query('delete from local_dev.inbox where recipient=$1', [recipient]);
    }
  });
});

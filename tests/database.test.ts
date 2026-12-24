import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, beforeEach, describe, it, expect } from 'vitest';
let db: PGlite;
const user = '30000000-0000-4000-8000-000000000001',
  other = '30000000-0000-4000-8000-000000000002',
  customer = '40000000-0000-4000-8000-000000000001';
const product = '20000000-0000-4000-8000-000000000001';
const address = {
  recipient: 'Local Customer',
  line1: '12 Test Street',
  line2: '',
  city: 'London',
  postcode: 'SW1A 1AA',
  phone: '07700 900000',
};
async function scalar(sql: string, params: unknown[] = []) {
  return (await db.query<Record<string, unknown>>(sql, params)).rows[0]?.value;
}
async function order(quantity = 1, key = crypto.randomUUID()) {
  return String(
    await scalar(
      "select public.create_order($1::jsonb,$2::jsonb,(now() at time zone 'Europe/London')::date+2,$3::uuid) as value",
      [JSON.stringify([{ productId: product, quantity }]), JSON.stringify(address), key]
    )
  );
}
async function payment(id: string) {
  return String(
    await scalar('select public.begin_simulated_payment($1::uuid,$2::uuid) as value', [
      id,
      customer,
    ])
  );
}
async function event(
  id: string,
  eventId = crypto.randomUUID(),
  status = 'confirmed',
  actual = '10.00',
  pence = 1000
) {
  return scalar(
    "select public.apply_payment_event($1::uuid,$2,$3,$4,$5,'GBP',$6::numeric,'TEST','simulation','{}') as value",
    [id, `sim_${id}`, eventId, status, pence, actual]
  );
}
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`create schema auth;create role anon;create role authenticated;create role service_role bypassrls;
    create table auth.users(id uuid primary key,email text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
    grant usage on schema auth to anon,authenticated,service_role;grant execute on all functions in schema auth to anon,authenticated,service_role;
    create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
    alter table storage.objects enable row level security;grant usage on schema storage to anon,authenticated;
    grant all on storage.objects to anon,authenticated;`);
  for (const file of [
    '202612240001_bakery.sql',
    '202612240002_storage.sql',
    '202612240003_operations.sql',
    '202612240004_staff_directory.sql',
  ])
    await db.exec(readFileSync(`supabase/migrations/${file}`, 'utf8'));
});
afterAll(async () => {
  await db?.close();
});
beforeEach(async () => {
  await db.exec(
    `reset role;truncate public.notifications,public.payment_events,public.payment_attempts,public.order_status_history,public.order_requests,public.order_items,public.orders,public.daily_stock,public.audit_log,public.rate_limits,public.customers,public.staff,public.products,public.categories,auth.users cascade;`
  );
  await db.query('insert into auth.users(id,email) values($1,$2),($3,$4)', [
    user,
    'customer@bakery.test',
    other,
    'other@bakery.test',
  ]);
  await db.query(
    "insert into public.customers(id,auth_user_id,email,status) values($1,$2,'customer@bakery.test','approved')",
    [customer, user]
  );
  await db.query("insert into public.products(id,name,price_pence) values($1,'Test loaf',650)", [
    product,
  ]);
  await db.query(
    "insert into public.daily_stock(product_id,delivery_date,quantity) values($1,(now() at time zone 'Europe/London')::date+2,3)",
    [product]
  );
  await db.exec(
    "update public.delivery_rules set enabled=true,postcode_prefixes='{SW1}',minimum_pence=0,fee_pence=350,delivery_days='{0,1,2,3,4,5,6}',lead_days=1; "
  );
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
  await db.exec(`select set_config('request.jwt.claims','{"aal":"aal1"}',false);`);
});
describe('Transactional ordering', () => {
  it('rejects null cart input even when called directly through RPC', async () => {
    await expect(
      db.query('select public.create_order(null,$1::jsonb,current_date+2,$2)', [
        JSON.stringify(address),
        crypto.randomUUID(),
      ])
    ).rejects.toThrow('Select between');
  });
  it('calculates authoritative GBP totals and snapshots product and address data', async () => {
    const id = await order();
    const row = (
      await db.query<{ total_pence: number; address_snapshot: unknown }>(
        'select total_pence,address_snapshot from public.orders where id=$1',
        [id]
      )
    ).rows[0];
    expect(row.total_pence).toBe(1000);
    expect(row.address_snapshot).toEqual(address);
    await db.query("update public.products set price_pence=9999,name='Changed' where id=$1", [
      product,
    ]);
    expect(
      await scalar('select product_name as value from public.order_items where order_id=$1', [id])
    ).toBe('Test loaf');
  });
  it('returns the same order on an idempotent retry without reserving twice', async () => {
    const key = crypto.randomUUID();
    expect(await order(1, key)).toBe(await order(1, key));
    expect(await scalar('select reserved as value from public.daily_stock')).toBe(1);
  });
  it('rolls back overselling without partial reservations', async () => {
    await order(2);
    await expect(order(2)).rejects.toThrow('Insufficient stock');
    expect(await scalar('select reserved as value from public.daily_stock')).toBe(2);
    expect(await scalar('select count(*)::integer as value from public.orders')).toBe(1);
  });
  it('rejects duplicate products inside the database', async () => {
    await expect(
      db.query('select public.create_order($1::jsonb,$2::jsonb,current_date+2,$3)', [
        JSON.stringify([
          { productId: product, quantity: 1 },
          { productId: product, quantity: 1 },
        ]),
        JSON.stringify(address),
        crypto.randomUUID(),
      ])
    ).rejects.toThrow('Duplicate products');
  });
  it('rejects a suspended customer even with an existing valid session', async () => {
    await db.query("update public.customers set status='suspended' where id=$1", [customer]);
    await expect(order()).rejects.toThrow('Approved customer');
  });
  it('rejects delivery addresses outside the configured area', async () => {
    await db.exec("update public.delivery_rules set postcode_prefixes='{E1}'");
    await expect(order()).rejects.toThrow('Postcode outside');
  });
  it('does not confuse postcode district E1 with E10', async () => {
    await db.exec("update public.delivery_rules set postcode_prefixes='{E1}'");
    await expect(
      db.query('select public.create_order($1::jsonb,$2::jsonb,current_date+2,$3)', [
        JSON.stringify([{ productId: product, quantity: 1 }]),
        JSON.stringify({ ...address, postcode: 'E10 1AA' }),
        crypto.randomUUID(),
      ])
    ).rejects.toThrow('Postcode outside');
  });
  it('enforces the configured minimum on server prices', async () => {
    await db.exec('update public.delivery_rules set minimum_pence=1500');
    await expect(order()).rejects.toThrow('Minimum order');
  });
});
describe('Payment and reservation integrity', () => {
  it('processes a successful event only once and ignores a delayed failure', async () => {
    const id = await order(),
      p = await payment(id),
      eventId = crypto.randomUUID();
    expect(await event(p, eventId)).toBe('paid');
    expect(await event(p, eventId)).toBe('duplicate');
    expect(await event(p, crypto.randomUUID(), 'failed')).toBe('ignored');
    expect(await scalar('select sold as value from public.daily_stock')).toBe(1);
    expect(await scalar('select count(*)::integer as value from public.notifications')).toBe(1);
  });
  it('rejects quote and reference mismatches', async () => {
    const p = await payment(await order());
    await expect(event(p, crypto.randomUUID(), 'confirmed', '6.50', 1)).rejects.toThrow(
      'quote mismatch'
    );
    await expect(
      db.query(
        "select public.apply_payment_event($1,'wrong','e','confirmed',1000,'GBP',6.50,'TEST','simulation')",
        [p]
      )
    ).rejects.toThrow('reference mismatch');
  });
  it('routes underpayment and overpayment for review', async () => {
    const first = await payment(await order());
    expect(await event(first, crypto.randomUUID(), 'confirmed', '9.99')).toBe('review');
    const second = await payment(await order());
    expect(await event(second, crypto.randomUUID(), 'confirmed', '10.01')).toBe('review');
    expect(await scalar('select sold as value from public.daily_stock')).toBe(0);
  });
  it('releases expired stock once and never fulfils a late payment', async () => {
    const id = await order(),
      p = await payment(id);
    await db.query(
      "update public.orders set reservation_expires_at=now()-interval '1 minute' where id=$1",
      [id]
    );
    expect(await scalar('select public.expire_reservations() as value')).toBe(1);
    expect(await scalar('select public.expire_reservations() as value')).toBe(0);
    expect(await event(p)).toBe('review');
    expect(await scalar('select reserved+sold as value from public.daily_stock')).toBe(0);
  });
  it('allows a new attempt after failure but prevents duplicate fulfilment', async () => {
    const id = await order(),
      p1 = await payment(id);
    await event(p1, crypto.randomUUID(), 'failed');
    const p2 = await payment(id);
    expect(p2).not.toBe(p1);
    expect(await event(p2)).toBe('paid');
    expect(await event(p1)).toBe('review');
    expect(await scalar('select sold as value from public.daily_stock')).toBe(1);
  });
  it('reviews payments arriving after the invoice expires', async () => {
    const p = await payment(await order());
    await db.query(
      "update public.payment_attempts set expires_at=now()-interval '1 minute' where id=$1",
      [p]
    );
    expect(await event(p)).toBe('review');
  });
});
describe('Database permissions and workers', () => {
  it('requires MFA and a staff role for administrative operations', async () => {
    await db.query('insert into public.staff(user_id) values($1)', [user]);
    await expect(
      db.query('select public.admin_write(\'category\',\'{"name":"Cakes"}\')')
    ).rejects.toThrow('MFA');
    await db.exec(`select set_config('request.jwt.claims','{"aal":"aal2"}',false);`);
    await db.query('select public.admin_write(\'category\',\'{"name":"Cakes"}\')');
    expect(await scalar('select count(*)::integer as value from public.categories')).toBe(1);
  });
  it('blocks direct stock and order mutation by a customer', async () => {
    await db.exec('set role authenticated');
    await expect(db.exec('update public.daily_stock set quantity=999')).rejects.toThrow(
      'permission denied'
    );
    await expect(db.exec('delete from public.orders')).rejects.toThrow('permission denied');
    await db.exec('reset role');
  });
  it('hides another customer’s orders through row-level security', async () => {
    await order();
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [other]);
    await db.exec('set role authenticated');
    expect(await scalar('select count(*)::integer as value from public.orders')).toBe(0);
    await db.exec('reset role');
  });
  it('blocks privileged payment functions for customers', async () => {
    await db.exec('set role authenticated');
    await expect(db.exec('select public.expire_reservations()')).rejects.toThrow(
      'permission denied'
    );
    await db.exec('reset role');
  });
  it('leases notifications so two worker calls cannot claim the same message', async () => {
    await event(await payment(await order()));
    const first = await db.query('select * from public.claim_notifications(10)'),
      second = await db.query('select * from public.claim_notifications(10)');
    expect(first.rows).toHaveLength(1);
    expect(second.rows).toHaveLength(0);
  });
  it('prevents staff reducing stock below existing commitments', async () => {
    await order(2);
    await db.query('insert into public.staff(user_id) values($1)', [user]);
    await db.exec(`select set_config('request.jwt.claims','{"aal":"aal2"}',false);`);
    await expect(
      db.query(
        "select public.admin_write('stock',jsonb_build_object('product_id',$1::text,'delivery_date',(current_date+2)::text,'quantity',1))",
        [product]
      )
    ).rejects.toThrow('check constraint');
  });
  it('permits only paid-to-delivered transitions in the approved sequence', async () => {
    const id = await order();
    await event(await payment(id));
    await db.query('insert into public.staff(user_id) values($1)', [user]);
    await db.exec(`select set_config('request.jwt.claims','{"aal":"aal2"}',false);`);
    await expect(db.query("select public.transition_order($1,'delivered')", [id])).rejects.toThrow(
      'Invalid order transition'
    );
    for (const status of ['preparing', 'ready', 'out_for_delivery', 'delivered'])
      await db.query('select public.transition_order($1,$2)', [id, status]);
    expect(await scalar('select status as value from public.orders where id=$1', [id])).toBe(
      'delivered'
    );
  });
  it('denies product image uploads to customers and staff without MFA', async () => {
    await db.exec('set role authenticated');
    await expect(
      db.exec("insert into storage.objects(bucket_id,name) values('products','test.png')")
    ).rejects.toThrow('row-level security');
    await db.exec('reset role');
    await db.query('insert into public.staff(user_id) values($1)', [user]);
    await db.exec('set role authenticated');
    await expect(
      db.exec("insert into storage.objects(bucket_id,name) values('products','test.png')")
    ).rejects.toThrow('row-level security');
    await db.exec(`select set_config('request.jwt.claims','{"aal":"aal2"}',false);`);
    await db.exec("insert into storage.objects(bucket_id,name) values('products','test.png')");
    await db.exec('reset role');
  });
});

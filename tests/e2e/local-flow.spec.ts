import { test, expect, type Page } from '@playwright/test';
import pg from 'pg';
import { unlink } from 'node:fs/promises';
import { localDatabaseUrl } from '../../src/lib/local/config';
test.skip(process.env.BAKERY_RUNTIME !== 'local', 'Requires container-free local setup.');
const origin = 'http://127.0.0.1:3000';
async function action(page: Page, data: unknown) {
  return page.request.post('/api/auth', { headers: { Origin: origin }, data });
}
async function inboxCode(page: Page, email: string, staff = false) {
  const inbox = await page.request.get('/api/local/inbox');
  expect(inbox.status()).toBe(200);
  const { messages } = await inbox.json();
  const message = messages.find(
    (m: { recipient: string; subject: string }) =>
      m.recipient === email &&
      m.subject === (staff ? 'Your local staff verification code' : 'Your local sign-in code')
  );
  expect(message).toBeTruthy();
  return message.body.match(/code is (\d{6})/)[1];
}
async function signIn(page: Page, email: string) {
  expect((await action(page, { action: 'send', email })).status()).toBe(200);
  const code = await inboxCode(page, email);
  expect((await action(page, { action: 'verify', email, code })).status()).toBe(200);
  // A consumed code must never establish another session.
  expect((await action(page, { action: 'verify', email, code })).status()).toBe(400);
}
test('local customer checkout, payment, suspension and staff verification', async ({ page }) => {
  const db = new pg.Client({ connectionString: localDatabaseUrl() });
  await db.connect();
  const customer = crypto.randomUUID(),
    staff = crypto.randomUUID(),
    product = crypto.randomUUID();
  const email = `e2e-${customer}@bakery.test`,
    staffEmail = `e2e-${staff}@bakery.test`;
  const extra = `approved-${crypto.randomUUID()}@bakery.test`;
  let upload: string | null = null;
  try {
    await db.query('insert into auth.users(id,email) values($1,$2),($3,$4)', [
      customer,
      email,
      staff,
      staffEmail,
    ]);
    await db.query(
      "insert into public.customers(auth_user_id,email,name,status) values($1,$2,'Browser test','approved')",
      [customer, email]
    );
    await db.query("insert into public.staff(user_id,role) values($1,'admin')", [staff]);
    await db.query(
      "insert into public.products(id,name,price_pence,image_path,ingredients,allergens) values($1,$2,1000,'/images/bread.svg','Wheat flour','Wheat')",
      [product, `Test loaf ${product.slice(0, 8)}`]
    );
    const date = (
      await db.query("select ((now() at time zone 'Europe/London')::date+2)::text as day")
    ).rows[0].day;
    await db.query(
      'insert into public.daily_stock(product_id,delivery_date,quantity) values($1,$2,3)',
      [product, date]
    );
    const unknown = `unknown-${crypto.randomUUID()}@bakery.test`;
    expect((await action(page, { action: 'send', email: unknown })).status()).toBe(200);
    expect(
      (await action(page, { action: 'verify', email: unknown, code: '000000' })).status()
    ).toBe(400);
    await signIn(page, email);
    expect((await page.request.get('/api/admin')).status()).toBe(403);
    await page.goto('/');
    await page
      .getByRole('button', { name: `Add Test loaf ${product.slice(0, 8)} to basket` })
      .click();
    await expect(page.getByRole('link', { name: 'Basket, 1 items' })).toBeVisible();
    await page
      .getByRole('button', { name: `Add Test loaf ${product.slice(0, 8)} to basket` })
      .click();
    await expect(page.getByRole('link', { name: 'Basket, 2 items' })).toBeVisible();
    await page.goto('/checkout');
    await page.getByLabel('Full name').fill('Browser customer');
    await page.getByLabel('Contact number').fill('07700 900000');
    await page.getByLabel('Address line 1', { exact: true }).fill('12 Test Street');
    await page.getByLabel('Town or city').fill('London');
    await page.getByLabel('Postcode').fill('SW1A 1AA');
    await page.getByLabel('Delivery date', { exact: true }).fill(date);
    const checkoutResponse = page.waitForResponse(
      (r) => r.url().endsWith('/api/checkout') && r.request().method() === 'POST'
    );
    await page.getByRole('button', { name: 'Place order & continue' }).click();
    const checkoutResult = await checkoutResponse;
    expect(checkoutResult.status(), await checkoutResult.text()).toBe(201);
    await expect(page).toHaveURL(/\/orders\/[a-f0-9-]+$/);
    const orderId = page.url().split('/').at(-1)!;
    await page.getByRole('button', { name: 'Continue to test payment' }).click();
    await expect(page.getByRole('heading', { name: 'Test a payment.' })).toBeVisible();
    const paymentResponse = page.waitForResponse(
      (r) => r.url().endsWith('/api/payments') && r.request().method() === 'POST'
    );
    await page.getByRole('button', { name: 'Simulate exact payment' }).click();
    const paymentResult = await paymentResponse;
    expect(paymentResult.status(), await paymentResult.text()).toBe(200);
    await expect(page).toHaveURL(new RegExp(`/orders/${orderId}$`));
    await expect(page.getByText('paid', { exact: true }).first()).toBeVisible();
    const paid = await db.query('select status from public.orders where id=$1', [orderId]);
    expect(paid.rows[0].status).toBe('paid');
    const stock = await db.query(
      'select reserved,sold from public.daily_stock where product_id=$1',
      [product]
    );
    expect(stock.rows[0]).toEqual({ reserved: 0, sold: 2 });
    await db.query("update public.customers set status='suspended' where auth_user_id=$1", [
      customer,
    ]);
    expect((await page.request.get('/api/orders')).status()).toBe(403);
    await signIn(page, staffEmail);
    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Test the staff check.' })).toBeVisible();
    expect((await page.request.get('/api/admin')).status()).toBe(403);
    await page.getByRole('button', { name: 'Generate staff test code' }).click();
    await expect(page.getByLabel('Staff test code', { exact: true })).toBeVisible();
    await page
      .getByLabel('Staff test code', { exact: true })
      .fill(await inboxCode(page, staffEmail, true));
    await page.getByRole('button', { name: 'Verify staff test code' }).click();
    await expect(page.getByRole('heading', { name: 'A good day in the making.' })).toBeVisible();
    expect((await page.request.get('/api/admin')).status()).toBe(200);
    const approval = await page.request.post('/api/admin', {
      headers: { Origin: origin },
      data: {
        action: 'approve_customer',
        data: { email: extra, name: 'Approved in browser test' },
      },
    });
    expect(approval.status()).toBe(201);
    const transition = await page.request.post('/api/admin', {
      headers: { Origin: origin },
      data: { action: 'transition', data: { id: orderId, status: 'preparing' } },
    });
    expect(transition.status()).toBe(200);
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aK9sAAAAASUVORK5CYII=',
      'base64'
    );
    const image = await page.request.post('/api/admin/images', {
      headers: { Origin: origin },
      multipart: { image: { name: 'pixel.png', mimeType: 'image/png', buffer: png } },
    });
    expect(image.status()).toBe(201);
    upload = (await image.json()).path.replace('products/', '');
    const download = await page.request.get(`/api/local/images/${upload}`);
    expect(download.status()).toBe(200);
    expect(await download.body()).toEqual(png);
    const blocked = await page.request.post('/api/admin', {
      headers: { Origin: 'https://untrusted.test' },
      data: { action: 'category', data: { name: 'Forbidden' } },
    });
    expect(blocked.status()).toBe(403);
  } finally {
    const orders = await db.query(
      'select id from public.orders where customer_id in(select id from public.customers where auth_user_id=$1)',
      [customer]
    );
    const ids = orders.rows.map((o) => o.id);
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
    await db.query(
      'delete from public.audit_log where actor_id=any($1::uuid[]) or entity_id=any($2::text[])',
      [[customer, staff], ids]
    );
    const extraUser = await db.query('select id from auth.users where email=$1', [extra]);
    const users = [customer, staff, ...extraUser.rows.map((u) => u.id)];
    await db.query('delete from public.customers where auth_user_id=any($1::uuid[])', [users]);
    await db.query('delete from public.staff where user_id=$1', [staff]);
    await db.query('delete from auth.users where id=any($1::uuid[])', [users]);
    await db.query('delete from local_dev.inbox where recipient=any($1::text[])', [
      [email, staffEmail, extra],
    ]);
    await db.query('delete from local_dev.codes where email=any($1::text[])', [
      [email, staffEmail, extra],
    ]);
    await db.end();
    if (upload) await unlink(`.local/uploads/${upload}`).catch(() => {});
  }
});

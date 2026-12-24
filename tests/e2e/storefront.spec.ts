import { test, expect } from '@playwright/test';
test('public storefront, product details and persistent guest basket', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Good bread/ })).toBeVisible();
  await page.getByRole('button', { name: 'Add The everyday sourdough to basket' }).click();
  await page.getByRole('button', { name: 'Pastries', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Butter croissant', exact: true })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'The everyday sourdough', exact: true })
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Add Butter croissant to basket' }).click();
  await page.getByRole('link', { name: 'Basket, 2 items' }).click();
  await expect(page.getByRole('heading', { name: 'A basket of good things.' })).toBeVisible();
  await expect(page.getByText('£9.70', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText('£9.70', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  );
});
test('preview checkout fails closed and staff access is not public', async ({ page, request }) => {
  test.skip(
    process.env.BAKERY_RUNTIME === 'local',
    'Local mode has a real database and its own authenticated flow tests.'
  );
  await page.goto('/checkout');
  await expect(page.getByText(/Checkout needs local database setup/)).toBeVisible();
  const response = await request.post('/api/admin', {
    data: { action: 'product', data: {} },
    headers: { Origin: 'https://untrusted.test' },
  });
  expect(response.status()).toBe(403);
  const admin = await request.get('/api/admin');
  expect(admin.status()).toBe(401);
  await page.goto('/admin');
  await expect(page.getByText(/Run npm run local:setup/)).toBeVisible();
});

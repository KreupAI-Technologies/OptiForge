import { test, expect } from '@playwright/test';
import { api, generateTestData, login, testUsers, useCompany } from './utils/test-helpers';

test.describe('Procurement Cycle E2E', () => {
  test('create PO -> submit for approval -> buyer cannot approve it', async ({ page }) => {
    test.setTimeout(90_000);
    await login(page, testUsers.admin);
    await useCompany(page);

    const vendor = generateTestData('Vendor');
    const item = generateTestData('Item');
    await api(page, 'POST', '/procurement/vendors', { vendorCode: vendor, legalName: vendor });
    const uom = await api<{ id: string }>(page, 'POST', '/common-masters/uoms', {
      code: item.slice(-6),
      name: `Unit ${item}`,
    });
    await api(page, 'POST', '/common-masters/items', {
      code: item,
      name: item,
      itemType: 'RAW_MATERIAL',
      uomId: uom.id,
      purchasePrice: 100,
    });

    // Pick the vendor and the item through the search boxes.
    await page.goto('/procurement/purchase-orders/create');
    await page.getByRole('button', { name: /search and select vendor/i }).click();
    await page.getByPlaceholder('Search vendor...').fill('no such vendor');
    await expect(page.getByText('No vendors found.')).toBeVisible();
    await page.getByPlaceholder('Search vendor...').fill(vendor);
    await page.getByRole('button', { name: vendor }).click();

    await page.getByRole('button', { name: /^Items \(0\)/ }).click();
    await page.getByRole('button', { name: 'Add Item' }).first().click();
    await page.getByPlaceholder('Search items...').fill(item);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(page.getByRole('button', { name: /^Items \(1\)/ })).toBeVisible();

    await page.getByRole('button', { name: /submit/i }).click();
    await expect(page).toHaveURL(/procurement\/purchase-orders\/view\/[0-9a-f-]+/);
    await expect(page.locator('main')).toContainText(vendor);

    // Separation of duties: the buyer sees the order waiting but may not approve it.
    await page.goto('/procurement/purchase-orders/approval');
    await expect(page.locator('main')).toContainText(vendor);
    await page.getByRole('button', { name: 'Approve', exact: true }).first().click();
    await expect(page.locator('main .text-red-700')).toBeVisible();
  });
});

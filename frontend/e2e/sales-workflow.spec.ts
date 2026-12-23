import { test, expect } from '@playwright/test';
import { api, generateTestData, login, testUsers, useCompany } from './utils/test-helpers';

test.describe('Sales Workflow E2E', () => {
  test('customer -> quotation -> sales order', async ({ page }) => {
    test.setTimeout(90_000);
    const customer = generateTestData('Customer');
    await login(page, testUsers.admin);
    await useCompany(page);

    // 1. Customer
    await page.goto('/crm/customers/add');
    await page.getByPlaceholder('Premier Kitchen Solutions Inc.').fill(customer);
    await page.selectOption('select:has(option:text-is("Select Group"))', 'wholesale');
    await page.selectOption('select:has(option:text-is("Select Industry"))', { index: 1 });
    await page.getByRole('button', { name: 'Save Customer' }).click();
    await expect(page).toHaveURL(/crm\/customers$/);

    // 2. Quotation for that customer, sent
    await page.goto('/sales/quotations/create');
    await page.getByPlaceholder('Search customers…').fill(customer);
    await page.getByRole('button', { name: customer }).click();
    const line = page.locator('tbody tr').first();
    await line.getByPlaceholder('Product name').fill('Industrial Component');
    await line.locator('input[type="number"]').nth(0).fill('5');
    await line.locator('input[type="number"]').nth(1).fill('1500');
    await page.getByRole('button', { name: /send/i }).click();
    await expect(page).toHaveURL(/sales\/quotations\/[0-9a-f-]{36}$/);
    await expect(page.locator('main')).toContainText('SENT');

    // 3. The customer accepts; the quotation becomes an order.
    const id = page.url().split('/').pop();
    await api(page, 'POST', `/sales/quotations/${id}/accept`, {});
    await page.reload();
    await page.getByRole('button', { name: 'Convert to Order' }).click();
    await expect(page).toHaveURL(/sales\/orders\/[0-9a-f-]{36}$/);
    await expect(page.locator('main')).toContainText(customer);
  });
});

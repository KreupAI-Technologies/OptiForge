import { test, expect } from '@playwright/test';
import {
  api,
  testUsers,
  login,
  waitForPageLoad,
  navigateToModule,
  expectPageTitle,
  generateTestData,
  useCompany,
} from './utils/test-helpers';

test.describe('Inventory Management', () => {
  test.beforeEach(async ({ page }) => {
    await login(page, testUsers.admin);
  });

  test.describe('Items List', () => {
    test('should add an item and find it by searching', async ({ page }) => {
      await useCompany(page);
      const item = generateTestData('Item');
      const uom = await api<{ id: string }>(page, 'POST', '/common-masters/uoms', {
        code: item.slice(-6),
        name: `Unit ${item}`,
      });
      await api(page, 'POST', '/common-masters/items', {
        code: item,
        name: item,
        itemType: 'RAW_MATERIAL',
        uomId: uom.id,
      });

      await navigateToModule(page, '/common-masters/item-master');
      await expectPageTitle(page, 'Item Master');
      const search = page.getByPlaceholder('Search items...');
      await search.fill(item);
      await expect(page.locator('main').getByText(item).first()).toBeVisible();
      await search.fill('no such item');
      await expect(page.getByText('No items found')).toBeVisible();
    });

    test('should open the form for a new item', async ({ page }) => {
      await navigateToModule(page, '/common-masters/item-master');
      await page.getByRole('button', { name: 'Add Item' }).first().click();
      await expect(page.getByRole('heading', { name: 'Create Item' })).toBeVisible();
      await expect(page.getByPlaceholder('Full item name')).toBeVisible();
    });
  });

  test.describe('Stock Management', () => {
    test('should display stock levels page', async ({ page }) => {
      await navigateToModule(page, '/inventory/stock/levels');
      await waitForPageLoad(page);    });

    test('should display stock movements page', async ({ page }) => {
      await navigateToModule(page, '/inventory/movements');
      await waitForPageLoad(page);
    });
  });

  test.describe('Warehouse Management', () => {
    test('should display warehouse list', async ({ page }) => {
      await navigateToModule(page, '/inventory/warehouse');
      await waitForPageLoad(page);
    });

    test('should display warehouse locations', async ({ page }) => {
      await navigateToModule(page, '/inventory/warehouse/locations');
      await waitForPageLoad(page);
    });
  });

  test.describe('Transfers', () => {
    test('should display transfers page', async ({ page }) => {
      await navigateToModule(page, '/inventory/transfers');
      await waitForPageLoad(page);
    });
  });

  test.describe('Adjustments', () => {
    test('should display adjustments page', async ({ page }) => {
      await navigateToModule(page, '/inventory/adjustments');
      await waitForPageLoad(page);
    });
  });
});

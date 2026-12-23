import { test, expect } from '@playwright/test';
import { testUsers, login, waitForPageLoad, navigateToModule } from './utils/test-helpers';

test.describe('Production Management', () => {
  test.beforeEach(async ({ page }) => {
    await login(page, testUsers.admin);
  });

  test.describe('Work Orders', () => {
    test('should display work orders list', async ({ page }) => {
      await navigateToModule(page, '/production/work-orders');
      await waitForPageLoad(page);
    });

    test('should navigate to add work order page', async ({ page }) => {
      await navigateToModule(page, '/production/work-orders');
      await page.getByRole('button', { name: 'Create WO' }).click();
      await expect(page).toHaveURL(/production\/work-orders\/add/);
      await waitForPageLoad(page);
    });

    test('should display pending work orders', async ({ page }) => {
      await navigateToModule(page, '/production/work-orders/pending');
      await waitForPageLoad(page);
    });

    test('should display completed work orders', async ({ page }) => {
      await navigateToModule(page, '/production/work-orders/completed');
      await waitForPageLoad(page);
    });
  });

  test.describe('BOM (Bill of Materials)', () => {
    test('should display BOM list', async ({ page }) => {
      await navigateToModule(page, '/production/bom');
      await waitForPageLoad(page);
    });

    test('should open the form for a new BOM', async ({ page }) => {
      await navigateToModule(page, '/production/bom');
      await page.getByRole('button', { name: 'New BOM' }).click();
      await expect(page.getByRole('heading', { name: /BOM/ }).last()).toBeVisible();
      await expect(page.getByRole('button', { name: /cancel/i }).first()).toBeVisible();
    });
  });

  test.describe('Scheduling', () => {
    test('should display scheduling page', async ({ page }) => {
      await navigateToModule(page, '/production/scheduling');
      await waitForPageLoad(page);
    });

    test('should display gantt view', async ({ page }) => {
      await navigateToModule(page, '/production/scheduling/gantt');
      await waitForPageLoad(page);
      const content = page.locator('main, [role="main"], .content');
      await expect(content).toBeVisible();
    });
  });

  test.describe('MRP', () => {
    test('should display MRP page', async ({ page }) => {
      await navigateToModule(page, '/production/mrp');
      await waitForPageLoad(page);
    });

    test('should display planned orders', async ({ page }) => {
      await navigateToModule(page, '/production/mrp/planned-orders');
      await waitForPageLoad(page);
    });
  });

  test.describe('Quality', () => {
    test('should display quality inspection page', async ({ page }) => {
      await navigateToModule(page, '/production/quality');
      await waitForPageLoad(page);
    });
  });

  test.describe('Analytics', () => {
    test('should display OEE dashboard', async ({ page }) => {
      await navigateToModule(page, '/production/analytics/oee');
      await waitForPageLoad(page);
    });

    test('should display efficiency reports', async ({ page }) => {
      await navigateToModule(page, '/production/analytics/efficiency');
      await waitForPageLoad(page);
    });
  });
});

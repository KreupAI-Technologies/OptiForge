import { Page, expect } from '@playwright/test';

/**
 * Common test utilities for E2E tests
 */

export interface TestUser {
  username: string;
  password: string;
  role: 'admin' | 'user' | 'manager';
}

export const testUsers: Record<string, TestUser> = {
  admin: {
    username: 'admin',
    // Must match INITIAL_ADMIN_PASSWORD in the CI E2E job.
    password: 'E2e-Admin-Pass-2026!',
    role: 'admin',
  },
  manager: {
    username: 'manager',
    password: 'Manager@123',
    role: 'manager',
  },
  user: {
    username: 'testuser',
    password: 'User@123',
    role: 'user',
  },
};

/**
 * Open the login page and wait until React has taken it over: text typed
 * before that is wiped when the fields become controlled.
 */
export async function openLogin(page: Page): Promise<void> {
  await page.goto('/login');
  await page.waitForLoadState('networkidle');
}

/**
 * Login helper function
 */
export async function login(page: Page, user: TestUser): Promise<void> {
  await openLogin(page);
  await page.fill('input[name="username"]', user.username);
  await page.fill('input[name="password"]', user.password);
  await page.click('button[type="submit"]');
  await page.waitForURL('**/dashboard**', { timeout: 20000 });
}

/**
 * Logout helper function
 */
export async function logout(page: Page): Promise<void> {
  await page.click('[data-testid="user-menu"]');
  await page.click('[data-testid="logout-button"]');
  await page.waitForURL('**/login**');
}

/**
 * Wait until the screen shows its own content, below the breadcrumb, and not
 * the error or "coming soon" screen (those have no page area). Not
 * 'networkidle': one slow picture or prefetch would hold up the test.
 */
export async function waitForPageLoad(page: Page): Promise<void> {
  const content = page.locator('main .of-page-body').first();
  await expect(content).toContainText(/\w+\s+\w+/, { timeout: 20000 });
  await expect(page.getByText(/something went wrong|application error/i)).toHaveCount(0);
}

/**
 * Fill form field by label
 */
export async function fillFormField(
  page: Page,
  label: string,
  value: string,
): Promise<void> {
  const field = page.locator(`label:has-text("${label}") + input, label:has-text("${label}") + textarea`);
  await field.fill(value);
}

/**
 * Select option from dropdown by label
 */
export async function selectOption(
  page: Page,
  label: string,
  value: string,
): Promise<void> {
  const select = page.locator(`label:has-text("${label}") + select`);
  await select.selectOption(value);
}

/**
 * Click button by text
 */
export async function clickButton(page: Page, text: string): Promise<void> {
  await page.click(`button:has-text("${text}")`);
}

/**
 * Check if toast message appears
 */
export async function expectToast(page: Page, message: string): Promise<void> {
  const toast = page.locator(`[role="alert"]:has-text("${message}")`);
  await expect(toast).toBeVisible({ timeout: 5000 });
}

/**
 * Navigate to a module
 */
export async function navigateToModule(
  page: Page,
  modulePath: string,
): Promise<void> {
  await page.goto(modulePath);
  await waitForPageLoad(page);
}

/**
 * Get table row count
 */
export async function getTableRowCount(page: Page): Promise<number> {
  const rows = page.locator('table tbody tr');
  return await rows.count();
}

/**
 * Search in table
 */
export async function searchInTable(page: Page, searchTerm: string): Promise<void> {
  const searchInput = page.locator('input[placeholder*="Search"], input[name="search"]');
  await searchInput.fill(searchTerm);
  await page.waitForTimeout(500); // Wait for debounce
}

/**
 * Check page title
 */
export async function expectPageTitle(page: Page, title: string): Promise<void> {
  await expect(page.locator('main').getByRole('heading').first()).toContainText(title);
}

/**
 * Generate unique test data
 */
export function generateTestData(prefix: string): string {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(7);
  return `${prefix}_${timestamp}_${random}`;
}

const API_URL = process.env.API_URL || 'http://localhost:3001/api/v1';

/** Call the API as the user signed in on this page. */
export async function api<T = any>(
  page: Page,
  method: 'GET' | 'POST',
  path: string,
  data?: unknown,
): Promise<T> {
  const res = await page.request.fetch(`${API_URL}${path}`, {
    method,
    data,
    headers: { origin: new URL(page.url()).origin },
  });
  expect(res.ok(), `${method} ${path}: ${res.status()} ${await res.text()}`).toBe(true);
  return res.json();
}

/** A fresh database has no company; records belong to one, so make sure. */
export async function useCompany(page: Page): Promise<void> {
  const companies = await api<Array<{ id: string }>>(page, 'GET', '/companies');
  let company = companies[0];
  if (!company) {
    try {
      company = await api<{ id: string }>(page, 'POST', '/companies', {
        code: 'E2E',
        name: 'E2E Test Company',
        taxId: 'E2E-TAX',
        registrationNumber: 'E2E-REG',
      });
    } catch (error) {
      // Another worker may have created it since the list was read.
      [company] = await api<Array<{ id: string }>>(page, 'GET', '/companies');
      if (!company) throw error;
    }
  }
  await api(page, 'POST', '/auth/active-company', { companyId: company.id });
}

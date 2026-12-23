import { test, expect } from '@playwright/test';
import { testUsers, login, openLogin } from './utils/test-helpers';

test.describe('Authentication', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('should display login page', async ({ page }) => {
    await page.goto('/login');
    await expect(page.locator('h1, h2')).toContainText(/login|sign in/i);
    await expect(page.locator('input[name="username"]')).toBeVisible();
    await expect(page.locator('input[name="password"]')).toBeVisible();
    await expect(page.locator('button[type="submit"]')).toBeVisible();
  });

  test('should show error for invalid credentials', async ({ page }) => {
    await openLogin(page);
    await page.fill('input[name="username"]', 'invaliduser');
    await page.fill('input[name="password"]', 'wrongpassword');
    await page.click('button[type="submit"]');

    // Wait for error message
    const errorMessage = page.locator('[role="alert"], .error-message, .text-red-500');
    await expect(errorMessage).toBeVisible({ timeout: 5000 });
  });

  test('should not submit empty fields', async ({ page }) => {
    await openLogin(page);
    await page.click('button[type="submit"]');

    // The browser holds the form back at the first required field.
    await expect(page.locator('input[name="username"]:invalid')).toBeFocused();
    await expect(page).toHaveURL(/.*login.*/);
  });

  test('should redirect to dashboard after successful login', async ({ page }) => {
    await login(page, testUsers.admin);
    await expect(page).toHaveURL(/.*dashboard.*/);
  });

  test('should persist session on page refresh', async ({ page }) => {
    await login(page, testUsers.admin);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Command Center' })).toBeVisible();

    // Should still be on dashboard, not redirected to login
    await expect(page).not.toHaveURL(/.*login.*/);
  });

  test('should sign out', async ({ page }) => {
    await login(page, testUsers.admin);
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/.*login.*/);

    // The session is over, not just out of sight.
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/.*login.*/);
  });

  test('should protect dashboard route for unauthenticated users', async ({ page }) => {
    // Clear any existing auth
    await page.context().clearCookies();

    // Try to access protected route
    await page.goto('/dashboard');

    // Should redirect to login
    await expect(page).toHaveURL(/.*login.*/);
  });
});

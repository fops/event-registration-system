import { test as base, expect, type Page } from '@playwright/test';
import { E2E_ADMIN, E2E_PASSWORD, E2E_STAFF } from './e2e.constants.js';

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/admin/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText(`Signed in as ${email}`)).toBeVisible();
}

export const test = base.extend<{
  pageErrors: string[];
  asAdmin: Page;
  asStaff: Page;
}>({
  // Any uncaught error in the browser fails the test that triggered it.
  pageErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await use(errors);
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
  asAdmin: async ({ page }, use) => {
    await signIn(page, E2E_ADMIN);
    await use(page);
  },
  asStaff: async ({ page }, use) => {
    await signIn(page, E2E_STAFF);
    await use(page);
  },
});

export { expect };

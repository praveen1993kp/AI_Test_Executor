import { test, expect } from '@playwright/test';

test.describe('Create Lead in Leaftaps Application', () => {

  test('Verify user can create a new lead successfully', async ({ page }) => {
    // When I enter username as "democsr"
    await page.getByLabel('Username').fill('democsr');
    // And I enter password as "crmsfa"
    await page.getByLabel('Password').fill('crmsfa');
    // And I click the login button
    await page.getByRole('button', { name: 'Login' }).click();
    // When I click on the "CRM/SFA" link
    await page.getByRole('link', { name: 'CRM/SFA' }).click();
  });
});

import { test, expect } from '@playwright/test';

test.describe('Search and summarize HighLevel help article', () => {

  test('Basic help article search and summary', async ({ page }) => {
    // Given I navigate to "https://help.gohighlevel.com"
    await page.goto('https://help.gohighlevel.com');
    // When I click on the "AI Employee" article
    await page.getByRole('link', { name: 'AI Employee' }).click();
    // Then I click on "AI tools in HighLevel" link
    await page.getByRole('link', { name: ' How to Use the AI Agent Studio in HighLevel' }).click();
  });
});

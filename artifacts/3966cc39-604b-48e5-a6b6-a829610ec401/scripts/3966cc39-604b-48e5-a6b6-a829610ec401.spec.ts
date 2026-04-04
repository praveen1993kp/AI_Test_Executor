import { test, expect } from '@playwright/test';

test.describe('Search and summarize HighLevel help article', () => {

  test('Basic help article search and summary', async ({ page }) => {
    // Given I navigate to "https://help.gohighlevel.com"
    await page.goto('https://help.gohighlevel.com');
    // When I wait for 5 seconds before the input box shows up
    await page.waitForTimeout(5000);
  });
});

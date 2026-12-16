// @ts-check
const { defineConfig, devices } = require('@playwright/test');

/**
 * Two kinds of checks live in one run:
 *  - API checks use Playwright's `request` fixture against api.github.com
 *  - GUI checks open github.com in Chromium
 * The token comes ONLY from the environment (GitHub Actions secret locally via .env / shell).
 */
module.exports = defineConfig({
  testDir: './tests',
  timeout: 60_000,
  expect: { timeout: 15_000 }, // github.com can take a moment to reflect API changes
  fullyParallel: false,        // the workflow is a chain: repo -> issue -> label -> cleanup
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  forbidOnly: !!process.env.CI,
  reporter: [
    ['list'],
    ['allure-playwright', { resultsDir: 'allure-results', detail: true, suiteTitle: true }],
  ],
  use: {
    baseURL: 'https://github.com', // used by the GUI page objects
    screenshot: 'on',              // every GUI check ends up as evidence in Allure
    trace: 'retain-on-failure',
    video: 'retain-on-failure',
    ...devices['Desktop Chrome'],
  },
});

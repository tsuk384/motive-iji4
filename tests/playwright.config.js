// Playwright config for role-responsive tests
const { devices } = require('@playwright/test');

module.exports = {
  testDir: './tests',
  globalSetup: './global-setup.js',
  timeout: 60 * 1000,
  expect: { timeout: 5000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: process.env.BASE_URL || 'http://localhost:5000',
    headless: true,
    trace: 'on-first-retry'
  },
  projects: [
    {
      name: 'Desktop Chromium',
      use: { ...devices['Desktop Chrome'] }
    }
  ]
};

const { test, expect } = require('@playwright/test');
const { loginWithEmail } = require('./helpers/auth');

// Requires env vars:
// ADMIN_EMAIL, ADMIN_PASSWORD, CM_EMAIL (clientManager email)

const ADMIN_CREDS = { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD };
const CM_EMAIL = process.env.CM_EMAIL || process.env.CLIENT_MANAGER_EMAIL;

test.describe('Admin Matching - clientManager presence', () => {
  test.beforeEach(async () => {
    if (!ADMIN_CREDS.email || !ADMIN_CREDS.password || !CM_EMAIL) {
      test.skip(true, 'Skipping admin matching test because ADMIN or CM credentials are not provided');
    }
  });

  test('shows client manager in clients list', async ({ page }) => {
    // login as admin
    await loginWithEmail(page, ADMIN_CREDS);

    let base = process.env.BASE_URL || 'http://localhost:5000';
    await page.goto(`${base}/admin/matching.html`);

    // Wait for clients container to be populated
    await page.waitForSelector('#clients-container .list-item', { timeout: 7000 });

    // Look for client manager by email (displayName may vary)
    const cmLocator = page.locator(`text=${CM_EMAIL}`);

    expect(await cmLocator.count()).toBeGreaterThan(0);

    // Verify the clients list shows a 管理者 label for this user
    const cmItem = page.locator('#clients-container .list-item', { hasText: CM_EMAIL }).first();
    expect(await cmItem.count()).toBeGreaterThan(0);
    expect((await cmItem.innerText()).includes('管理者')).toBeTruthy();

    // Screenshot for debugging if needed
    await page.screenshot({ path: `tests/e2e-snapshots/admin-matching-cm.png`, fullPage: true });
  });

  test('admin user should not appear in partners list', async ({ page }) => {
    // login as admin
    await loginWithEmail(page, ADMIN_CREDS);

    let base = process.env.BASE_URL || 'http://localhost:5000';
    await page.goto(`${base}/admin/matching.html`);

    // Wait for partners container to be populated
    await page.waitForSelector('#partners-container .list-item', { timeout: 7000 });

    // Ensure admin email does not appear in partners list
    const adminInPartners = page.locator('#partners-container .list-item', { hasText: ADMIN_CREDS.email });
    expect(await adminInPartners.count()).toBe(0);

    // Screenshot for debugging
    await page.screenshot({ path: `tests/e2e-snapshots/admin-not-in-partners.png`, fullPage: true });
  });
});

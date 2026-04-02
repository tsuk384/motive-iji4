const { test, expect } = require('@playwright/test');
const { loginWithEmail } = require('./helpers/auth');

const ROLE_DISPLAY = {
  admin: '管理者',
  clientManager: 'クライアント管理者',
  partner: 'パートナー',
  client: 'クライアント'
};

const VIEWPORTS = [
  { name: 'pc-mobile', width: 375, height: 800, isMobile: false }, // PCでスマホ表示
  { name: 'mobile-sm', device: 'iPhone 13' }, // モバイルでスマホ表示
  { name: 'pc-full', width: 1280, height: 800, isMobile: false }, // PCで全体表示
  { name: 'mobile-full', width: 390, height: 844, isMobile: true } // モバイルで全体表示
];

// Map env vars expected for each role
const ROLE_CREDENTIAL_ENV = {
  admin: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD },
  clientManager: { email: process.env.CM_EMAIL || process.env.CLIENT_MANAGER_EMAIL, password: process.env.CM_PASSWORD || process.env.CLIENT_MANAGER_PASSWORD },
  partner: { email: process.env.PARTNER_EMAIL, password: process.env.PARTNER_PASSWORD },
  client: { email: process.env.CLIENT_EMAIL, password: process.env.CLIENT_PASSWORD }
};

for (const role of Object.keys(ROLE_DISPLAY)) {
  const creds = ROLE_CREDENTIAL_ENV[role];
  test.describe(`Role: ${role}`, () => {
    test.beforeEach(async ({ page }) => {
      if (!creds || !creds.email || !creds.password) {
        test.skip(true, `Skipping ${role} tests because credentials are not provided`);
      }
    });

    for (const vp of VIEWPORTS) {
      test(`${vp.name} - shows role display and key UI`, async ({ browser }) => {
        // create context with viewport/device
        let context;
        if (vp.device) {
          // use built-in device descriptor
          const { devices } = require('@playwright/test');
          context = await browser.newContext({ ...devices[vp.device] });
        } else {
          context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: !!vp.isMobile });
        }
        // If requested, set a global flag in the new page context so client-side JS can hide social buttons
        if (process.env.TEST_NO_SOCIAL) {
          await context.addInitScript(() => { window.__TEST_NO_SOCIAL = true; });
        }
        const page = await context.newPage();

        // login
        await loginWithEmail(page, creds);

        // navigate to target page (use BASE_URL to ensure absolute URL when config isn't loaded)
        let base = process.env.BASE_URL || 'http://localhost:5000';
        // If TEST_NO_SOCIAL is set, append a query param so the client hides Google/MS buttons during tests
        if (process.env.TEST_NO_SOCIAL && !(base.includes('noSocial='))) {
          base = base + (base.includes('?') ? '&' : '?') + 'noSocial=1';
        }
        await page.goto(`${base}/jibunfta/jibunfta.html`);

        // Wait for user status element update (some pages put user name/status in .user-status or #userStatus)
        const roleText = ROLE_DISPLAY[role];

        // Wait up to a few seconds for the role text to appear anywhere (checks common selectors and page text)
        try {
          await page.waitForFunction((rt) => {
            const possible = ['#userStatus', '.user-status', '.header-user', '.share-user-role'];
            for (const sel of possible) {
              const el = document.querySelector(sel);
              if (el && el.innerText && el.innerText.includes(rt)) return true;
            }
            if (document.body && document.body.innerText && document.body.innerText.includes(rt)) return true;
            return false;
          }, roleText, { timeout: 5000 });
        } catch (e) {
          // ignore timeout — we'll still do the manual check below which will fail the test
        }

        // Try a few selectors where role might be shown
        const possibleSelectors = ['#userStatus', '.user-status', '.header-user', '.share-user-role', 'text=' + roleText];
        let found = false;
        for (const sel of possibleSelectors) {
          try {
            const locator = page.locator(sel);
            if (await locator.count() > 0) {
              const txt = (await locator.first().innerText()).trim();
              if (txt.includes(roleText)) {
                found = true;
                break;
              }
            }
          } catch (e) {
            // ignore
          }
        }

        expect(found).toBeTruthy();

        // take screenshot for visual confirmation
        await page.screenshot({ path: `tests/e2e-snapshots/${role}-${vp.name}.png`, fullPage: true });

        await context.close();
      });
    }
  });
}

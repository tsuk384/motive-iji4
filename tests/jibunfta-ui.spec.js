const { test, expect } = require('@playwright/test');
const { loginWithEmail } = require('./helpers/auth');

// Pick any available test account from the environment
const CREDENTIALS = (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) ? { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }
  : (process.env.CM_EMAIL && process.env.CM_PASSWORD) ? { email: process.env.CM_EMAIL, password: process.env.CM_PASSWORD }
  : (process.env.PARTNER_EMAIL && process.env.PARTNER_PASSWORD) ? { email: process.env.PARTNER_EMAIL, password: process.env.PARTNER_PASSWORD }
  : (process.env.CLIENT_EMAIL && process.env.CLIENT_PASSWORD) ? { email: process.env.CLIENT_EMAIL, password: process.env.CLIENT_PASSWORD }
  : null;

function getBaseUrl() {
  let base = process.env.BASE_URL || 'http://localhost:5000';
  if (process.env.TEST_NO_SOCIAL && !(base.includes('noSocial='))) {
    base = base + (base.includes('?') ? '&' : '?') + 'noSocial=1';
  }
  return base;
}

test.describe('jibunFTA UI (basic)', () => {
  test.beforeEach(async ({ page }) => {
    if (!CREDENTIALS) {
      test.skip(true, 'Skipping jibunFTA UI tests because no test credentials are provided in env');
    }
  });

  test('view mode toggle switches between full and dual', async ({ page }) => {
    await loginWithEmail(page, CREDENTIALS);

    const base = getBaseUrl();
    await page.goto(`${base}/jibunfta/jibunfta.html`);

    // Wait for page to initialize (header/user status or chart container)
    try {
      await page.waitForFunction(() => {
        const possible = ['#userStatus', '.user-status', '.header-user', '.share-user-role'];
        for (const sel of possible) {
          const el = document.querySelector(sel);
          if (el && el.innerText && el.innerText.trim().length > 0) return true;
        }
        // fallback: chart container exists
        const chart = document.getElementById('chartContainer');
        return !!chart;
      }, { timeout: 5000 });
    } catch (e) {
      // ignore
    }

    await page.waitForSelector('#chartContainer', { timeout: 5000 });

    const chartDisplayInitial = await page.$eval('#chartContainer', el => window.getComputedStyle(el).display);
    expect(chartDisplayInitial).not.toBe('none');

    const dualDisplayInitial = await page.$eval('#dualViewMode', el => window.getComputedStyle(el).display);
    expect(dualDisplayInitial === 'none' || dualDisplayInitial === '').toBe(true);

    // Click to switch to dual view
    await page.click('#viewModeToggle');
    await page.waitForTimeout(200);

    const chartAfter = await page.$eval('#chartContainer', el => window.getComputedStyle(el).display);
    const dualAfter = await page.$eval('#dualViewMode', el => window.getComputedStyle(el).display);

    expect(chartAfter).toBe('none');
    expect(dualAfter === 'flex' || dualAfter === 'block' || dualAfter === '').toBe(true);

    // Switch back to full
    await page.click('#viewModeToggle');
    await page.waitForTimeout(200);

    const chartFinal = await page.$eval('#chartContainer', el => window.getComputedStyle(el).display);
    expect(chartFinal).not.toBe('none');
  });

  test('private mode toggle updates class and opacity', async ({ page }) => {
    await loginWithEmail(page, CREDENTIALS);
    const base = getBaseUrl();
    await page.goto(`${base}/jibunfta/jibunfta.html`);

    await page.waitForSelector('#privateModeToggle', { timeout: 5000 });

    const hasActive = await page.$eval('#privateModeToggle', el => el.classList.contains('active'));
    expect(hasActive).toBe(true);

    const opacityBefore = await page.$eval('#privateModeToggle', el => window.getComputedStyle(el).opacity);
    expect(opacityBefore === '0.7' || opacityBefore === '0.7').toBe(true);

    await page.click('#privateModeToggle');
    await page.waitForTimeout(100);

    const hasActiveAfter = await page.$eval('#privateModeToggle', el => el.classList.contains('active'));
    expect(hasActiveAfter).toBe(false);

    const opacityAfter = await page.$eval('#privateModeToggle', el => window.getComputedStyle(el).opacity);
    expect(opacityAfter).toBe('1');
  });

  test('import button shows confirm and clicks file input when confirmed', async ({ page }) => {
    await loginWithEmail(page, CREDENTIALS);
    const base = getBaseUrl();
    await page.goto(`${base}/jibunfta/jibunfta.html`);

    await page.waitForSelector('#importMandalaBtn', { timeout: 5000 });
    await page.waitForSelector('#csvFileInput', { timeout: 5000 });

    // Install a click listener on the hidden file input to record clicks
    await page.evaluate(() => {
      window.__csvClicked = false;
      const input = document.getElementById('csvFileInput');
      if (input) {
        input.addEventListener('click', () => { window.__csvClicked = true; });
      }
    });

    // Case: user cancels confirm -> file input not clicked
    await page.evaluate(() => { window.confirm = () => false; });
    await page.click('#importMandalaBtn');
    await page.waitForTimeout(100);
    let clicked = await page.evaluate(() => window.__csvClicked === true);
    expect(clicked).toBe(false);

    // Case: user accepts confirm -> file input click should be triggered
    await page.evaluate(() => { window.confirm = () => true; window.__csvClicked = false; });
    await page.click('#importMandalaBtn');
    await page.waitForTimeout(200);
    clicked = await page.evaluate(() => window.__csvClicked === true);
    expect(clicked).toBe(true);
  });
});

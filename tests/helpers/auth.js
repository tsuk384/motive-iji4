/**
 * Simple UI login helper using email/password form on /auth/auth.html
 * Expects page to be a Playwright Page instance
 */
async function loginWithEmail(page, { email, password }) {
  // navigate to auth page (use emulator flag if configured)
  const emulatorQuery = process.env.FIREBASE_AUTH_EMULATOR_HOST ? '?emulator=1' : '';
  // Use absolute URL because test creates its own browser context (not using baseURL from Playwright config)
  const base = process.env.BASE_URL || 'http://localhost:5000';
  await page.goto(`${base}/auth/auth.html${emulatorQuery}`);
  // capture console messages for debugging
  const logs = [];
  page.on('console', (m) => logs.push(m.text()));
  await page.fill('#email-login-input', email);
  await page.fill('#password-login-input', password);
  try {
    await Promise.all([
      page.click('#email-login-form button[type="submit"]'),
      // wait for either navigation or session state to update
      page.waitForFunction(() => !!sessionStorage.getItem('user_uid'))
    ]);
  } catch (e) {
    // On failure, capture debug artifacts to help investigate login issues
    try {
      const now = Date.now();
      const shot = `test-results/debug-login-${now}.png`;
      await page.screenshot({ path: shot, fullPage: true });
      console.log('Saved debug screenshot:', shot);
    } catch (sErr) {
      console.warn('Failed to save screenshot:', sErr);
    }
    console.log('Page console logs during login attempt:\n', logs.join('\n'));
    throw e;
  }
}

module.exports = { loginWithEmail };

# E2E (Playwright) tests

This project includes a sample Playwright E2E test to validate role-specific UI across multiple viewports.

## Setup

1. Install dev dependencies:

   npm install --save-dev @playwright/test
   npx playwright install

2. Provide test accounts as environment variables. See `tests/.env.example` for the expected vars. You can export them in your shell or use a `.env` loader.

3. Start your local server (e.g., `firebase serve` or host the `public/` folder on http://localhost:5000).

## Run tests

- Run all E2E tests:

  npm run test:e2e

- View HTML report (after run):

  npm run test:e2e:report

- Run tests with local Firebase emulators + automatic test-user creation (reads `tests/.env`):

  npm run test:e2e:emu

Notes:
- Playwright will automatically load environment variables from `tests/.env` before tests (via `tests/global-setup.js`).
- Tests will skip a role if its credentials are not provided.
- Tests take screenshots in `tests/e2e-snapshots/` so you can visually inspect results.

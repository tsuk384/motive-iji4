@echo off
REM Setup emulator accounts then run the single admin test with Playwright
echo RUN_PLAYWRIGHT_START
npm run emulators:setup:test-users
echo where_playwright:
where node_modules\.bin\playwright.cmd || echo not found
node_modules\.bin\playwright.cmd --version || echo playwright --version failed

REM Now run the test
node_modules\.bin\playwright.cmd test tests/role-responsive.spec.js -g "Role: admin" -vv || echo PLAYWRIGHT_FAILED=%ERRORLEVEL%
echo RUN_PLAYWRIGHT_END

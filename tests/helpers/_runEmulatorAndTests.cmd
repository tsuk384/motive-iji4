@echo off
REM This script is executed by `firebase emulators:exec` on Windows to avoid quoting issues.
call npm run emulators:setup:test-users

call node_modules\.bin\playwright.cmd -- tests/role-responsive.spec.js
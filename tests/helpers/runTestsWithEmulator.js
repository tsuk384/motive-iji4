const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

function parseDotEnv(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split(/\r?\n/);
  const env = {};
  for (let line of lines) {
    line = line.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.substring(0, eq).trim();
    let val = line.substring(eq + 1);
    // Remove optional surrounding quotes
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.substring(1, val.length - 1);
    }
    env[key] = val;
  }
  return env;
}

(async () => {
  const envPath = path.resolve(__dirname, '..', '.env');
  const env = parseDotEnv(envPath);

  // Ensure emulator hosts
  env.FIREBASE_AUTH_EMULATOR_HOST = env.FIREBASE_AUTH_EMULATOR_HOST || 'localhost:9099';
  env.FIRESTORE_EMULATOR_HOST = env.FIRESTORE_EMULATOR_HOST || 'localhost:8080';

  // Merge into process.env for the child
  const childEnv = Object.assign({}, process.env, env);
  // Default to running tests with only email/password login visible to avoid OAuth popup flows in CI/dev
  childEnv.TEST_NO_SOCIAL = childEnv.TEST_NO_SOCIAL || '1';

  // Ensure the Admin SDK and emulators use the same projectId as the app's firebase config when possible
  try {
    const firebaseConfigPath = path.resolve(process.cwd(), 'public', 'common', 'firebase-config.json');
    if (fs.existsSync(firebaseConfigPath)) {
      const cfg = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8'));
      if (cfg && cfg.projectId) {
        childEnv.GCLOUD_PROJECT = childEnv.GCLOUD_PROJECT || cfg.projectId;
      }
    }
  } catch (e) {
    // ignore
  }

  // Ensure Java bin is on PATH for the child process (common Temurin install locations)
  const possibleJavaBins = [
    'C:\\Program Files\\Eclipse Adoptium\\jdk-21.0.9.10-hotspot\\bin',
    'C:\\Program Files\\Eclipse Adoptium\\jdk-17.0.17.10-hotspot\\bin',
    'C:\\Program Files\\Java\\jdk-21\\bin'
  ];
  for (const javaBin of possibleJavaBins) {
    try {
      if (fs.existsSync(javaBin)) {
        if (!childEnv.PATH || !childEnv.PATH.includes(javaBin)) {
          childEnv.PATH = `${javaBin}${path.delimiter}${childEnv.PATH || ''}`;
        }
        break;
      }
    } catch (e) {
      // ignore
    }
  }

  console.log('Starting Firebase emulators, creating test users, then running Playwright tests...');

  // Spawn a long-running emulator process and manage its lifecycle explicitly. This avoids the quoting/PATH issues
  // we observed when using emulators:exec on Windows.
  const { spawn } = require('child_process');
  function startEmulators() {
    return new Promise((resolve, reject) => {
      // Prefer local firebase cmd on Windows
      // Prefer running the firebase JS entrypoint via the same Node executable this script is using.
      const firebaseCliJs = path.resolve(process.cwd(), 'node_modules', 'firebase-tools', 'lib', 'bin', 'firebase.js');
      if (!fs.existsSync(firebaseCliJs)) {
        // fallback to .cmd
        const cmd = path.resolve(process.cwd(), 'node_modules', '.bin', 'firebase.cmd');
        const args = ['emulators:start', '--only', 'auth,firestore,hosting'];
        console.log('Spawning (fallback):', cmd, args.join(' '));
        const cmdStr = `"${cmd}" ${args.join(' ')}`;
        // use shell for .cmd
        var emu = spawn(cmdStr, { env: childEnv, cwd: process.cwd(), shell: true });
      } else {
        // Run via explicit node executable so the child has a valid Node
        const nodeExec = process.execPath;
        const args = [firebaseCliJs, 'emulators:start', '--only', 'auth,firestore,hosting'];
        console.log('Spawning via node:', nodeExec, args.join(' '));
        var emu = spawn(nodeExec, args, { env: childEnv, cwd: process.cwd(), shell: false });
      }

      let buffer = '';
      const timeout = setTimeout(() => {
        reject(new Error('Emulator start timed out'));
      }, 300000); // 5 minutes

      emu.stdout.on('data', (d) => {
        const s = d.toString();
        process.stdout.write(s);
        buffer += s;
        if (buffer.includes('All emulators ready') || buffer.includes('All emulators ready!')) {
          clearTimeout(timeout);
          resolve(emu);
        }
      });

      emu.stderr.on('data', (d) => {
        process.stderr.write(d.toString());
      });

      emu.on('error', (err) => {
        clearTimeout(timeout);
        reject(err);
      });

      emu.on('exit', (code) => {
        clearTimeout(timeout);
        if (code !== 0) {
          reject(new Error(`Emulators process exited with code ${code}`));
        }
      });
    });
  }

  let emuProcess;
  try {
    emuProcess = await startEmulators();

    // Run setup script to create users using the same Node executable
    console.log('Running setupEmulatorAccounts.js...');
    const { spawnSync } = require('child_process');
    const setup = spawnSync(process.execPath, ['tests/helpers/setupEmulatorAccounts.js'], { stdio: 'inherit', env: childEnv, cwd: process.cwd() });
    if (setup.status !== 0) throw new Error('setupEmulatorAccounts.js failed');

    // Run Playwright tests via the Playwright JS CLI using the same Node executable
    console.log('Running Playwright tests...');
    const pwCli = path.resolve(process.cwd(), 'node_modules', '@playwright', 'test', 'cli.js');
    // Default: run full test suite. You can set TEST_ARGS env var to pass extra args (e.g., "tests/my.spec.js -g \"Role: admin\"")
    const pwArgs = [pwCli, 'test'];

    // If TEST_ARGS doesn't include reporter settings, add an HTML + JSON reporter (JSON saved under test-results)
    if (!childEnv.TEST_ARGS || !/--reporter/.test(childEnv.TEST_ARGS)) {
      const reportDir = path.resolve(process.cwd(), 'test-results');
      if (!fs.existsSync(reportDir)) fs.mkdirSync(reportDir, { recursive: true });
      // Generate HTML report explicitly into a known directory so `playwright show-report` can find it
      pwArgs.push('--reporter=html=playwright-report');
      pwArgs.push('--reporter=json');
    }

    if (childEnv.TEST_ARGS) {
      const extra = childEnv.TEST_ARGS.split(' ').filter(Boolean);
      pwArgs.push(...extra);
    }

    // Execute Playwright CLI using the same Node executable (keeps environment consistent)
    // Capture stdout so we can save the JSON reporter output to a file while still logging it
    const pw = spawnSync(process.execPath, pwArgs, { stdio: ['ignore', 'pipe', 'pipe'], env: childEnv, cwd: process.cwd() });
    const exitCode = pw.status || 0;

    if (pw.stdout && pw.stdout.length) {
      // print stdout and also attempt to save as JSON report
      process.stdout.write(pw.stdout);
      const jsonReportPath = path.resolve(process.cwd(), 'test-results', 'playwright-report.json');
      try { fs.writeFileSync(jsonReportPath, pw.stdout); } catch (e) { /* ignore */ }
    }
    if (pw.stderr && pw.stderr.length) process.stderr.write(pw.stderr);

    // Print a brief summary from the Playwright JSON report (if generated) even when tests failed
    try {
      const jsonReportPath = path.resolve(process.cwd(), 'test-results', 'playwright-report.json');
      if (fs.existsSync(jsonReportPath)) {
        const rpt = JSON.parse(fs.readFileSync(jsonReportPath, 'utf8'));
        // Prefer using the built-in stats if available
        const stats = rpt && rpt.stats ? rpt.stats : null;
        const counts = {
          passed: stats ? (stats.expected || 0) : 0,
          failed: stats ? (stats.unexpected || 0) : 0,
          skipped: stats ? (stats.skipped || 0) : 0,
          flaky: stats ? (stats.flaky || 0) : 0,
          timedOut: 0
        };

        // If stats were not available, fall back to walking the JSON structure
        if (!stats) {
          function walk(obj) {
            if (!obj || typeof obj !== 'object') return;
            if (Array.isArray(obj)) return obj.forEach(walk);
            if (obj.status && typeof obj.status === 'string') {
              const s = obj.status.toLowerCase();
              counts[s] = (counts[s] || 0) + 1;
            }
            Object.values(obj).forEach(walk);
          }
          walk(rpt);
        }

        console.log('\nPlaywright JSON report found:', jsonReportPath);
        console.log('Summary:', counts);

        // Gather failure details and show top failures
        const failures = [];
        function collectFailures(obj, stack = []) {
          if (!obj || typeof obj !== 'object') return;
          if (obj.title) stack = stack.concat(obj.title);
          if (Array.isArray(obj.results)) {
            for (const res of obj.results) {
              if (res.status && res.status !== 'passed') {
                const error = res.error || (res.errors && res.errors[0]) || null;
                failures.push({ context: stack.join(' > '), status: res.status, duration: res.duration, error: error, attachments: res.attachments || [] });
              }
            }
          }
          for (const v of Object.values(obj)) collectFailures(v, stack);
        }
        collectFailures(rpt);
        if (failures.length > 0) {
          console.log('\nTop failures:');
          failures.slice(0, 20).forEach((f, i) => {
            const msg = f.error && (f.error.message || f.error.stack || JSON.stringify(f.error)) || 'no error message';
            console.log(`#${i + 1} ${f.context} — ${msg.split('\n')[0]}`);
            if (f.attachments && f.attachments.length) {
              console.log('   attachments:', f.attachments.map(a => a.path || a.name).join(', '));
            }
          });
        }

        // Save a compact last-run summary for consumers
        const lastRunPath = path.resolve(process.cwd(), 'test-results', '.last-run.json');
        const lastRun = { report: jsonReportPath, summary: counts, stats: stats || null, failures: failures.slice(0, 20), timestamp: new Date().toISOString() };
        try { fs.writeFileSync(lastRunPath, JSON.stringify(lastRun, null, 2)); } catch (e) { /* ignore */ }
        console.log('A small summary was written to', lastRunPath);
        console.log('HTML report: open with `npm run test:e2e:report` or inspect `playwright-report/` directory.\n');
      } else {
        console.log('\nNo Playwright JSON report was generated. To generate one, set TEST_ARGS or remove existing --reporter flags.');
      }
    } catch (e) {
      console.warn('Failed to summarize Playwright report:', e);
    }

    if (exitCode !== 0) throw new Error('Playwright tests failed');

    console.log('Tests finished — shutting down emulators...');
  } catch (e) {
    console.error('Error during test run:', e);
    if (emuProcess && !emuProcess.killed) {
      try { emuProcess.kill('SIGINT'); } catch (er) { /* ignore */ }
    }
    process.exit(e.status || 1);
  }

  // Try to gracefully stop emulators
  try {
    if (emuProcess && !emuProcess.killed) {
      emuProcess.kill('SIGINT');
      // wait briefly for shutdown
      await new Promise((res) => setTimeout(res, 2000));
    }
    // As a fallback, call firebase emulators:stop
    try {
      execSync('node_modules\\.bin\\firebase.cmd emulators:stop', { stdio: 'inherit', env: childEnv, cwd: process.cwd() });
    } catch (e) {
      // ignore
    }
    console.log('Emulators stopped.');
  } catch (e) {
    console.error('Failed to stop emulators:', e);
  }
})();

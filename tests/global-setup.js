const fs = require('fs');
const path = require('path');

module.exports = async () => {
  const envPath = path.resolve(__dirname, '.env');
  if (!fs.existsSync(envPath)) {
    console.log('No tests/.env found; skipping env load.');
    return;
  }
  console.log('Loading environment variables from tests/.env...');
  const content = fs.readFileSync(envPath, 'utf8');
  const lines = content.split(/\r?\n/);
  for (let line of lines) {
    line = line.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.substring(0, eq).trim();
    let val = line.substring(eq + 1);
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.substring(1, val.length - 1);
    }
    if (typeof process.env[key] === 'undefined') {
      process.env[key] = val;
    }
  }
  console.log('Environment variables loaded.');
};
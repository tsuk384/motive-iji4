#!/usr/bin/env node
// migrate_allowed_users_roles.js
// Usage:
//   node migrate_allowed_users_roles.js /path/to/serviceAccount.json [--dry-run]
//
// This script scans `allowed_users` documents and copies role data from
// a subcollection `userSettings/role` into the top-level field
// `userSettings.role`, then deletes the subdoc. Use --dry-run to preview.

const admin = require('firebase-admin');
const path = require('path');

async function main() {
  const svcPath = process.argv[2] || process.env.SERVICE_ACCOUNT_PATH;
  const dryRun = process.argv.includes('--dry-run');

  if (!svcPath) {
    console.error('Missing service account JSON path.');
    console.error('Usage: node migrate_allowed_users_roles.js /path/to/serviceAccount.json [--dry-run]');
    process.exitCode = 2;
    return;
  }

  const svcFullPath = path.resolve(svcPath);
  console.log('Service account:', svcFullPath);
  if (dryRun) console.log('Running in DRY RUN mode (no writes)');

  const fs = require('fs');
  if (!fs.existsSync(svcFullPath)) {
    console.error('Service account file not found at:', svcFullPath);
    process.exitCode = 2;
    return;
  }

  let credJson;
  try {
    const raw = fs.readFileSync(svcFullPath, 'utf8');
    credJson = JSON.parse(raw);
  } catch (e) {
    console.error('Failed to read or parse service account JSON:', e.message || e);
    process.exitCode = 2;
    return;
  }

  admin.initializeApp({
    credential: admin.credential.cert(credJson)
  });

  const db = admin.firestore();

  const snapshot = await db.collection('allowed_users').get();
  console.log(`Found ${snapshot.size} documents in allowed_users`);

  for (const docSnap of snapshot.docs) {
    const uid = docSnap.id;
    const data = docSnap.data() || {};

    const topRole = data?.userSettings?.role;
    if (topRole) {
      console.log(uid, 'already has top-level role, skipping');
      continue;
    }

    // Try subcollection userSettings/role
    const roleDocRef = db.collection('allowed_users').doc(uid).collection('userSettings').doc('role');
    const roleSnap = await roleDocRef.get();
    if (!roleSnap.exists) {
      console.log(uid, 'no role subdoc found, skipping');
      continue;
    }

    const roleData = roleSnap.data();
    console.log(uid, 'will migrate role:', roleData);

    if (!dryRun) {
      // set top-level field
      await db.collection('allowed_users').doc(uid).set({
        userSettings: { role: roleData }
      }, { merge: true });

      // delete subdoc
      await roleDocRef.delete();
      console.log(uid, 'migrated and removed subdoc');
    }
  }

  console.log('Migration finished');
}

main().catch(err => {
  console.error('Migration failed:', err);
  process.exitCode = 1;
});

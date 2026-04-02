/*
 * Create test users in the Firebase Auth emulator and mark them allowed in Firestore emulator.
 * Usage:
 *   - Start emulators:  npm run emulators:start
 *   - Run this script:  npm run emulators:setup:test-users
 *
 * It reads env vars for emails/passwords (same names used in tests):
 * ADMIN_EMAIL, ADMIN_PASSWORD, CM_EMAIL, CM_PASSWORD, PARTNER_EMAIL, PARTNER_PASSWORD, CLIENT_EMAIL, CLIENT_PASSWORD
 */

const admin = require('firebase-admin');

const AUTH_EMULATOR_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST || 'localhost:9099';
const FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || 'localhost:8080';

process.env.FIREBASE_AUTH_EMULATOR_HOST = AUTH_EMULATOR_HOST;
process.env.FIRESTORE_EMULATOR_HOST = FIRESTORE_EMULATOR_HOST;

// Initialize Admin SDK with only projectId so it uses emulator endpoints
admin.initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'demo-project' });

const db = admin.firestore();
const auth = admin.auth();

const roleUsers = {
  admin: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD, uid: 'zfjQH4vhCHT8OWiaZqcnpZQNHQY2' },
  clientManager: { email: process.env.CM_EMAIL || process.env.CLIENT_MANAGER_EMAIL, password: process.env.CM_PASSWORD || process.env.CLIENT_MANAGER_PASSWORD, uid: '240CvxeyobgvRoqCKNVIkSTySnw2' },
  partner: { email: process.env.PARTNER_EMAIL, password: process.env.PARTNER_PASSWORD, uid: 'DFCj1xsiwHYzmUZR16pTj6S6ZQH2' },
  client: { email: process.env.CLIENT_EMAIL, password: process.env.CLIENT_PASSWORD, uid: 'JkiKkVrCKTObEpLyoMVKxJOWalj1' }
};

async function ensureUser(role, info) {
  try {
    let userRecord;
    try {
      userRecord = await auth.getUserByEmail(info.email);
      console.log(`User exists: ${info.email} (uid=${userRecord.uid})`);
    } catch (e) {
      userRecord = await auth.createUser({ email: info.email, password: info.password, uid: info.uid });
      console.log(`Created user: ${info.email} (uid=${userRecord.uid})`);
    }

    // mark allowed in Firestore and set a structured role object expected by the app
    try {
      const roleObj = { [role]: true };
      const displayName = (info.email || '').split('@')[0];
      await db.doc(`allowed_users/${userRecord.uid}`).set({ userSettings: { role: roleObj }, displayName }, { merge: true });
      console.log(`Set allowed_users/${userRecord.uid} with role ${JSON.stringify(roleObj)}`);
    } catch (e) {
      console.error('Failed to write allowed_users:', e);
    }
  } catch (e) {
    console.error(`Failed to ensure user for role ${role}:`, e);
  }
}

(async () => {
  console.log('Using Auth emulator at', AUTH_EMULATOR_HOST);
  console.log('Using Firestore emulator at', FIRESTORE_EMULATOR_HOST);
  for (const [role, info] of Object.entries(roleUsers)) {
    await ensureUser(role, info);
  }
  console.log('Done.');
})();

const fs = require('fs-extra');
const path = require('path');

/**
 * firebase.json をカスタマイズ
 * @param {string} repoPath - リポジトリパス
 * @param {string} projectId - Firebase プロジェクトID
 * @param {string} siteName - Firebase Hosting サイト名
 */
async function customizeFirebaseJson(repoPath, projectId, siteName) {
  const firebaseJsonPath = path.join(repoPath, 'firebase.json');

  const firebaseJson = {
    hosting: {
      site: siteName,
      public: 'public',
      headers: [
        {
          source: '**',
          headers: [
            { key: 'X-Content-Type-Options', value: 'nosniff' },
            {
              key: 'Cross-Origin-Opener-Policy',
              value: 'same-origin-allow-popups',
            },
          ],
        },
      ],
      rewrites: [],
    },
    functions: {
      source: 'functions',
    },
    firestore: {
      rules: 'firestore.rules',
      indexes: 'firestore.indexes.json',
    },
    emulators: {
      auth: { port: 9099 },
      firestore: { port: 8080 },
      hosting: { port: 5000 },
      ui: { enabled: false },
    },
  };

  await fs.writeJSON(firebaseJsonPath, firebaseJson, { spaces: 2 });
  console.log(`✓ firebase.json をカスタマイズしました`);
}

/**
 * .firebaserc をカスタマイズ
 * @param {string} repoPath - リポジトリパス
 * @param {string} projectId - Firebase プロジェクトID
 */
async function customizeFirebaserc(repoPath, projectId) {
  const firebaseRcPath = path.join(repoPath, '.firebaserc');

  const firebaseRc = {
    projects: {
      public: projectId,
    },
    targets: {},
    etags: {},
  };

  await fs.writeJSON(firebaseRcPath, firebaseRc, { spaces: 2 });
  console.log(`✓ .firebaserc をカスタマイズしました`);
}

/**
 * firebase-config.json をカスタマイズ
 * @param {string} repoPath - リポジトリパス
 * @param {object} firebaseConfig - Firebase SDK 設定
 */
async function customizeFirebaseConfig(repoPath, firebaseConfig) {
  const configPath = path.join(repoPath, 'public', 'common', 'firebase-config.json');

  await fs.writeJSON(configPath, firebaseConfig, { spaces: 2 });
  console.log(`✓ firebase-config.json をカスタマイズしました`);
}

/**
 * Firebase設定テンプレート生成（手動入力用）
 * @returns {object} テンプレート
 */
function getFirebaseConfigTemplate() {
  return {
    apiKey: 'YOUR_API_KEY',
    authDomain: 'your-project.firebaseapp.com',
    projectId: 'your-project-id',
    storageBucket: 'your-project.appspot.com',
    messagingSenderId: '123456789',
    appId: '1:123456789:web:abcdef123456',
    measurementId: 'G-ABCDEFGHIJ',
  };
}

module.exports = {
  customizeFirebaseJson,
  customizeFirebaserc,
  customizeFirebaseConfig,
  getFirebaseConfigTemplate,
};

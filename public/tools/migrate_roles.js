// migrate_roles.js - client-side migration tool
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithPopup, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, collection, getDocs, doc, getDoc, setDoc, deleteDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const logEl = document.getElementById('log');
const btnInit = document.getElementById('btn-init');
const btnDry = document.getElementById('btn-dry');
const btnRun = document.getElementById('btn-run');

function log(...args) {
  console.log(...args);
  logEl.textContent = (logEl.textContent === '未実行' ? '' : logEl.textContent + '\n') + args.map(a => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' ');
}

let app, auth, db, currentUser;
let currentIsAdmin = false;

async function initFirebase() {
  try {
    const resp = await fetch('../common/firebase-config.json');
    if (!resp.ok) throw new Error('firebase-config.json が読み込めません');
    const cfg = await resp.json();
    app = initializeApp(cfg);
    auth = getAuth(app);
    db = getFirestore(app);
    log('Firebase 初期化完了');
    return true;
  } catch (e) {
    log('Firebase 初期化失敗:', e.message || e);
    return false;
  }
}

async function ensureAdmin() {
  // Non-throwing admin check: return true if admin, false otherwise.
  if (!auth || !currentUser) return false;
  try {
    const allowedRef = doc(db, 'allowed_users', currentUser.uid);
    const snap = await getDoc(allowedRef);
    if (!snap.exists()) return false;
    const data = snap.data();
    const role = data?.userSettings?.role;
    const isAdmin = !!(role && role.admin === true) || (data?.userSettings?.role?.admin === true);
    return !!isAdmin;
  } catch (e) {
    console.warn('ensureAdmin check failed', e);
    return false;
  }
}

async function debugLogCurrentUserAllowedDoc() {
  if (!auth || !currentUser) return;
  try {
    const allowedRef = doc(db, 'allowed_users', currentUser.uid);
    const snap = await getDoc(allowedRef);
    if (!snap.exists()) {
      log('[Debug] allowed_users doc: NOT FOUND for', currentUser.uid);
    } else {
      const data = snap.data();
      log('[Debug] allowed_users doc data:', data);
      const topRole = data?.userSettings?.role;
      log('[Debug] top-level role:', topRole);
    }

    // try subdoc
    try {
      const roleDocRef = doc(db, 'allowed_users', currentUser.uid, 'userSettings', 'role');
      const roleSnap = await getDoc(roleDocRef);
      if (!roleSnap.exists()) {
        log('[Debug] subdoc allowed_users/{uid}/userSettings/role: NOT FOUND');
      } else {
        log('[Debug] subdoc allowed_users/{uid}/userSettings/role data:', roleSnap.data());
      }
    } catch (e) {
      log('[Debug] failed to read subdoc allowed_users/{uid}/userSettings/role:', e.message || e);
    }
  } catch (e) {
    log('[Debug] failed to read allowed_users doc for current user:', e.code || e.message || e);
  }
}

async function scanAndPlan() {
  log('スキャン開始: allowed_users を走査します...');
  const col = collection(db, 'allowed_users');
  let snap;
  try {
    snap = await getDocs(col);
  } catch (e) {
    log('スキャンで Firestore エラー発生:', e.code || e.message || e);
    log('このエラーはセキュリティルールによる拒否（Missing or insufficient permissions）である可能性が高いです。');
    log('対応策: (1) サーバ側スクリプトで実行する (推奨)、(2) 一時的にルールを緩めてクライアントから list を許可する、または (3) 管理者のトップレベル role を追加してルールが検出できるようにする');
    throw e;
  }
  const plans = [];
  for (const d of snap.docs) {
    const uid = d.id;
    const data = d.data() || {};
    const topRole = data?.userSettings?.role;
    if (topRole) continue; // already has top-level role

    // try subdoc
    const roleDocRef = doc(db, 'allowed_users', uid, 'userSettings', 'role');
    const roleSnap = await getDoc(roleDocRef);
    if (!roleSnap.exists()) continue;
    const roleData = roleSnap.data();
    plans.push({ uid, roleData });
  }
  log(`スキャン完了: ${plans.length} 件移行予定`);
  plans.forEach(p => log('予定:', p.uid, p.roleData));
  return plans;
}

async function executeMigration(plans, dryRun = true) {
  log(`実行開始 (dryRun=${dryRun})`);
  for (const p of plans) {
    log('処理:', p.uid, p.roleData);
    if (!dryRun) {
      await setDoc(doc(db, 'allowed_users', p.uid), { userSettings: { role: p.roleData } }, { merge: true });
      await deleteDoc(doc(db, 'allowed_users', p.uid, 'userSettings', 'role'));
      log('完了:', p.uid);
    }
  }
  log('実行終了');
}

btnInit.addEventListener('click', async () => {
  logEl.textContent = '';
  btnDry.disabled = true;
  btnRun.disabled = true;
  const ok = await initFirebase();
  if (!ok) return;

  // auth listener
  onAuthStateChanged(auth, async user => {
    currentUser = user;
    if (user) {
      log('ログイン中:', user.uid, user.email);
      try {
        const isAdmin = await ensureAdmin();
        currentIsAdmin = !!isAdmin;
        if (isAdmin) {
          log('管理者確認 OK');
        } else {
          log('管理者権限がありません — ただし移行を実行できるように設定しました。実行は自己責任で行ってください。');
        }
        btnDry.disabled = false;
        btnRun.disabled = false;
      } catch (e) {
        log('管理者確認チェックでエラーが発生しました:', e.message || e);
        // allow proceeding but warn
        btnDry.disabled = false;
        btnRun.disabled = false;
      }
    } else {
      log('未ログイン');
      log('ログインしてください（Google）');
      // add login button if not present
      if (!document.getElementById('google-login-btn')) {
        const p = document.createElement('button');
        p.id = 'google-login-btn';
        p.textContent = 'Google でログイン';
        p.className = 'btn';
        p.onclick = async () => {
          const provider = new GoogleAuthProvider();
          try { await signInWithPopup(auth, provider); } catch (e) { log('ログイン失敗', e.message || e); }
        };
        document.querySelector('.actions').appendChild(p);
      }
    }
  });
});

btnDry.addEventListener('click', async () => {
  try {
    const plans = await scanAndPlan();
    if (!plans.length) log('移行予定はありません');
  } catch (e) {
    log('ドライランでエラー:', e.message || e);
  }
});

btnRun.addEventListener('click', async () => {
  // If not admin, show extra-warning
  if (!currentIsAdmin) {
    const ok = confirm('管理者権限が検出されません。本番実行を続けると書き込みが行われます。\nこの操作は取り消せません。実行しますか？');
    if (!ok) return;
  } else {
    if (!confirm('本当に実行しますか？（取り消せません）')) return;
  }
  try {
    const plans = await scanAndPlan();
    if (!plans.length) { log('実行する項目がありません'); return; }
    await executeMigration(plans, false);
  } catch (e) {
    log('実行でエラー:', e.message || e);
  }
});

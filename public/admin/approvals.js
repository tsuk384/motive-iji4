// approvals.js - 管理者向け承認ページのスクリプト
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, collection, query, where, orderBy, getDocs, doc, updateDoc, setDoc, serverTimestamp, getDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

let app, auth, db;

async function init() {
  try {
    const resp = await fetch('../common/firebase-config.json');
    const cfg = await resp.json();
    app = initializeApp(cfg);
    auth = getAuth(app);
    db = getFirestore(app);

    // load header (existing loader)
    try { await window.HeaderLoader?.loadHeader('#header-placeholder'); } catch (e) { /* ignore */ }

    // Setup logout button event handler
    const logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) {
      logoutBtn.onclick = () => {
        signOut(auth).then(() => {
          window.location.href = '/auth/auth.html';
        }).catch(err => console.error('Logout error:', err));
      };
    }

    onAuthStateChanged(auth, async user => {
      if (!user) {
        location.href = '/auth/auth.html';
        return;
      }

      // Show logout button when user is authenticated
      const logoutBtn = document.getElementById('logout-btn');
      if (logoutBtn) {
        logoutBtn.style.display = 'inline-block';
        logoutBtn.addEventListener('click', async () => {
          try {
            await signOut(auth);
            window.location.href = '/auth/auth.html';
          } catch (error) {
            console.error('ログアウトエラー:', error);
          }
        });
      }

      // Debug: show current auth user and query status
      try { console.info('[approvals.js] init: onAuthStateChanged, user=', { uid: user.uid, email: user.email, displayName: user.displayName }); } catch(e) { console.warn('[approvals.js] failed to log user info', e); }

      // verify that current user is admin (allowed_users/{uid}.userSettings.role.admin === true)
      try {
        const allowedDoc = await getDoc(doc(db, 'allowed_users', user.uid));
        const userData = allowedDoc.exists() ? allowedDoc.data() : null;
        console.info('[approvals.js] allowed_users doc for current user:', { exists: allowedDoc.exists(), data: userData });
        if (allowedDoc.exists()) {
          // If role data is present top-level, show it
          try { console.info('[approvals.js] top-level role info:', userData?.userSettings?.role); } catch(e) { console.warn('[approvals.js] top-level role logging failed', e); }
          // サブドキュメント読み込みはスキップ（ルールで許可されていないため）
        }
        const isAdmin = !!(userData && userData.userSettings && userData.userSettings.role && userData.userSettings.role.admin === true);
        if (!allowedDoc.exists()) {
          document.getElementById('requests').textContent = '管理者アカウントが見つかりません。allowed_users にドキュメントがあることを確認してください。';
          console.warn('Access denied: allowed_users doc for current user not found');
          return;
        }
        if (!isAdmin) {
          // If doc exists but admin flag not set on top-level role field, provide a helpful message
          let more = '';
          try {
            const roleDoc = await getDoc(doc(db, 'allowed_users', user.uid, 'userSettings', 'role'));
            if (roleDoc.exists()) {
              more = '\n役割情報が subdoc (allowed_users/{uid}/userSettings/role) にあるようです。' +
                     ' ルールはトップレベルの userSettings.role.admin を参照するため、管理者権限が正しく認識されません。' +
                     ' このプロジェクトには移行スクリプト (scripts/migrate_allowed_users_roles.js) が用意されています。';
            }
          } catch (e) {
            console.warn('failed to read role subdoc for more info', e);
          }
          document.getElementById('requests').textContent = 'このページは管理者のみアクセスできます（allowed_users の userSettings.role.admin を確認してください）。' + more;
          console.warn('Access denied: current user is not admin (userSettings.role.admin missing or false)');
          return;
        }
        
        // ヘッダーにユーザー情報を表示
        const userStatusEl = document.getElementById('user-status');
        if (userStatusEl) {
          const roleStr = userData.userSettings?.role
            ? Object.keys(userData.userSettings.role)
              .filter(key => userData.userSettings.role[key])
              .map(role => {
                switch(role) {
                  case 'admin': return '管理者';
                  case 'clientManager': return 'クライアント管理者';
                  case 'partner': return 'パートナー';
                  case 'client': return 'クライアント';
                  default: return role;
                }
              })
              .join(', ')
            : '';
          userStatusEl.textContent = (user.displayName || user.email) + (roleStr ? ` (${roleStr})` : '');
        }
        
        // 管理者リンクを表示
        showAdminLinks();
      } catch (e) {
        console.warn('Failed to verify admin status', e);
        document.getElementById('requests').textContent = '管理ユーザーの確認に失敗しました（コンソールを確認してください）。';
        return;
      }

      // query pending requests; fallback if index not yet created
      try {
        const q = query(collection(db, 'access_requests'), where('status', '==', 'pending'), orderBy('createdAt'));
        const snap = await getDocs(q);
        console.info('[approvals.js] access_requests snapshot size:', snap.size);
        const arr = await toArray(snap);
        for (const r of arr) {
          try {
            console.debug('[approvals.js] request item:', { id: r.id, data: r.data });
            // log createdAt details if available
            const ts = r.data.createdAt;
            if (ts && ts.toDate) console.debug('[approvals.js] request createdAt:', r.id, ts.toDate());
            else if (ts && ts.toMillis) console.debug('[approvals.js] request createdAt (ms):', r.id, ts.toMillis());
          } catch (e) { console.warn('[approvals.js] failed to log request item info', e); }
        }
        renderRequests(arr);
      } catch (err) {
        console.warn('Firestore query failed (possibly needs a composite index). Attempting fallback without composite index', err);
        // If Firestore included an index URL in the error message, expose it as a clickable admin link
        try {
          const requestsEl = document.getElementById('requests');
          if (requestsEl && err && err.message) {
            const urlMatch = err.message.match(/https?:\/\/[^\s"']+/);
            if (urlMatch && urlMatch[0]) {
              const alertDiv = document.createElement('div');
              alertDiv.className = 'index-alert';
              const href = urlMatch[0];
              alertDiv.innerHTML = `
                <p style="margin:0; padding:0.6rem;">このページのクエリは Firestore のコンポジットインデックスを必要としています。自動で作成するには<a href="${href}" target="_blank" rel="noopener noreferrer">Firebase Console でインデックスを作成</a>するか、CLI で以下を実行してください: <code>firebase deploy --only firestore:indexes</code></p>
              `.trim();
              requestsEl.insertBefore(alertDiv, requestsEl.firstChild);
            }
          }
        } catch (e) { /* ignore */ }
        console.info('If you see a "query requires an index" message in the console, you can create the index using the Firebase Console or run: firebase deploy --only firestore:indexes');
        // If the query requires an index, fallback to a no-order query then sort client-side
        try {
          const q2 = query(collection(db, 'access_requests'), where('status', '==', 'pending'));
          const snap2 = await getDocs(q2);
          const arr = toArray(snap2);
          arr.sort((a, b) => {
            const ta = a.data.createdAt && a.data.createdAt.toMillis ? a.data.createdAt.toMillis() : 0;
            const tb = b.data.createdAt && b.data.createdAt.toMillis ? b.data.createdAt.toMillis() : 0;
            return ta - tb;
          });
          renderRequests(arr);
        } catch (err2) {
          console.error('fallback query also failed', err2);
          document.getElementById('requests').textContent = 'リクエストの取得に失敗しました（コンソールを確認してください）';
        }
      }
    });
  } catch (err) {
    console.error('初期化エラー', err);
    document.getElementById('requests').textContent = '初期化に失敗しました。コンソールを確認してください。';
  }
}

function toArray(querySnapshot) {
  const arr = [];
  querySnapshot.forEach(docSnap => {
    arr.push({ id: docSnap.id, data: docSnap.data() });
  });
  return arr;
}

function renderRequests(requests) {
  const container = document.getElementById('requests');
  container.innerHTML = '';
  if (!requests.length) {
    container.innerHTML = '<p>保留中のリクエストはありません。</p>';
    return;
  }

  requests.forEach(req => {
    const el = document.createElement('div');
    el.className = 'request';
    const left = document.createElement('div');
    // Map stored role values to user-friendly Japanese display names
    const roleVal = req.data.requestedRole || 'client';
    const roleName = (r => {
      switch (r) {
        case 'partner': return 'パートナー';
        case 'client': return 'クライアント';
        case 'admin': return '管理者';
        default: return r;
      }
    })(roleVal);
    left.innerHTML = `<strong>${req.data.displayName || req.data.uid}</strong><div class="meta">Email: ${req.data.email || '—'} &nbsp; UID: ${req.data.uid} &nbsp; 役割: ${roleName} &nbsp; Method: ${req.data.method || '—'}</div>`;
    const actions = document.createElement('div');
    actions.className = 'actions';
    const approveBtn = document.createElement('button');
    approveBtn.textContent = '承認';
    approveBtn.className = 'btn';
    approveBtn.onclick = () => approve(req.id, req.data);
    const rejectBtn = document.createElement('button');
    rejectBtn.textContent = '却下';
    rejectBtn.className = 'btn btn-danger';
    rejectBtn.onclick = () => reject(req.id, req.data);
    actions.appendChild(approveBtn);
    actions.appendChild(rejectBtn);
    el.appendChild(left);
    el.appendChild(actions);
    container.appendChild(el);
  });
}

async function approve(reqId, data) {
  try {
    console.info('[approvals.js] Approve clicked', { reqId, data, currentUser: auth.currentUser ? { uid: auth.currentUser.uid, email: auth.currentUser.email } : null });
    // create allowed_users/{uid} with userSettings.role booleans
    const roles = { admin: false, clientManager: false, partner: false, client: false };
    if (data.requestedRole === 'partner') roles.partner = true;
    else if (data.requestedRole === 'clientManager') roles.clientManager = true;
    else roles.client = true;
    // verify current user is admin
    try {
      const myAllowed = await getDoc(doc(db, 'allowed_users', auth.currentUser.uid));
      console.info('[approvals.js] myAllowed doc:', { exists: myAllowed.exists(), data: myAllowed.exists() ? myAllowed.data() : null });
      if (!myAllowed.exists() || !(myAllowed.data().userSettings?.role?.admin === true)) {
        // Log more context for diagnosis
        console.error('[approvals.js] Permission denied: current user is not admin OR role not set');
        // If a subdoc role exists, log it as well
        try {
          const subRole = await getDoc(doc(db, 'allowed_users', auth.currentUser.uid, 'userSettings', 'role'));
          console.warn('[approvals.js] Admin role might be in subdoc allowed_users/{uid}/userSettings/role:', subRole.exists(), subRole.exists() ? subRole.data() : null);
        } catch (e) { console.warn('[approvals.js] failed to check subdoc role', e); }
        throw new Error('permission-denied: current user is not admin');
      }
    } catch (err) {
      console.error('admin check failed', err);
      throw err;
    }

    console.info('[approvals.js] creating allowed_users doc for:', data.uid, 'roles:', roles);
    await setDoc(doc(db, 'allowed_users', data.uid), {
      userSettings: { role: roles },
      email: data.email || null,
      displayName: data.displayName || null,
      createdAt: serverTimestamp()
    }, { merge: true });

    console.info('[approvals.js] marking access_requests', reqId, 'as approved');
    // DEBUG HELPERS: re-check current user's allowed_users doc right before the update
    try {
      const preUpdAllowed = await getDoc(doc(db, 'allowed_users', auth.currentUser.uid));
      console.info('[approvals.js] pre-update allowed_users for current user:', { exists: preUpdAllowed.exists(), data: preUpdAllowed.exists() ? preUpdAllowed.data() : null });
    } catch (e) {
      console.warn('[approvals.js] failed to re-read allowed_users before update', e);
    }
    try {
      await updateDoc(doc(db, 'access_requests', reqId), {
      status: 'approved',
      handledBy: auth.currentUser.uid,
      handledAt: serverTimestamp()
    });
    } catch (e) {
      // richer debug logging of rule-denied error
      console.error('[approvals.js] updateDoc failed - details:', e && e.code ? { code: e.code, message: e.message } : e);
      throw e;
    }

    console.info('[approvals.js] approve complete for:', reqId, 'uid:', data.uid);
    // refresh
    location.reload();
  } catch (err) {
    console.error('承認失敗', err, err.stack);
    alert('承認に失敗しました: ' + (err.message || err));
  }
}

async function reject(reqId, data) {
  try {
    console.info('[approvals.js] Reject clicked', { reqId, data, currentUser: auth.currentUser ? { uid: auth.currentUser.uid, email: auth.currentUser.email } : null });
    console.info('[approvals.js] marking access_requests', reqId, 'as rejected');
    // DEBUG HELPERS: re-check current user's allowed_users doc right before the update
    try {
      const preUpdAllowed = await getDoc(doc(db, 'allowed_users', auth.currentUser.uid));
      console.info('[approvals.js] pre-update allowed_users for current user:', { exists: preUpdAllowed.exists(), data: preUpdAllowed.exists() ? preUpdAllowed.data() : null });
    } catch (e) {
      console.warn('[approvals.js] failed to re-read allowed_users before update', e);
    }
    try {
      await updateDoc(doc(db, 'access_requests', reqId), {
      status: 'rejected',
      handledBy: auth.currentUser.uid,
      handledAt: serverTimestamp()
    });
    } catch (e) {
      console.error('[approvals.js] updateDoc failed - details:', e && e.code ? { code: e.code, message: e.message } : e);
      throw e;
    }
    location.reload();
  } catch (err) {
    console.error('却下失敗', err, err.stack);
    alert('却下に失敗しました: ' + (err.message || err));
  }
}

// 管理者リンクを表示
function showAdminLinks() {
  const matchingLink = document.getElementById('admin-matching-link');
  const approvalsLink = document.getElementById('admin-approvals-link');
  
  if (matchingLink) {
    matchingLink.style.display = '';
  }
  if (approvalsLink) {
    approvalsLink.style.display = '';
  }
}

document.addEventListener('DOMContentLoaded', init);

// auth.js - 共通ログイン認証スクリプト

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getFirestore,
  connectFirestoreEmulator,
  doc,
  getDoc,
  collection,
  query,
  where,
  getDocs,
  limit
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import {
  getAuth,
  connectAuthEmulator,
  GoogleAuthProvider,
  OAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  signInWithCustomToken,
  sendPasswordResetEmail,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

let app, auth, db;

// Firebase初期化
async function initializeFirebase() {
  try {
    console.log("Firebase初期化開始");
    const response = await fetch('../common/firebase-config.json');
    if (!response.ok) {
      throw new Error("firebase-config.jsonの読み込みに失敗しました");
    }
    
    const firebaseConfig = await response.json();
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
    
    // If emulator flag is present in the URL, connect to the Auth emulator
    try {
      const urlParams = new URL(window.location.href).searchParams;
      if (urlParams.get('emulator') === '1') {
        console.log('Connecting Auth emulator at http://localhost:9099');
        connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true });
        try {
          console.log('Connecting Firestore emulator at localhost:8080');
          connectFirestoreEmulator(db, 'localhost', 8080);
        } catch (e) {
          console.warn('Failed to connect Firestore emulator:', e);
        }
      }
    } catch (e) {
      // ignore when run in non-browser contexts
    }
    
    console.log("Firebase初期化完了");
    
    // 認証状態をリッスン
    onAuthStateChanged(auth, async (user) => {
      if (user) {
        console.log(`ユーザー検出: ${user.uid}`);
        await handleUserLogin(user);
      } else {
        console.log("ユーザーがログアウト中です");
        showLoginUI();
      }
    });
  } catch (error) {
    console.error("Firebase初期化エラー:", error);
    showError("Firebase初期化に失敗しました");
  }
}

// ユーザーがログインした時の処理
async function handleUserLogin(user) {
  try {
    console.log("ユーザー権限チェック開始");
    const permissionResult = await checkUserPermission(user.uid);
    const isAuthorized = (permissionResult && permissionResult.status === 'allowed');
    const isPending = (permissionResult && permissionResult.status === 'pending');
    
    if (isAuthorized) {
      console.log("ユーザーが許可されています");
      
      // セッションストレージに ユーザー情報を保存
      sessionStorage.setItem('user_uid', user.uid);
      sessionStorage.setItem('user_email', user.email);
      sessionStorage.setItem('user_displayName', user.displayName || '');
      
      // グローバル変数にも設定（他のスクリプトで使用可能）
      window.currentUser = {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        isAuthenticated: true
      };
      
      // ローカルストレージに時刻を記録（キャッシュ時間の判定用）
      localStorage.setItem('last_auth_check', Date.now().toString());
      
      console.log("ログイン成功。リダイレクト処理を実行");
      
      // 元のページへリダイレクト
      const returnUrl = sessionStorage.getItem('auth_return_url') || '/index.html';
      sessionStorage.removeItem('auth_return_url');
      
      // リダイレクト前に少し待機（セッション設定の確実化）
      setTimeout(() => {
        window.location.href = returnUrl;
      }, 500);
      
    } else if (isPending) {
      console.log("ユーザーは承認待ちです");
      showPendingApproval(user);
    } else {
      console.log("ユーザーが許可されていません");
      showError(`このアプリを使用する権限がありません。\n\nログイン中のメールアドレス: ${user.email}`);
      await logoutUser();
    }
  } catch (error) {
    console.error("ユーザーチェックエラー:", error);
    showError("ユーザー認証に失敗しました");
  }
}

let _pendingPollId = null;

function hideLoginUIElements() {
  const googleLoginBtn = document.getElementById('google-login-btn');
  const msLoginBtn = document.getElementById('microsoft-login-btn');
  const emailLoginForm = document.getElementById('email-login-form');
  if (googleLoginBtn) googleLoginBtn.style.display = 'none';
  if (msLoginBtn) msLoginBtn.style.display = 'none';
  if (emailLoginForm) emailLoginForm.style.display = 'none';
}

function showPendingApproval(user) {
  hideLoginUIElements();

  const pending = document.getElementById('pending-approval');
  const pendingEmail = document.getElementById('pending-email');
  const loading = document.getElementById('loading');
  const errorElement = document.getElementById('error-message');

  if (loading) loading.classList.remove('show');
  if (errorElement) errorElement.classList.remove('show');

  if (pendingEmail) pendingEmail.textContent = user.email || '';
  if (pending) pending.style.display = 'block';

  // start polling to detect approval
  startPendingPoll(user.uid);
}

function hidePendingApproval() {
  const pending = document.getElementById('pending-approval');
  if (pending) pending.style.display = 'none';
  stopPendingPoll();
}

function startPendingPoll(uid) {
  stopPendingPoll();
  // poll every 5 seconds
  _pendingPollId = setInterval(async () => {
    try {
      const res = await checkUserPermission(uid);
      if (res && res.status === 'allowed') {
        console.log('承認が確認されました。リダイレクトします');
        stopPendingPoll();
        // force a fresh auth state check
        window.location.reload();
      }
    } catch (e) {
      console.warn('pending poll failed', e);
    }
  }, 5000);
}

function stopPendingPoll() {
  if (_pendingPollId) {
    clearInterval(_pendingPollId);
    _pendingPollId = null;
  }
}

// ユーザー権限チェック
async function checkUserPermission(uid) {
  try {
    // First, check allowed_users
    const docRef = doc(db, "allowed_users", uid);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) return { status: 'allowed' };

    // If not allowed, check if there is a pending access_requests entry for this user
    try {
      const reqQ = query(collection(db, 'access_requests'), where('uid', '==', uid), where('status', '==', 'pending'), limit(1));
      const snap = await getDocs(reqQ);
      if (!snap.empty) return { status: 'pending' };
    } catch (e) {
      console.warn('failed to query access_requests for pending checks', e);
    }

    return { status: 'none' };
  } catch (error) {
    console.error("権限チェックエラー:", error);
    return { status: 'none' };
  }
}

// ログイン UI表示
function showLoginUI() {
  const googleLoginBtn = document.getElementById('google-login-btn');
  const msLoginBtn = document.getElementById('microsoft-login-btn');
  const emailLoginForm = document.getElementById('email-login-form');
  const loading = document.getElementById('loading');
  
  // Respect `noSocial` flag in URL query (used during tests or special deployments)
  const urlParams = (typeof window !== 'undefined') ? new URL(window.location.href).searchParams : null;
  const noSocial = urlParams && (urlParams.get('noSocial') === '1' || urlParams.get('noSocial') === 'true');

  if (googleLoginBtn) {
    if (!noSocial) {
      googleLoginBtn.style.display = 'flex';
      googleLoginBtn.disabled = false;
    } else {
      googleLoginBtn.style.display = 'none';
    }
  }

  if (msLoginBtn) {
    if (!noSocial) {
      msLoginBtn.style.display = 'flex';
      msLoginBtn.disabled = false;
    } else {
      msLoginBtn.style.display = 'none';
    }
  }

  if (emailLoginForm) {
    emailLoginForm.style.display = 'block';
  }
  
  if (loading) {
    loading.classList.remove('show');
  }
}

// Google ログイン
async function loginWithGoogle() {
  const googleLoginBtn = document.getElementById('google-login-btn');
  const loading = document.getElementById('loading');
  
  try {
    googleLoginBtn.disabled = true;
    if (loading) loading.classList.add('show');
    
    const provider = new GoogleAuthProvider();
    const result = await signInWithPopup(auth, provider);
    console.log("Google ログイン成功:", result.user.uid);
    
  } catch (error) {
    console.error("Google ログインエラー:", error);
    
    if (error.code === 'auth/popup-closed-by-user') {
      showError("ログインがキャンセルされました");
    } else if (error.code === 'auth/popup-blocked') {
      showError("ポップアップがブロックされています。ブラウザの設定を確認してください");
    } else {
      showError(`ログインに失敗しました: ${error.message}`);
    }
    
    googleLoginBtn.disabled = false;
    if (loading) loading.classList.remove('show');
  }

  
}

// Microsoft (M365) ログイン
async function loginWithMicrosoft() {
  const msBtn = document.getElementById('microsoft-login-btn');
  const loading = document.getElementById('loading');

  try {
    if (msBtn) msBtn.disabled = true;
    if (loading) loading.classList.add('show');

    const msProvider = new OAuthProvider('microsoft.com');
    msProvider.setCustomParameters({ prompt: 'select_account' });

    const result = await signInWithPopup(auth, msProvider);
    console.log('Microsoft ログイン成功:', result.user.uid);
  } catch (error) {
    console.error('Microsoft ログインエラー:', error);
    if (error.code === 'auth/popup-closed-by-user') {
      showError('ログインがキャンセルされました');
    } else if (error.code === 'auth/popup-blocked') {
      showError('ポップアップがブロックされています。ブラウザの設定を確認してください');
    } else {
      showError(`ログインに失敗しました: ${error.message}`);
    }
    if (msBtn) msBtn.disabled = false;
    if (loading) loading.classList.remove('show');
  }
}

// メール/パスワード ログイン
async function loginWithEmail(e) {
  e.preventDefault();
  
  const email = document.getElementById('email-login-input')?.value?.trim();
  const password = document.getElementById('password-login-input')?.value;
  const loading = document.getElementById('loading');
  
  if (!email || !password) {
    showError('メールアドレスとパスワードを入力してください');
    return;
  }

  try {
    if (loading) loading.classList.add('show');
    const result = await signInWithEmailAndPassword(auth, email, password);
    console.log('メール/パスワード ログイン成功:', result.user.uid);
  } catch (error) {
    console.error('メール/パスワード ログインエラー:', error);
    if (error.code === 'auth/invalid-email') {
      showError('無効なメールアドレスです');
    } else if (error.code === 'auth/user-not-found') {
      showError('このメールアドレスは登録されていません');
    } else if (error.code === 'auth/wrong-password') {
      showError('パスワードが正しくありません');
    } else if (error.code === 'auth/too-many-requests') {
      showError('ログイン試行回数が多すぎます。後でお試しください');
    } else {
      showError(`ログインに失敗しました: ${error.message}`);
    }
    if (loading) loading.classList.remove('show');
  }
}

// パスワードリセット
async function sendResetEmail(e) {
  e.preventDefault();
  
  const resetEmail = document.getElementById('reset-email-input')?.value?.trim();
  const loading = document.getElementById('loading');
  
  if (!resetEmail) {
    showError('メールアドレスを入力してください');
    return;
  }
  
  try {
    if (loading) loading.classList.add('show');
    
    // パスワードリセット完了後、ログイン画面に自動リダイレクト
    const loginPageUrl = window.location.origin + window.location.pathname.replace(/[^/]*$/, '') + 'auth.html';
    const actionCodeSettings = {
      url: loginPageUrl,
      handleCodeInApp: false
    };
    
    await sendPasswordResetEmail(auth, resetEmail, actionCodeSettings);
    console.log('パスワードリセットメール送信成功:', resetEmail);
    
    // 成功メッセージを表示
    const errorElement = document.getElementById('error-message');
    if (errorElement) {
      errorElement.textContent = `${resetEmail} にパスワードリセットメールを送信しました。メールを確認してください。`;
      errorElement.className = 'error-message success';
      errorElement.classList.add('show');
    }
    
    // 3秒後にモーダルを閉じる
    setTimeout(() => {
      closePasswordResetModal();
      if (errorElement) {
        errorElement.classList.remove('show');
        errorElement.className = 'error-message';
      }
    }, 3000);
    
  } catch (error) {
    console.error('パスワードリセットエラー:', error);
    if (error.code === 'auth/invalid-email') {
      showError('無効なメールアドレスです');
    } else if (error.code === 'auth/user-not-found') {
      showError('このメールアドレスは登録されていません');
    } else if (error.code === 'auth/too-many-requests') {
      showError('リクエストが多すぎます。後でお試しください');
    } else {
      showError(`リセットメール送信に失敗しました: ${error.message}`);
    }
  } finally {
    if (loading) loading.classList.remove('show');
  }
}

// パスワードリセットモーダルを開く
function openPasswordResetModal() {
  const modal = document.getElementById('password-reset-modal');
  if (modal) {
    modal.style.display = 'flex';
    document.getElementById('reset-email-input').focus();
  }
}

// パスワードリセットモーダルを閉じる
function closePasswordResetModal() {
  const modal = document.getElementById('password-reset-modal');
  if (modal) {
    modal.style.display = 'none';
  }
  const resetEmailInput = document.getElementById('reset-email-input');
  if (resetEmailInput) {
    resetEmailInput.value = '';
  }
}

// ログアウト
async function logoutUser() {
  try {
    await auth.signOut();
    sessionStorage.clear();
    window.currentUser = null;
    console.log("ログアウト成功");
    try { hidePendingApproval(); } catch (e) {}
  } catch (error) {
    console.error("ログアウトエラー:", error);
  }
}

// エラーメッセージ表示
function showError(message) {
  const errorElement = document.getElementById('error-message');
  if (errorElement) {
    errorElement.textContent = message;
    errorElement.classList.add('show');
  }
  console.error("Auth Error:", message);
}

// イベントリスナー設定
document.addEventListener('DOMContentLoaded', () => {
  const googleLoginBtn = document.getElementById('google-login-btn');
  
  if (googleLoginBtn) {
    googleLoginBtn.addEventListener('click', loginWithGoogle);
  }
  const msLoginBtn = document.getElementById('microsoft-login-btn');
  if (msLoginBtn) {
    msLoginBtn.addEventListener('click', loginWithMicrosoft);
  }
  const emailLoginForm = document.getElementById('email-login-form');
  if (emailLoginForm) {
    emailLoginForm.addEventListener('submit', loginWithEmail);
  }
  const refreshPendingBtn = document.getElementById('refresh-pending-btn');
  if (refreshPendingBtn) {
    refreshPendingBtn.addEventListener('click', async () => {
      if (!auth) return;
      const user = auth.currentUser;
      if (!user) return;
      try {
        const res = await checkUserPermission(user.uid);
        if (res && res.status === 'allowed') {
          window.location.reload();
        } else {
          const err = document.getElementById('error-message');
          if (err) { err.textContent = 'まだ承認されていません'; err.classList.add('show'); }
        }
      } catch (e) { console.warn(e); }
    });
  }
  const signoutPendingBtn = document.getElementById('signout-pending-btn');
  if (signoutPendingBtn) {
    signoutPendingBtn.addEventListener('click', async () => {
      await logoutUser();
      window.location.reload();
    });
  }
  
  // パスワードリセット関連のイベントリスナー
  const forgotPasswordLink = document.getElementById('forgot-password-link');
  if (forgotPasswordLink) {
    forgotPasswordLink.addEventListener('click', (e) => {
      e.preventDefault();
      openPasswordResetModal();
    });
  }
  
  const resetForm = document.getElementById('password-reset-form');
  if (resetForm) {
    resetForm.addEventListener('submit', sendResetEmail);
  }
  
  const closeResetBtn = document.getElementById('close-reset-modal-btn');
  if (closeResetBtn) {
    closeResetBtn.addEventListener('click', closePasswordResetModal);
  }
  
  const resetModalOverlay = document.getElementById('password-reset-modal');
  if (resetModalOverlay) {
    resetModalOverlay.addEventListener('click', (e) => {
      if (e.target === resetModalOverlay) {
        closePasswordResetModal();
      }
    });
  }
  
  // Firebase初期化を開始
  initializeFirebase();
});

// グローバル関数として公開
window.authModule = {
  loginWithGoogle,
  loginWithMicrosoft,
  loginWithEmail,
  logoutUser,
  sendResetEmail,
  openPasswordResetModal,
  closePasswordResetModal,
  initializeFirebase,
  checkUserPermission
};

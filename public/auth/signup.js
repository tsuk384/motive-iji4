// signup.js - サインアップページ用スクリプト
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, GoogleAuthProvider, OAuthProvider, createUserWithEmailAndPassword, signInWithPopup, updateProfile } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, collection, addDoc, serverTimestamp, query, where, getDocs, limit, doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

let app, auth, db;

async function init() {
  try {
    const resp = await fetch('../common/firebase-config.json');
    if (!resp.ok) throw new Error('firebase-config.json を読み込めませんでした');
    const cfg = await resp.json();
    app = initializeApp(cfg);
    auth = getAuth(app);
    db = getFirestore(app);

    bindUI();
  } catch (err) {
    showError('初期化エラー: ' + (err.message || err));
    console.error(err);
  }
}

function bindUI() {
  const googleBtn = document.getElementById('google-signup-btn');
  const msBtn = document.getElementById('microsoft-signup-btn');
  const emailForm = document.getElementById('email-signup-form');

  if (googleBtn) googleBtn.addEventListener('click', signupWithGoogle);
  if (msBtn) msBtn.addEventListener('click', signupWithMicrosoft);
  if (emailForm) emailForm.addEventListener('submit', signupWithEmail);
}

function showError(msg) {
  const el = document.getElementById('error');
  if (!el) return console.error(msg);
  el.textContent = msg;
  el.classList.add('show');
}

function showMessage(msg) {
  const el = document.getElementById('message');
  if (!el) return console.log(msg);
  el.textContent = msg;
  el.style.display = 'block';
}

function clearError() {
  const el = document.getElementById('error');
  if (!el) return;
  el.textContent = '';
  el.classList.remove('show');
}

function showApprovalWaiting() {
  console.log('showApprovalWaitingを実行中...');
  const form = document.getElementById('signup-form');
  const waiting = document.getElementById('approval-waiting');
  console.log('form:', form, 'waiting:', waiting);
  if (form) {
    console.log('フォームを非表示にします');
    form.classList.add('hidden');
  }
  if (waiting) {
    console.log('承認待ち画面を表示します');
    waiting.classList.add('show');
  }
  console.log('showApprovalWaiting完了');
}

async function createAccessRequest(user, method) {
  try {
    // requestedRole is provided by the signup UI (client, partner, or clientManager)
    const requestedRole = document.querySelector('input[name="role"]:checked')?.value || 'client';
    // Prevent duplicate pending request for the same uid
    const dupQ = query(collection(db, 'access_requests'), where('uid', '==', user.uid), where('status', '==', 'pending'), limit(1));
    const dupSnap = await getDocs(dupQ);
    if (!dupSnap.empty) {
      console.log('既に保留中のアクセスリクエストがあります');
      return;
    }

    console.log('access_requests 作成開始', { uid: user.uid, method, requestedRole });
    const reqRef = await addDoc(collection(db, 'access_requests'), {
      uid: user.uid,
      email: user.email || null,
      displayName: user.displayName || null,
      method: method,
      requestedRole: requestedRole,
      status: 'pending',
      createdAt: serverTimestamp()
    });
    console.log('アクセスリクエスト作成完了', reqRef.id);

    // allowed_users/{uid}を確認し、既存のadmin権限を保持しながらロールをマージ
    try {
      const allowedUserRef = doc(db, 'allowed_users', user.uid);
      const allowedUserSnap = await getDoc(allowedUserRef);
      
      let newRoles = { admin: false, clientManager: false, partner: false, client: false };
      
      if (allowedUserSnap.exists()) {
        // 既存のロール情報を取得
        const existingRoles = allowedUserSnap.data().userSettings?.role || {};
        // 既存のadmin権限を保持
        newRoles.admin = existingRoles.admin === true;
      }
      
      // 要求されたロールをセット
      if (requestedRole === 'partner') {
        newRoles.partner = true;
      } else if (requestedRole === 'clientManager') {
        newRoles.clientManager = true;
      } else {
        newRoles.client = true;
      }
      
      // allowed_users/{uid}を作成/更新
      await setDoc(allowedUserRef, {
        userSettings: { role: newRoles },
        email: user.email || null,
        displayName: user.displayName || null
      }, { merge: true });
      
      console.log('allowed_users更新完了:', user.uid, 'roles:', newRoles);
    } catch (err) {
      console.warn('allowed_users更新エラー（重大ではない）:', err);
    }

    // NOTE: We intentionally do not create a separate waitingApproval_users collection
    // to avoid duplication. access_requests is the single source of truth for pending approvals.
  } catch (err) {
    console.error('アクセスリクエスト作成エラー:', err);
    throw err;
  }
}

async function signupWithGoogle() {
  clearError();
  const tos = document.getElementById('tos-checkbox')?.checked;
  const privacy = document.getElementById('privacy-checkbox')?.checked;
  if (!tos) return showError('利用規約に同意してください');
  if (!privacy) return showError('プライバシーポリシーに同意してください');

  try {
    const provider = new GoogleAuthProvider();
    const result = await signInWithPopup(auth, provider);
    console.log('Google サインアップ/ログイン成功:', result.user.uid);
    
    // Check if user already exists in allowed_users collection
    const allowedUserRef = doc(db, 'allowed_users', result.user.uid);
    const allowedUserSnap = await getDoc(allowedUserRef);
    
    if (allowedUserSnap.exists()) {
      console.log('このアカウントは既に認証登録されています');
      showError('このGmailアカウントは既に認証登録されています。ログインページからログインしてください。');
      return;
    }
    
    await createAccessRequest(result.user, 'google');
    showApprovalWaiting();
  } catch (err) {
    console.error('Google サインアップエラー:', err);
    showError('Google登録または申請作成に失敗しました: ' + (err.message || err));
  }
}

async function signupWithMicrosoft() {
  clearError();
  const tos = document.getElementById('tos-checkbox')?.checked;
  const privacy = document.getElementById('privacy-checkbox')?.checked;
  if (!tos) return showError('利用規約に同意してください');
  if (!privacy) return showError('プライバシーポリシーに同意してください');

  try {
    const msProvider = new OAuthProvider('microsoft.com');
    msProvider.setCustomParameters({ prompt: 'select_account' });
    const result = await signInWithPopup(auth, msProvider);
    console.log('Microsoft サインアップ/ログイン成功:', result.user.uid);
    
    // Check if user already exists in allowed_users collection
    const allowedUserRef = doc(db, 'allowed_users', result.user.uid);
    const allowedUserSnap = await getDoc(allowedUserRef);
    
    if (allowedUserSnap.exists()) {
      console.log('このアカウントは既に認証登録されています');
      showError('このM365アカウントは既に認証登録されています。ログインページからログインしてください。');
      return;
    }
    
    await createAccessRequest(result.user, 'microsoft');
    showApprovalWaiting();
  } catch (err) {
    console.error('Microsoft サインアップエラー:', err);
    showError('Microsoft登録または申請作成に失敗しました: ' + (err.message || err));
  }
}

async function signupWithEmail(e) {
  e.preventDefault();
  console.log('メールアドレス登録フォーム送信');
  clearError();
  
  const email = document.getElementById('email-input')?.value?.trim();
  const password = document.getElementById('password-input')?.value;
  const confirmPassword = document.getElementById('confirm-password-input')?.value;
  const displayName = document.getElementById('display-name-input')?.value?.trim();
  const tos = document.getElementById('tos-checkbox')?.checked;
  const privacy = document.getElementById('privacy-checkbox')?.checked;

  console.log('フォーム入力値:', { email, password, confirmPassword, displayName, tos, privacy });

  // バリデーション
  if (!email) { console.log('エラー: メールアドレスなし'); return showError('メールアドレスを入力してください'); }
  if (!password) { console.log('エラー: パスワードなし'); return showError('パスワードを入力してください'); }
  if (!confirmPassword) { console.log('エラー: 確認用パスワードなし'); return showError('確認用パスワードを入力してください'); }
  if (password !== confirmPassword) { console.log('エラー: パスワード不一致'); return showError('パスワードが一致しません'); }
  if (password.length < 6) { console.log('エラー: パスワード短すぎ'); return showError('パスワードは6文字以上である必要があります'); }
  if (!displayName) { console.log('エラー: 名前なし'); return showError('名前を入力してください'); }
  if (!tos) { console.log('エラー: 利用規約未同意'); return showError('利用規約に同意してください'); }
  if (!privacy) { console.log('エラー: プライバシーポリシー未同意'); return showError('プライバシーポリシーに同意してください'); }

  console.log('バリデーション完了。Firebase認証開始...');

  try {
    // メール/パスワードでユーザーを作成
    console.log('createUserWithEmailAndPasswordを実行中...');
    const result = await createUserWithEmailAndPassword(auth, email, password);
    console.log('メール/パスワード サインアップ成功:', result.user.uid);

    // ユーザープロフィールを更新
    console.log('ユーザープロフィール更新中...');
    await updateProfile(result.user, {
      displayName: displayName
    });
    console.log('ユーザープロフィール更新完了');

    // Check if user already exists in allowed_users collection
    console.log('allowed_users確認中...');
    const allowedUserRef = doc(db, 'allowed_users', result.user.uid);
    const allowedUserSnap = await getDoc(allowedUserRef);
    
    if (allowedUserSnap.exists()) {
      console.log('このアカウントは既に認証登録されています');
      showError('このメールアドレスは既に認証登録されています。ログインページからログインしてください。');
      return;
    }

    console.log('アクセスリクエスト作成中...');
    await createAccessRequest(result.user, 'email');
    console.log('アクセスリクエスト作成完了');
    showApprovalWaiting();
  } catch (err) {
    console.error('メール/パスワード サインアップエラー:', err);
    if (err.code === 'auth/email-already-in-use') {
      showError('このメールアドレスは既に使用されています');
    } else if (err.code === 'auth/invalid-email') {
      showError('無効なメールアドレスです');
    } else {
      showError('登録に失敗しました: ' + (err.message || err));
    }
  }
}

document.addEventListener('DOMContentLoaded', init);

export { signupWithGoogle, signupWithMicrosoft, signupWithEmail };

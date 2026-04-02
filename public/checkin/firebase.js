// firebase.js - Firebase初期化と認証管理

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getFirestore,
  doc,
  getDoc
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

let app, auth, db;
let isInitializing = false;

export { app, auth, db };
export { GoogleAuthProvider, signOut, onAuthStateChanged };

// Firebase初期化
export async function initializeFirebase() {
  if (isInitializing) {
    console.log("Firebase初期化中のため、重複実行をスキップします");
    return { app, auth, db };
  }
  
  isInitializing = true;
  console.log("Firebase初期化開始");
  
  try {
    console.log("Fetching firebase-config.json...");
    const res = await fetch("../common/firebase-config.json");
    console.log("fetch response status:", res.status, res.ok);
    
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`firebase-config.jsonの読み込みに失敗: ${res.status} ${text}`);
    }
    
    const firebaseConfig = await res.json();
    console.log("firebase-config loaded:", !!firebaseConfig);

    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
    
    console.log("Firebase初期化完了:", { app: !!app, auth: !!auth, db: !!db });
    
    return { app, auth, db };
  } catch (error) {
    console.error("Firebase初期化エラー:", error);
    isInitializing = false;
    throw error;
  }
}

// ログイン処理
export async function handleGoogleLogin() {
  try {
    const provider = new GoogleAuthProvider();
    const result = await signInWithPopup(auth, provider);
    console.log("ログイン成功:", result.user.uid);
    return result.user;
  } catch (error) {
    console.error("ログインエラー:", error);
    throw error;
  }
}

// ログアウト処理
export async function handleGoogleLogout() {
  try {
    await signOut(auth);
    console.log("ログアウト成功");
  } catch (error) {
    console.error("ログアウトエラー:", error);
    throw error;
  }
}

// ユーザー権限チェック
export async function checkUserPermission(uid) {
  try {
    const docRef = doc(db, "allowed_users", uid);
    const userDocSnap = await getDoc(docRef);
    return userDocSnap.exists();
  } catch (error) {
    console.error("権限チェックエラー:", error);
    return false;
  }
}

// 認証状態リスナー登録
export function setupAuthStateListener(callback) {
  onAuthStateChanged(auth, callback);
}

// デバッグ用: チェックインドキュメント取得
export function setupDebugFunctions() {
  window.debugFetchCheckin = async function() {
    if (!auth?.currentUser || !db) {
      console.warn('debugFetchCheckin: auth or db not initialized');
      return null;
    }
    const uid = auth.currentUser.uid;
    const { getTodayJSTString } = await import('./ui.js');
    const todayJST = getTodayJSTString();
    const todayUTC = new Date().toISOString().split('T')[0];
    const results = {};
    try {
      const refJ = doc(db, 'allowed_users', uid, 'checkins', todayJST);
      const snapJ = await getDoc(refJ);
      results.jst = snapJ.exists() ? snapJ.data() : null;
    } catch (e) {
      results.jstError = e.message;
    }
    try {
      const refU = doc(db, 'allowed_users', uid, 'checkins', todayUTC);
      const snapU = await getDoc(refU);
      results.utc = snapU.exists() ? snapU.data() : null;
    } catch (e) {
      results.utcError = e.message;
    }
    console.log('debugFetchCheckin result', { uid, todayJST, todayUTC, results });
    return results;
  };
}

// 現在のユーザーを取得
export function getCurrentUser() {
  return auth?.currentUser || null;
}

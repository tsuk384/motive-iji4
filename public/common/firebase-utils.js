// Firebase Utilities
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getFirestore,
  collection,
  getDocs,
  setDoc,
  doc,
  getDoc,
  deleteDoc,
  updateDoc,
  addDoc,
  serverTimestamp,
  query,
  orderBy,
  where,
  limit,
  arrayUnion,
  arrayRemove
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

class FirebaseUtils {
  constructor() {
    this.app = null;
    this.auth = null;
    this.db = null;
    this.initialized = false;
  }

  async initialize() {
    if (this.initialized) return true;
    
    try {
      const response = await fetch('/common/firebase-config.json');
      const firebaseConfig = await response.json();
      
      this.app = initializeApp(firebaseConfig);
      this.auth = getAuth(this.app);
      this.db = getFirestore(this.app);
      
      // グローバルに公開
      window.firebaseAuth = this.auth;
      window.db = this.db;
      window.doc = doc;
      window.setDoc = setDoc;
      window.getDoc = getDoc;
      window.deleteDoc = deleteDoc;
      window.updateDoc = updateDoc;
      window.addDoc = addDoc;
      window.serverTimestamp = serverTimestamp;
      window.onAuthStateChanged = onAuthStateChanged;
      window.getDocs = getDocs;
      window.collection = collection;
  window.query = query;
  window.orderBy = orderBy;
  window.where = where;
  window.arrayUnion = arrayUnion;
  window.arrayRemove = arrayRemove;
      window.limit = limit;
      window.signInWithPopup = signInWithPopup;
      window.signOut = signOut;
      window.GoogleAuthProvider = GoogleAuthProvider;
      
      this.initialized = true;
      console.log("Firebase初期化完了");
      // ヘッダーにログイン/ログアウト制御を自動で設定する
      try {
        if (typeof this.setupAuthUI === 'function') {
          // 非同期で実行して初期化フローを邪魔しない
          setTimeout(() => {
            try { this.setupAuthUI(); } catch (e) { console.warn('setupAuthUI failed', e); }
          }, 0);
        }
      } catch (err) {
        console.warn('Failed to call setupAuthUI:', err);
      }
      
      return true;
    } catch (error) {
      console.error("Firebase設定の読み込みに失敗:", error);
      return false;
    }
  }

  // 認証状態監視
  onAuthStateChanged(callback) {
    if (this.auth) {
      return onAuthStateChanged(this.auth, callback);
    }
  }

  // 認証状態監視（コールバック追加用）
  addAuthStateListener(callback) {
    if (this.auth) {
      return onAuthStateChanged(this.auth, callback);
    }
  }

  // Googleログイン
  async signInWithGoogle() {
    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(this.auth, provider);
      return result.user;
    } catch (error) {
      console.error("ログインエラー:", error);
      alert("ログインに失敗しました: " + error.message);
      throw error;
    }
  }

  // ログアウト
  async signOut() {
    try {
      await signOut(this.auth);
    } catch (error) {
      console.error("ログアウトエラー:", error);
      alert("ログアウトに失敗しました: " + error.message);
      throw error;
    }
  }

  // 現在のユーザー取得
  getCurrentUser() {
    return this.auth?.currentUser;
  }

  // 認証UIを設定
  setupAuthUI() {
    const checkAndSetup = () => {
      const loginBtn = document.getElementById('login-btn');
      const logoutBtn = document.getElementById('logout-btn');
      const userStatus = document.getElementById('user-status');
      
      if (loginBtn) {
        loginBtn.onclick = () => this.signInWithGoogle();
      }
      if (logoutBtn) {
        logoutBtn.onclick = () => this.signOut();
      }

      // 認証監視
      this.onAuthStateChanged(async user => {
        if (user) {
          try {
            // allowed_usersに存在チェック
            const docRef = doc(this.db, "allowed_users", user.uid);
            const userDocSnap = await getDoc(docRef);

            if (userDocSnap.exists()) {
              // 許可されたユーザー
              if (userStatus) userStatus.textContent = `${user.displayName}`;
              if (loginBtn) loginBtn.style.display = 'none';
              if (logoutBtn) logoutBtn.style.display = '';
              // 管理者リンク表示 (userSettings.role.admin が true の場合)
              try {
                const adminLink = document.getElementById('admin-approvals-link');
                const userData = userDocSnap.data();
                // デバッグ出力: allowed_users ドキュメントと role 情報を出力
                console.log('[FirebaseUtils] allowed_users doc data:', userData);
                // Try reading role from document field first
                let roleInfo = userData?.userSettings?.role;
                console.log('[FirebaseUtils] userSettings.role (document field):', roleInfo);
                let roleSource = 'none';
                if (roleInfo) roleSource = 'top-level';
                // If not present, try subdocument allowed_users/{uid}/userSettings/role
                if (!roleInfo) {
                  try {
                    const roleDocRef = doc(this.db, 'allowed_users', user.uid, 'userSettings', 'role');
                    const roleSnap = await getDoc(roleDocRef);
                    if (roleSnap.exists()) {
                      roleInfo = roleSnap.data();
                      roleSource = 'subdoc';
                      console.log('[FirebaseUtils] userSettings.role (subdoc):', roleInfo);
                    } else {
                      console.log('[FirebaseUtils] role not found in document field nor subdoc');
                    }
                  } catch (e) {
                    console.warn('[FirebaseUtils] failed to read userSettings/role subdoc', e);
                  }
                }
                const isAdmin = !!(roleInfo && roleInfo.admin === true);
                // Compute readable roles and log them clearly for debugging
                let roles = [];
                try {
                  if (roleInfo) {
                    if (roleInfo.admin === true) roles.push('admin');
                    if (roleInfo.clientManager === true) roles.push('clientManager');
                    if (roleInfo.partner === true) roles.push('partner');
                    if (roleInfo.client === true) roles.push('client');
                  }
                } catch (e) {
                  console.warn('[FirebaseUtils] ロール情報の整形に失敗', e);
                }
                const rolesStr = roles.length ? roles.join(', ') : 'none';
                console.log(`[FirebaseUtils][RoleAnalysis] source=${roleSource}, roleRaw=`, roleInfo, `computedRoles=${rolesStr}, isAdmin=${isAdmin}`);
                // Explain decision for admin link visibility
                if (adminLink) {
                  if (isAdmin) {
                    console.log('[FirebaseUtils] admin link will be shown because isAdmin=true (from ' + roleSource + ')');
                    adminLink.style.display = '';
                  } else {
                    console.log('[FirebaseUtils] admin link will be hidden because isAdmin=false (from ' + roleSource + ')');
                    adminLink.style.display = 'none';
                  }
                }
              } catch (e) {
                console.warn('admin link setup failed', e);
              }

              console.log("ユーザー認証成功");
            } else {
              // 許可されていないユーザー。access_requests を確認して承認待ちかを判定
              try {
                const reqQ = query(collection(this.db, 'access_requests'), where('uid', '==', user.uid), where('status', '==', 'pending'), limit(1));
                const reqSnap = await getDocs(reqQ);
                if (!reqSnap.empty) {
                  alert('アカウントは作成されていますが、管理者の承認待ちです。');
                } else {
                  alert(
                    "このアプリを使用する権限がありません。\n\nログイン中のメールアドレス: " +
                      user.email +
                      "\n\nログイン中のid: " +
                      user.uid
                  );
                }
              } catch (e) {
                console.warn('failed to check access_requests in setupAuthUI', e);
                alert(
                  "このアプリを使用する権限がありません。\n\nログイン中のメールアドレス: " +
                    user.email +
                    "\n\nログイン中のid: " +
                    user.uid
                );
              }
              await this.signOut();
              if (userStatus) userStatus.textContent = '';
              if (loginBtn) loginBtn.style.display = '';
              if (logoutBtn) logoutBtn.style.display = 'none';
            }
          } catch (error) {
            console.error("許可ユーザーのチェック中にエラー:", error);
            if (userStatus) userStatus.textContent = '';
            if (loginBtn) loginBtn.style.display = '';
            if (logoutBtn) logoutBtn.style.display = 'none';
            await this.signOut();
          }
        } else {
          if (userStatus) userStatus.textContent = '';
          if (loginBtn) loginBtn.style.display = '';
          if (logoutBtn) logoutBtn.style.display = 'none';
        }
      });
    };

    // ヘッダーが読み込まれるまで待機
    const waitForHeader = () => {
      const headerPlaceholder = document.getElementById('header-placeholder');
      if (headerPlaceholder && headerPlaceholder.innerHTML.trim() !== '') {
        checkAndSetup();
      } else {
        setTimeout(waitForHeader, 100);
      }
    };
    
    waitForHeader();
  }

  // Firestoreデータ取得
  async getDocument(collection, docId) {
    try {
      const docRef = doc(this.db, collection, docId);
      const docSnap = await getDoc(docRef);
      return docSnap.exists() ? docSnap.data() : null;
    } catch (error) {
      console.error("データ取得エラー:", error);
      throw error;
    }
  }

  // Firestoreデータ保存
  async saveDocument(collection, docId, data, merge = true) {
    try {
      const docRef = doc(this.db, collection, docId);
      await setDoc(docRef, data, { merge });
      return true;
    } catch (error) {
      console.error("データ保存エラー:", error);
      throw error;
    }
  }

  // ユーザー専用ドキュメント操作
  async getUserDocument(subCollection, docId) {
    const user = this.getCurrentUser();
    if (!user) throw new Error("ユーザーがログインしていません");
    
    try {
      const docRef = doc(this.db, "allowed_users", user.uid, subCollection, docId);
      const docSnap = await getDoc(docRef);
      return docSnap.exists() ? docSnap.data() : null;
    } catch (error) {
      console.error("ユーザードキュメント取得エラー:", error);
      throw error;
    }
  }

  async saveUserDocument(subCollection, docId, data) {
    const user = this.getCurrentUser();
    console.log(`[FirebaseUtils.saveUserDocument] ユーザー確認: ${user ? user.uid : 'null'}`);
    console.log(`[FirebaseUtils.saveUserDocument] this.auth: ${this.auth ? 'exists' : 'null'}`);
    console.log(`[FirebaseUtils.saveUserDocument] this.auth.currentUser: ${this.auth?.currentUser ? this.auth.currentUser.uid : 'null'}`);
    
    if (!user) {
      const authUser = this.auth?.currentUser;
      if (!authUser) {
        throw new Error("ユーザーがログインしていません (Firebase Auth: null)");
      }
      throw new Error("ユーザーがログインしていません");
    }
    
    const docRef = doc(this.db, "allowed_users", user.uid, subCollection, docId);
    return setDoc(docRef, {
      ...data,
      updatedAt: serverTimestamp()
    }, { merge: true });
  }
}


// グローバルインスタンス作成
window.firebaseUtils = new FirebaseUtils();

// 初期化関数をexport
export async function initializeFirebase() {
  return await window.firebaseUtils.initialize();
}

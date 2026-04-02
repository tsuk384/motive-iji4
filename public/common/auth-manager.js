// auth-manager.js - Firebase認証とユーザー権限管理の共通ライブラリ

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getFirestore,
  doc,
  getDoc,
  collection,
  query,
  where,
  getDocs
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import {
  getAuth as firebaseGetAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

class AuthManager {
  constructor() {
    this.app = null;
    this.auth = null;
    this.db = null;
    this.currentUser = null;
    this.authCallbacks = [];
    this.logCallback = null;
    this.initialized = false;
  }

  setLogCallback(callback) {
    this.logCallback = callback;
  }

  log(message, data = '') {
    if (this.logCallback) {
      this.logCallback(message, data);
    }
    console.log(message, data);
  }

  async initialize() {
    if (this.initialized) return;
    
    try {
      this.log("Firebase初期化開始");
      const response = await fetch('/common/firebase-config.json');
      if (!response.ok) {
        throw new Error("firebase-config.jsonの読み込みに失敗しました");
      }
      
      const firebaseConfig = await response.json();
      this.app = initializeApp(firebaseConfig);
      this.auth = firebaseGetAuth(this.app);
      this.db = getFirestore(this.app);
      
      // グローバルに公開
      window.firebaseAuth = this.auth;
      window.db = this.db;
      
      this.initialized = true;
      this.log("Firebase初期化完了");
      
      this.setupAuthStateListener();
      
    } catch (error) {
      this.log(`Firebase初期化エラー: ${error.message}`);
      throw error;
    }
  }

  setupAuthStateListener() {
    onAuthStateChanged(this.auth, async (user) => {
      this.currentUser = user;
      await this.handleAuthStateChange(user);
    });
  }

  async handleAuthStateChange(user) {
    if (user) {
      this.log(`認証成功 - UID: ${user.uid}, Email: ${user.email}`);
      
      try {
        this.log("ユーザー権限チェック開始");
        const allowedUserDoc = await this.checkUserPermission(user.uid);
        
        if (allowedUserDoc) {
          this.log("ユーザー権限確認完了 - 許可されたユーザーです");
          
          // allowedUserDocのデータをcurrentUserに附属させる
          this.currentUser.userSettings = allowedUserDoc.userSettings || {};
          this.log(`[AuthManager] currentUserに役割データを附属させました:`, this.currentUser.userSettings.role);
          
          // ロール情報の出力（admin/clientManager/パートナー/client）
          try {
            const roleInfo = allowedUserDoc?.userSettings?.role;
            const roles = [];
            if (roleInfo) {
              if (roleInfo.admin === true) roles.push('admin');
              if (roleInfo.clientManager === true) roles.push('clientManager');
              if (roleInfo.partner === true) roles.push('partner');
              if (roleInfo.client === true) roles.push('client');
            }
            const rolesStr = roles.length ? roles.join(', ') : 'none';
            // user-friendly Japanese names for UI display (e.g. partner -> パートナー)
            const roleDisplayName = (r) => {
              switch (r) {
                case 'partner': return 'パートナー';
                case 'client': return 'クライアント';
                case 'admin': return '管理者';
                case 'clientManager': return 'クライアント管理者';
                default: return r;
              }
            };
            const rolesDisplayArr = roles.map(roleDisplayName);
            const rolesDisplayStr = rolesDisplayArr.length ? rolesDisplayArr.join(', ') : 'none';
            this.log(`[AuthManager] ログインロール: ${rolesStr}`);

            this.notifyAuthCallbacks({
              type: 'authorized',
              user: user,
              uid: user.uid,
              displayName: user.displayName,
              email: user.email,
              roles: roles,
              rolesStr: rolesStr,
              rolesDisplayStr: rolesDisplayStr
            });
            
            // ヘッダーのユーザー情報を更新
            this.updateHeaderUserInfo(user.displayName, rolesDisplayStr);
            
            // Toggle admin links in header if present
            try {
              const adminApprovalsLinkEl = document.getElementById('admin-approvals-link');
              const adminMatchingLinkEl = document.getElementById('admin-matching-link');
              const navMenuEl = document.getElementById('nav-menu');
              
              console.log('[AuthManager] Admin link elements check:', {
                approvals: adminApprovalsLinkEl ? 'FOUND' : 'NOT FOUND',
                matching: adminMatchingLinkEl ? 'FOUND' : 'NOT FOUND',
                navMenu: navMenuEl ? 'FOUND' : 'NOT FOUND'
              });
              
              console.log('[AuthManager] nav-menu computed style:', navMenuEl ? window.getComputedStyle(navMenuEl).display : 'N/A');
              
              if (roles.includes('admin')) {
                if (adminApprovalsLinkEl) {
                  console.log('[AuthManager] admin-approvals-link:');
                  console.log('  Before - inline display:', adminApprovalsLinkEl.style.display, 'computed:', window.getComputedStyle(adminApprovalsLinkEl).display);
                  adminApprovalsLinkEl.style.display = '';
                  console.log('  After - inline display:', adminApprovalsLinkEl.style.display, 'computed:', window.getComputedStyle(adminApprovalsLinkEl).display);
                  this.log('[AuthManager] admin-approvals-link shown (admin detected)');
                }
                if (adminMatchingLinkEl) {
                  console.log('[AuthManager] admin-matching-link:');
                  console.log('  Before - inline display:', adminMatchingLinkEl.style.display, 'computed:', window.getComputedStyle(adminMatchingLinkEl).display);
                  adminMatchingLinkEl.style.display = '';
                  console.log('  After - inline display:', adminMatchingLinkEl.style.display, 'computed:', window.getComputedStyle(adminMatchingLinkEl).display);
                  this.log('[AuthManager] admin-matching-link shown (admin detected)');
                }
              } else {
                if (adminApprovalsLinkEl) {
                  adminApprovalsLinkEl.style.display = 'none';
                  this.log('[AuthManager] admin-approvals-link hidden (not admin)');
                }
                if (adminMatchingLinkEl) {
                  adminMatchingLinkEl.style.display = 'none';
                  this.log('[AuthManager] admin-matching-link hidden (not admin)');
                }
              }
            } catch (e) {
              console.warn('[AuthManager] failed to toggle admin links', e);
            }
          } catch (e) {
            console.warn('[AuthManager] ロール情報の取得に失敗', e);
            // 失敗してもコールバックは送る（ロール情報なし）
            this.notifyAuthCallbacks({
              type: 'authorized',
              user: user,
              uid: user.uid,
              displayName: user.displayName,
              email: user.email,
              roles: [],
              rolesStr: 'none'
            });
            
            // ヘッダーのユーザー情報を更新
            this.updateHeaderUserInfo(user.displayName, '');
          }
          this.log("ログイン成功!");
        } else {
          this.log("ユーザー権限チェック失敗 - 許可されていないユーザーです");
          
          alert(
            "このアプリを使用する権限がありません。\n\n" +
            "申請されたばかりの場合は、管理者の承認をお待ちください。\n" +
            "承認後にログインが可能になります。\n\n" +
            `ログイン中のメールアドレス: ${user.email}\n` +
            `ログイン中のid: ${user.uid}`
          );
          
          await this.signOut();
          this.notifyAuthCallbacks({ type: 'unauthorized', user: null });
          this.log("アクセス権限がありません");
        }
      } catch (error) {
        this.log(`ユーザー認証エラー詳細 - Code: ${error.code}, Message: ${error.message}`);
        console.error("許可ユーザーのチェック中にエラー:", error);
        
        await this.signOut();
        this.notifyAuthCallbacks({ 
          type: 'error', 
          user: null, 
          error: error.message 
        });
        this.log("ユーザー認証エラー: " + error.message);
      }
    } else {
      this.log("ログインできていない!");
      this.notifyAuthCallbacks({ type: 'signed_out', user: null });
      
      // ヘッダーをリセット
      this.resetHeaderUserInfo();
      
      // auth.htmlにリダイレクト
      this.redirectToAuth();
    }
  }

  async checkUserPermission(uid) {
    if (!this.db) {
      throw new Error("データベースが初期化されていません");
    }
    
    // 承認待ち中のアクセスリクエストをチェック
    try {
      const pendingQuery = query(
        collection(this.db, 'access_requests'),
        where('uid', '==', uid),
        where('status', '==', 'pending')
      );
      const pendingSnap = await getDocs(pendingQuery);
      
      if (!pendingSnap.empty) {
        this.log(`[AuthManager] ユーザーにはpending状態のアクセスリクエストがあります: ${uid}`);
        return null; // 承認待ち中なのでアクセスを拒否
      }
    } catch (e) {
      console.warn('[AuthManager] pending access requestの確認に失敗:', e);
      // エラーが発生しても続行する
    }
    
    const docRef = doc(this.db, "allowed_users", uid);
    const userDocSnap = await getDoc(docRef);
    if (!userDocSnap.exists()) return null;

    const data = userDocSnap.data();
    // デバッグ: top-levelにuserSettings.roleがあるか確認
    let roleSource = 'none';
    if (data?.userSettings?.role) {
      roleSource = 'top-level';
      this.log('[AuthManager] found role in allowed_users document field:', data.userSettings.role);
    } else {
      // もし userSettings/role がサブドキュメントとして存在する可能性があるなら取得を試みる
      try {
        const roleDocRef = doc(this.db, "allowed_users", uid, "userSettings", "role");
        const roleSnap = await getDoc(roleDocRef);
        if (roleSnap.exists()) {
          const roleData = roleSnap.data();
          data.userSettings = data.userSettings || {};
          data.userSettings.role = roleData;
          roleSource = 'subdoc';
          this.log('[AuthManager] found role in subdoc allowed_users/{uid}/userSettings/role:', roleData);
        } else {
          this.log('[AuthManager] no userSettings.role field and no userSettings/role subdoc');
        }
      } catch (e) {
        console.warn('[AuthManager] failed to read userSettings/role subdoc', e);
      }
    }

    // attach analysis metadata for callers
    try { data.__roleSource = roleSource; } catch (e) { /* ignore */ }

    return data;
  }

  async signInWithGoogle() {
    if (!this.auth) {
      throw new Error("認証が初期化されていません");
    }
    
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(this.auth, provider);
    } catch (error) {
      this.log(`ログインエラー: ${error.message}`);
      throw error;
    }
  }

  async signOut() {
    if (!this.auth) return;
    
    try {
      await firebaseSignOut(this.auth);
    } catch (error) {
      this.log(`ログアウトエラー: ${error.message}`);
      throw error;
    }
  }

  // ユーザーのプラン情報を取得
  async getUserPlan(uid) {
    if (!this.db) {
      this.log('データベースが初期化されていません');
      return 'free'; // デフォルトは無料プラン
    }
    
    try {
      const docRef = doc(this.db, "allowed_users", uid);
      const userDocSnap = await getDoc(docRef);
      if (!userDocSnap.exists()) {
        return 'free'; // ドキュメントが存在しない場合は無料プラン
      }
      
      const data = userDocSnap.data();
      const plan = data?.userSettings?.plan || 'free';
      this.log(`[AuthManager] ユーザープラン: ${plan}`);
      return plan;
    } catch (error) {
      this.log(`プラン情報取得エラー: ${error.message}`);
      console.error('プラン情報取得エラー:', error);
      return 'free'; // エラーの場合も無料プラン
    }
  }

  // ベースラインの最大数を取得
  getBaselineLimit(plan) {
    switch (plan) {
      case 'premium':
        return 100;
      case 'free':
      default:
        return 5;
    }
  }

  onAuthStateChange(callback) {
    this.authCallbacks.push(callback);
  }

  notifyAuthCallbacks(authInfo) {
    this.authCallbacks.forEach(callback => {
      try {
        callback(authInfo);
      } catch (error) {
        console.error("認証コールバックエラー:", error);
      }
    });
  }

  getCurrentUser() {
    return this.currentUser;
  }

  getRole() {
    if (!this.currentUser) return {};
    return this.currentUser?.userSettings?.role || {};
  }

  isAuthenticated() {
    return this.currentUser !== null;
  }

  getDatabase() {
    return this.db;
  }

  getAuth() {
    return this.auth;
  }

  redirectToAuth() {
    // 現在のURLを保存して、ログイン後に戻れるようにする
    sessionStorage.setItem('auth_return_url', window.location.href);
    
    // 絶対パスでauth.htmlへリダイレクト
    setTimeout(() => {
      window.location.href = '/auth/auth.html';
    }, 500);
  }

  updateHeaderUserInfo(displayName, rolesDisplayStr) {
    // ヘッダーのユーザー情報を更新
    try {
      const userStatusEl = document.getElementById('user-status');
      if (userStatusEl) {
        let statusText = displayName || 'ユーザー';
        if (rolesDisplayStr) {
          statusText += ` (${rolesDisplayStr})`;
        }
        userStatusEl.textContent = statusText;
      }
      
      // ログアウトボタンを表示、ログインボタンを非表示
      const loginBtn = document.getElementById('login-btn');
      const logoutBtn = document.getElementById('logout-btn');
      if (loginBtn) loginBtn.style.display = 'none';
      if (logoutBtn) logoutBtn.style.display = '';
      
      this.log('[AuthManager] ヘッダーユーザー情報を更新しました');
    } catch (e) {
      console.warn('[AuthManager] ヘッダーユーザー情報の更新に失敗:', e);
    }
  }

  resetHeaderUserInfo() {
    // ヘッダーをリセット（ログイン前の状態に戻す）
    try {
      const userStatusEl = document.getElementById('user-status');
      if (userStatusEl) {
        userStatusEl.textContent = '';
      }
      
      // ログインボタンを表示、ログアウトボタンを非表示
      const loginBtn = document.getElementById('login-btn');
      const logoutBtn = document.getElementById('logout-btn');
      if (loginBtn) loginBtn.style.display = '';
      if (logoutBtn) logoutBtn.style.display = 'none';
      
      // 管理者リンクを非表示
      const adminLinkEl = document.getElementById('admin-approvals-link');
      if (adminLinkEl) {
        adminLinkEl.style.display = 'none';
      }
      
      this.log('[AuthManager] ヘッダーがリセットされました');
    } catch (e) {
      console.warn('[AuthManager] ヘッダーのリセットに失敗:', e);
    }
  }
}

// シングルトンインスタンス
const authManager = new AuthManager();

export default authManager;

// 下位互換性のための関数エクスポート
export const initializeAuth = (logCallback) => {
  if (logCallback) {
    authManager.setLogCallback(logCallback);
  }
  return authManager.initialize();
};

export const signInWithGoogle = () => authManager.signInWithGoogle();
export const signOut = () => authManager.signOut();
export const onAuthStateChange = (callback) => authManager.onAuthStateChange(callback);
export const getCurrentUser = () => authManager.getCurrentUser();
export const isAuthenticated = () => authManager.isAuthenticated();
export const getDatabase = () => authManager.getDatabase();
export const getAuth = () => authManager.getAuth();
export const getUserPlan = (uid) => authManager.getUserPlan(uid);
export const getBaselineLimit = (plan) => authManager.getBaselineLimit(plan);

// tracker-init.js: 初期化機能分割
import { loadHeader } from "../common/load-header.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

export async function initializeTracker({ onUserChanged }) {
  await loadHeader();
  const res = await fetch("../common/firebase-config.json");
  const firebaseConfig = await res.json();
  const app = initializeApp(firebaseConfig);
  const db = getFirestore(app);
  const auth = getAuth(app);
  const loadingMessage = document.getElementById("loadingMessage");
  const loginBtn = document.getElementById("login-btn");
  const logoutBtn = document.getElementById("logout-btn");
  const userInfo = document.getElementById("user-status");
  if (loginBtn) {
    loginBtn.onclick = () => {
      const provider = new GoogleAuthProvider();
      signInWithPopup(auth, provider).catch(e => alert(e.message));
    };
  }
  if (logoutBtn) {
    logoutBtn.onclick = () => {
      signOut(auth).then(() => {
        // ログアウト成功後、auth.htmlに遷移
        window.location.href = '/auth/auth.html';
      }).catch(err => {
        console.error('ログアウトエラー:', err);
        alert('ログアウト中にエラーが発生しました');
      });
    };
  }
  onAuthStateChanged(auth, async (user) => {
    if (onUserChanged) onUserChanged(user, { app, db, auth });
    if (user) {
      if (userInfo) userInfo.textContent = user.displayName || user.email || "ユーザー";
      if (loginBtn) loginBtn.style.display = "none";
      if (logoutBtn) logoutBtn.style.display = "block";
    } else {
      if (userInfo) userInfo.textContent = "未ログイン";
      if (loginBtn) loginBtn.style.display = "block";
      if (logoutBtn) logoutBtn.style.display = "none";
      const trackerTableContainer = document.getElementById("trackerTableContainer");
      if (trackerTableContainer) trackerTableContainer.style.display = "none";
      if (loadingMessage) loadingMessage.textContent = "ログインが必要です";
    }
  });
}

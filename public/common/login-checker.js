// login-checker.js - すべてのページで使用するログイン状態チェック

export async function checkLoginAndRedirect() {
  try {
    // Firebase設定をロード
    const configResponse = await fetch('./common/firebase-config.json').catch(() => 
      fetch('../common/firebase-config.json')
    ).catch(() => 
      fetch('../../common/firebase-config.json')
    );
    
    if (!configResponse || !configResponse.ok) {
      console.error("firebase-config.jsonが見つかりません");
      return;
    }
    
    const firebaseConfig = await configResponse.json();
    
    // Firebase初期化
    const { initializeApp } = await import("https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js");
    const { getAuth, onAuthStateChanged } = await import("https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js");
    
    const app = initializeApp(firebaseConfig);
    const auth = getAuth(app);
    
    return new Promise((resolve) => {
      const unsubscribe = onAuthStateChanged(auth, (user) => {
        unsubscribe();
        
        if (!user) {
          console.log("未ログイン。ログインページへリダイレクト");
          sessionStorage.setItem('auth_return_url', window.location.href);
          
          // 絶対パスでauth.htmlへリダイレクト
          setTimeout(() => {
            window.location.href = '/auth/auth.html';
          }, 300);
        }
        
        resolve(user);
      });
    });
  } catch (error) {
    console.error("ログインチェックエラー:", error);
  }
}

// DOMContentLoadedで自動実行する場合用の関数
export function setupLoginChecker() {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', checkLoginAndRedirect);
  } else {
    checkLoginAndRedirect();
  }
}

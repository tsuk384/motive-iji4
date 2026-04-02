// Header Loader Utility
class HeaderLoader {
  static async loadHeader(targetSelector = '#header-placeholder') {
    try {
      const response = await fetch('/navigation/header.html');
      if (!response.ok) {
        throw new Error(`Failed to load header: ${response.status}`);
      }
      
      const headerHtml = await response.text();
      const targetElement = document.querySelector(targetSelector);
      
      if (targetElement) {
        targetElement.innerHTML = headerHtml;
        console.log('ヘッダー読み込み完了');
        
        // ヘッダー読み込み後にハンバーガーメニューを初期化
        HeaderLoader.initHamburgerMenu();
        HeaderLoader.setActiveNavLink();
        
        // ログイン/ログアウトボタンのセットアップ
        HeaderLoader.setupAuthButtons();
        
        // もし firebaseUtils が読み込まれていれば、ヘッダーに対する認証UIをセットアップする
        try {
          if (window.firebaseUtils && typeof window.firebaseUtils.setupAuthUI === 'function') {
            window.firebaseUtils.setupAuthUI();
          }
        } catch (e) {
          console.warn('HeaderLoader: setupAuthUI call failed', e);
        }
        
        return true;
      } else {
        console.error('Target element not found:', targetSelector);
        return false;
      }
    } catch (error) {
      console.error('Header loading failed:', error);
      return false;
    }
  }

  // ハンバーガーメニューの初期化
  static initHamburgerMenu() {
    const hamburger = document.getElementById('hamburger');
    const navMenu = document.getElementById('nav-menu');
    
    if (hamburger && navMenu) {
      hamburger.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        navMenu.classList.toggle('active');
        hamburger.classList.toggle('active');
      });
      console.log('ハンバーガーメニュー初期化完了');
    } else {
      console.warn('Hamburger menu elements not found:', { hamburger, navMenu });
    }
  }

  // アクティブナビゲーションリンクの設定
  static setActiveNavLink() {
    const currentPath = window.location.pathname;
    const navLinks = document.querySelectorAll('#nav-menu a[data-page]');
    
    navLinks.forEach(link => {
      link.classList.remove('active');
      const page = link.getAttribute('data-page');
      
      if (
        (page === 'index' && (currentPath.includes('/index.html') || currentPath.endsWith('/'))) ||
        (page === 'history' && currentPath.includes('/history/')) ||
        (page === 'tracker' && currentPath.includes('/tracker.html')) ||
        (page === 'mandala' && currentPath.includes('/mandala/')) ||
        (page === 'chart-tree' && currentPath.includes('/jibunfta/chart-tree/chart-tree.html')) ||
        (page === 'goals' && currentPath.includes('/goals/')) ||
        (page === 'contact' && currentPath.includes('/contact/'))
      ) {
        link.classList.add('active');
      }
    });
  }

  // 特定の要素を置き換える場合
  static async replaceHeader(targetSelector) {
    try {
      const response = await fetch('/navigation/header.html');
      if (!response.ok) {
        throw new Error(`Failed to load header: ${response.status}`);
      }
      
      const headerHtml = await response.text();
      const targetElement = document.querySelector(targetSelector);
      
      if (targetElement) {
        targetElement.outerHTML = headerHtml;
        console.log('Header replaced successfully');
        return true;
      } else {
        console.error('Target element not found:', targetSelector);
        return false;
      }
    } catch (error) {
      console.error('Error replacing header:', error);
      return false;
    }
  }
  // ログイン/ログアウトボタンのセットアップ
  static setupAuthButtons() {
    try {
      const loginBtn = document.getElementById('login-btn');
      const logoutBtn = document.getElementById('logout-btn');
      
      if (loginBtn) {
        loginBtn.addEventListener('click', async () => {
          try {
            const { signInWithGoogle } = await import('./auth-manager.js');
            await signInWithGoogle();
          } catch (e) {
            console.error('ログインエラー:', e);
          }
        });
      }
      
      if (logoutBtn) {
        logoutBtn.addEventListener('click', async () => {
          try {
            const { signOut } = await import('./auth-manager.js');
            await signOut();
          } catch (e) {
            console.error('ログアウトエラー:', e);
          }
        });
      }
      
      console.log('認証ボタン初期化完了');
    } catch (e) {
      console.warn('認証ボタン初期化失敗:', e);
    }
  }
}

export default HeaderLoader;

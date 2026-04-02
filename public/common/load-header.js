// 共通ヘッダーの読み込み（common機能として提供）
export async function loadHeader() {
  try {
    const response = await fetch('/navigation/header.html');
    if (response.ok) {
      const headerHtml = await response.text();
      const headerElem = document.getElementById('header-placeholder');
      if (headerElem) {
        headerElem.innerHTML = headerHtml;
        // ヘッダー読み込み後にハンバーガーメニューを初期化
        initHamburgerMenu();
        
        // 注意: 管理者リンク表示制御はauth-managerやページ側のスクリプトで行われるため、
        // ここでは初期化しない（複数の初期化による競合を避ける）
      }
    }
  } catch (error) {
    console.error('ヘッダー読み込みエラー:', error);
  }
}

// ハンバーガーメニューの初期化
function initHamburgerMenu() {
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
    
    // メニュー外をクリックしたら閉じる
    document.addEventListener('click', (e) => {
      if (!hamburger.contains(e.target) && !navMenu.contains(e.target)) {
        navMenu.classList.remove('active');
        hamburger.classList.remove('active');
      }
    });
  } else {
    console.warn('Hamburger menu elements not found:', { hamburger, navMenu });
  }
}

// 注意: 以下の管理者リンク制御関数は、auth-managerやページ側のスクリプトで実装されているため、
// load-header.jsでは呼び出さない。複数の初期化による競合を避けるため。

// 管理者リンク表示制御の初期化（非推奨 - auth-managerを使用してください）
// function initializeAdminLinks() {
//   checkAndShowAdminLinks();
// }

// 管理者リンク表示のチェック（非推奨 - auth-managerを使用してください）
// function checkAndShowAdminLinks() {
//   ...
// }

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

// 管理者リンクを非表示
function hideAdminLinks() {
  const matchingLink = document.getElementById('admin-matching-link');
  const approvalsLink = document.getElementById('admin-approvals-link');
  
  if (matchingLink) {
    matchingLink.style.display = 'none';
  }
  if (approvalsLink) {
    approvalsLink.style.display = 'none';
  }
}

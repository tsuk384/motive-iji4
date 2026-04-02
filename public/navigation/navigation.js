// Navigation functions
function initNavigation() {
  const hamburger = document.getElementById('hamburger');
  const navMenu = document.getElementById('nav-menu');
  
  if (hamburger && navMenu) {
    hamburger.addEventListener('click', () => {
      navMenu.classList.toggle('active');
      hamburger.classList.toggle('active');
    });
  }

  // 管理者リンクの表示制御（Firebaseが初期化されるのを待つ）
  setTimeout(() => {
    checkAdminStatus();
  }, 500);
}

// 管理者ステータスをチェックして、管理者専用リンクを表示
function checkAdminStatus() {
  // Firebaseが初期化されているか確認
  if (typeof firebase === 'undefined' || !firebase.auth) {
    console.warn('Firebase がまだ初期化されていません');
    setTimeout(() => {
      checkAdminStatus();
    }, 1000);
    return;
  }

  firebase.auth().onAuthStateChanged(async (user) => {
    if (!user) {
      hideAdminLinks();
      console.log('ユーザーがログインしていません');
      return;
    }

    try {
      if (typeof firebase === 'undefined' || !firebase.firestore) {
        console.warn('Firestore がまだ初期化されていません');
        return;
      }

      const db = firebase.firestore();
      const userDoc = await db.collection('users').doc(user.uid).get();
      const userData = userDoc.data();

      console.log('=== ユーザー情報 ===');
      console.log('UID:', user.uid);
      console.log('メール:', user.email);
      console.log('ロール:', userData?.role);
      console.log('ユーザーデータ全体:', userData);
      console.log('==================');

      if (userData && (userData.role === 'admin' || userData.role === 'system_admin')) {
        console.log('✓ 管理者です - マッチング管理リンクを表示します');
        showAdminLinks();
      } else {
        console.log('✗ 管理者ではありません（ロール: ' + userData?.role + '）');
        hideAdminLinks();
      }
    } catch (error) {
      console.error('管理者チェックエラー:', error);
      hideAdminLinks();
    }
  });
}

// 管理者リンクを表示
function showAdminLinks() {
  const matchingLink = document.getElementById('admin-matching-link');
  if (matchingLink) {
    matchingLink.style.display = '';
    console.log('マッチング管理リンクが表示されました');
  } else {
    console.warn('マッチング管理リンク要素が見つかりません');
  }
}

// 管理者リンクを非表示
function hideAdminLinks() {
  const matchingLink = document.getElementById('admin-matching-link');
  if (matchingLink) {
    matchingLink.style.display = 'none';
  }
}

document.addEventListener('DOMContentLoaded', initNavigation);

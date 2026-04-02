// Firebase 直接初期化
import { initializeApp as firebaseInitializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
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
import { YearlyGoalsManager } from './yearly-goals-manager.js';
import { YearlyGoalsUIManager } from './yearly-goals-ui.js';
import { YearlyGoalsCoreManager } from './yearly-goals-core.js';
import { YearlyGoalsMandalaManager } from './yearly-goals-mandala.js';
import { YearlyGoalsQuartersManager } from './yearly-goals-quarters.js';

let firebaseApp, firebaseAuth, db;

// Startup diagnostics
console.log('yearly-goals-init.js: module loaded');
window.addEventListener('error', (ev) => {
  try {
    console.error('Global error caught in yearly-goals.js', ev.error || ev.message || ev);
  } catch (e) {
    // ignore
  }
});
window.addEventListener('unhandledrejection', (ev) => {
  try {
    console.error('Unhandled promise rejection in yearly-goals.js', ev.reason);
  } catch (e) {}
});

async function initializeFirebase() {
  if (firebaseApp && firebaseAuth && db) return;
  const response = await fetch('../common/firebase-config.json');
  const firebaseConfig = await response.json();
  firebaseApp = firebaseInitializeApp(firebaseConfig);
  firebaseAuth = getAuth(firebaseApp);
  db = getFirestore(firebaseApp);
  // グローバル参照用
  window.firebaseAuth = firebaseAuth;
  window.db = db;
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
  
  // firebase-utilsが存在する場合は、そのauthインスタンスも更新
  if (window.firebaseUtils) {
    window.firebaseUtils.auth = firebaseAuth;
  }
  
  console.log("Firebase初期化完了");
}

// 初期化を登録して実行（YearlyGoalsManager 定義後）
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', appInitialize);
} else {
  appInitialize();
}

// ヘッダー読み込み
async function loadHeader() {
  try {
    const response = await fetch('../navigation/header.html');
    if (response.ok) {
      const headerHtml = await response.text();
      document.getElementById('header-placeholder').innerHTML = headerHtml;
      initHamburgerMenu();
      setActiveNavLink();
      console.log('ヘッダー読み込み完了');
    }
  } catch (error) {
    console.error('Header loading failed:', error);
  }
}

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
  }
}

function setActiveNavLink() {
  const currentPath = window.location.pathname;
  const navLinks = document.querySelectorAll('#nav-menu a[data-page]');
  navLinks.forEach(link => {
    link.classList.remove('active');
    const page = link.getAttribute('data-page');
    if (page === 'goals' && currentPath.includes('/goals/')) {
      link.classList.add('active');
    }
  });
}

function setupAuthUI() {
  // 必要ならここで認証UIのセットアップ
}

// アプリケーション初期化
async function appInitialize() {
  try {
    console.log('アプリケーション初期化開始...');
    // Firebase初期化を行う
    await initializeFirebase();
    
    // firebaseUtilsが存在し、まだ初期化されていない場合は初期化
    if (window.firebaseUtils && !window.firebaseUtils.initialized) {
      console.log('firebaseUtilsの初期化を行います...');
      await window.firebaseUtils.initialize();
    }
    
    // 共通ヘッダーの読み込み（HeaderLoaderがあればそちらを優先）
    console.log('ヘッダー読み込み開始...');
    if (window.HeaderLoader && typeof window.HeaderLoader.loadHeader === 'function') {
      await window.HeaderLoader.loadHeader('#header-placeholder', 'afterbegin');
      console.log('ヘッダー読み込み完了');
    } else {
      await loadHeader();
    }
    // yearlyGoalsManagerインスタンスがなければ生成
    if (!window._localYearlyGoalsManager) {
      window._localYearlyGoalsManager = new YearlyGoalsManager();
    }
    const yearlyGoalsManager = window._localYearlyGoalsManager;
    console.log('YearlyGoalsManager初期化開始...');
    // 認証状態の監視を開始
    yearlyGoalsManager.setupAuthListener();
    console.log('アプリケーション初期化完了');
  } catch (e) {
    console.error('アプリケーション初期化エラー:', e);
  }
}

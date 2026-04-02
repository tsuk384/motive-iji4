/**
 * app.js - Main entry point and initialization
 * 
 * 責務：
 * - Firebase と UI の初期化
 * - モジュールの統合
 * - ページライフサイクルの管理
 */

// ===== モジュールインポート =====
import { 
  initializeFirebase, 
  auth, 
  db,
  GoogleAuthProvider,
  signOut,
  onAuthStateChanged
} from "./firebase.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { 
  setupMoodButtons, 
  getTodayJSTString, 
  loadWorkplaces,
  showFormMessage,
  moodState
} from "./ui.js";
import { 
  loadTodayQuestion, 
  setupSkipQuestionButton, 
  resetAllAnsweredQuestions 
} from "./questions.js";
import { 
  loadHabitItems, 
  renderHabitItemsInCheckin, 
  setupHabitItemListeners, 
  loadTodayHabitDataOnly
} from "./habits.js";
import { 
  loadTodayBusCount, 
  setupBusButtonListener 
} from "./bus.js";
import { 
  setupFormSubmitHandler
} from "./form.js";
import { getTrackingResults, saveTrackingResult } from "./tracker-data.js";
import { signInWithPopup } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

// ===== グローバル変数 =====
let isInitializing = false;
let todayBusCount = 0;

// 簡素化: 個別ページモードを廃止。チェックインは単一ページ `tracker` で扱う。
// `mode` は将来の拡張用に固定値を使います。
const mode = "tracker";

// DOM要素のキャッシュ
const systemMessageElement = document.getElementById("system-message");
const formMessageElement = document.getElementById("msg");
const moodContainer = document.getElementById("mood-buttons");

// ===== UI色定義 =====
const warmCoolGradient = [
  '#7d7bb9', '#7d88ce', '#7aa0da', '#83b6dd', '#93c8d2',
  '#a4d0b0', '#c7cba7', '#dbc2a3', '#d9b39f', '#d8a39d'
];

// ===== ヘッダー管理 =====
/**
 * 共通ヘッダーを読み込み初期化
 */
async function loadHeader() {
  try {
    const response = await fetch('../navigation/header.html');
    if (response.ok) {
      const headerHtml = await response.text();
      document.getElementById('header-placeholder').innerHTML = headerHtml;
      
      initHamburgerMenu();
      setActiveNavLink();
    }
  } catch (error) {
    console.warn('Header loading failed (non-critical):', error);
  }
}

/**
 * アクティブなナビゲーションリンクを設定
 */
function setActiveNavLink() {
  const currentPath = window.location.pathname;
  const navLinks = document.querySelectorAll('#nav-menu a[data-page]');
  
  navLinks.forEach(link => {
    link.classList.remove('active');
    const page = link.getAttribute('data-page');
    
    if (page === 'home' && (currentPath === '/' || currentPath.includes('/index.html'))) {
      link.classList.add('active');
    }
  });
}

// ===== ログイン管理 =====
/**
 * ログイン関連のイベントリスナーを設定
 */
function setupLoginHandlers() {
  const loginBtn = document.getElementById("login");
  const headerLogoutBtn = document.getElementById("logout-btn");
  
  const handleLogin = async () => {
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (e) {
      alert("ログインに失敗しました: " + e.message);
    }
  };
  
  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (e) {
      alert("ログアウトに失敗しました: " + e.message);
    }
  };
  
  if (loginBtn) loginBtn.addEventListener("click", handleLogin);
  if (headerLogoutBtn) headerLogoutBtn.addEventListener("click", handleLogout);
    // ヘッダーのログイン・ログアウトボタンは不要
}

// ===== 認証状態リスナー =====
/**
 * 認証状態の変化に応じて UI を更新
 */
function setupAuthStateListener() {
  onAuthStateChanged(auth, async (user) => {
    console.log("Auth state changed:", { userExists: !!user, uid: user?.uid });
    
    if (user) {
      // ログイン状態
      const hasCheckinForm = document.getElementById("checkin-form") !== null;
      
      if (hasCheckinForm) {
        // チェックインページの初期化
        initializeCheckinPage(user);
      } else {
        // 他のページ
        console.log("チェックインフォームなし");
      }
      
      updateAuthUI(user);
    } else {
      // ログアウト状態
      updateAuthUI(null);
      if (formMessageElement) {
        formMessageElement.textContent = "ログインが必要です";
      }
    }
  });
}

/**
 * チェックインページの初期化
 */
async function initializeCheckinPage(user) {
  console.log("Initializing checkin page for user:", user.uid);
  
  try {
    // 気分ボタンのセットアップ
    setupMoodButtons();
    
    // UI の設定
    setupWorkTimeCalculation();
    
    // 既存データの読み込み
    await loadExistingWorkData(user);
    await loadTodayMoodData(user);
    
    // 質問システムの初期化
    await loadTodayQuestion(user);
    setupSkipQuestionButton(user);
    
    // 習慣システムの初期化
    const habitItems = await loadHabitItems(user, mode);
    if (habitItems && habitItems.length > 0) {
      await renderHabitItemsInCheckin(habitItems, mode);
      setupHabitItemListeners();
      await loadTodayHabitDataOnly(user);
    } else {
      console.log("No habit items found for mode:", mode);
    }
    
    // バスシステムの初期化
    await loadTodayBusCount(user);
    
    // 関数を使用可能にして、form.js で参照できるようにする
    window.getTodayBusCount = () => todayBusCount;
    
    setupBusButtonListener(user);
    
    // フォーム送信ハンドラのセットアップ
    console.log("📋 setupFormSubmitHandler を呼び出します...");
    console.log("📋 setupFormSubmitHandler 関数の型:", typeof setupFormSubmitHandler);
    console.log("📋 setupFormSubmitHandler 関数本体:", setupFormSubmitHandler.toString().substring(0, 100));
    console.log("📋 moodState:", moodState);
    console.log("📋 moodState.selected:", moodState?.selected);
    console.log("📋 moodState詳細:", {
      selected: moodState?.selected,
      type: typeof moodState?.selected,
      keys: Object.keys(moodState || {})
    });
    console.log("📋 mode:", mode);
    console.log("📋 window.getTodayBusCount:", typeof window.getTodayBusCount);
    
    try {
      console.log("🚀 setupFormSubmitHandler 呼び出し直前");
      const result = setupFormSubmitHandler(mode, moodState, window.getTodayBusCount);
      console.log("� setupFormSubmitHandler 呼び出し直後、戻り値:", result);
      console.log("�📋 setupFormSubmitHandler の呼び出し完了");
    } catch (setupFormError) {
      console.error("❌❌❌ setupFormSubmitHandler でエラー:", setupFormError);
      console.error("❌ エラーメッセージ:", setupFormError.message);
      console.error("❌ スタック:", setupFormError.stack);
    }
    
    // 勤務情報カードの設定
    try {
      await setupWorkInfoCard(user);
    } catch (workInfoError) {
      console.warn("Work info card setup failed (non-critical):", workInfoError);
      // 勤務情報がなくても処理を継続
    }
    
    console.log("Checkin page initialization complete");
  } catch (error) {
    console.error("Error initializing checkin page:", error);
    showFormMessage("error", "ページの初期化に失敗しました");
  }
}

/**
 * 認証 UI を更新（ログイン/ログアウトボタンの表示切り替え）
 */
function updateAuthUI(user) {
  const loginCard = document.getElementById("login-card");
  const mainCard = document.getElementById("main-card");
  const currentUserEl = document.getElementById("current-user");
  
  if (user) {
    // ログイン状態：メインカードを表示
    console.log("User logged in, showing main card");
    if (loginCard) loginCard.style.display = "none";
    if (mainCard) mainCard.style.display = "block";
    if (currentUserEl) currentUserEl.textContent = `こんにちは、${user.displayName || user.email || 'ユーザー'}さん`;
  } else {
    // ログアウト状態：ログインカードを表示
    console.log("User logged out, showing login card");
    if (loginCard) loginCard.style.display = "block";
    if (mainCard) mainCard.style.display = "none";
  }
}

// ===== 勤務情報管理 =====
/**
 * 勤務時間計算のセットアップ
 */
function setupWorkTimeCalculation() {
  const startInput = document.getElementById("start-time");
  const endInput = document.getElementById("end-time");
  
  const recalc = () => calculateWorkTime();
  
  if (startInput) startInput.addEventListener("input", recalc);
  if (endInput) endInput.addEventListener("input", recalc);
}

/**
 * 勤務時間を計算して表示
 */
function calculateWorkTime() {
  const startInput = document.getElementById("start-time");
  const endInput = document.getElementById("end-time");
  const timeDisplayEl = document.getElementById("time-display");
  
  if (!startInput || !endInput || !timeDisplayEl) return;
  
  const start = startInput.value;
  const end = endInput.value;
  
  if (!start || !end) {
    timeDisplayEl.textContent = "";
    return;
  }
  
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  
  let startMin = sh * 60 + sm;
  let endMin = eh * 60 + em;
  
  if (endMin <= startMin) endMin += 24 * 60;
  
  const totalMin = endMin - startMin;
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  
  timeDisplayEl.textContent = `${hours}h ${mins}m`;
}

/**
 * 既存の勤務データを読み込み
 */
async function loadExistingWorkData(user) {
  if (!user || !db) return;
  
  const today = getTodayJSTString();
  
  try {
    const checkinDocRef = doc(db, "allowed_users", user.uid, "checkins", today);
    const checkinSnap = await getDoc(checkinDocRef);
    
    if (checkinSnap.exists()) {
      const data = checkinSnap.data();
      
      const startTimeInput = document.getElementById("start-time");
      if (startTimeInput && data.start) {
        startTimeInput.value = data.start;
      }
      
      const endTimeInput = document.getElementById("end-time");
      if (endTimeInput && data.end) {
        endTimeInput.value = data.end;
      }
      
      const locationInput = document.getElementById("location");
      if (locationInput && data.location) {
        locationInput.value = data.location;
      }
      
      if (data.start && data.end) {
        calculateWorkTime();
      }
      
      console.log("Loaded existing work data:", { start: data.start, end: data.end, location: data.location });
    }
  } catch (error) {
    console.error("Error loading existing work data:", error);
  }
}

/**
 * 勤務情報カードの設定
 */
async function setupWorkInfoCard(user) {
  if (!user || !db) return;
  
  try {
    let workplaces = [];
    try {
      workplaces = await loadWorkplaces(user.uid);
    } catch (workplaceError) {
      console.warn("Failed to load workplaces (non-critical):", workplaceError.message);
      // 勤務場所がなくても続行
    }
    
    const workInfoCard = document.getElementById("work-info-card");
    if (!workInfoCard) return;
    
    const today = getTodayJSTString();
    const checkinDocRef = doc(db, "allowed_users", user.uid, "checkins", today);
    const checkinSnap = await getDoc(checkinDocRef);
    
    if (checkinSnap.exists()) {
      const data = checkinSnap.data();
      
      let html = "<h3>本日の勤務情報</h3>";
      
      if (data.start) {
        html += `<p>開始時刻: <strong>${data.start}</strong></p>`;
      }
      if (data.end) {
        html += `<p>終了時刻: <strong>${data.end}</strong></p>`;
      }
      if (data.location) {
        html += `<p>勤務場所: <strong>${data.location}</strong></p>`;
      }
      if (data.totalMinutes) {
        const hours = Math.floor(data.totalMinutes / 60);
        const mins = data.totalMinutes % 60;
        html += `<p>勤務時間: <strong>${hours}h ${mins}m</strong></p>`;
      }
      if (data.overtimeMinutes && data.overtimeMinutes > 0) {
        const hours = Math.floor(data.overtimeMinutes / 60);
        const mins = data.overtimeMinutes % 60;
        html += `<p>残業時間: <strong>${hours}h ${mins}m</strong></p>`;
      }
      
      workInfoCard.innerHTML = html;
    }
  } catch (error) {
    console.warn("Error setting up work info card (non-critical):", error);
    // 勤務情報カードの失敗は致命的ではない
  }
}

/**
 * 気分データを読み込み
 */
async function loadTodayMoodData(user) {
  if (!user || !db) return;
  
  const today = getTodayJSTString();
  
  try {
    const checkinDocRef = doc(db, "allowed_users", user.uid, "checkins", today);
    const checkinSnap = await getDoc(checkinDocRef);
    
    if (checkinSnap.exists()) {
      const data = checkinSnap.data();
      if (data.mood) {
        moodState.selected = data.mood;
        
        const buttons = document.querySelectorAll(".mood-button");
        buttons.forEach((btn, index) => {
          btn.classList.remove("selected");
          if (index + 1 === data.mood) {
            btn.classList.add("selected");
          }
        });
        
        console.log("Loaded mood:", data.mood);
      }
    }
  } catch (error) {
    console.error("Error loading mood data:", error);
  }
}

// ===== アプリケーション初期化 =====
/**
 * メイン初期化関数
 */
async function initApp() {
  if (isInitializing) {
    console.log("App initialization already in progress");
    return;
  }
  
  isInitializing = true;
  console.log("App initialization started");
  
  try {
    // ヘッダーの読み込み
    await loadHeader();
    
    // Firebase 初期化
    await initializeFirebase();
    console.log("Firebase initialized");
    
    // ログインハンドラの設定
    setupLoginHandlers();
    
    // 認証状態リスナーの設定
    setupAuthStateListener();
    
    console.log("App initialization complete");
  } catch (error) {
    console.error("App initialization error:", error);
  }
}

// ===== ページ読み込み時に初期化 =====
console.log("app.js script loaded, readyState:", document.readyState);

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => {
    console.log("DOMContentLoaded event triggered");
    initApp();
  });
} else {
  console.log("Document already loaded, initializing immediately");
  initApp();
}

// グローバルエラーハンドラ
window.addEventListener("error", (event) => {
  console.error("Global error:", event.error);
});

window.addEventListener("unhandledrejection", (event) => {
  console.error("Unhandled promise rejection:", event.reason);
});

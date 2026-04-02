// Firebase imports
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getFirestore, collection, doc, getDocs, getDoc, setDoc, deleteDoc
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { loadHeader } from "../common/load-header.js";
import { initializeTracker } from "./tracker-init.js";
import { getSmallItems as tableGetSmallItems, getExecutionItems as tableGetExecutionItems } from "./tracker-table.js";
import { scrollToToday as heatmapScrollToToday, synchronizeRowHeights as heatmapSynchronizeRowHeights } from "./tracker-heatmap.js";
import { renderHabitCalendar } from "./habit-calendar.js";
import { initIconSelector as uiInitIconSelector, openModal as uiOpenModal, closeModal as uiCloseModal, toggleExecutionItems as uiToggleExecutionItems, closeThresholdModal as uiCloseThresholdModal } from "./tracker-ui.js";
import {
  loadMChart as dataLoadMChart,
  generateId as dataGenerateId,
  getTrackingResults as dataGetTrackingResults,
  saveTrackingResult as dataSaveTrackingResult,
  loadUserSettings as dataLoadUserSettings,
  saveUserSettings as dataSaveUserSettings,
  getAllUserSettings as dataGetAllUserSettings,
  updateColumnVisibilitySetting as dataUpdateColumnVisibilitySetting,
  saveDateFilterSetting as dataSaveDateFilterSetting,
  subscribeMChartChanges as dataSubscribeMChartChanges,
  unsubscribeMChartChanges as dataUnsubscribeMChartChanges
} from "./tracker-data.js";
import {
  initUserSwitcher as shareInitUserSwitcher,
  openShareModal as shareOpenShareModal,
  closeShareModal as shareCloseShareModal,
  loadShareUserList as shareLoadShareUserList,
  updateShareSelection as shareUpdateShareSelection,
  updateSelectedUsersList as shareUpdateSelectedUsersList,
  removeShareSelection as shareRemoveShareSelection,
  loadSharedWithUsers as shareLoadSharedWithUsers,
  removeSharedUser as shareRemoveSharedUser,
  executeShare as shareExecuteShare,
  registerGlobalFunctions as shareRegisterGlobalFunctions,
  getSharedData as shareGetSharedData,
  checkClientViewingPermission as shareCheckClientViewingPermission,
  checkClientEditPermission as shareCheckClientEditPermission
} from "../common/share-utils.js";
// NOTE: tracker-table.js contains helpers but tracker.js currently defines
// full local implementations of renderTable/getSmallItems/getExecutionItems.
// Remove imports to avoid duplicate-declaration SyntaxErrors. Keep imports
// in tracker-table.js for future refactor (but not used now).
// Note: tracker-heatmap.js provides helpers for future refactor.
// tracker.js contains full local implementations of these helpers, so
// we avoid importing them here to prevent duplicate-declaration errors.

// Global variables
let uid = null;
let mChartItems = [];
let trackingData = {};
let app, db, auth;
let currentViewingUid = null;
let currentViewingUserData = null; // 現在ビューイング中のユーザー情報
let sharedWithUsers = [];
let currentUserRole = {}; // ロール情報を保存
let partnerAutoSwitchDone = false; // パートナーの自動切り替えが完了したかを追跡

// 列表示状態の管理（デフォルト値：すべて非表示）
let columnVisibility = {
  toggle: false,
  action: false, 
  type: false,
  setting: false
};

// プライベートモードの状態管理
let privateMode = true; // デフォルトでプライベートモードON

// クライアント閲覧権限の状態
let clientViewingPermission = {
  canView: false,
  readOnly: false,
  reason: ''
};

// アイコンリスト
const availableIcons = [
  '📚', '🏃', '💻', '🍎', '💧', '😴', '🧘', '🎵', '📱', '🎯',
  '💪', '🍽️', '🚶', '📖', '✍️', '🎨', '🎮', '📺', '🛒', '🧹',
  '💰', '📊', '⏰', '🌱', '🏠', '🚗', '✈️', '🏖️', '🎉', '💝',
  '🔥', '⭐', '🌟', '💎', '🏆', '🎖️', '🥇', '👑', '🌈', '🌸',
  '🌺', '🌻', '🌷', '🌹', '🍀', '🌿', '🌳', '🌲', '🍃', '🌾'
];

// Threshold slider variables
let currentGreenThreshold = 3;
let currentYellowThreshold = 1;
let currentDirection = "above";
let sliderMin = 0;
let sliderMax = 10;
let isDragging = false;
let activeHandle = null;

// Initialize Firebase and application
// Use the shared initializer from tracker-init.js and wire returned objects
async function initializeTrackerWrapper() {
  await initializeTracker({
    onUserChanged: async (user, ctx = {}) => {
      // wire the shared firebase instances into this module's globals
      try {
        if (ctx.app) app = ctx.app;
        if (ctx.db) db = ctx.db;
        if (ctx.auth) auth = ctx.auth;
      } catch (e) {
        console.warn('Failed to assign ctx to module globals', e);
      }

      if (user) {
        uid = user.uid;
        console.log('[tracker] User logged in:', user.uid);
        
        // Fetch and display user's role in header
        try {
          const userDoc = await getDoc(doc(db, 'allowed_users', user.uid));
          const userData = userDoc.data() || {};
          console.log('[tracker] allowed_users data:', userData);
          
          // auth-managerと同じ構造で読み込む: userSettings.role
          const roleInfo = userData?.userSettings?.role || {};
          console.log('[tracker] roleInfo:', roleInfo);
          
          // ロール情報をグローバル変数に保存
          currentUserRole = roleInfo;
          
          const roles = [];
          if (roleInfo) {
            if (roleInfo.admin === true) roles.push('admin');
            if (roleInfo.partner === true) roles.push('partner');
            if (roleInfo.client === true) roles.push('client');
            if (roleInfo.clientManager === true) roles.push('clientManager');
          }
          console.log('[tracker] roles:', roles);
          
          // Convert roles to user-friendly Japanese names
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
          const rolesDisplayStr = rolesDisplayArr.length ? rolesDisplayArr.join(', ') : '';
          
          // Update header with user info and role
          const userStatusEl = document.getElementById('user-status');
          if (userStatusEl) {
            let statusText = user.displayName || 'ユーザー';
            if (rolesDisplayStr) {
              statusText += ` (${rolesDisplayStr})`;
            }
            userStatusEl.textContent = statusText;
          }
          
          // Toggle admin links if admin role exists
          const adminApprovalsLinkEl = document.getElementById('admin-approvals-link');
          const adminMatchingLinkEl = document.getElementById('admin-matching-link');
          
          if (roles.includes('admin')) {
            if (adminApprovalsLinkEl) {
              adminApprovalsLinkEl.style.display = '';
            }
            if (adminMatchingLinkEl) {
              adminMatchingLinkEl.style.display = '';
            }
          } else {
            if (adminApprovalsLinkEl) {
              adminApprovalsLinkEl.style.display = 'none';
            }
            if (adminMatchingLinkEl) {
              adminMatchingLinkEl.style.display = 'none';
            }
          }
        } catch (e) {
          console.warn('[tracker] Failed to fetch user role:', e);
          console.error('[tracker] Error details:', e.message, e.code);
          // Continue without role display
          const userStatusEl = document.getElementById('user-status');
          if (userStatusEl) {
            userStatusEl.textContent = user.displayName || 'ユーザー';
          }
        }
        
        // call local initialize() to load page-specific data/UI
        await initialize();
        
        // Initialize share feature with share-utils
        await shareInitUserSwitcher(uid, db, 'userSwitcherSelect');
        
        // パートナー自動切り替え後、ドロップダウンを更新
        if (currentViewingUid && currentViewingUid !== uid) {
          const userSwitcherSelect = document.getElementById('userSwitcherSelect');
          if (userSwitcherSelect) {
            userSwitcherSelect.value = currentViewingUid;
            console.log('[Main] User switcher dropdown updated after auto-switch to:', currentViewingUid);
          }
        }
        
        await shareRegisterGlobalFunctions(uid, db, auth, getTrackerDataCallback);
        
        // ユーザーロール情報を初期化
        updateUserRoleInfo();
      } else {
        uid = null;
      }
    }
  });
}

// 設定管理関数
async function loadUserSettings() {
  return await dataLoadUserSettings(uid, db);
}

async function saveUserSettings(page, settings) {
  return await dataSaveUserSettings(uid, db, page, settings);
}

// 汎用設定管理関数（他のページでも使用可能）
async function loadPageSettings(pageName) {
  if (!uid) return {};
  try {
    const docRef = doc(db, "allowed_users", uid, "userSettings", pageName);
    const docSnap = await getDoc(docRef);
    return docSnap.exists() ? docSnap.data() : {};
  } catch (error) {
    console.error(`${pageName}の設定読み込みエラー:`, error);
    return {};
  }
}

async function savePageSettings(pageName, settings) {
  if (!uid) return;
  try {
    const docRef = doc(db, "allowed_users", uid, "userSettings", pageName);
    const settingsData = {
      ...settings,
      page: pageName,
      lastUpdated: new Date().toISOString()
    };
    await setDoc(docRef, settingsData);
    console.log(`${pageName}の設定を保存しました:`, settingsData);
    return true;
  } catch (error) {
    console.error(`${pageName}の設定保存エラー:`, error);
    return false;
  }
}

// Callback function for share-utils executeShare
async function getTrackerDataCallback() {
  try {
    // Get current user's mChart data
    const userMChartSnapshot = await getDocs(collection(db, 'allowed_users', uid, 'mChart'));
    const mChartData = [];
    userMChartSnapshot.forEach(doc => {
      mChartData.push({
        id: doc.id,
        ...doc.data()
      });
    });
    
    // Get tracking data
    const userTrackingSnapshot = await getDocs(collection(db, 'allowed_users', uid, 'trackingData'));
    const trackingDataMap = {};
    userTrackingSnapshot.forEach(doc => {
      trackingDataMap[doc.id] = doc.data();
    });
    
    return {
      mChart: mChartData,
      trackingData: trackingDataMap,
      type: 'tracker_data'
    };
  } catch (e) {
    console.error('getTrackerDataCallback error', e);
    throw e;
  }
}

// 全設定を取得（管理画面などで使用）
async function getAllUserSettings() {
  if (!uid) return {};
  try {
    const snapshot = await getDocs(collection(db, "allowed_users", uid, "userSettings"));
    const allSettings = {};
    snapshot.forEach(docSnap => {
      allSettings[docSnap.id] = docSnap.data();
    });
    return allSettings;
  } catch (error) {
    console.error("全設定の読み込みエラー:", error);
    return {};
  }
}

// Disable editing features for shared data (read-only mode)
function disableEditingFeatures() {
  console.log('[disableEditingFeatures] Starting to disable all edit features');
  
  // Hide edit buttons that appear outside the table
  const editButtons = document.querySelectorAll('[class*="edit"], [class*="add"], [class*="delete"]');
  editButtons.forEach(btn => {
    if (btn.id !== 'shareButton' && !btn.id.includes('Modal') && !btn.id.includes('Close')) {
      btn.style.display = 'none';
    }
  });
  
  // Hide modal buttons for editing
  const modalSaveBtn = document.getElementById('modalSaveBtn');
  const thresholdSaveBtn = document.getElementById('thresholdSaveBtn');
  if (modalSaveBtn) modalSaveBtn.style.display = 'none';
  if (thresholdSaveBtn) thresholdSaveBtn.style.display = 'none';
  
  console.log('[disableEditingFeatures] All edit features disabled');
}

/**
 * 読み取り専用インジケータを表示
 * @param {string} reason - 読み取り専用の理由
 */
function showReadOnlyIndicator(reason = '') {
  const readOnlyMsg = document.createElement('div');
  readOnlyMsg.id = 'read-only-indicator';
  
  let reasonText = '共有されたため、編集できません';
  if (reason.includes('Partner')) {
    reasonText = 'パートナーは担当クライアントのデータを読み取り専用で表示できます';
  }
  
  readOnlyMsg.innerHTML = `
    <div style="background: #e8f5e9; border-left: 4px solid #4caf50; padding: 0.75rem 1rem; margin-bottom: 1rem; border-radius: 4px;">
      <strong style="color: #2e7d32;">🔒 読み取り専用モード</strong>
      <div style="color: #558b2f; font-size: 0.9rem; margin-top: 0.25rem;">${reasonText}</div>
    </div>
  `;
  
  const trackerContainer = document.getElementById('trackerTableContainer');
  if (trackerContainer && !document.getElementById('read-only-indicator')) {
    trackerContainer.parentNode.insertBefore(readOnlyMsg, trackerContainer);
  }
}

async function updateColumnVisibilitySetting(columnName, isVisible) {
  columnVisibility[columnName] = isVisible;
  // delegate to data module
  await dataUpdateColumnVisibilitySetting(uid, db, columnName, isVisible);
}

// 列表示切り替え機能の初期化
function initColumnToggle() {
  const toggleButtons = document.querySelectorAll('.column-toggle-btn');
  toggleButtons.forEach(btn => {
    btn.addEventListener('click', async () => {
      const column = btn.dataset.column;
      const newVisibility = !columnVisibility[column];
      columnVisibility[column] = newVisibility;
      btn.classList.toggle('active', newVisibility);
      updateColumnVisibility();
      
      // 設定をFirestoreに保存
      await updateColumnVisibilitySetting(column, newVisibility);
    });
  });

  // 日付フィルターのイベントリスナー（重複を防ぐため、既存のリスナーがあれば削除）
  const dateFilterSelect = document.getElementById('dateFilterSelect');
  if (dateFilterSelect) {
    // 古いリスナーを削除して新しいものを追加（重複を防ぐ）
    const newDateFilterSelect = dateFilterSelect.cloneNode(true);
    dateFilterSelect.parentNode.replaceChild(newDateFilterSelect, dateFilterSelect);
    
    newDateFilterSelect.addEventListener('change', async () => {
      const filterValue = newDateFilterSelect.value;
      // 設定をFirestoreに保存
      await saveDateFilterSetting(filterValue);
      renderTable();
      renderHeatmap();
      setTimeout(scrollToToday, 100);
    });
  }
}

// 日付フィルター設定を保存
async function saveDateFilterSetting(filterValue) {
  return await dataSaveDateFilterSetting(uid, db, filterValue);
}

// ボタンの表示状態を設定から復元
function restoreColumnToggleButtons() {
  const toggleButtons = document.querySelectorAll('.column-toggle-btn');
  toggleButtons.forEach(btn => {
    const column = btn.dataset.column;
    const isVisible = columnVisibility[column];
    btn.classList.toggle('active', isVisible);
  });
}

// 日付フィルター設定を復元
function restoreDateFilterSetting() {
  loadUserSettings().then(userSettings => {
    const dateFilterSelect = document.getElementById('dateFilterSelect');
    if (dateFilterSelect && userSettings.dateFilter) {
      dateFilterSelect.value = userSettings.dateFilter;
      console.log('日付フィルター設定を復元しました:', userSettings.dateFilter);
      
      // 設定復元後にテーブルとヒートマップを更新
      setTimeout(() => {
        renderTable();
        renderHeatmap();
        setTimeout(scrollToToday, 100);
      }, 100);
    }
  }).catch(error => {
    console.error('日付フィルター設定の復元中にエラー:', error);
  });
}

// プライベートモード機能を初期化
function initPrivateMode() {
  const privateModeToggle = document.getElementById('privateModeToggle');
  if (!privateModeToggle) return;
  
  // デフォルト状態を設定
  updatePrivateModeButtonState();
  
  // トグルボタンのイベントリスナーを設定
  privateModeToggle.addEventListener('click', () => {
    // 共有相手のデータを表示中は切り替え不可
    const isViewingOtherUser = currentViewingUid && currentViewingUid !== uid;
    if (isViewingOtherUser) {
      console.log('[initPrivateMode] Cannot toggle private mode when viewing other user data');
      return;
    }
    
    privateMode = !privateMode;
    console.log('[initPrivateMode] プライベートモードを切り替え:', privateMode ? 'ON' : 'OFF');
    console.log('[initPrivateMode] privateMode value:', privateMode);
    updatePrivateModeButtonState();
    // テーブルとヒートマップを更新
    renderTable();
    renderHeatmap();
  });
}

// プライベートモードボタンの表示状態を更新
function updatePrivateModeButtonState() {
  const privateModeToggle = document.getElementById('privateModeToggle');
  if (!privateModeToggle) return;
  
  // 共有相手のデータを表示中かチェック
  const isViewingOtherUser = currentViewingUid && currentViewingUid !== uid;
  
  if (isViewingOtherUser) {
    // 共有相手のデータ表示中は無効化
    privateModeToggle.textContent = '🔒 プライベートモードOFF（他ユーザー閲覧中）';
    privateModeToggle.style.background = '#95a5a6';
    privateModeToggle.style.color = 'white';
    privateModeToggle.style.opacity = '0.5';
    privateModeToggle.style.cursor = 'not-allowed';
    privateModeToggle.disabled = true;
    privateModeToggle.classList.remove('active');
  } else if (privateMode) {
    privateModeToggle.textContent = '🔒 プライベートモードON';
    privateModeToggle.style.background = '#e74c3c';
    privateModeToggle.style.color = 'white';
    privateModeToggle.style.opacity = '1';
    privateModeToggle.style.cursor = 'pointer';
    privateModeToggle.disabled = false;
    privateModeToggle.classList.add('active');
  } else {
    privateModeToggle.textContent = '🔓 プライベートモードOFF';
    privateModeToggle.style.background = '#95a5a6';
    privateModeToggle.style.color = 'white';
    privateModeToggle.style.opacity = '1';
    privateModeToggle.style.cursor = 'pointer';
    privateModeToggle.disabled = false;
    privateModeToggle.classList.remove('active');
  }
}

// 列の表示/非表示を更新
function updateColumnVisibility() {
  const fixedTable = document.getElementById('fixedTable');
  if (!fixedTable) return;

  // ヘッダー行の列を更新
  const headerRow = fixedTable.querySelector('tr');
  if (headerRow) {
    const headers = headerRow.querySelectorAll('th');
    if (headers[0]) headers[0].classList.toggle('hidden-column', !columnVisibility.toggle);
    if (headers[2]) headers[2].classList.toggle('hidden-column', !columnVisibility.action);
    if (headers[3]) headers[3].classList.toggle('hidden-column', !columnVisibility.type);
    if (headers[4]) headers[4].classList.toggle('hidden-column', !columnVisibility.setting);
  }

  // データ行の列を更新
  const dataRows = fixedTable.querySelectorAll('tr:not(:first-child)');
  dataRows.forEach(row => {
    const cells = row.querySelectorAll('td');
    if (cells[0]) cells[0].classList.toggle('hidden-column', !columnVisibility.toggle);
    if (cells[2]) cells[2].classList.toggle('hidden-column', !columnVisibility.action);
    if (cells[3]) cells[3].classList.toggle('hidden-column', !columnVisibility.type);
    if (cells[4]) cells[4].classList.toggle('hidden-column', !columnVisibility.setting);
  });
}

// アイコンセレクターの初期化
function initIconSelector() {
  return uiInitIconSelector(availableIcons);
}

// Data loading functions
async function loadMChart() {
  if (!uid || !db) {
    console.log('loadMChart: uid or db is null');
    return;
  }
  
  // If viewing another user's data (partner viewing client's data)
  if (currentViewingUid && currentViewingUid !== uid) {
    console.log('[loadMChart] Loading mChart for currentViewingUid:', currentViewingUid);
    // パートナーがクライアントのデータを見ている場合、クライアントのmChartを直接読み込む
    mChartItems = await dataLoadMChart(currentViewingUid, db);
  } else {
    console.log('[loadMChart] Loading mChart for own uid:', uid);
    mChartItems = await dataLoadMChart(uid, db);
  }
  console.log('loadMChart: total items =', mChartItems.length);
}

function getSmallItems() {
  return tableGetSmallItems(mChartItems);
}

function getExecutionItems(parentId) {
  return tableGetExecutionItems(mChartItems, parentId);
}

// 習慣項目の親となる中項目を取得
function getParentMiddleItem(smallItem) {
  if (!smallItem || !smallItem.id) return null;
  
  const itemId = smallItem.id;
  
  // セルIDから親を特定
  // IDは "X-Y" または "X-Y-Z" の形式
  // "X-Y-Z" の場合の親は "X-Y"（中項目）
  
  const parts = itemId.split('-');
  
  if (parts.length === 3) {
    // 例："1-8-1" → 親は中項目 "1-8"
    const parentId = `${parts[0]}-${parts[1]}`;
    const parent = mChartItems.find(item => item.id === parentId);
    if (parent) return parent;
  }
  
  return null;
}

// 習慣項目の親となる大項目を取得
function getParentMajorItem(smallItem) {
  if (!smallItem || !smallItem.id) return null;
  
  const itemId = smallItem.id;
  const parts = itemId.split('-');
  
  if (parts.length >= 2) {
    // 例："1-8-1" → 大項目は "1-0"
    const majorId = `${parts[0]}-0`;
    const major = mChartItems.find(item => item.id === majorId);
    if (major) return major;
  }
  
  return null;
}

function generateId(base) {
  return dataGenerateId(base);
}

export async function getTrackingResults(userUid = null, dbInstance = null) {
  const targetUid = userUid || uid;
  const dbToUse = dbInstance || db;
  return await dataGetTrackingResults(targetUid, dbToUse);
}

export async function saveTrackingResult(detailId, date, value, userUid = null, dbInstance = null) {
  const targetUid = userUid || uid;
  const dbToUse = dbInstance || db;
  if (!targetUid || !dbToUse) return alert("ログインしてください");
  
  // 他のユーザーのデータを編集しようとしている場合、読み取り専用チェック
  if (targetUid !== uid && clientViewingPermission.readOnly) {
    console.warn('[saveTrackingResult] Cannot edit shared tracker data (read-only)');
    alert('共有されたトラッカーは編集できません（読み取り専用）');
    return;
  }
  
  return await dataSaveTrackingResult(detailId, date, value, targetUid, dbToUse, uid);
}

// Modal functions
async function addExecutionItem() {
  if (!uid) return alert("ログインしてください");

  const parentId = document.getElementById("modalParentId").value;
  const title = document.getElementById("newDetailTitle").value.trim();
  const aggregationType = document.getElementById("aggregationType").value;
  const icon = document.getElementById("itemIcon").value || "";
  const trackerFlag = document.getElementById("trackerTargetCheckbox").checked;
  if (!title) return;

  const newId = generateId(parentId);
  const docRef = doc(db, "allowed_users", uid, "mChart", newId);
  const newItem = {
    id: newId,
    parentId,
    title,
    icon,
    type: "実施項目",
    trackerFlag: trackerFlag,
    color: "#ffffff",
    aggregationType,
    greenThreshold: aggregationType === "symbols" ? undefined : 3,
    yellowThreshold: aggregationType === "symbols" ? undefined : 1,
    thresholdDirection: aggregationType === "symbols" ? undefined : "above",
    unit: aggregationType === "symbols" ? undefined : "",
    checkinTiming: checkinTiming
  };
  await setDoc(docRef, newItem);
  closeModal();
  await initialize();
}

function openModal(parentId) {
  uiOpenModal(parentId);
  // make sure the icon selector is populated inside the injected modal
  initIconSelector();
}

function closeModal() { uiCloseModal(); }

function toggleExecutionItems(smallId, toggleCell) { return uiToggleExecutionItems(smallId, toggleCell); }

function closeThresholdModal() { return uiCloseThresholdModal(); }

// Open threshold modal and populate UI
function openThresholdModal(itemId, title, green = 3, yellow = 1, direction = 'above', unit = '') {
  try {
    currentGreenThreshold = (typeof green === 'number') ? green : (green ? Number(green) : 3);
    currentYellowThreshold = (typeof yellow === 'number') ? yellow : (yellow ? Number(yellow) : 1);
    currentDirection = direction || 'above';

    const modal = document.getElementById('thresholdModal');
    if (!modal) return;
    document.getElementById('thresholdItemId').value = itemId || '';
    document.getElementById('thresholdTitle').textContent = `しきい値設定 — ${title || ''}`;
    document.getElementById('itemUnit').value = unit || '';

    // update numeric displays
    const gVal = document.getElementById('greenValue');
    const yVal = document.getElementById('yellowValue');
    if (gVal) gVal.textContent = String(currentGreenThreshold);
    if (yVal) yVal.textContent = String(currentYellowThreshold);

    // radio
    const dirAbove = document.getElementById('dirAbove');
    const dirBelow = document.getElementById('dirBelow');
    if (dirAbove && dirBelow) {
      dirAbove.checked = currentDirection === 'above';
      dirBelow.checked = currentDirection === 'below';
    }

    // position handles to match values
    updateSliderHandles();

    modal.style.display = 'flex';
  } catch (e) {
    console.error('openThresholdModal error', e);
  }
}

// Helper: place the handles and range element according to currentGreen/Yellow
function updateSliderHandles() {
  const slider = document.getElementById('thresholdSlider');
  const greenHandle = document.getElementById('greenHandle');
  const yellowHandle = document.getElementById('yellowHandle');
  const range = document.getElementById('sliderRange');
  if (!slider || !greenHandle || !yellowHandle || !range) return;

  const rect = slider.getBoundingClientRect();
  const width = rect.width || 300; // fallback
  const min = sliderMin;
  const max = sliderMax;
  const toPercent = v => ((v - min) / (max - min)) * 100;

  const gPct = Math.max(0, Math.min(100, toPercent(currentGreenThreshold)));
  const yPct = Math.max(0, Math.min(100, toPercent(currentYellowThreshold)));

  // set handle positions
  greenHandle.style.left = gPct + '%';
  yellowHandle.style.left = yPct + '%';

  // set range between handles
  const leftPct = Math.min(gPct, yPct);
  const rightPct = Math.max(gPct, yPct);
  range.style.left = leftPct + '%';
  range.style.width = (rightPct - leftPct) + '%';
}

// 日付フィルターに応じた日付範囲を取得
function getFilteredDates(filterType) {
  const todayString = getTodayDate();  // JST対応の関数を使用
  const dates = [];
  
  // JST の今日の日付から、年月日を取得
  const [year, month, day] = todayString.split('-').map(Number);
  
  switch (filterType) {
    case 'today':
      // 今日のみ
      dates.push(todayString);
      break;
      
    case 'week':
      // 今週（月曜日から日曜日）- 今日を含む
      // JST 日付をローカルタイムとして解析（タイムゾーンズレを避ける）
      const todayObj = new Date(year, month - 1, day);
      const dayOfWeek = todayObj.getDay();
      // 月曜日を週の開始とする（0=日曜日、1=月曜日）
      const daysToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
      const startOfWeek = new Date(year, month - 1, day - daysToMonday);
      
      // 月曜日から日曜日までの7日間
      for (let i = 0; i < 7; i++) {
        const d = new Date(year, month - 1, day - daysToMonday + i);
        const dateString = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        dates.push(dateString);
      }
      break;
      
    case 'month':
      // 今月（JST基準）
      const daysInMonth = new Date(year, month, 0).getDate();
      for (let day = 1; day <= daysInMonth; day++) {
        const d = new Date(year, month - 1, day);
        const dateString = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        dates.push(dateString);
      }
      break;

    case 'lastMonth':
      // 先月（JST基準）
      const prevMonth = month === 1 ? 12 : month - 1;
      const prevYear = month === 1 ? year - 1 : year;
      const daysInPrevMonth = new Date(prevYear, prevMonth, 0).getDate();
      for (let day = 1; day <= daysInPrevMonth; day++) {
        const d = new Date(prevYear, prevMonth - 1, day);
        const dateString = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        dates.push(dateString);
      }
      break;
      
    default:
      // デフォルトは今週
      return getFilteredDates('week');
  }
  
  return dates;
}

// 拡張された日付範囲を取得（今日から未来1週間）
function getExtendedDates() {
  const today = new Date();
  const dates = [];
  
  // 今日から未来7日間（合計8日間）
  for (let i = 0; i <= 7; i++) {
    const date = new Date(today);
    date.setDate(today.getDate() + i);
    dates.push(date.toISOString().split("T")[0]);
  }
  
  return dates;
}

// 今日の日付を取得（日本時間JST: UTC+9）
function getTodayDate() {
  const now = new Date();
  // UTC時刻に9時間を加算してJST時刻を計算
  const jstTime = now.getTime() + (9 * 60 * 60 * 1000);
  // 日付を文字列で直接作成（YYYY-MM-DD形式）
  const jstDate = new Date(jstTime);
  const year = jstDate.getUTCFullYear();
  const month = String(jstDate.getUTCMonth() + 1).padStart(2, '0');
  const day = String(jstDate.getUTCDate()).padStart(2, '0');
  const todayStr = `${year}-${month}-${day}`;
  return todayStr;
}

// 曜日を取得（英語の短縮形）
function getDayOfWeekShort(dateString) {
  const dateObj = new Date(dateString + "T00:00:00");
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return days[dateObj.getDay()];
}

// 日付が土日かどうかをチェック
function isWeekend(dateString) {
  const dateObj = new Date(dateString + "T00:00:00");
  const dayOfWeek = dateObj.getDay();
  return dayOfWeek === 0 || dayOfWeek === 6; // 0=日曜日, 6=土曜日
}

// 日付が今日かどうかをチェック
function isToday(dateString) {
  return dateString === getTodayDate();
}

// Efficient button state update without full table re-render
function updateButtonStates(smallId, date, selectedSymbol) {
  // Find the scrollable table (where the cell is actually located)
  const scrollableTable = document.getElementById("scrollableTable");
  if (!scrollableTable) {
    console.debug('updateButtonStates: scrollableTable not found');
    return false;
  }

  // DEBUG: Check what rows exist in scrollableTable
  const allRows = scrollableTable.querySelectorAll('tr');
  console.debug('DEBUG: scrollableTable has', allRows.length, 'rows');
  allRows.forEach((r, idx) => {
    console.debug(`  Row ${idx}: data-small-id="${r.dataset.smallId}" cells:`, r.querySelectorAll('td').length);
  });

  // Find the row for this small item using data-small-id attribute
  const row = scrollableTable.querySelector(`tr[data-small-id="${smallId}"]`);
  if (!row) {
    console.debug('updateButtonStates: Row not found for smallId:', smallId);
    console.debug('All row data-small-id values:', Array.from(allRows).map(r => r.dataset.smallId));
    return false;  // セルが見つからない場合はfalseを返す
  }

  // Find the cell for this date using data-date attribute
  const cell = row.querySelector(`td[data-date="${date}"]`);
  if (!cell) {
    console.debug('updateButtonStates: Cell not found for date:', date, 'in row:', smallId);
    // Debug: Check what cells actually exist
    const cellsInRow = row.querySelectorAll('td');
    console.debug(`Row has ${cellsInRow.length} cells with dates:`, 
      Array.from(cellsInRow).map(c => c.dataset.date || 'NO_DATE'));
    return false;  // セルが見つかからない場合はfalseを返す
  }

  // Update all buttons in the cell
  const buttons = cell.querySelectorAll('.symbol-btn');
  buttons.forEach(btn => {
    const btnSymbol = btn.textContent === "-" ? "" : btn.textContent;
    if (btnSymbol === selectedSymbol) {
      btn.classList.add("active");
    } else {
      btn.classList.remove("active");
    }
  });

  // Update cell background color based on selected symbol
  let cellBgColor = "";
  if (selectedSymbol === "〇") {
    cellBgColor = "#d4edda"; // light green
  } else if (selectedSymbol === "△") {
    cellBgColor = "#fff3cd"; // light yellow
  } else if (selectedSymbol === "×") {
    cellBgColor = "#f8d7da"; // light red
  } else {
    cellBgColor = ""; // reset to default
  }

  cell.style.backgroundColor = cellBgColor;
  console.debug('updateButtonStates: Updated cell for smallId:', smallId, 'date:', date, 'symbol:', selectedSymbol);
  return true;  // 成功時はtrueを返す
}


function renderTable() {
  console.log('小項目の数:', getSmallItems().length);
  console.log('小項目:', getSmallItems());
  console.log('=== mChartItems全体（デバッグ用） ===');
  mChartItems.forEach(item => {
    console.log(`ID: ${item.id}, Type: ${item.type}, Title: ${item.title}, ParentMandalaId: ${item.parentMandalaId}, ParentId: ${item.parentId}`);
  });
  console.log('=== mChartItems全体（ここまで） ===');
  
  // 重複チェック
  const smallItems = getSmallItems();
  const idCounts = {};
  smallItems.forEach(item => {
    idCounts[item.id] = (idCounts[item.id] || 0) + 1;
  });
  const duplicates = Object.entries(idCounts).filter(([id, count]) => count > 1);
  if (duplicates.length > 0) {
    console.warn('重複する小項目IDが見つかりました:', duplicates);
  }

  const fixedTable = document.getElementById("fixedTable");
  const scrollableTable = document.getElementById("scrollableTable");
  fixedTable.innerHTML = "";
  scrollableTable.innerHTML = "";

  // 日付フィルターの設定を取得
  const dateFilterSelect = document.getElementById("dateFilterSelect");
  const filterType = dateFilterSelect ? dateFilterSelect.value : "week";
  const dates = getFilteredDates(filterType);
  const todayDate = getTodayDate();

  // 今日のみ表示時の調整
  const trackerContainer = document.querySelector('.tracker-table-container');
  if (filterType === 'today') {
    trackerContainer.classList.add('today-only');
  } else {
    trackerContainer.classList.remove('today-only');
  }

  // 固定列のヘッダー（小項目の情報列）
  const fixedHeaderRow = document.createElement("tr");
  const fixedHeaders = ["開く", "習慣項目", "操作", "種別", "設定"];
  
  fixedHeaders.forEach((headerText, index) => {
    const th = document.createElement("th");
    th.textContent = headerText;
    
    // 列表示設定に応じて非表示にする
    const columnMap = ["toggle", "", "action", "type", "setting"];
    if (columnMap[index] && !columnVisibility[columnMap[index]]) {
      th.classList.add("hidden-column");
    }
    
    fixedHeaderRow.appendChild(th);
  });
  fixedTable.appendChild(fixedHeaderRow);

  // スクロール列のヘッダー（日付列）
  const scrollableHeaderRow = document.createElement("tr");
  dates.forEach(date => {
    const th = document.createElement("th");
    const dateObj = new Date(date + "T00:00:00");
    const dayOfWeek = getDayOfWeekShort(date);
    const isWeekendDay = isWeekend(date);
    
    // 日付と曜日を表示
    th.textContent = `${dateObj.getMonth() + 1}/${dateObj.getDate()} (${dayOfWeek})`;
    
    // 土日のスタイルを設定
    if (isWeekendDay) {
      const dayOfWeek = dateObj.getDay();
      if (dayOfWeek === 6) {
        // 土曜日：薄い青
        th.style.backgroundColor = "#e3f2fd";
        th.style.color = "#1976d2";
      } else if (dayOfWeek === 0) {
        // 日曜日：薄いピンク
        th.style.backgroundColor = "#fce4ec";
        th.style.color = "#c2185b";
      }
      th.style.fontWeight = "600";
    }
    
    // 今日の列をハイライト
    if (isToday(date)) {
      th.classList.add("today-column");
      if (!isWeekendDay) {
        th.style.backgroundColor = "#fff3cd";
        th.style.fontWeight = "600";
      }
    }
    
    scrollableHeaderRow.appendChild(th);
  });
  scrollableTable.appendChild(scrollableHeaderRow);

  const allSmallItems = getSmallItems();
  console.log("getSmallItems:",allSmallItems);
  
  // プライベートモードフィルタリングを適用
  // 他のユーザーのデータを見ている場合は、プライベート項目を完全に除外
  const isViewingOtherUser = currentViewingUid && currentViewingUid !== uid;
  const displayedSmallItems = allSmallItems.filter(small => {
    // 他のユーザーを見ている場合は、プライベート項目は表示しない
    if (isViewingOtherUser && small.isPrivate) {
      return false;
    }
    // 自分のデータを見ている場合は、プライベートモードで非表示にする
    if (privateMode && small.isPrivate) {
      return false;
    }
    return true;
  });

  displayedSmallItems.forEach(small => {
    console.log('描画:', small);
    
    // 固定列の行
    const fixedRow = document.createElement("tr");
    fixedRow.classList.add("small-item-row");
    fixedRow.dataset.smallId = small.id;

    // 折りたたみ用セル（1列目）
    const toggleCell = document.createElement("td");
    toggleCell.className = "small-item-cell";
    toggleCell.style.width = "60px";
    toggleCell.textContent = "－";
    toggleCell.style.cursor = "pointer";
    toggleCell.onclick = () => toggleExecutionItems(small.id, toggleCell);
    if (!columnVisibility.toggle) {
      toggleCell.classList.add("hidden-column");
    }
    fixedRow.appendChild(toggleCell);

    // 小項目タイトルセル（2列目）- 階層情報をモダンスタイルで表示
    const titleCell = document.createElement("td");
    titleCell.className = "small-item-cell";
    const iconText = small.icon ? `${small.icon} ` : "";
    
    // 親の中項目と大項目を取得
    const parentMiddle = getParentMiddleItem(small);
    const parentMajor = getParentMajorItem(small);
    
    console.log('習慣項目の親検索:', { 
      itemId: small.id, 
      itemTitle: small.title,
      foundMiddle: parentMiddle ? { id: parentMiddle.id, title: parentMiddle.title } : 'NOT FOUND',
      foundMajor: parentMajor ? { id: parentMajor.id, title: parentMajor.title } : 'NOT FOUND'
    });
    
    // コンテナを作成して、タイトルと属性情報を分けて表示
    titleCell.style.textAlign = "left";
    titleCell.style.minWidth = "180px";
    titleCell.style.display = "flex";
    titleCell.style.flexDirection = "column";
    titleCell.style.gap = "0.25rem";
    
    // メインタイトル
    const titleMain = document.createElement("div");
    titleMain.style.fontWeight = "500";
    titleMain.style.fontSize = "0.95rem";
    titleMain.style.wordBreak = "break-word";
    titleMain.style.whiteSpace = "normal";
    
    let displayTitle = small.title;
    const isPrivateHidden = small.isPrivate && privateMode;
    if (isPrivateHidden) {
      displayTitle = "🔒 (非表示)";
    } else if (small.isPrivate) {
      displayTitle = "🔒 " + small.title;
    }
    
    titleMain.textContent = iconText + displayTitle;
    titleCell.appendChild(titleMain);
    
    // 属性情報（階層表示）- プライベート非表示の場合は表示しない
    if (!isPrivateHidden && (parentMajor || parentMiddle)) {
      const attributes = document.createElement("div");
      attributes.style.fontSize = "0.75rem";
      attributes.style.color = "#7f8c8d";
      attributes.style.fontWeight = "400";
      attributes.style.display = "flex";
      attributes.style.gap = "0.5rem";
      attributes.style.flexWrap = "wrap";
      attributes.style.wordBreak = "break-word";
      attributes.style.whiteSpace = "normal";
      
      // 中項目タグ
      if (parentMajor && parentMajor.title) {
        const majorTag = document.createElement("span");
        majorTag.style.padding = "0.15rem 0.5rem";
        majorTag.style.backgroundColor = "#d5e8d4";
        majorTag.style.borderRadius = "3px";
        majorTag.style.minWidth = "fit-content";
        majorTag.textContent = `• 中項目：${parentMajor.title}`;
        attributes.appendChild(majorTag);
      }
      
      // 小項目タグ
      if (parentMiddle && parentMiddle.title) {
        const middleTag = document.createElement("span");
        middleTag.style.padding = "0.15rem 0.5rem";
        middleTag.style.backgroundColor = "#ecf0f1";
        middleTag.style.borderRadius = "3px";
        middleTag.style.minWidth = "fit-content";
        middleTag.textContent = `• 小項目：${parentMiddle.title}`;
        attributes.appendChild(middleTag);
      }
      
      
      titleCell.appendChild(attributes);
    }
    
    titleCell.style.overflow = "visible";
    fixedRow.appendChild(titleCell);

    // 「＋実施項目追加」ボタンセル（3列目）
    const btnCell = document.createElement("td");
    const btn = document.createElement("button");
    btn.textContent = "➕ 追加";
    btn.className = "btn btn-small";
    btn.style.fontSize = "0.7rem";
    btn.style.padding = "0.3rem 0.6rem";
    btn.onclick = () => openModal(small.id);
    btnCell.appendChild(btn);
    if (!columnVisibility.action) {
      btnCell.classList.add("hidden-column");
    }
    fixedRow.appendChild(btnCell);

    // 集計種別表示セル（4列目）
    const typeCell = document.createElement("td");
    typeCell.style.fontSize = "0.8rem";
    typeCell.textContent = small.aggregationType === "symbols" ? "記号" : 
                          small.aggregationType === "integer" ? "整数" :
                          small.aggregationType === "decimal" ? "小数" :
                          small.aggregationType === "percent" ? "％" : "";
    if (!columnVisibility.type) {
      typeCell.classList.add("hidden-column");
    }
    fixedRow.appendChild(typeCell);

    // 設定変更ボタンセル（5列目）
    const settingCell = document.createElement("td");
    if (small.aggregationType === "integer" || small.aggregationType === "decimal" || small.aggregationType === "percent") {
      const settingBtn = document.createElement("button");
      settingBtn.textContent = "⚙️";
      settingBtn.className = "btn btn-small";
      settingBtn.style.fontSize = "0.7rem";
      settingBtn.style.padding = "0.3rem 0.5rem";
      settingBtn.onclick = () => openThresholdModal(small.id, small.title, small.greenThreshold, small.yellowThreshold, small.thresholdDirection, small.unit);
      settingCell.appendChild(settingBtn);
    }
    if (!columnVisibility.setting) {
      settingCell.classList.add("hidden-column");
    }
    fixedRow.appendChild(settingCell);

    fixedTable.appendChild(fixedRow);

    // スクロール列の行（日付データ）
    const scrollableRow = document.createElement("tr");
    scrollableRow.classList.add("small-item-row");
    scrollableRow.dataset.smallId = small.id;

    dates.forEach(date => {
      const td = document.createElement("td");
      td.style.minWidth = "80px";
      td.dataset.date = date;  // Add data-date attribute for easy lookup
      
      // 土日のスタイルを設定
      if (isWeekend(date)) {
        const dateObj = new Date(date + "T00:00:00");
        const dayOfWeek = dateObj.getDay();
        if (dayOfWeek === 6) {
          // 土曜日：薄い青
          td.style.backgroundColor = "#e3f2fd";
        } else if (dayOfWeek === 0) {
          // 日曜日：薄いピンク
          td.style.backgroundColor = "#fce4ec";
        }
      }
      
      // 今日の列をハイライト
      if (isToday(date)) {
        td.classList.add("today-column");
        if (!isWeekend(date)) {
          td.style.backgroundColor = "#fff3cd";
        }
      }
      
      const val = (trackingData[small.id] || {})[date] || "";

      // 実績記入状態に基づいて背景色を設定
      if (val === "〇") {
        td.style.backgroundColor = "#d4edda"; // light green
      } else if (val === "△") {
        td.style.backgroundColor = "#fff3cd"; // light yellow
      } else if (val === "×") {
        td.style.backgroundColor = "#f8d7da"; // light red
      }

      if (small.aggregationType === "symbols") {
        // ◯△✕ボタン群を作る
        const container = document.createElement("div");
        container.style.display = "grid";
        container.style.gridTemplateColumns = "1fr 1fr";
        container.style.gap = "0.5rem";
        container.style.justifyContent = "stretch";
        
        ["〇", "△", "×", ""].forEach(symbol => {
          const btn = document.createElement("button");
          btn.textContent = symbol || "-";
          btn.className = "symbol-btn";
          btn.style.fontSize = "1rem";
          btn.style.minWidth = "unset";
          btn.style.height = "40px";
          btn.style.margin = "0";
          
          if (val === symbol) {
            btn.classList.add("active");
          }
          
          // Store data attributes on button for easy reference
          btn.dataset.smallId = small.id;
          btn.dataset.date = date;
          btn.dataset.symbol = symbol;
          
          // 読み取り専用モードでない場合のみクリックハンドラを登録
          if (!clientViewingPermission.readOnly) {
            btn.onclick = function(event) {
              // Use stored data attributes instead of relying on closure
              const clickedSymbol = this.dataset.symbol;
              const itemId = this.dataset.smallId;
              const clickedDate = this.dataset.date;
              
              console.log('Button clicked (using dataset):', { 
                buttonSymbol: clickedSymbol, 
                itemId: itemId, 
                date: clickedDate
              });
              
              // Validate item ID before proceeding
              if (!itemId || itemId === 'undefined' || typeof itemId !== 'string' || itemId.trim() === '') {
                console.error('Invalid item ID:', itemId);
                alert('エラー：項目のIDが無効です。ページをリロードしてください。');
                return;
              }
              
              // optimistic update: reflect change in UI immediately
              trackingData[itemId] = trackingData[itemId] || {};
              trackingData[itemId][clickedDate] = clickedSymbol;
              
              // Try to update only the clicked cell's buttons
              const cellUpdated = updateButtonStates(itemId, clickedDate, clickedSymbol);
              
              if (cellUpdated) {
                // セルが見つかった場合は部分更新で完了
                console.log('updateButtonStates succeeded, cell updated without full re-render');
              } else {
                // セルが見つからない場合（スクロール外など）は、テーブル全体を再レンダリング
                console.log('Cell not visible, re-rendering table');
                renderTable();
                renderHeatmap();
              }

              // save asynchronously — log success/failure and leave UI optimistic
              // currentViewingUid がある場合はそれを使用、ない場合は自分の uid を使用
              const targetUid = currentViewingUid || uid;
              const isViewingOtherUserSave = currentViewingUid && currentViewingUid !== uid;
              const shouldHidePrivateSave = isViewingOtherUserSave || privateMode;
              saveTrackingResult(itemId, clickedDate, clickedSymbol, targetUid, db)
                .then(() => {
                  console.log('saveTrackingResult succeeded', { detailId: itemId, date: clickedDate, value: clickedSymbol, targetUid });
                  // 習慣カレンダーを更新
                  renderHabitCalendar('habitCalendarContainer', mChartItems, trackingData, shouldHidePrivateSave);
                })
                .catch(err => {
                  console.error('saveTrackingResult failed', err);
                  // optionally revert the optimistic UI if needed
                });
            };
          } else {
            // 読み取り専用モードの場合、ボタンを完全に無効化
            btn.disabled = true;
            btn.style.cursor = 'not-allowed';
            btn.style.opacity = '0.5';
            btn.style.pointerEvents = 'none';
          }
          container.appendChild(btn);
        });
        td.appendChild(container);

      }

      scrollableRow.appendChild(td);
    });
    scrollableTable.appendChild(scrollableRow);
  });

  // 行の高さを合わせる
  setTimeout(() => {
    synchronizeRowHeights();
    // 今日の列を自動的に表示エリアに移動
    scrollToToday();
  }, 100);

  console.log('renderTable: 行数=', fixedTable.querySelectorAll('tr').length);
  document.getElementById("trackerTableContainer").style.display = "block";
}

// 固定列とスクロール列の行の高さを同期
function synchronizeRowHeights() {
  return heatmapSynchronizeRowHeights();
}

// 今日の列までスクロール
function scrollToToday() {
  return heatmapScrollToToday(isToday);
}

function renderHeatmap() {
  // 他のユーザーのデータを見ている場合は、プライベート項目を非表示にする
  const isViewingOtherUser = currentViewingUid && currentViewingUid !== uid;
  const shouldHidePrivate = isViewingOtherUser || privateMode;
  console.log('[tracker.renderHeatmap] Rendering calendar heatmap with privateMode:', privateMode, 'isViewingOtherUser:', isViewingOtherUser, 'shouldHidePrivate:', shouldHidePrivate);
  // カレンダーヒートマップを描画（プライベートフィルタリング適用）
  renderHabitCalendar('habitCalendarContainer', mChartItems, trackingData, shouldHidePrivate);
}

// ヒートマップの軽量更新（単一セル更新時用）
function updateHeatmapCell(itemId, date, value) {
  // TODO: 将来的には、ヒートマップの単一セルのみを更新する軽量関数を実装可能
  // 現在はスキップして、テーブル再レンダリング時に自動更新される
  console.debug('[updateHeatmapCell] Single cell heatmap update:', { itemId, date, value });
}

async function initialize() {
  if (!uid) {
    console.log('initialize: uid is null');
    return;
  }
  try {
    console.log('Initializing tracker...');
    const loadingMessage = document.getElementById("loadingMessage");
    const trackerTableContainer = document.getElementById("trackerTableContainer");
    if (loadingMessage) {
      loadingMessage.style.display = "block";
      loadingMessage.textContent = "データ読み込み中...";
    }
    if (trackerTableContainer) {
      trackerTableContainer.style.display = "none";
    }
    
    // パートナーロール検出：アサインされたクライアントのデータを初回のみ自動読み込み
    try {
      const userDoc = await getDoc(doc(db, 'allowed_users', uid));
      const userData = userDoc.data() || {};
      const roleInfo = userData?.userSettings?.role || {};
      
      // 初回のみ、パートナーが自動切り替えされる（partnerAutoSwitchDone が false の場合）
      if (roleInfo.partner === true && !partnerAutoSwitchDone) {
        const clientInfo = userData?.client_info || [];
        console.log('[initialize] Partner detected with client_info:', clientInfo);
        
        if (clientInfo.length > 0) {
          // 最初のアサインされたクライアントに自動切り替え（初回のみ）
          const firstClientId = clientInfo[0].assignedClientId || clientInfo[0].assignedClient_seq;
          if (firstClientId) {
            currentViewingUid = firstClientId;
            partnerAutoSwitchDone = true; // フラグを設定して、次回は自動切り替えしない
            console.log('[initialize] Auto-switching to assigned client (first time only):', firstClientId);
            
            // ビューイングユーザーの情報を取得
            // Firestore の security rules では他人の allowed_users/{id} に対する get が制限される場合があるため
            // collection を list して該当ドキュメントを探す（list は許可されている）。
            try {
              const allUsersSnap = await getDocs(collection(db, 'allowed_users'));
              const viewingUserDoc = allUsersSnap.docs.find(d => d.id === firstClientId);
              if (viewingUserDoc) {
                currentViewingUserData = viewingUserDoc.data();
                console.log('[initialize] Viewing user data loaded:', currentViewingUserData?.displayName);
              }
            } catch (err) {
              console.warn('[initialize] Could not fetch viewing user info via list:', err);
            }
            
            // クライアント閲覧権限をチェック
            clientViewingPermission = await shareCheckClientViewingPermission(uid, firstClientId, roleInfo, db);
            console.log('[initialize] Permission check:', clientViewingPermission);
            
            // ユーザー切り替えドロップダウンも更新
            const userSwitcherSelect = document.getElementById('userSwitcherSelect');
            if (userSwitcherSelect) {
              userSwitcherSelect.value = firstClientId;
              console.log('[initialize] User switcher dropdown updated to:', firstClientId);
            }
          }
        }
      }
    } catch (e) {
      console.warn('[initialize] Failed to check partner role:', e);
    }
    
    // ユーザー設定を読み込み
    const userSettings = await loadUserSettings();
    console.log('initialize: userSettings =', userSettings);
    if (userSettings.columnVisibility) {
      columnVisibility = { ...columnVisibility, ...userSettings.columnVisibility };
      console.log('列表示設定を復元しました:', columnVisibility);
    }
    await loadMChart();
    console.log('mChartItems loaded:', mChartItems.length, mChartItems);
    
    // Check if mChart items are empty
    const emptyFtaWarning = document.getElementById('emptyFtaWarning');
    if (mChartItems.length === 0) {
      console.log('No FTA items found, showing warning');
      if (emptyFtaWarning) {
        emptyFtaWarning.innerHTML = `
          <div class="warning-box" style="background-color: #fff3cd; border: 1px solid #ffc107; border-radius: 8px; padding: 1rem; margin-bottom: 1rem;">
            <div style="color: #856404; font-weight: bold; margin-bottom: 0.5rem;">
              ⚠️ 自分FTAの項目がまだ登録されていません
            </div>
            <div style="color: #856404; margin-bottom: 1rem;">
              トラッキング機能を使用するために、まず自分FTAページで目標や習慣を追加してください。
            </div>
            <a href="../jibunfta/jibunfta.html" style="display: inline-block; background-color: #ffc107; color: #000; padding: 0.5rem 1rem; border-radius: 4px; text-decoration: none; font-weight: bold;">
              🎯 自分FTAページを開く
            </a>
          </div>
        `;
        emptyFtaWarning.style.display = 'block';
      }
      if (loadingMessage) loadingMessage.style.display = "none";
      if (trackerTableContainer) trackerTableContainer.style.display = "none";
      console.log('Empty FTA warning displayed');
      return;
    }
    
    if (emptyFtaWarning) {
      emptyFtaWarning.style.display = 'none';
    }
    
    // Load tracking data
    if (currentViewingUid && currentViewingUid !== uid) {
      console.log('[initialize] Loading trackingData for currentViewingUid:', currentViewingUid);
      trackingData = await getTrackingResults(currentViewingUid, db);
    } else {
      console.log('[initialize] Loading trackingData for own uid:', uid);
      trackingData = await getTrackingResults();
    }
    console.log('trackingData loaded:', Object.keys(trackingData).length, trackingData);
    renderTable();
    console.log('Table rendered');
    
    // Set up real-time listener for mChart changes (habit deletion detection)
    const targetUid = currentViewingUid && currentViewingUid !== uid ? currentViewingUid : uid;
    console.log('[initialize] Setting up mChart real-time listener for uid:', targetUid);
    dataSubscribeMChartChanges(targetUid, db, async (updatedItems) => {
      console.log('[mChart listener] Changes detected, updating mChartItems:', updatedItems.length);
      mChartItems = updatedItems;
      
      // Re-render the table (habit items deleted/added)
      renderTable();
      // ヒートマップはテーブル再レンダリング後に自動的に更新される
      // renderHeatmap() は renderTable() 内で次のinitialize呼び出しで処理される
      console.log('[mChart listener] Table updated');
    });
    
    // Disable edit features if viewing shared data or no permission
    if (currentViewingUid && currentViewingUid !== uid) {
      // クライアントのデータを見ている場合
      if (clientViewingPermission.readOnly) {
        console.log('[initialize] Disabling editing features for read-only mode');
        disableEditingFeatures();
        showReadOnlyIndicator(clientViewingPermission.reason);
      } else if (!clientViewingPermission.canView) {
        // 権限がない場合は表示しない（既にアラートで通知）
        return;
      }
    }
    
    renderHeatmap();
    // スライダーのドラッグ機能を設定
    setupSliderDrag();
    // 列表示切り替え機能を初期化
    initColumnToggle();
    // ボタンの表示状態を復元
    restoreColumnToggleButtons();
    // 日付フィルター設定を復元
    restoreDateFilterSetting();
    // プライベートモード機能を初期化
    initPrivateMode();
    // Ensure modal HTML fragments are present before binding modal handlers
    await loadModalFragments();
    await loadEditModal();
    if (loadingMessage) loadingMessage.style.display = "none";
    if (trackerTableContainer) trackerTableContainer.style.display = "block";
    console.log('Display trackerTable');
  } catch (error) {
    console.error('初期化エラー:', error);
    const loadingMessage = document.getElementById("loadingMessage");
    if (loadingMessage) loadingMessage.textContent = "初期化中にエラーが発生しました";
  }
}

// Load modal HTML fragments from separate files and insert into placeholders
async function loadModalFragments() {
  try {
    const modalPlaceholder = document.getElementById('modal-placeholder');
    const thresholdPlaceholder = document.getElementById('thresholdModal-placeholder');
    const shareModalPlaceholder = document.getElementById('shareModal-placeholder');
    if (modalPlaceholder) {
      const r = await fetch('./includes/add-execution-modal.html');
      if (r.ok) modalPlaceholder.innerHTML = await r.text();
    }
    if (thresholdPlaceholder) {
      const r2 = await fetch('./includes/threshold-modal.html');
      if (r2.ok) thresholdPlaceholder.innerHTML = await r2.text();
    }
  } catch (e) {
    console.error('loadModalFragments error', e);
  }
}

// Callback for user switcher dropdown
window.onUserSwitched = async function(newViewingUid) {
  currentViewingUid = newViewingUid;
  currentViewingUserData = null; // リセット
  
  // クライアント閲覧権限をチェック
  if (newViewingUid && newViewingUid !== uid) {
    try {
      clientViewingPermission = await shareCheckClientViewingPermission(uid, newViewingUid, currentUserRole, db);
      console.log('[onUserSwitched] Permission check:', clientViewingPermission);
      
      // ビューイングユーザーの情報を取得
      // Firestore の security rules では他人の allowed_users/{id} に対する get が制限される場合があるため
      // collection を list して該当ドキュメントを探す（list は許可されている）。
      try {
        const allUsersSnap = await getDocs(collection(db, 'allowed_users'));
        const viewingUserDoc = allUsersSnap.docs.find(d => d.id === newViewingUid);
        if (viewingUserDoc) {
          currentViewingUserData = viewingUserDoc.data();
          console.log('[onUserSwitched] Viewing user data loaded:', currentViewingUserData?.displayName);
        }
      } catch (err) {
        console.warn('[onUserSwitched] Could not fetch viewing user info via list:', err);
      }
      
      if (!clientViewingPermission.canView) {
        alert(`このユーザーのデータを表示する権限がありません: ${clientViewingPermission.reason}`);
        // リセット
        currentViewingUid = null;
        currentViewingUserData = null;
        const userSwitcherSelect = document.getElementById('userSwitcherSelect');
        if (userSwitcherSelect) {
          userSwitcherSelect.value = uid;
        }
        updateUserRoleInfo();
        return;
      }
      
      // 他のユーザーのデータを見ている場合は、プライベートモードを強制的にOFFに設定
      console.log('[onUserSwitched] Setting privateMode to false (viewing other user data)');
      privateMode = false;
      updatePrivateModeButtonState();
      
      // ロール情報を表示
      updateUserRoleInfo();
    } catch (error) {
      console.error('[onUserSwitched] Permission check failed:', error);
      alert('権限チェック中にエラーが発生しました');
      currentViewingUid = null;
      currentViewingUserData = null;
      return;
    }
  } else {
    // 自分のデータを見ている場合
    clientViewingPermission = {
      canView: true,
      readOnly: false,
      reason: 'Own data'
    };
    updateUserRoleInfo();
  }
  
  const loadingMessage = document.getElementById("loadingMessage");
  if (loadingMessage) { loadingMessage.style.display = "block"; }
  mChartItems = [];
  trackingData = {};
  await initialize();
};

/**
 * ユーザーロール情報を表示
 */
function updateUserRoleInfo() {
  const userRoleInfo = document.getElementById('userRoleInfo');
  if (!userRoleInfo) return;
  
  if (!currentViewingUid || currentViewingUid === uid) {
    // 自分のデータを見ている場合
    userRoleInfo.innerHTML = '<em>✓ 自分のトラッカーを表示中</em>';
  } else {
    // 他のユーザーのデータを見ている場合
    let roleText = currentViewingUserData?.displayName || '不明なユーザー';
    
    if (clientViewingPermission.readOnly) {
      userRoleInfo.innerHTML = `<em>🔒 ${roleText} (読み取り専用)</em>`;
      userRoleInfo.style.color = '#e74c3c';
    } else if (clientViewingPermission.canView) {
      userRoleInfo.innerHTML = `<em>✓ ${roleText} (編集可能)</em>`;
      userRoleInfo.style.color = '#27ae60';
    } else {
      userRoleInfo.innerHTML = '<em>権限がありません</em>';
      userRoleInfo.style.color = '#e74c3c';
    }
  }
}

// Global function assignments for HTML onclick handlers
window.addExecutionItem = addExecutionItem;
window.openModal = openModal;
window.closeModal = closeModal;
window.toggleExecutionItems = toggleExecutionItems;


// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  // ヘッダーを読み込む
  loadHeader();
  
  // tracker.htmlページでのみ初期化を実行
    if (document.getElementById("trackerTableContainer") || 
      document.location.pathname.includes('tracker.html')) {
    initializeTrackerWrapper();
  }
});

// ページを離れる際にリスナーをクリーンアップ
window.addEventListener('beforeunload', () => {
  console.log('[beforeunload] Cleaning up mChart listener');
  dataUnsubscribeMChartChanges();
});

async function saveThresholds() {
  if (!uid) return alert("ログインしてください");
  const itemId = document.getElementById("thresholdItemId").value;
  const unit = document.getElementById("itemUnit").value;
  // スライダーから値を取得
  const greenThreshold = currentGreenThreshold;
  const yellowThreshold = currentYellowThreshold;
  const thresholdDirection = currentDirection;
  // しきい値の妥当性チェック
  if (thresholdDirection === "above" && greenThreshold <= yellowThreshold) {
    alert("「数値が大きいほど良い」の場合、緑のしきい値は黄色のしきい値より大きい値を設定してください");
    return;
  } else if (thresholdDirection === "below" && greenThreshold >= yellowThreshold) {
    alert("「数値が小さいほど良い」の場合、緑のしきい値は黄色のしきい値より小さい値を設定してください");
    return;
  }
  const docRef = doc(db, "allowed_users", uid, "mChart", itemId);
  const currentDoc = await getDoc(docRef);
  if (currentDoc.exists()) {
    const currentData = currentDoc.data();
    currentData.greenThreshold = greenThreshold;
    currentData.yellowThreshold = yellowThreshold;
    currentData.thresholdDirection = thresholdDirection;
    currentData.unit = unit;
    await setDoc(docRef, currentData);
    // mChartItemsも更新
    const itemIndex = mChartItems.findIndex(item => item.id === itemId);
    if (itemIndex !== -1) {
      mChartItems[itemIndex].greenThreshold = greenThreshold;
      mChartItems[itemIndex].yellowThreshold = yellowThreshold;
      mChartItems[itemIndex].thresholdDirection = thresholdDirection;
      mChartItems[itemIndex].unit = unit;
    }
    closeThresholdModal();
    renderTable();
    renderHeatmap();
    alert("設定を保存しました");
  } else {
    console.error("ドキュメントが見つかりません:", itemId);
  }
}

// Setup drag behavior for the threshold slider (pointer events)
function setupSliderDrag() {
  const slider = document.getElementById('thresholdSlider');
  const greenHandle = document.getElementById('greenHandle');
  const yellowHandle = document.getElementById('yellowHandle');
  const greenValue = document.getElementById('greenValue');
  const yellowValue = document.getElementById('yellowValue');
  const dirAbove = document.getElementById('dirAbove');
  const dirBelow = document.getElementById('dirBelow');
  const min = sliderMin; const max = sliderMax;
  if (!slider || !greenHandle || !yellowHandle || !greenValue || !yellowValue) return;

  function posToValue(clientX) {
    const rect = slider.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const pct = x / rect.width;
    return Math.round(min + pct * (max - min));
  }

  function updateDisplay() {
    const gEl = document.getElementById('greenValue');
    const yEl = document.getElementById('yellowValue');
    if (gEl) gEl.textContent = String(currentGreenThreshold);
    if (yEl) yEl.textContent = String(currentYellowThreshold);
    updateSliderHandles();
  }

  // pointer drag handlers
  const makePointerHandlers = (handle, isGreen) => {
    let dragging = false;
    const onPointerMove = (ev) => {
      if (!dragging) return;
      const v = posToValue(ev.clientX);
      if (isGreen) currentGreenThreshold = v;
      else currentYellowThreshold = v;
      updateDisplay();
    };
    const onPointerUp = () => {
      dragging = false;
      document.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerup', onPointerUp);
    };
    handle.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      dragging = true;
      ev.target.setPointerCapture(ev.pointerId);
      document.addEventListener('pointermove', onPointerMove);
      document.addEventListener('pointerup', onPointerUp);
    });
    // also allow clicking on slider to move closest handle
    slider.addEventListener('click', (ev) => {
      const v = posToValue(ev.clientX);
      // decide which handle is closer
      const gDiff = Math.abs(currentGreenThreshold - v);
      const yDiff = Math.abs(currentYellowThreshold - v);
      if (gDiff <= yDiff) currentGreenThreshold = v; else currentYellowThreshold = v;
      updateDisplay();
    });
  };

  makePointerHandlers(greenHandle, true);
  makePointerHandlers(yellowHandle, false);

  // wire direction radios
  if (dirAbove) dirAbove.addEventListener('change', () => { if (dirAbove.checked) currentDirection = 'above'; });
  if (dirBelow) dirBelow.addEventListener('change', () => { if (dirBelow.checked) currentDirection = 'below'; });

  // initial layout
  updateSliderHandles();
}

// Ensure modal buttons and bindings exist
async function loadEditModal() {
  try {
    // modal add execution
    const modalSave = document.getElementById('modalSaveBtn');
    const modalCancel = document.getElementById('modalCancelBtn');
    if (modalSave) modalSave.onclick = addExecutionItem;
    if (modalCancel) modalCancel.onclick = closeModal;

    // threshold modal
    const tSave = document.getElementById('thresholdSaveBtn');
    const tCancel = document.getElementById('thresholdCancelBtn');
    if (tSave) tSave.addEventListener('click', saveThresholds);
    if (tCancel) tCancel.addEventListener('click', closeThresholdModal);

    // share modal handlers
    const shareButton = document.getElementById('shareButton');
    if (shareButton) {
      shareButton.addEventListener('click', () => shareOpenShareModal(uid, db));
    }

    const shareConfirmBtn = document.getElementById('shareConfirmBtn');
    if (shareConfirmBtn) {
      shareConfirmBtn.addEventListener('click', () => {
        shareExecuteShare(uid, db, auth, getTrackerDataCallback);
      });
    }

    // expose functions globally used by markup
    window.openThresholdModal = openThresholdModal;
    window.saveThresholds = saveThresholds;
    window.closeShareModal = shareCloseShareModal;

    // initialize slider bindings (if modal exists)
    setupSliderDrag();
  } catch (e) {
    console.error('loadEditModal error', e);
  }
}

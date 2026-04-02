import HeaderLoader from '../common/header-loader.js';
import authManager, { initializeAuth, signInWithGoogle, signOut, onAuthStateChange } from '../common/auth-manager.js';
export { authManager, signInWithGoogle, signOut, onAuthStateChange };
import { showEditModal } from './ui/edit-modal.js';
import {
  collection,
  getDocs,
  setDoc,
  doc,
  getDoc,
  serverTimestamp,
  query,
  orderBy,
  deleteDoc
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
export { collection, getDocs, setDoc, doc, getDoc, serverTimestamp, query, orderBy };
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
  getSharedData as shareGetSharedData
} from '../common/share-utils.js';

// Import modularized functions
import { idPattern, createJibunftaIdMap, idMap } from './core/jibunfta-constants.js';
import { 
  logToScreen, 
  formatCellText, 
  adjustFontSizeForCell,
  parseCSVLine,
  showImportLoadingOverlay,
  hideImportLoadingOverlay,
  updateImportProgress
} from './core/jibunfta-utils.js';
import { 
  getMandalaData, 
  saveMandalaCell, 
  deleteMandalaCell, 
  getMandalaCell 
} from './data/jibunfta-mandala.js';
import { 
  createBaseline, 
  getBaseline, 
  getBaselineList, 
  revertToBaselineById, 
  revertToBaseline, 
  deleteBaseline 
} from './data/jibunfta-baseline.js';
import { 
  updateOverviewGrid, 
  updateDetailGrid, 
  renderChart, 
  exportMandalaToExcel, 
  importMandalaFromCSV 
} from './ui/jibunfta-grid.js';

// Re-export all functions and constants
export { idPattern, createJibunftaIdMap, idMap };
export { logToScreen, formatCellText, adjustFontSizeForCell, parseCSVLine };
export { getMandalaData, saveMandalaCell, deleteMandalaCell, getMandalaCell };
export { createBaseline, getBaseline, getBaselineList, revertToBaselineById, revertToBaseline, deleteBaseline };
export { updateOverviewGrid, updateDetailGrid, renderChart, exportMandalaToExcel, importMandalaFromCSV };

// グローバル変数
let _db;
let _currentViewMode = 'full';
let _jibunftaDataCache = {};
let _selectedMajorId = null;
let _privateMode = true;
let _uid = null;
let _auth = null;
let _currentViewingUid = null;
let _sharedWithUsers = [];
let _isMobile = window.innerWidth <= 768;
let _privateModeBeforeViewingOther = true; // Store private mode state before viewing other user

export { _db as db, _currentViewMode as currentViewMode, _jibunftaDataCache as jibunftaDataCache, _selectedMajorId as selectedMajorId, _privateMode as privateMode };

// Callback function for share-utils executeShare
async function getFTADataCallback() {
  try {
    const userMChartSnapshot = await getDocs(collection(_db, 'allowed_users', _uid, 'mChart'));
    const mChartData = [];
    userMChartSnapshot.forEach(doc => {
      mChartData.push({
        id: doc.id,
        ...doc.data()
      });
    });
    
    return {
      mChart: mChartData,
      type: 'jibunfta_data'
    };
  } catch (e) {
    console.error('getFTADataCallback error', e);
    throw e;
  }
}

export async function main() {
  await HeaderLoader.loadHeader('#header-placeholder');
  await initializeAuth(authInitCallback);
  
  // Set up UI immediately after auth initialization
  setupAfterAuth();
}

function setupAfterAuth() {
  // After auth/DOM ready, set database and wire UI listeners
  _db = authManager.getDatabase();
  logToScreen('setupAfterAuth開始');
  
  // Debug: confirm idMap shape
  try {
    logToScreen(`idMap rows: ${Array.isArray(idMap) ? idMap.length : 'no idMap'}`);
  } catch (e) {
    console.error('Failed to inspect idMap', e);
  }
  
  // スマホ表示時はデフォルトでデュアル表示モードに切り替え
  if (_isMobile) {
    _currentViewMode = 'dual';
  }
  
  // Hook login/logout buttons
  const loginBtn = document.getElementById('login-btn');
  const logoutBtn = document.getElementById('logout-btn');
  const userStatus = document.getElementById('user-status');
  if (loginBtn) loginBtn.onclick = () => signInWithGoogle();
  if (logoutBtn) {
    logoutBtn.onclick = async () => {
      try {
        await signOut();
        window.location.href = '../auth/auth.html';
      } catch (err) {
        console.error('ログアウトエラー:', err);
        alert('ログアウト中にエラーが発生しました');
      }
    };
  }

  // View mode toggle
  const viewModeToggle = document.getElementById('viewModeToggle');
  if (viewModeToggle) {
    if (_isMobile) {
      viewModeToggle.textContent = '📋 全体表示へ';
      viewModeToggle.classList.add('active');
    }
    
    viewModeToggle.addEventListener('click', async () => {
      const toggleBtn = viewModeToggle;
      const chartSection = document.getElementById('chartSection');
      const dualViewMode = document.getElementById('dualViewMode');
      const uid = _currentViewingUid || _uid;

      if (_currentViewMode === 'full') {
        _currentViewMode = 'dual';
        toggleBtn.textContent = '📋 全体表示へ';
        toggleBtn.classList.add('active');
        if (chartSection) chartSection.style.display = 'none';
        if (dualViewMode) dualViewMode.style.display = 'flex';
        
        if (uid) { 
          // データを取得してキャッシュを更新 (グリッド表示はキャッシュのみを使用するため)
          const dataArr = await getMandalaData(uid, _db, _currentViewingUid);
          Object.keys(_jibunftaDataCache).forEach(key => delete _jibunftaDataCache[key]);
          dataArr.forEach(cell => {
            _jibunftaDataCache[cell.id] = cell;
          });
          updateOverviewGrid(uid, _db, _jibunftaDataCache, _selectedMajorId, _privateMode, _currentViewingUid); 
          updateDetailGrid(uid, _selectedMajorId, _db, _jibunftaDataCache, _privateMode, _currentViewingUid); 
        }
      } else {
        _currentViewMode = 'full';
        toggleBtn.textContent = '📱 スマホ表示へ';
        toggleBtn.classList.remove('active');
        if (chartSection) chartSection.style.display = 'block';
        if (dualViewMode) dualViewMode.style.display = 'none';
        
        if (uid) {
          // renderChart内でデータの取得とキャッシュ更新が行われるため、直接呼び出す
          renderChart(uid, _db, _jibunftaDataCache, _privateMode, _currentViewingUid, true);
        }
      }
    });
  }

    // Private mode toggle
  const privateModeToggle = document.getElementById('privateModeToggle');
  if (privateModeToggle) {
    // Initialize state
    privateModeToggle.classList.add('active');
    privateModeToggle.style.opacity = '0.7';
    // Ensure button is clickable on mobile
    privateModeToggle.style.pointerEvents = 'auto';
    privateModeToggle.style.cursor = 'pointer';
    privateModeToggle.style.touchAction = 'manipulation';
    
    // Add visual feedback of state
    const updatePrivateModeDisplay = () => {
      if (_privateMode) {
        privateModeToggle.textContent = '🔒 プライベート';
        privateModeToggle.classList.add('active');
        privateModeToggle.style.opacity = '0.7';
      } else {
        privateModeToggle.textContent = '🔓 プライベート';
        privateModeToggle.classList.remove('active');
        privateModeToggle.style.opacity = '1';
      }
    };
    
    privateModeToggle.addEventListener('click', (e) => {
      console.log('[privateModeToggle click] Before:', {_privateMode, e: e.type});
      e.preventDefault();
      e.stopPropagation();
      _privateMode = !_privateMode;
      console.log('[privateModeToggle click] After:', {_privateMode});
      
      updatePrivateModeDisplay();
      
      // Clear detail grid when toggling private mode
      const detailGrid = document.getElementById('detailGrid');
      if (detailGrid) {
        detailGrid.innerHTML = '<div style="grid-column: 1/-1; text-align: center; color: #7f8c8d;">左側の項目を選択してください</div>';
      }
      const detailTitle = document.getElementById('detailTitle');
      if (detailTitle) {
        detailTitle.textContent = '📝 詳細表示';
      }
      
      if (authManager.isAuthenticated()) {
        const currentUid = authManager.getCurrentUser().uid;
        const uid = _currentViewingUid || currentUid;
        if (_currentViewMode === 'full') {
          renderChart(uid, _db, _jibunftaDataCache, _privateMode, _currentViewingUid, true);
        } else {
          // スマートフォン表示：概要と詳細を両方更新
          updateOverviewGrid(uid, _db, _jibunftaDataCache, _selectedMajorId, _privateMode, _currentViewingUid);
          // Reset selected major ID to force user to select again
          _selectedMajorId = null;
        }
      }
    });
    
    // Initialize display
    updatePrivateModeDisplay();
  }

  // Export to Excel button
  const exportMandalaBtn = document.getElementById('exportMandalaBtn');
  if (exportMandalaBtn) {
    exportMandalaBtn.addEventListener('click', () => {
      if (!authManager.isAuthenticated()) {
        alert('エクスポートにはログインが必要です');
        return;
      }
      const uid = authManager.getCurrentUser().uid;
      exportMandalaToExcel(uid, _db, _jibunftaDataCache);
    });
  }

  // Import CSV button
  const importMandalaBtn = document.getElementById('importMandalaBtn');
  const csvFileInput = document.getElementById('csvFileInput');
  if (importMandalaBtn && csvFileInput) {
    importMandalaBtn.addEventListener('click', () => {
      console.log('[importBtn click] _currentViewingUid:', _currentViewingUid);
      if (!authManager.isAuthenticated()) {
        alert('インポートにはログインが必要です');
        return;
      }
      
      if (_currentViewingUid) {
        const currentUserRole = authManager.getRole();
        console.log('[importBtn click] viewing other user - currentUserRole:', currentUserRole, 'isAdmin:', currentUserRole.admin);
        if (!currentUserRole.admin) {
          alert('他のユーザーのデータではインポートできません');
          return;
        }
      }
      
      const importWarning = `⚠️ インポート時の注意\n\n` +
        `• CSVファイルはこのアプリでエクスポートしたファイルを使用してください\n` +
        `• B11:J19 の範囲のデータがインポートされます\n` +
        `• 既存のデータは上書きされます\n` +
        `• インポート後は画面が自動更新されます\n\n` +
        `このファイルをインポートしますか？`;
      
      if (!confirm(importWarning)) {
        return;
      }
      
      csvFileInput.click();
    });

    csvFileInput.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      
      const uid = _currentViewingUid || authManager.getCurrentUser().uid;
      console.log('[csvFileInput change] Importing to uid:', uid, '_currentViewingUid:', _currentViewingUid);
      await importMandalaFromCSV(uid, file, _db, _jibunftaDataCache, authManager);
      
      // インポート完了後にチャートを再描画
      logToScreen('インポート完了、チャートを再描画します');
      if (_currentViewMode === 'full') {
        renderChart(uid, _db, _jibunftaDataCache, _privateMode, _currentViewingUid, true);
      } else {
        updateOverviewGrid(uid, _db, _jibunftaDataCache, _selectedMajorId, _privateMode, _currentViewingUid);
        if (_selectedMajorId) updateDetailGrid(uid, _selectedMajorId, _db, _jibunftaDataCache, _privateMode, _currentViewingUid);
      }
      
      csvFileInput.value = '';
    });
  }

  // 保存版: 作成ボタン
  const createBaselineBtn = document.getElementById('createBaselineBtn');
  if (createBaselineBtn) {
    createBaselineBtn.addEventListener('click', async () => {
      if (!authManager.isAuthenticated()) {
        alert('保存版を作成にはログインが必要です');
        return;
      }
      
      const uid = _currentViewingUid || authManager.getCurrentUser().uid;
      console.log('[createBaselineBtn click] uid:', uid, '_currentViewingUid:', _currentViewingUid);
      
      const baselineName = prompt('保存版の名前を入力してください:\n\n(例: Q1の目標, 2025年1月版など)');
      if (baselineName === null) {
        return;
      }
      
      if (baselineName.trim() === '') {
        alert('名前を入力してください');
        return;
      }
      
      const success = await createBaseline(uid, baselineName, _db, authManager);
      if (success) {
        alert(`「${baselineName}」という保存版を作成しました！`);
      } else {
        alert('保存版の作成に失敗しました。');
      }
    });
  }

  // 保存版: 復元ボタン
  const revertToBaselineBtn = document.getElementById('revertToBaselineBtn');
  if (revertToBaselineBtn) {
    revertToBaselineBtn.addEventListener('click', async () => {
      logToScreen('保存版を復元ボタンがクリックされました');
      if (!authManager.isAuthenticated()) {
        alert('保存版を復元するにはログインが必要です');
        return;
      }
      
      const uid = _currentViewingUid || authManager.getCurrentUser().uid;
      console.log('[revertToBaselineBtn click] uid:', uid, '_currentViewingUid:', _currentViewingUid);
      logToScreen(`uid取得: ${uid}`);
      
      const baselineList = await getBaselineList(uid, _db, authManager);
      
      if (baselineList.length === 0) {
        alert('保存済みの保存版がありません。\n\n先に「保存版を保存」ボタンで保存版を保存してください。');
        return;
      }
      
      const baselineNames = baselineList.map((b, idx) => `${idx + 1}. ${b.name || `保存版 ${idx + 1}`}`).join('\n');
      const selectedIndex = prompt(`復元する保存版を選択してください (1-${baselineList.length}):\n\n${baselineNames}\n\n(番号を入力)`, '1');
      
      if (!selectedIndex) {
        logToScreen('ユーザーが選択をキャンセルしました');
        return;
      }
      
      const index = parseInt(selectedIndex) - 1;
      if (index < 0 || index >= baselineList.length) {
        alert('無効な番号です');
        return;
      }
      
      const selectedBaseline = baselineList[index];
      const confirmed = confirm(`「${selectedBaseline.name || `保存版 ${index + 1}`}」に復元しますか？\n\n現在のチャート内容は失われます。`);
      if (!confirmed) {
        logToScreen('ユーザーが復元をキャンセルしました');
        return;
      }
      
      logToScreen('復元処理を開始します...');
      showImportLoadingOverlay();
      const success = await revertToBaselineById(uid, selectedBaseline.id, _db, authManager);
      if (success) {
        logToScreen('復元成功、チャートを再描画します');
        if (_currentViewMode === 'full') {
          logToScreen('フル表示モードで再描画');
          renderChart(uid, _db, _jibunftaDataCache, _privateMode, _currentViewingUid, true);
        } else {
          logToScreen('デュアル表示モードで再描画');
          updateOverviewGrid(uid, _db, _jibunftaDataCache, _selectedMajorId, _privateMode, _currentViewingUid);
          if (_selectedMajorId) updateDetailGrid(uid, _selectedMajorId, _db, _jibunftaDataCache, _privateMode, _currentViewingUid);
        }
        alert('保存版に復元しました！');
        hideImportLoadingOverlay();
      } else {
        alert('保存版への復元に失敗しました。');
        hideImportLoadingOverlay();
      }
    });
  }

  // 保存版: 削除ボタン
  const deleteBaselineBtn = document.getElementById('deleteBaselineBtn');
  if (deleteBaselineBtn) {
    deleteBaselineBtn.addEventListener('click', async () => {
      logToScreen('保存版を削除ボタンがクリックされました');
      if (!authManager.isAuthenticated()) {
        alert('保存版を削除するにはログインが必要です');
        return;
      }
      
      const uid = _currentViewingUid || authManager.getCurrentUser().uid;
      console.log('[deleteBaselineBtn click] uid:', uid, '_currentViewingUid:', _currentViewingUid);
      logToScreen(`uid取得: ${uid}`);
      
      const baselineList = await getBaselineList(uid, _db, authManager);
      
      if (baselineList.length === 0) {
        alert('削除する保存版がありません。');
        return;
      }
      
      const baselineNames = baselineList.map((b, idx) => `${idx + 1}. ${b.name || `保存版 ${idx + 1}`}`).join('\n');
      const selectedIndex = prompt(`削除する保存版を選択してください (1-${baselineList.length}):\n\n${baselineNames}\n\n(番号を入力)`, '1');
      
      if (!selectedIndex) {
        logToScreen('ユーザーが選択をキャンセルしました');
        return;
      }
      
      const index = parseInt(selectedIndex) - 1;
      if (index < 0 || index >= baselineList.length) {
        alert('無効な番号です');
        return;
      }
      
      const selectedBaseline = baselineList[index];
      const confirmed = confirm(`「${selectedBaseline.name || `保存版 ${index + 1}`}」を削除しますか？\n\nこの操作は取り消せません。`);
      if (!confirmed) {
        logToScreen('ユーザーが削除をキャンセルしました');
        return;
      }
      
      logToScreen('削除処理を開始します...');
      const success = await deleteBaseline(uid, selectedBaseline.id, _db, authManager);
      if (success) {
        logToScreen('削除成功');
        alert('保存版を削除しました！');
      } else {
        alert('保存版の削除に失敗しました。');
      }
    });
  }

  // Auth state change
  onAuthStateChange(async (authInfo) => {
    logToScreen('Auth state changed: ' + authInfo.type);
    
    if (authInfo.type === 'signed_out' || authInfo.type === 'unauthorized' || authInfo.type === 'error') {
      logToScreen("未ログイン。auth画面へリダイレクト");
      sessionStorage.setItem('auth_return_url', window.location.href);
      setTimeout(() => {
        window.location.href = '../auth/auth.html';
      }, 300);
      return;
    }
    
    if (authInfo.type === 'authorized') {
      _uid = authInfo.uid;
      if (userStatus) userStatus.textContent = authInfo.displayName + (authInfo.rolesDisplayStr ? ` (${authInfo.rolesDisplayStr})` : (authInfo.rolesStr ? ` (${authInfo.rolesStr})` : ''));
      if (loginBtn) loginBtn.style.display = 'none';
      if (logoutBtn) logoutBtn.style.display = '';
      logToScreen('自分FTA描画開始');
      
      await shareInitUserSwitcher(_uid, _db, 'userSwitcherSelect');
      await shareRegisterGlobalFunctions(_uid, _db, authManager.getAuth(), getFTADataCallback);
      
      const shareButton = document.getElementById('shareButton');
      if (shareButton) {
        shareButton.addEventListener('click', () => {
          console.log('[shareButton click] Triggered, calling shareOpenShareModal');
          shareOpenShareModal(_uid, _db);
        });
        console.log('[setup] Share button event listener registered');
      }
      
      const shareConfirmBtn = document.getElementById('shareConfirmBtn');
      if (shareConfirmBtn) {
        shareConfirmBtn.addEventListener('click', () => {
          console.log('[shareConfirmBtn click] Triggered');
          const auth = authManager.getAuth();
          shareExecuteShare(_uid, _db, auth, getFTADataCallback);
        });
        console.log('[setup] Share confirm button event listener registered');
      }
      
      // Load share-modal CSS
      if (!document.querySelector('link[href="/common/share-modal.css"]')) {
        const cssLink = document.createElement('link');
        cssLink.rel = 'stylesheet';
        cssLink.href = '/common/share-modal.css';
        document.head.appendChild(cssLink);
      }
      
      try {
        const shareModalPlaceholder = document.getElementById('shareModal-placeholder');
        if (shareModalPlaceholder) {
          const r = await fetch('/common/share-modal.html');
          if (r.ok) {
            let html = await r.text();
            console.log('[jibunfta.js] Loaded share-modal.html, length:', html.length);
            console.log('[jibunfta.js] HTML contains receivedShareSection:', html.includes('id="receivedShareSection"'));
            const receivedMatch = html.match(/id="receivedShareSection"[^>]*style="([^"]*)"/);
            if (receivedMatch) {
              console.log('[jibunfta.js] receivedShareSection inline style:', receivedMatch[1]);
            }
            // Remove the link tag from the fetched HTML since we load CSS separately
            html = html.replace(/<link[^>]*share-modal\.css[^>]*>/i, '');
            shareModalPlaceholder.innerHTML = html;
          }
        }
      } catch (e) {
        console.error('Failed to load share modal', e);
      }
      
      if (_isMobile && _currentViewMode === 'dual') {
        const chartContainer = document.getElementById('chartSection');
        const dualViewMode = document.getElementById('dualViewMode');
        if (chartContainer) chartContainer.style.display = 'none';
        if (dualViewMode) dualViewMode.style.display = 'flex';
        renderChart(authInfo.uid, _db, _jibunftaDataCache, _privateMode, _currentViewingUid, true);
        updateOverviewGrid(authInfo.uid, _db, _jibunftaDataCache, _selectedMajorId, _privateMode, _currentViewingUid);
        updateDetailGrid(authInfo.uid, _selectedMajorId, _db, _jibunftaDataCache, _privateMode, _currentViewingUid);
      } else {
        renderChart(authInfo.uid, _db, _jibunftaDataCache, _privateMode, _currentViewingUid, true);
      }
    }
  });
  
  logToScreen('setupAfterAuth完了');
}

function authInitCallback(message, data) {
  logToScreen(message, data);
  _auth = authManager.getAuth();
  window.closeShareModal = shareCloseShareModal;
}

window.onUserSwitched = async function(newViewingUid) {
  console.log('[onUserSwitched] newViewingUid:', newViewingUid);
  _currentViewingUid = newViewingUid;
  console.log('[onUserSwitched] _currentViewingUid set to:', _currentViewingUid);
  
  const importBtn = document.getElementById('importMandalaBtn');
  const createBaselineBtn = document.getElementById('createBaselineBtn');
  const revertBaselineBtn = document.getElementById('revertToBaselineBtn');
  const deleteBaselineBtn = document.getElementById('deleteBaselineBtn');
  const shareBtn = document.getElementById('shareButton');
  const exportBtn = document.getElementById('exportMandalaBtn');
  const privateModeToggle = document.getElementById('privateModeToggle');
  
  if (newViewingUid) {
    const currentUserRole = authManager.getRole();
    const isAdmin = currentUserRole.admin === true;
    console.log('[onUserSwitched] Viewing other user - currentUserRole:', currentUserRole, 'isAdmin:', isAdmin);
    
    // Store current private mode state before viewing other user
    _privateModeBeforeViewingOther = _privateMode;
    // When viewing other user's data, always hide private items (as if privateMode is true)
    _privateMode = true;
    
    // プライベートボタンを無効化
    if (privateModeToggle) {
      privateModeToggle.disabled = true;
      privateModeToggle.style.opacity = '0.5';
      privateModeToggle.style.cursor = 'not-allowed';
      privateModeToggle.title = '他のユーザーのデータではプライベート切り替えはできません';
    }
    
    if (importBtn) {
      importBtn.disabled = true;
      importBtn.style.opacity = '0.5';
      importBtn.style.cursor = 'not-allowed';
      importBtn.title = '他のユーザーのデータではインポートできません';
      console.log('[onUserSwitched] importBtn disabled');
    }
    if (shareBtn) {
      shareBtn.disabled = true;
      shareBtn.style.opacity = '0.5';
      shareBtn.style.cursor = 'not-allowed';
      shareBtn.title = '他のユーザーのデータは共有できません';
    }
    if (exportBtn) {
      exportBtn.disabled = true;
      exportBtn.style.opacity = '0.5';
      exportBtn.style.cursor = 'not-allowed';
      exportBtn.title = '他のユーザーのデータはエクスポートできません';
    }
    if (createBaselineBtn) {
      createBaselineBtn.disabled = true;
      createBaselineBtn.style.opacity = '0.5';
      createBaselineBtn.style.cursor = 'not-allowed';
      createBaselineBtn.title = '他のユーザーのデータでは保存できません';
    }
    if (revertBaselineBtn) {
      revertBaselineBtn.disabled = true;
      revertBaselineBtn.style.opacity = '0.5';
      revertBaselineBtn.style.cursor = 'not-allowed';
      revertBaselineBtn.title = '他のユーザーのデータでは復元できません';
    }
    if (deleteBaselineBtn) {
      deleteBaselineBtn.disabled = true;
      deleteBaselineBtn.style.opacity = '0.5';
      deleteBaselineBtn.style.cursor = 'not-allowed';
      deleteBaselineBtn.title = '他のユーザーのデータでは削除できません';
    }
  } else {
    // Restore private mode state when back to viewing own data
    _privateMode = _privateModeBeforeViewingOther;
    
    // プライベートボタンを有効化
    if (privateModeToggle) {
      privateModeToggle.disabled = false;
      privateModeToggle.style.opacity = _privateMode ? '0.7' : '1';
      privateModeToggle.style.cursor = 'pointer';
      privateModeToggle.title = 'プライベート項目の表示/非表示を切り替え';
    }
    
    if (importBtn) {
      importBtn.disabled = false;
      importBtn.style.opacity = '1';
      importBtn.style.cursor = 'pointer';
      importBtn.title = 'CSVファイルからチャートをインポート';
    }
    if (shareBtn) {
      shareBtn.disabled = false;
      shareBtn.style.opacity = '1';
      shareBtn.style.cursor = 'pointer';
      shareBtn.title = 'トラッカーデータを他のユーザーと共有';
    }
    if (exportBtn) {
      exportBtn.disabled = false;
      exportBtn.style.opacity = '1';
      exportBtn.style.cursor = 'pointer';
      exportBtn.title = 'チャートをCSVファイルにエクスポート';
    }
    if (createBaselineBtn) {
      createBaselineBtn.disabled = false;
      createBaselineBtn.style.opacity = '1';
      createBaselineBtn.style.cursor = 'pointer';
      createBaselineBtn.title = '現在のチャートを保存版として保存';
    }
    if (revertBaselineBtn) {
      revertBaselineBtn.disabled = false;
      revertBaselineBtn.style.opacity = '1';
      revertBaselineBtn.style.cursor = 'pointer';
      revertBaselineBtn.title = '保存済みの保存版から復元';
    }
    if (deleteBaselineBtn) {
      deleteBaselineBtn.disabled = false;
      deleteBaselineBtn.style.opacity = '1';
      deleteBaselineBtn.style.cursor = 'pointer';
      deleteBaselineBtn.title = '保存済みの保存版を削除';
    }
  }
  
  if (_uid) {
    const targetUid = newViewingUid || _uid;
    if (_currentViewMode === 'full') {
      renderChart(targetUid, _db, _jibunftaDataCache, _privateMode, _currentViewingUid, true);
    } else {
      // スマホ表示モード（デュアルモード）では、まずデータを取得してからグリッドを再描画
      const dataArr = await getMandalaData(targetUid, _db, _currentViewingUid);
      // キャッシュをクリアして新しいデータで更新
      Object.keys(_jibunftaDataCache).forEach(key => delete _jibunftaDataCache[key]);
      dataArr.forEach(cell => {
        _jibunftaDataCache[cell.id] = cell;
      });
      // グリッドを再描画
      updateOverviewGrid(targetUid, _db, _jibunftaDataCache, _selectedMajorId, _privateMode, _currentViewingUid);
      // 選択されたメジャーIDがある場合のみ詳細グリッドを再描画
      if (_selectedMajorId) {
        updateDetailGrid(targetUid, _selectedMajorId, _db, _jibunftaDataCache, _privateMode, _currentViewingUid);
      }
    }
  }
};

// YearlyGoalsManager - メインマネージャークラス
// 各サブマネージャーを統合し、全体的なロジックを調整

import { YearlyGoalsUIManager } from './yearly-goals-ui.js';
import { YearlyGoalsCoreManager } from './yearly-goals-core.js';
import { YearlyGoalsMandalaManager } from './yearly-goals-mandala.js';
import { YearlyGoalsQuartersManager } from './yearly-goals-quarters.js';
import { showEditModal, setModalFieldVisibility, showHabitCreateModal } from '../common/modal-manager.js';

export class YearlyGoalsManager {
  constructor() {
    this.yearlyGoalsData = {
      yearlyGoals: []
    };
    this.mandalaData = {};
    this.mChartItems = [];
    this.authListenerSetup = false;
    this.mode = 'guide';
    this.displaySettings = {};
    
    // サブマネージャーを初期化
    this.uiManager = new YearlyGoalsUIManager(this);
    this.coreManager = new YearlyGoalsCoreManager(this);
    this.mandalaManager = new YearlyGoalsMandalaManager(this);
    this.quartersManager = new YearlyGoalsQuartersManager(this);
    
    this.init();
  }

  async init() {
    console.log('YearlyGoalsManager initialized');
    await this.loadUserSettings();
    this.uiManager.setupModeSelector();
    this.uiManager.setupWorkflowSelector();
    this.uiManager.setupEventListeners();
    this.setupAuthListener();
  }

  // ユーザー設定を読み込み
  async loadUserSettings() {
    if (!window.firebaseUtils || !window.firebaseAuth?.currentUser) return;
    try {
      const settings = await window.firebaseUtils.getUserDocument('userSettings', 'goals');
      if (settings && settings.mode) {
        this.mode = settings.mode;
      }
    } catch (e) {
      console.warn('ユーザー設定の取得に失敗', e);
    }
  }

  // ユーザー設定を保存
  async saveUserSettings() {
    if (!window.firebaseUtils) {
      console.warn('window.firebaseUtilsが利用できません');
      return;
    }
    if (!window.firebaseAuth?.currentUser) {
      console.warn('ユーザーがログインしていません');
      return;
    }
    try {
      if (!window.firebaseUtils.initialized) {
        console.log('firebaseUtilsの初期化を待機中...');
        if (typeof window.firebaseUtils.initialize === 'function') {
          await window.firebaseUtils.initialize();
        }
      }
      await window.firebaseUtils.saveUserDocument('userSettings', 'goals', {
        mode: this.mode,
        displaySettings: this.displaySettings
      });
      console.log('ユーザー設定を保存しました');
    } catch (e) {
      console.warn('ユーザー設定の保存に失敗', e);
    }
  }

  // Firebase関数の参照を取得
  getFirebaseRefs() {
    const refs = {
      collection: window.collection,
      doc: window.doc,
      getDocs: window.getDocs,
      getDoc: window.getDoc,
      setDoc: window.setDoc,
      updateDoc: window.updateDoc,
      deleteDoc: window.deleteDoc,
      addDoc: window.addDoc,
      serverTimestamp: window.serverTimestamp,
      query: window.query,
      where: window.where,
      orderBy: window.orderBy,
      limit: window.limit
    };

    const missingFunctions = [];
    Object.keys(refs).forEach(key => {
      if (!refs[key] || typeof refs[key] !== 'function') {
        missingFunctions.push(key);
      }
    });

    if (missingFunctions.length > 0) {
      console.warn('一部のFirebase関数が利用できません:', missingFunctions);
      
      if (window.firebaseUtils) {
        missingFunctions.forEach(funcName => {
          if (window.firebaseUtils[funcName]) {
            refs[funcName] = window.firebaseUtils[funcName];
            console.log(`${funcName}をfirebaseUtilsから取得しました`);
          }
        });
      }
    }

    return refs;
  }

  // 重複実行防止フラグ
  static isLoading = false;

  // 年間目標を読み込み（委譲）
  async loadYearlyGoals() {
    await this.coreManager.loadYearlyGoals();
  }

  // 年間目標を追加
  addYearlyGoal() {
    const goalsList = document.getElementById('yearlyGoalsList');
    if (!goalsList) return;

    const goalContainer = document.createElement('div');
    goalContainer.className = 'yearly-goal-container';
    goalContainer.dataset.goalId = `yearly_goal_${Date.now()}`;
    
    goalContainer.innerHTML = `
      <div class="yearly-goal-item">
        <input type="text" class="goal-text" placeholder="年間目標を入力">
        <button class="save-goal-btn">💾 保存</button>
        <button class="delete-goal-btn">🗑️ 削除</button>
        <button class="add-mandala-link-btn">🔗 マンダラ項目を追加</button>
        <div class="mandala-links-container" data-goal-id="${goalContainer.dataset.goalId}">
          <p class="no-mandala-links">マンダラリンクなし</p>
        </div>
      </div>
      <div class="quarter-goals-list" data-goal-id="${goalContainer.dataset.goalId}">
        <p class="no-quarter-goals">クォーター目標を追加してください</p>
      </div>
      <button class="add-quarter-goal-btn">➕ クォーター目標を追加</button>
    `;

    goalsList.appendChild(goalContainer);
    this.coreManager.setupGoalEventListeners(goalContainer);

    const addQuarterBtn = goalContainer.querySelector('.add-quarter-goal-btn');
    addQuarterBtn.addEventListener('click', () => this.quartersManager.addQuarterGoal(goalContainer.dataset.goalId));

    // 画面最下部にスクロール
    setTimeout(() => {
      goalContainer.scrollIntoView({ behavior: 'smooth', block: 'end' });
      // フォーカスを入力フィールドに移動
      const goalInput = goalContainer.querySelector('.goal-text');
      if (goalInput) {
        goalInput.focus();
      }
    }, 100);
  }

  // 年間目標とクォーターを復元
  async restoreYearlyGoalWithQuarters(goalData) {
    console.log('[restoreYearlyGoalWithQuarters] START:', goalData.id);
    this.restoreYearlyGoal(goalData);
    console.log('[restoreYearlyGoalWithQuarters] Called restoreYearlyGoal');
    
    await this.loadQuarterGoalsForYearly(goalData.id);
    console.log('[restoreYearlyGoalWithQuarters] Called loadQuarterGoalsForYearly');
    
    this.ensureQuarterGuideExists(goalData.id);
    console.log('[restoreYearlyGoalWithQuarters] Called ensureQuarterGuideExists');
    
    // CRITICAL FIX: Wait for DOM to settle before updating guide
    // This ensures all quarter items and mandala links are in the DOM before counting
    // Using multiple requestAnimationFrame calls to ensure ALL pending browser operations complete
    await new Promise(resolve => {
      console.log('[restoreYearlyGoalWithQuarters] Waiting for DOM to settle before updateQuarterGuide...');
      
      // First RAF to end current frame
      requestAnimationFrame(() => {
        // Second RAF to ensure all pending RAFs are processed
        requestAnimationFrame(() => {
          // Additional timeout to ensure all DOM mutations are committed
          setTimeout(() => {
            console.log('[restoreYearlyGoalWithQuarters] DOM fully settled, now calling updateQuarterGuide');
            this.updateQuarterGuide(goalData.id);
            console.log('[restoreYearlyGoalWithQuarters] Called updateQuarterGuide - END');
            resolve();
          }, 50);
        });
      });
    });
  }

  // 年間目標を復元（新構造対応）
  async restoreYearlyGoal(goalData) {
    console.log('年間目標復元開始:', goalData);
    
    const goalsList = document.getElementById('yearlyGoalsList');
    if (!goalsList) {
      console.error('yearlyGoalsListエレメントが見つかりません');
      return;
    }
    
    const goalId = goalData.id;
    
    const goalContainer = document.createElement('div');
    goalContainer.className = 'yearly-goal-container';
    goalContainer.dataset.goalId = goalId;
    
    goalContainer.innerHTML = `
      <!-- 年間目標セクション（左側） -->
      <div class="yearly-goal-section">
        <div class="yearly-goal-header">
          <div class="yearly-goal-title">🎯 年間目標</div>
          <div class="goal-id-display">ID: ${goalId}</div>
        </div>
        
        <textarea 
          class="yearly-goal-input" 
          placeholder="2024年の目標を具体的に記述してください..."
          data-goal-id="${goalId}"
        >${goalData.text || ''}</textarea>
        
        <div class="mandala-links-section">
          <div class="mandala-links-title">🔗 関連マンダラ項目</div>
          <div class="mandala-links-container" data-goal-id="${goalId}">
            <!-- マンダラリンクがここに動的に追加される -->
          </div>
          <button class="add-mandala-link-btn" data-goal-id="${goalId}">
            ➕ マンダラ項目を関連付け
          </button>
        </div>
        
        <div class="yearly-goal-actions">
          <button class="save-goal-btn" data-goal-id="${goalId}">💾 保存</button>
          <button class="delete-goal-btn" data-goal-id="${goalId}">🗑️ 削除</button>
        </div>
      </div>
      
      <!-- クォーター目標セクション（右側） -->
      <div class="quarters-section" data-goal-id="${goalId}">
        <div class="quarters-header">
          <div class="quarters-title">📅 クォーター目標</div>
          <button class="add-quarter-goal-btn" data-goal-id="${goalId}">
            ➕ クォーター目標を追加
          </button>
        </div>
        
        <div class="quarter-goals-list" data-goal-id="${goalId}">
          <div class="no-quarter-goals">
            まだクォーター目標がありません。<br>
            「クォーター目標を追加」ボタンから作成してください。
          </div>
        </div>
      </div>
    `;
    
    goalsList.appendChild(goalContainer);
    
    // イベントリスナー設定
    const saveBtnGoal = goalContainer.querySelector('.save-goal-btn');
    const deleteBtnGoal = goalContainer.querySelector('.delete-goal-btn');
    const addMandalaBtn = goalContainer.querySelector('.add-mandala-link-btn');
    const addQuarterBtn = goalContainer.querySelector('.add-quarter-goal-btn');
    
    if (saveBtnGoal) saveBtnGoal.addEventListener('click', () => this.saveYearlyGoal(goalId));
    if (deleteBtnGoal) deleteBtnGoal.addEventListener('click', () => this.deleteYearlyGoal(goalId));
    if (addMandalaBtn) addMandalaBtn.addEventListener('click', () => this.showYearlyMandalaSelectionModal(goalId));
    if (addQuarterBtn) addQuarterBtn.addEventListener('click', () => this.quartersManager.addQuarterGoal(goalId));

    // 年間目標テキストの自動保存
    const goalTextInput = goalContainer.querySelector('.yearly-goal-input');
    if (goalTextInput) {
      let saveTimer = null;
      
      goalTextInput.addEventListener('input', () => {
        // 既存のタイマーをクリア
        if (saveTimer) clearTimeout(saveTimer);
        
        // 800ms 後に自動保存（ユーザーが入力を終えるのを待つ）
        saveTimer = setTimeout(async () => {
          const goalText = goalTextInput.value.trim();
          if (goalText) {
            console.log('[restoreYearlyGoal] Auto-saving yearly goal:', goalText);
            
            try {
              const { doc, setDoc } = this.coreManager.getFirebaseRefs();
              if (!doc || !setDoc || !window.firebaseAuth?.currentUser) {
                return;
              }

              const goalRef = doc(
                window.db,
                'allowed_users',
                window.firebaseAuth.currentUser.uid,
                'goals',
                goalId
              );

              await setDoc(goalRef, {
                text: goalText,
                updatedAt: new Date().toISOString()
              }, { merge: true });

              console.log('✅ 年間目標テキストを自動保存しました:', goalText);
            } catch (error) {
              console.error('[restoreYearlyGoal] Auto-save error:', error);
            }
          }
        }, 800);
      });
    }

    console.log('DOM要素追加完了。マンダラリンク復元開始...');

    // マンダラリンクを復元（ID昇順でソート）
    const linksContainer = document.querySelector(`.mandala-links-container[data-goal-id="${goalId}"]`);
    if (linksContainer) linksContainer.innerHTML = '';
    if (goalData.mandalaLinks && Array.isArray(goalData.mandalaLinks)) {
      // ID昇順でソート（数値順）
      const sortedLinks = [...goalData.mandalaLinks].sort((a, b) => {
        const keyA = parseInt(a.groupKey || a.groupName || '0');
        const keyB = parseInt(b.groupKey || b.groupName || '0');
        const idA = parseInt(a.itemId || a.itemName || '0');
        const idB = parseInt(b.itemId || b.itemName || '0');
        
        if (keyA !== keyB) return keyA - keyB;
        return idA - idB;
      });
      
      sortedLinks.forEach((link, index) => {
        let groupKey = link.groupKey || link.groupName;
        let itemId = link.itemId || link.itemName;
        if (groupKey && itemId) {
          this.addMandalaLink(goalId, groupKey, itemId, false);
        }
      });
    }

    // 年間目標側のマンダラリンク状態を初期化（クォーター目標の紐づけ状態を反映）
    this.quartersManager.updateYearlyMandalaLinkStatus(goalId);

    // クォーター目標を読み込む
    console.log('[restoreYearlyGoal] Loading quarters for goal:', goalId);
    await this.loadQuarterGoalsForYearly(goalId);
    console.log('[restoreYearlyGoal] Quarters loaded');
  }

  // 年間目標をツリー形式で復元（階層表示用）
  async restoreYearlyGoalAsTree(goalData) {
    console.log('[restoreYearlyGoalAsTree] START:', goalData.id);
    const goalsList = document.getElementById('yearlyGoalsList');
    if (!goalsList) return;

    const goalId = goalData.id;
    const collapsedState = this.displaySettings[goalId]?.collapsed ?? false;

      // ステップ1：年間目標のツリーコンテナをDOMに追加
      const goalContainer = document.createElement('div');
      goalContainer.className = 'yearly-goal-tree-container';
      goalContainer.dataset.goalId = goalId;
      goalContainer.innerHTML = `
        <div class="tree-yearly-goal-item">
          <button class="tree-collapse-btn" data-goal-id="${goalId}" title="開閉">
            ${collapsedState ? '➕' : '➖'}
          </button>
          <div class="tree-yearly-goal-content">
            <span class="tree-yearly-label">ID: ${goalId}</span>
            <span class="tree-yearly-text">${goalData.text || '（未設定）'}</span>
          </div>
        </div>
        <div class="tree-yearly-details" data-goal-id="${goalId}" style="display: ${collapsedState ? 'none' : 'block'};">
          <div style="padding: 1rem; background: rgba(255,255,255,0.05); border-radius: 8px; margin-bottom: 1rem;">
            <label style="display: block; font-size: 0.9em; margin-bottom: 0.5rem; color: #aaa;">📝 年間目標テキスト</label>
            <textarea class="tree-yearly-goal-input" data-goal-id="${goalId}" style="width: 100%; min-height: 80px; padding: 0.5rem; border: 1px solid rgba(255,255,255,0.3); border-radius: 4px; background: rgba(255,255,255,0.1); color: white; font-size: 0.9em; resize: vertical;">${goalData.text || ''}</textarea>
          </div>
          <div class="tree-yearly-mandala-section">
            <div class="tree-mandala-title">🔗 関連マンダラ項目</div>
            <div class="tree-mandala-links-container" data-goal-id="${goalId}">
              <!-- マンダラリンクがここに動的に追加される -->
            </div>
            <button class="tree-add-mandala-link-btn" data-goal-id="${goalId}" style="font-size: 0.85em; padding: 6px 12px; margin-top: 8px; background: #3498db; color: white; border: none; border-radius: 4px; cursor: pointer;">
              ➕ マンダラ項目を関連付け
            </button>
          </div>
        </div>
        <div class="tree-quarters-container" data-goal-id="${goalId}" style="display: ${collapsedState ? 'none' : 'block'};">
          <div class="tree-loading">読み込み中...</div>
        </div>
      `;
      goalsList.appendChild(goalContainer);
      console.log('[restoreYearlyGoalAsTree] Added tree container to DOM');    // ステップ2：Firestoreから直接quarter目標を読み込む
    console.log('[restoreYearlyGoalAsTree] Loading quarters from Firestore');
    try {
      const { collection, getDocs, query, where } = this.getFirebaseRefs();
      const goalsRef = collection(window.db, "allowed_users", window.firebaseAuth.currentUser.uid, "goals");
      
      // ステップA：まずgoalsRef内のすべての文書を確認
      const allDocsSnapshot = await getDocs(goalsRef);
      console.log('[restoreYearlyGoalAsTree] All documents in goals collection:');
      allDocsSnapshot.forEach((doc) => {
        const data = doc.data();
        console.log(`  Doc ${doc.id}:`, {
          yearlyGoalId: data.yearlyGoalId,
          year: data.year,
          text: data.text ? data.text.substring(0, 30) : undefined,
          hasText: !!data.text
        });
      });
      
      // ステップB：yearlyGoalIdでクエリ
      const q = query(goalsRef, where('yearlyGoalId', '==', goalId));
      const quarterSnapshot = await getDocs(q);
      
      console.log(`[restoreYearlyGoalAsTree] Query result for yearlyGoalId="${goalId}": ${quarterSnapshot.size} docs`);
      
      const quarters = [];
      quarterSnapshot.forEach((doc) => {
        const data = doc.data();
        console.log(`[restoreYearlyGoalAsTree] Processing quarter: ${doc.id}`, data);
        if (data.text) { // テキストフィールドがあるものだけ
          quarters.push({
            id: doc.id,
            text: data.text,
            ...data
          });
        }
      });

      // ステップ3：quarter目標をツリー形式でレンダリング
      const quarterContainer = goalContainer.querySelector(`.tree-quarters-container[data-goal-id="${goalId}"]`);
      if (quarterContainer) {
        if (quarters.length > 0) {
          const quarterItemsHtml = quarters.map((quarter) => `
            <div class="tree-quarter-item" data-quarter-id="${quarter.id}">
              <div class="tree-quarter-header">
                <span class="tree-item-label">🎯 ${quarter.text}</span>
                <span class="tree-item-id">ID ${quarter.id}</span>
              </div>
              <div class="tree-quarter-details" style="display: none;">
                <div class="tree-quarter-meta">
                  <div class="tree-meta-field">
                    <label>期間:</label>
                    <select class="tree-period-select" data-quarter-id="${quarter.id}" style="font-size: 0.9em;">
                      <option value="">未設定</option>
                      <option value="Q1" ${quarter.period === 'Q1' ? 'selected' : ''}>Q1 (1-3月)</option>
                      <option value="Q2" ${quarter.period === 'Q2' ? 'selected' : ''}>Q2 (4-6月)</option>
                      <option value="Q3" ${quarter.period === 'Q3' ? 'selected' : ''}>Q3 (7-9月)</option>
                      <option value="Q4" ${quarter.period === 'Q4' ? 'selected' : ''}>Q4 (10-12月)</option>
                    </select>
                  </div>
                  <div class="tree-meta-field">
                    <label>ステータス:</label>
                    <select class="tree-status-select" data-quarter-id="${quarter.id}" style="font-size: 0.9em;">
                      <option value="">未設定</option>
                      <option value="planning" ${quarter.status === 'planning' ? 'selected' : ''}>📝 計画中</option>
                      <option value="in-progress" ${quarter.status === 'in-progress' ? 'selected' : ''}>🔄 実行中</option>
                      <option value="completed" ${quarter.status === 'completed' ? 'selected' : ''}>✅ 完了</option>
                    </select>
                  </div>
                </div>
                <div class="tree-quarter-mandala" style="margin-top: 12px; padding-top: 12px; border-top: 1px solid #e0e0e0;">
                  <div class="tree-mandala-title">🔗 関連マンダラ項目</div>
                  <div class="tree-quarter-mandala-links-container" data-quarter-id="${quarter.id}">
                    <!-- マンダラリンクがここに表示される -->
                  </div>
                  <button class="tree-quarter-add-mandala-btn" data-quarter-id="${quarter.id}" style="font-size: 0.85em; padding: 6px 12px; margin-top: 8px; background: #3498db; color: white; border: none; border-radius: 4px; cursor: pointer;">
                    ➕ マンダラ項目を関連付け
                  </button>
                </div>
                <div class="tree-quarter-habits" style="margin-top: 12px; padding-top: 12px; border-top: 1px solid #e0e0e0;">
                  <div class="tree-habits-title">🎯 習慣項目</div>
                  <div class="tree-habits-list" data-quarter-id="${quarter.id}">
                    <!-- 習慣項目はここに表示される -->
                  </div>
                  <button class="tree-add-habit-btn" data-quarter-id="${quarter.id}" style="font-size: 0.85em; padding: 4px 8px; margin-top: 8px;">
                    ➕ 習慣を追加
                  </button>
                </div>
                <div style="display: flex; gap: 8px; margin-top: 12px;">
                  <button class="tree-save-quarter-btn" data-quarter-id="${quarter.id}" style="font-size: 0.85em; padding: 6px 12px; background: #27ae60; color: white; border: none; border-radius: 4px; cursor: pointer;">
                    💾 保存
                  </button>
                  <button class="tree-delete-quarter-btn" data-quarter-id="${quarter.id}" style="font-size: 0.85em; padding: 6px 12px; background: #e74c3c; color: white; border: none; border-radius: 4px; cursor: pointer;">
                    🗑️ 削除
                  </button>
                </div>
              </div>
              <button class="tree-quarter-toggle-btn" data-quarter-id="${quarter.id}" style="margin-left: 0.5em; font-size: 0.8em; padding: 2px 6px;">
                📖 詳細
              </button>
            </div>
          `).join('');
          quarterContainer.innerHTML = quarterItemsHtml;
          
          // ツリービュー内のクォーター項目にイベントリスナーを設定
          this.setupTreeQuarterEventListeners(goalId);
        } else {
          quarterContainer.innerHTML = '<div class="tree-no-quarters">クォーター目標なし</div>';
        }
      }
      console.log('[restoreYearlyGoalAsTree] Quarters rendered in tree format');
    } catch (error) {
      console.error('[restoreYearlyGoalAsTree] Error loading quarters:', error);
      const quarterContainer = goalContainer.querySelector(`.tree-quarters-container[data-goal-id="${goalId}"]`);
      if (quarterContainer) {
        quarterContainer.innerHTML = '<div class="tree-no-quarters">読み込みエラー</div>';
      }
    }

    // ステップ4：開閉ボタンのイベントリスナー
    const collapseBtn = goalContainer.querySelector('.tree-collapse-btn');
    if (collapseBtn) {
      collapseBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const container = goalContainer.querySelector(`.tree-quarters-container[data-goal-id="${goalId}"]`);
        const detailsSection = goalContainer.querySelector(`.tree-yearly-details[data-goal-id="${goalId}"]`);
        const isHidden = container.style.display === 'none';
        
        container.style.display = isHidden ? 'block' : 'none';
        if (detailsSection) {
          detailsSection.style.display = isHidden ? 'block' : 'none';
        }
        collapseBtn.textContent = isHidden ? '➖' : '➕';
        
        // 状態を保存
        if (!this.displaySettings[goalId]) {
          this.displaySettings[goalId] = {};
        }
        this.displaySettings[goalId].collapsed = !isHidden;
        this.saveUserSettings();
      });
    }

    // ステップ4b：年間目標テキストの自動保存（ツリービュー用）
    const yearlyGoalInput = goalContainer.querySelector('.tree-yearly-goal-input');
    if (yearlyGoalInput) {
      let saveTimer = null;
      
      yearlyGoalInput.addEventListener('input', () => {
        if (saveTimer) clearTimeout(saveTimer);
        
        saveTimer = setTimeout(async () => {
          const goalText = yearlyGoalInput.value.trim();
          if (goalText) {
            console.log('[restoreYearlyGoalAsTree] Auto-saving yearly goal:', goalText);
            
            try {
              const { doc, setDoc } = this.getFirebaseRefs();
              if (!doc || !setDoc || !window.firebaseAuth?.currentUser) {
                return;
              }

              const goalRef = doc(
                window.db,
                'allowed_users',
                window.firebaseAuth.currentUser.uid,
                'goals',
                goalId
              );

              await setDoc(goalRef, {
                text: goalText,
                updatedAt: new Date().toISOString()
              }, { merge: true });

              console.log('✅ 年間目標テキストを自動保存しました:', goalText);
            } catch (error) {
              console.error('[restoreYearlyGoalAsTree] Auto-save error:', error);
            }
          }
        }, 800);
      });
    }

    // ステップ5：年間目標のツリービューマンダラ機能をセットアップ
    await this.setupTreeYearlyMandalaFeatures(goalId, goalData);

    console.log('[restoreYearlyGoalAsTree] Completed');
  }

  // ツリービュー内のクォーター項目にイベントリスナーを設定
  setupTreeQuarterEventListeners(yearlyGoalId) {
    const goalsList = document.getElementById('yearlyGoalsList');
    const treeQuarters = goalsList.querySelectorAll(`.tree-quarters-container[data-goal-id="${yearlyGoalId}"] .tree-quarter-item`);
    
    treeQuarters.forEach(quarterItem => {
      const quarterId = quarterItem.dataset.quarterId;
      const toggleBtn = quarterItem.querySelector('.tree-quarter-toggle-btn');
      const detailsSection = quarterItem.querySelector('.tree-quarter-details');
      
      // 詳細表示/非表示トグル
      if (toggleBtn && detailsSection) {
        toggleBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const isHidden = detailsSection.style.display === 'none';
          detailsSection.style.display = isHidden ? 'block' : 'none';
          toggleBtn.textContent = isHidden ? '📖 閉じる' : '📖 詳細';
        });
      }
      
      // 期間・ステータス変更時の自動保存
      const periodSelect = quarterItem.querySelector('.tree-period-select');
      const statusSelect = quarterItem.querySelector('.tree-status-select');
      
      if (periodSelect) {
        periodSelect.addEventListener('change', async () => {
          await this.saveTreeQuarterData(quarterId, yearlyGoalId);
        });
      }
      
      if (statusSelect) {
        statusSelect.addEventListener('change', async () => {
          await this.saveTreeQuarterData(quarterId, yearlyGoalId);
        });
      }
      
      // マンダラ関連付けボタン
      const addMandalaBtn = quarterItem.querySelector('.tree-quarter-add-mandala-btn');
      if (addMandalaBtn) {
        addMandalaBtn.addEventListener('click', () => {
          this.showQuarterMandalaSelectionModal(quarterId);
        });
      }
      
      // 習慣追加ボタン
      const addHabitBtn = quarterItem.querySelector('.tree-add-habit-btn');
      if (addHabitBtn) {
        addHabitBtn.addEventListener('click', async () => {
          await this.showQuarterHabitSelectionModal(quarterId);
        });
      }
      
      // 保存ボタン
      const saveBtn = quarterItem.querySelector('.tree-save-quarter-btn');
      if (saveBtn) {
        saveBtn.addEventListener('click', async () => {
          await this.saveTreeQuarterData(quarterId, yearlyGoalId);
          alert('クォーター目標を保存しました');
        });
      }
      
      // 削除ボタン
      const deleteBtn = quarterItem.querySelector('.tree-delete-quarter-btn');
      if (deleteBtn) {
        deleteBtn.addEventListener('click', async () => {
          if (confirm('このクォーター目標を削除しますか？')) {
            await this.quartersManager.deleteQuarterGoal(yearlyGoalId, quarterId);
            quarterItem.remove();
          }
        });
      }
      
      // マンダラリンクを復元・表示
      this.loadTreeQuarterMandalaLinks(quarterId);
      
      // 習慣リンクを復元・表示
      this.loadTreeQuarterHabits(quarterId);
    });
  }

  // ツリービュー用：クォーター目標データを保存
  async saveTreeQuarterData(quarterId, yearlyGoalId) {
    try {
      if (!window.firebaseAuth?.currentUser) {
        console.warn('ユーザーがログインしていません');
        return;
      }

      const goalsList = document.getElementById('yearlyGoalsList');
      const quarterItem = goalsList.querySelector(`.tree-quarter-item[data-quarter-id="${quarterId}"]`);
      
      if (!quarterItem) {
        console.error('クォーター項目が見つかりません:', quarterId);
        return;
      }

      const periodSelect = quarterItem.querySelector('.tree-period-select');
      const statusSelect = quarterItem.querySelector('.tree-status-select');
      const habitsList = quarterItem.querySelector('.tree-habits-list');

      const period = periodSelect?.value || '';
      const status = statusSelect?.value || '';
      const habitLinks = habitsList ? Array.from(habitsList.querySelectorAll('.tree-habit-link-item')).map(el => ({
        habitId: el.dataset.habitId,
        habitName: el.textContent.trim()
      })) : [];

      const { doc, setDoc } = this.getFirebaseRefs();
      if (!doc || !setDoc) {
        console.error('Firebase関数が利用できません');
        return;
      }

      const quarterRef = doc(
        window.db,
        'allowed_users',
        window.firebaseAuth.currentUser.uid,
        'goals',
        quarterId
      );

      await setDoc(quarterRef, {
        period,
        status,
        habitLinks,
        updatedAt: new Date().toISOString()
      }, { merge: true });

      console.log('✅ クォーター目標を保存しました:', { quarterId, period, status });
      this.showSaveIndicator(quarterId, 'quarter');
    } catch (error) {
      console.error('ツリービュー用クォーター保存エラー:', error);
      alert('保存に失敗しました: ' + error.message);
    }
  }

  // ツリービュー用：クォーター習慣リンクを復元・表示
  async loadTreeQuarterHabits(quarterId) {
    try {
      if (!window.firebaseAuth?.currentUser) return;

      const { doc, getDoc } = this.getFirebaseRefs();
      if (!doc || !getDoc) return;

      const quarterRef = doc(
        window.db,
        'allowed_users',
        window.firebaseAuth.currentUser.uid,
        'goals',
        quarterId
      );

      const quarterSnap = await getDoc(quarterRef);
      const quarterData = quarterSnap.data();
      
      if (!quarterData || !quarterData.habitLinks) {
        console.log('習慣リンクなし:', quarterId);
        return;
      }

      const goalsList = document.getElementById('yearlyGoalsList');
      const habitsList = goalsList.querySelector(`.tree-habits-list[data-quarter-id="${quarterId}"]`);
      
      if (!habitsList) return;

      habitsList.innerHTML = '';
      
      quarterData.habitLinks.forEach(habitLink => {
        const habitId = habitLink.habitId || habitLink;
        const habitName = habitLink.habitName || habitId;
        
        const habitElement = document.createElement('div');
        habitElement.className = 'tree-habit-link-item';
        habitElement.dataset.habitId = habitId;
        habitElement.style.cssText = 'font-size: 0.9em; margin: 4px 0; padding: 4px 8px; background: #ecf0f1; border-radius: 3px; display: flex; justify-content: space-between; align-items: center;';
        
        habitElement.innerHTML = `
          <span>🎯 ${habitName}</span>
          <button class="tree-remove-habit-btn" style="font-size: 0.8em; padding: 2px 6px; background: #e74c3c; color: white; border: none; border-radius: 2px; cursor: pointer;">
            ❌
          </button>
        `;
        
        const removeBtn = habitElement.querySelector('.tree-remove-habit-btn');
        removeBtn.addEventListener('click', async () => {
          habitElement.remove();
          await this.saveTreeQuarterData(quarterId, null);
        });
        
        habitsList.appendChild(habitElement);
      });

    } catch (error) {
      console.error('ツリービュー習慣復元エラー:', error);
    }
  }

  // ツリービュー用：クォーター目標のマンダラリンクを読み込み・表示
  async loadTreeQuarterMandalaLinks(quarterId) {
    try {
      if (!window.firebaseAuth?.currentUser) {
        console.warn('User not logged in');
        return;
      }

      const goalsList = document.getElementById('yearlyGoalsList');
      const mandalaContainer = goalsList.querySelector(`.tree-quarter-mandala-links-container[data-quarter-id="${quarterId}"]`);
      
      if (!mandalaContainer) {
        console.warn('[loadTreeQuarterMandalaLinks] Mandala container not found:', quarterId);
        return;
      }

      // Firestoreからマンダラリンクを取得
      const { doc, getDoc } = this.getFirebaseRefs();
      const goalRef = doc(
        window.db,
        'allowed_users',
        window.firebaseAuth.currentUser.uid,
        'goals',
        quarterId
      );

      const docSnap = await getDoc(goalRef);
      const mandalaLinks = docSnap?.data()?.mandalaLinks || [];

      // 既存の要素をクリア
      mandalaContainer.innerHTML = '';

      if (mandalaLinks.length === 0) {
        mandalaContainer.innerHTML = '<div style="color: #999; font-size: 0.9em;">マンダラ項目が関連付けられていません</div>';
        return;
      }

      // マンダラリンクを表示
      mandalaLinks.forEach(link => {
        const mandalaKey = `${link.groupKey}-${link.itemId}`;
        const mandalaText = this.mChartItems.find(item => item.value === mandalaKey)?.text || mandalaKey;
        
        const linkElement = document.createElement('div');
        linkElement.className = 'tree-quarter-mandala-link-item';
        linkElement.dataset.groupKey = link.groupKey;
        linkElement.dataset.itemId = link.itemId;
        linkElement.style.cssText = 'font-size: 0.9em; margin: 4px 0; padding: 4px 8px; background: #fff3cd; border-radius: 3px; display: flex; justify-content: space-between; align-items: center;';
        
        linkElement.innerHTML = `
          <span>🔗 ${mandalaKey}: ${mandalaText}</span>
          <button class="tree-remove-quarter-mandala-btn" style="font-size: 0.8em; padding: 2px 6px; background: #e74c3c; color: white; border: none; border-radius: 2px; cursor: pointer;">
            ❌
          </button>
        `;

        const removeBtn = linkElement.querySelector('.tree-remove-quarter-mandala-btn');
        removeBtn.addEventListener('click', async () => {
          // Firestoreからマンダラリンクを削除
          const updatedLinks = mandalaLinks.filter(l => 
            !(l.groupKey === link.groupKey && l.itemId === link.itemId)
          );
          
          await this.saveTreeQuarterMandalaLinks(quarterId, updatedLinks);
          linkElement.remove();
          
          // 削除後にコンテナが空になったら、空メッセージを表示
          if (mandalaContainer.children.length === 0) {
            mandalaContainer.innerHTML = '<div style="color: #999; font-size: 0.9em;">マンダラ項目が関連付けられていません</div>';
          }
        });

        mandalaContainer.appendChild(linkElement);
      });

    } catch (error) {
      console.error('[loadTreeQuarterMandalaLinks] Error:', error);
    }
  }

  // ツリービュー用：クォーター目標のマンダラリンクを保存
  async saveTreeQuarterMandalaLinks(quarterId, mandalaLinks) {
    try {
      if (!window.firebaseAuth?.currentUser) {
        console.warn('User not logged in');
        return;
      }

      const { doc, setDoc } = this.getFirebaseRefs();
      const goalRef = doc(
        window.db,
        'allowed_users',
        window.firebaseAuth.currentUser.uid,
        'goals',
        quarterId
      );

      await setDoc(goalRef, {
        mandalaLinks: mandalaLinks,
        updatedAt: new Date().toISOString()
      }, { merge: true });

      console.log('[saveTreeQuarterMandalaLinks] Saved mandala links:', mandalaLinks);
    } catch (error) {
      console.error('[saveTreeQuarterMandalaLinks] Error:', error);
    }
  }

  // ツリービュー用：クォーター目標のマンダラ選択モーダルを表示
  showQuarterMandalaSelectionModal(quarterId) {
    const availableOptions = this.mChartItems.map(item => ({
      key: item.value,
      text: item.text,
      groupKey: item.value.split('-')[0],
      itemId: item.value.split('-')[1]
    }));

    if (availableOptions.length === 0) {
      alert('マンダラ項目が見つかりません。\n先にマンダラチャートを作成してください。');
      return;
    }

    this.showMandalaSelectionModal(quarterId, availableOptions, async (selected) => {
      await this.addTreeQuarterMandalaLink(quarterId, selected.groupKey, selected.itemId);
    });
  }

  // ツリービュー用：クォーター目標にマンダラリンクを追加
  async addTreeQuarterMandalaLink(quarterId, groupKey, itemId) {
    try {
      if (!window.firebaseAuth?.currentUser) {
        console.warn('User not logged in');
        return;
      }

      const mandalaKey = `${groupKey}-${itemId}`;

      // Firestoreからマンダラリンクを取得
      const { doc, getDoc } = this.getFirebaseRefs();
      const goalRef = doc(
        window.db,
        'allowed_users',
        window.firebaseAuth.currentUser.uid,
        'goals',
        quarterId
      );

      const docSnap = await getDoc(goalRef);
      const mandalaLinks = docSnap?.data()?.mandalaLinks || [];

      // 重複チェック
      if (mandalaLinks.some(link => link.groupKey === groupKey && link.itemId === itemId)) {
        alert(`${mandalaKey} は既に関連付けられています`);
        return;
      }

      // 新しいマンダラリンクを追加
      mandalaLinks.push({ groupKey, itemId });

      // Firestoreに保存
      await this.saveTreeQuarterMandalaLinks(quarterId, mandalaLinks);

      // DOM更新
      const mandalaContainer = document.querySelector(`.tree-quarter-mandala-links-container[data-quarter-id="${quarterId}"]`);
      if (mandalaContainer) {
        // 空メッセージがあれば削除
        const emptyMsg = mandalaContainer.querySelector('div[style*="color: #999"]');
        if (emptyMsg) emptyMsg.remove();

        // 新しいマンダラリンク要素を作成
        const mandalaText = this.mChartItems.find(item => item.value === mandalaKey)?.text || mandalaKey;
        const linkElement = document.createElement('div');
        linkElement.className = 'tree-quarter-mandala-link-item';
        linkElement.dataset.groupKey = groupKey;
        linkElement.dataset.itemId = itemId;
        linkElement.style.cssText = 'font-size: 0.9em; margin: 4px 0; padding: 4px 8px; background: #fff3cd; border-radius: 3px; display: flex; justify-content: space-between; align-items: center;';
        
        linkElement.innerHTML = `
          <span>🔗 ${mandalaKey}: ${mandalaText}</span>
          <button class="tree-remove-quarter-mandala-btn" style="font-size: 0.8em; padding: 2px 6px; background: #e74c3c; color: white; border: none; border-radius: 2px; cursor: pointer;">
            ❌
          </button>
        `;

        const removeBtn = linkElement.querySelector('.tree-remove-quarter-mandala-btn');
        removeBtn.addEventListener('click', async () => {
          const updatedLinks = mandalaLinks.filter(link => 
            !(link.groupKey === groupKey && link.itemId === itemId)
          );
          
          await this.saveTreeQuarterMandalaLinks(quarterId, updatedLinks);
          linkElement.remove();
          
          // 削除後にコンテナが空になったら、空メッセージを表示
          if (mandalaContainer.children.length === 0) {
            mandalaContainer.innerHTML = '<div style="color: #999; font-size: 0.9em;">マンダラ項目が関連付けられていません</div>';
          }
        });

        mandalaContainer.appendChild(linkElement);
      }

      console.log('[addTreeQuarterMandalaLink] Added:', { quarterId, groupKey, itemId });
    } catch (error) {
      console.error('[addTreeQuarterMandalaLink] Error:', error);
      alert('マンダラリンクの追加に失敗しました');
    }
  }

  // ツリービューの年間目標マンダラ機能をセットアップ
  async setupTreeYearlyMandalaFeatures(goalId, goalData) {
    try {
      const goalsList = document.getElementById('yearlyGoalsList');
      const goalContainer = goalsList.querySelector(`.yearly-goal-tree-container[data-goal-id="${goalId}"]`);
      
      if (!goalContainer) {
        console.warn('[setupTreeYearlyMandalaFeatures] Goal container not found:', goalId);
        return;
      }

      // ステップ1：マンダラリンク追加ボタンのイベントリスナーを設定
      const addMandalaBtn = goalContainer.querySelector('.tree-add-mandala-link-btn');
      if (addMandalaBtn) {
        addMandalaBtn.addEventListener('click', () => {
          this.showYearlyMandalaSelectionModal(goalId);
        });
      }

      // ステップ2：Firestoreからマンダラリンクを読み込み
      await this.loadTreeYearlyMandalaLinks(goalId);
    } catch (error) {
      console.error('[setupTreeYearlyMandalaFeatures] Error:', error);
    }
  }

  // ツリービューで年間目標のマンダラリンクを読み込み・表示
  async loadTreeYearlyMandalaLinks(goalId) {
    try {
      if (!window.firebaseAuth?.currentUser) {
        console.warn('User not logged in');
        return;
      }

      const goalsList = document.getElementById('yearlyGoalsList');
      const mandalaContainer = goalsList.querySelector(`.tree-mandala-links-container[data-goal-id="${goalId}"]`);
      
      if (!mandalaContainer) {
        console.warn('[loadTreeYearlyMandalaLinks] Mandala container not found:', goalId);
        return;
      }

      // Firestoreからマンダラリンクを取得
      const { doc, getDoc } = this.getFirebaseRefs();
      const goalRef = doc(
        window.db,
        'allowed_users',
        window.firebaseAuth.currentUser.uid,
        'goals',
        goalId
      );

      const docSnap = await getDoc(goalRef);
      const mandalaLinks = docSnap?.data()?.mandalaLinks || [];

      // 既存の要素をクリア
      mandalaContainer.innerHTML = '';

      if (mandalaLinks.length === 0) {
        mandalaContainer.innerHTML = '<div style="color: #999; font-size: 0.9em;">マンダラ項目が関連付けられていません</div>';
        return;
      }

      // マンダラリンクを表示
      mandalaLinks.forEach(link => {
        const mandalaKey = `${link.groupKey}-${link.itemId}`;
        const mandalaText = this.mChartItems.find(item => item.value === mandalaKey)?.text || mandalaKey;
        
        const linkElement = document.createElement('div');
        linkElement.className = 'tree-mandala-link-item';
        linkElement.dataset.groupKey = link.groupKey;
        linkElement.dataset.itemId = link.itemId;
        
        linkElement.innerHTML = `
          <span>🔗 ${mandalaKey}: ${mandalaText}</span>
          <button class="tree-remove-mandala-btn">
            ❌
          </button>
        `;

        const removeBtn = linkElement.querySelector('.tree-remove-mandala-btn');
        removeBtn.addEventListener('click', async () => {
          // Firestoreからマンダラリンクを削除
          const updatedLinks = mandalaLinks.filter(l => 
            !(l.groupKey === link.groupKey && l.itemId === link.itemId)
          );
          
          await this.saveYearlyMandalaLinks(goalId, updatedLinks);
          linkElement.remove();
          
          // 削除後にコンテナが空になったら、空メッセージを表示
          if (mandalaContainer.children.length === 0) {
            mandalaContainer.innerHTML = '<div style="color: #999; font-size: 0.9em;">マンダラ項目が関連付けられていません</div>';
          }
        });

        mandalaContainer.appendChild(linkElement);
      });

    } catch (error) {
      console.error('[loadTreeYearlyMandalaLinks] Error:', error);
    }
  }

  // ツリービュー用：年間目標のマンダラリンクを保存
  async saveYearlyMandalaLinks(goalId, mandalaLinks) {
    try {
      if (!window.firebaseAuth?.currentUser) {
        console.warn('User not logged in');
        return;
      }

      const { doc, setDoc } = this.getFirebaseRefs();
      const goalRef = doc(
        window.db,
        'allowed_users',
        window.firebaseAuth.currentUser.uid,
        'goals',
        goalId
      );

      await setDoc(goalRef, {
        mandalaLinks: mandalaLinks,
        updatedAt: new Date().toISOString()
      }, { merge: true });

      console.log('[saveYearlyMandalaLinks] Saved mandala links:', mandalaLinks);
    } catch (error) {
      console.error('[saveYearlyMandalaLinks] Error:', error);
    }
  }

  // クォーター目標を読み込み
  async loadQuarterGoalsForYearly(yearlyGoalId) {
    try {
      console.log('[loadQuarterGoalsForYearly] START - yearlyGoalId:', yearlyGoalId);
      if (!window.firebaseAuth?.currentUser) {
        console.log('[loadQuarterGoalsForYearly] User not logged in, returning');
        return;
      }

      const { collection, getDocs, query, where } = this.getFirebaseRefs();
      
      // ステップ1：goalsコレクションから yearlyGoalId でquarter目標を検索
      const goalsRef = collection(
        window.db, 
        'allowed_users', 
        window.firebaseAuth.currentUser.uid, 
        'goals'
      );
      
      // デバッグ：すべての文書を列挙
      console.log('[loadQuarterGoalsForYearly] Listing all documents to find quarters:');
      const allDocs = await getDocs(goalsRef);
      allDocs.forEach((doc) => {
        const data = doc.data();
        console.log(`  Doc ${doc.id}:`, {
          id: data.id,
          text: data.text ? data.text.substring(0, 40) : undefined,
          yearlyGoalId: data.yearlyGoalId,
          year: data.year,
          hasYearlyGoalId: !!data.yearlyGoalId
        });
      });
      
      const q = query(goalsRef, where('yearlyGoalId', '==', yearlyGoalId));
      const quarterSnapshot = await getDocs(q);
      console.log('[loadQuarterGoalsForYearly] quarterSnapshot.empty:', quarterSnapshot.empty, 'count:', quarterSnapshot.size);
      
      const quartersList = document.querySelector(`.quarter-goals-list[data-goal-id="${yearlyGoalId}"]`);
      console.log('[loadQuarterGoalsForYearly] quartersList found:', !!quartersList);
      
      if (!quartersList) {
        console.warn('[loadQuarterGoalsForYearly] quartersList not found:', yearlyGoalId);
        return;
      }

      if (!quarterSnapshot.empty) {
        const noGoalsMsg = quartersList.querySelector('.no-quarter-goals');
        if (noGoalsMsg) {
          console.log('[loadQuarterGoalsForYearly] Removing no-quarter-goals message');
          noGoalsMsg.remove();
        }

        let idx = 0;
        quarterSnapshot.forEach(doc => {
          const quarterData = doc.data();
          console.log(`[loadQuarterGoalsForYearly] Processing quarter[${idx}]:`, quarterData);
          console.log(`[loadQuarterGoalsForYearly] mandalaLinks field exists:`, !!quarterData.mandalaLinks, 'value:', quarterData.mandalaLinks);
          
          // ⚠️ テキストフィールドのあるもののみ処理
          if (!quarterData.hasOwnProperty('text')) {
            console.log(`[loadQuarterGoalsForYearly] Skipping old-format quarter (no text field):`, doc.id);
            idx++;
            return;
          }
          
          // idがない場合は、ドキュメントIDを追加
          if (!quarterData.id) {
            quarterData.id = doc.id;
            console.log(`[loadQuarterGoalsForYearly] Set id from docId:`, doc.id);
          }
          // yearlyGoalIdがない場合は、yearlyGoalIdを追加
          if (!quarterData.yearlyGoalId) {
            quarterData.yearlyGoalId = yearlyGoalId;
            console.log(`[loadQuarterGoalsForYearly] Set yearlyGoalId:`, yearlyGoalId);
          }
          console.log(`[loadQuarterGoalsForYearly] Restoring quarter:`, { id: quarterData.id, text: quarterData.text, yearlyGoalId: quarterData.yearlyGoalId, mandalaLinks: quarterData.mandalaLinks });
          this.restoreQuarterGoal(quarterData);
          idx++;
        });
        console.log('[loadQuarterGoalsForYearly] Processed', idx, 'quarters');
      } else {
        console.log('[loadQuarterGoalsForYearly] No quarter goals found:', yearlyGoalId);
      }
    } catch (error) {
      console.error('クォーター目標の読み込みに失敗:', error);
    }
  }

  // クォーター目標を復元
  restoreQuarterGoal(quarterData) {
    const yearlyGoalId = quarterData.yearlyGoalId;
    const quarterId = quarterData.id;
    const self = this;

    console.log('[restoreQuarterGoal] START:', { quarterId, yearlyGoalId });

    (async () => {
      try {
        if (!window.firebaseAuth?.currentUser) {
          console.log('[restoreQuarterGoal] User not logged in');
          return;
        }
        
        // DOM要素が存在するまで待機
        let quartersList = document.querySelector(`.quarter-goals-list[data-goal-id="${yearlyGoalId}"]`);
        let retries = 0;
        while (!quartersList && retries < 30) {
          console.log(`[restoreQuarterGoal] quartersList not found (retry ${retries + 1}/30)`);
          await new Promise(resolve => setTimeout(resolve, 100));
          quartersList = document.querySelector(`.quarter-goals-list[data-goal-id="${yearlyGoalId}"]`);
          retries++;
        }

        if (!quartersList) {
          console.error('[restoreQuarterGoal] quartersList TIMEOUT');
          return;
        }
        
        const noGoalsMsg = quartersList.querySelector('.no-quarter-goals');
        if (noGoalsMsg) {
          noGoalsMsg.remove();
        }

        // HTML テンプレート（新しい構造に統一）
        const quarterItem = document.createElement('div');
        quarterItem.className = 'quarter-goal-item';
        quarterItem.dataset.quarterId = quarterId;
        quarterItem.dataset.yearlyGoalId = yearlyGoalId;

        quarterItem.innerHTML = `
          <div class="quarter-goal-header">
            <div class="quarter-goal-title">📋 クォーター目標</div>
            <div class="quarter-goal-id">ID: ${quarterId}</div>
            <div class="quarter-goal-actions">
              <button class="quarter-goal-btn delete-quarter-btn" data-quarter-id="${quarterId}">🗑️ 削除</button>
            </div>
          </div>
          <div class="quarter-goal-content">
            <input 
              type="text" 
              class="quarter-goal-text" 
              placeholder="このクォーターで達成したい具体的な目標を記述してください..."
              value="${(quarterData.text || '').replace(/"/g, '&quot;')}"
              data-quarter-id="${quarterId}"
            >
            <div class="quarter-meta-info">
              <select class="quarter-period-select" data-quarter-id="${quarterId}">
                <option value="">期間を選択</option>
                <option value="Q1" ${quarterData.period === 'Q1' ? 'selected' : ''}>Q1 (1-3月)</option>
                <option value="Q2" ${quarterData.period === 'Q2' ? 'selected' : ''}>Q2 (4-6月)</option>
                <option value="Q3" ${quarterData.period === 'Q3' ? 'selected' : ''}>Q3 (7-9月)</option>
                <option value="Q4" ${quarterData.period === 'Q4' ? 'selected' : ''}>Q4 (10-12月)</option>
              </select>
              <select class="quarter-status-select" data-quarter-id="${quarterId}">
                <option value="">ステータス</option>
                <option value="planning" ${quarterData.status === 'planning' ? 'selected' : ''}>📝 計画中</option>
                <option value="in-progress" ${quarterData.status === 'in-progress' ? 'selected' : ''}>🔄 実行中</option>
                <option value="completed" ${quarterData.status === 'completed' ? 'selected' : ''}>✅ 完了</option>
              </select>
            </div>
          </div>
          <div class="quarter-mandala-section">
            <div class="quarter-mandala-title">🔗 関連マンダラ項目</div>
            <div class="quarter-mandala-ids" data-quarter-id="${quarterId}" style="max-height: 400px; overflow-y: auto;"></div>
          </div>
          <div class="quarter-habits-section">
            <div class="quarter-habits-title">🎯 習慣項目</div>
            <div class="quarter-habits-ids" data-quarter-id="${quarterId}"></div>
          </div>
        `;

        quartersList.appendChild(quarterItem);

        // イベントリスナー設定
        this.quartersManager.setupQuarterGoalEventListeners(quarterItem);
        
        // マンダラリンク復元（Firestore から読み込んだ mandalaLinks を使用）
        console.log('[restoreQuarterGoal] Calling displayYearlyMandalaItemsInQuarter with mandalaLinks:', quarterData.mandalaLinks);
        await this.quartersManager.displayYearlyMandalaItemsInQuarter(quarterId, yearlyGoalId, quarterData.mandalaLinks);
        
        // マンダラリンク情報を Firestore に保存（未設定のクォーターでも空配列として保存）
        console.log('[restoreQuarterGoal] Saving mandalaLinks to Firestore...');
        await this.quartersManager.saveQuarterMandalaLinks(quarterId, yearlyGoalId);
        
        // 習慣リンク復元
        if (quarterData.habitLinks && quarterData.habitLinks.length > 0) {
          const habitsContainer = quarterItem.querySelector(`.quarter-habits-ids[data-quarter-id="${quarterId}"]`);
          if (habitsContainer) {
            quarterData.habitLinks.forEach(habitLink => {
              const habitId = habitLink.habitId || habitLink;
              const habitName = habitLink.habitName || habitId;
              const linkElement = document.createElement('div');
              linkElement.className = 'quarter-habit-link-item';
              linkElement.dataset.habitId = habitId;
              linkElement.innerHTML = `
                <span class="habit-link-icon">🎯</span>
                <span class="habit-link-text">${habitName}</span>
                <button class="remove-quarter-habit-link-btn" onclick="window._localYearlyGoalsManager.removeQuarterHabitLink('${quarterId}', '${habitId}')">
                  ❌
                </button>
              `;
              habitsContainer.appendChild(linkElement);
            });
          }
        }
        
        console.log('[restoreQuarterGoal] END - quarterItem fully restored');

      } catch(e) {
        console.error('[restoreQuarterGoal] ERROR:', e.message, e.stack);
      }
    })();
  }

  // 画面更新を委譲
  refreshAllGoalsDisplay() {
    this.uiManager.refreshAllGoalsDisplay();
  }

  // 保存インジケータを表示
  showSaveIndicator(id, type) {
    this.uiManager.showSaveIndicator(id, type);
  }

  // 認証リスナーを設定
  setupAuthListener() {
    if (this.authListenerSetup) return;
    
    if (!window.firebaseAuth) {
      console.log('firebaseAuthが利用できないため、認証リスナーの設定をスキップします');
      return;
    }

    window.firebaseAuth.onAuthStateChanged(async (user) => {
      console.log('認証状態が変わりました:', user?.uid || 'ログアウト');
      if (user) {
        await this.coreManager.loadYearlyGoals();
      } else {
        const goalsList = document.getElementById('yearlyGoalsList');
        if (goalsList) {
          goalsList.innerHTML = '<p style="text-align: center; color: #666;">ログインしてください</p>';
        }
      }
    });

    this.authListenerSetup = true;
  }

  // ===== 以下、バックアップから復元した重要なメソッド =====

  // 年間目標データを保存
  async saveYearlyGoal(goalId) {
    if (!window.firebaseAuth?.currentUser) {
      console.warn('ログインが必要です');
      return;
    }

    const goalContainer = document.querySelector(`[data-goal-id="${goalId}"]`);
    if (!goalContainer) return;

    const goalInput = goalContainer.querySelector('.yearly-goal-input');
    const goalText = goalInput?.value?.trim();
    
    if (!goalText) {
      console.warn('年間目標を入力してください');
      return;
    }

    try {
      const mandalaLinks = this.collectMandalaLinks(goalId);
      
      const goalData = {
        id: goalId,
        text: goalText,
        mandalaLinks: mandalaLinks,
        createdAt: goalContainer.dataset.created || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        year: new Date().getFullYear()
      };

      goalContainer.dataset.created = goalData.createdAt;

      await this.saveYearlyGoalData(goalData);

      // ✅ 保存成功時のポップアップアラートを削除
      // alert('年間目標を保存しました！');
      console.log('✅ 年間目標を保存しました:', goalId);
      this.showSaveIndicator(goalId, 'yearly');
      
    } catch (error) {
      console.error('年間目標の保存に失敗:', error);
      // ✅ エラーメッセージのアラートも削除
      // alert('保存に失敗しました: ' + error.message);
    }
  }

  // 年間目標データをFirestoreに保存
  async saveYearlyGoalData(goalData) {
    try {
      if (!window.firebaseAuth?.currentUser) {
        console.log('ユーザーがログインしていないため、年間目標の保存をスキップします');
        return;
      }

      const { doc, setDoc } = this.getFirebaseRefs();
      
      if (!doc || !setDoc) {
        console.error('年間目標の保存に必要な関数が利用できません');
        throw new Error('Firebase関数が利用できません');
      }
      
      const docRef = doc(window.db, "allowed_users", window.firebaseAuth.currentUser.uid, "goals", goalData.id);
      const saveData = {
        id: goalData.id,
        text: goalData.text,
        mandalaLinks: goalData.mandalaLinks || [],
        createdAt: goalData.createdAt,
        updatedAt: new Date().toISOString(),
        year: goalData.year || new Date().getFullYear()
      };
      
      await setDoc(docRef, saveData, { merge: true });
      
    } catch (error) {
      console.error('年間目標データの保存に失敗:', error);
      
      if (error.code === 'permission-denied') {
        console.error('権限エラー - 年間目標の保存をスキップします');
        alert('年間目標の保存に失敗しました（権限エラー）\nFirestoreのセキュリティルールを確認してください');
      }
      throw error;
    }
  }

  // 年間目標を削除
  async deleteYearlyGoal(goalId) {
    if (!confirm('この年間目標と関連するすべてのクォーター目標を削除しますか？')) return;

    if (!window.firebaseAuth?.currentUser) {
      alert('ログインが必要です');
      return;
    }

    try {
      const userId = window.firebaseAuth.currentUser.uid;
      const { collection, doc, deleteDoc, query, where, getDocs } = this.getFirebaseRefs();

      // 関連するクォーター目標を削除
      const quarterGoalsRef = collection(window.db, 'allowed_users', userId, 'goals');
      const quarterQuery = query(quarterGoalsRef, where('yearlyGoalId', '==', goalId));
      const quarterSnapshot = await getDocs(quarterQuery);
      
      for (const quarterDoc of quarterSnapshot.docs) {
        await deleteDoc(doc(window.db, 'allowed_users', userId, 'goals', quarterDoc.id));
      }

      // 年間目標を削除
      await deleteDoc(doc(window.db, 'allowed_users', userId, 'goals', goalId));

      // UIから削除
      const goalContainer = document.querySelector(`[data-goal-id="${goalId}"]`);
      if (goalContainer) {
        goalContainer.remove();
      }

      alert('年間目標と関連するクォーター目標を削除しました');
      
    } catch (error) {
      console.error('年間目標の削除に失敗:', error);
      alert('削除に失敗しました: ' + error.message);
    }
  }

  // マンダラリンクを収集
  collectMandalaLinks(goalId) {
    const linksContainer = document.querySelector(`.mandala-links-container[data-goal-id="${goalId}"]`);
    if (!linksContainer) return [];

    const links = [];
    const linkElements = linksContainer.querySelectorAll('.mandala-link-item');
    
    linkElements.forEach(element => {
      const groupKey = element.dataset.groupKey;
      const itemId = element.dataset.itemId;
      if (groupKey && itemId) {
        links.push({ groupKey, itemId });
      }
    });

    return links;
  }

  // マンダラリンクを追加
  addMandalaLink(goalId, groupKey, itemId, shouldSave = true) {
    console.log('マンダラリンク追加:', { goalId, groupKey, itemId });
    
    const linksContainer = document.querySelector(`.mandala-links-container[data-goal-id="${goalId}"]`);
    if (!linksContainer) {
      console.error('マンダラリンクコンテナが見つかりません:', goalId);
      return;
    }

    // 重複チェック
    const existingLink = linksContainer.querySelector(`[data-group-key="${groupKey}"][data-item-id="${itemId}"]`);
    if (existingLink) {
      console.log('既に存在するマンダラリンクです');
      alert(`マンダラ項目 ${groupKey}-${itemId} は既に関連付けられています`);
      return;
    }

    // マンダラデータからテキストを取得
    const mandalaKey = `${groupKey}-${itemId}`;
    const mandalaText = this.mandalaData[mandalaKey] || mandalaKey;

    // リンク要素を作成
    const linkElement = document.createElement('div');
    linkElement.className = 'mandala-link-item';
    linkElement.dataset.groupKey = groupKey;
    linkElement.dataset.itemId = itemId;
    
    linkElement.innerHTML = `
      <span class="mandala-link-text">🔗 ${mandalaText}</span>
      <span class="mandala-link-id">(${mandalaKey})</span>
      <button class="remove-mandala-link-btn" onclick="window._localYearlyGoalsManager.removeMandalaLink('${goalId}', '${groupKey}', '${itemId}')">
        ❌
      </button>
    `;

    linksContainer.appendChild(linkElement);

    if (shouldSave) {
      this.saveYearlyGoal(goalId);
      
      // クォーター側のマンダラ表示を更新（新しいマンダラ項目が追加されたため）
      const quartersList = document.querySelector(`.quarter-goals-list[data-goal-id="${goalId}"]`);
      if (quartersList) {
        const quarterItems = quartersList.querySelectorAll('.quarter-goal-item');
        quarterItems.forEach(quarterItem => {
          const quarterId = quarterItem.dataset.quarterId;
          this.quartersManager.displayYearlyMandalaItemsInQuarter(quarterId, goalId);
        });
      }
    }
  }

  // マンダラリンクを削除
  removeMandalaLink(goalId, groupKey, itemId) {
    const linkElement = document.querySelector(
      `.mandala-links-container[data-goal-id="${goalId}"] [data-group-key="${groupKey}"][data-item-id="${itemId}"]`
    );
    
    if (linkElement) {
      linkElement.remove();
      this.saveYearlyGoal(goalId);
      
      // クォーター側のマンダラ表示を更新（マンダラ項目が削除されたため）
      const quartersList = document.querySelector(`.quarter-goals-list[data-goal-id="${goalId}"]`);
      if (quartersList) {
        const quarterItems = quartersList.querySelectorAll('.quarter-goal-item');
        quarterItems.forEach(quarterItem => {
          const quarterId = quarterItem.dataset.quarterId;
          this.quartersManager.displayYearlyMandalaItemsInQuarter(quarterId, goalId);
        });
      }
    }
  }

  // マンダラ選択モーダルを表示（年間目標用）
  showYearlyMandalaSelectionModal(goalId) {
    console.log('[showYearlyMandalaSelectionModal] START - goalId:', goalId);
    console.log('[showYearlyMandalaSelectionModal] mChartItems:', this.mChartItems);
    console.log('[showYearlyMandalaSelectionModal] mandalaData keys:', Object.keys(this.mandalaData));

    const availableOptions = this.mChartItems.map(item => ({
      key: item.value,
      text: item.text,
      groupKey: item.value.split('-')[0],
      itemId: item.value.split('-')[1]
    }));

    console.log('[showYearlyMandalaSelectionModal] availableOptions:', availableOptions);

    if (availableOptions.length === 0) {
      alert('マンダラ項目が見つかりません。\n先にマンダラチャートを作成してください。');
      return;
    }

    // ツリービューと詳細表示を判定
    const isTreeView = document.querySelector(`.yearly-goal-tree-container[data-goal-id="${goalId}"]`) !== null;
    console.log('[showYearlyMandalaSelectionModal] isTreeView:', isTreeView);

    this.showMandalaSelectionModal(goalId, availableOptions, (selected) => {
      console.log('[showYearlyMandalaSelectionModal] Selected:', selected);
      if (isTreeView) {
        // ツリービュー用：Firestore経由で保存
        this.addTreeYearlyMandalaLink(goalId, selected.groupKey, selected.itemId);
      } else {
        // 詳細表示用：DOM操作で保存
        this.addMandalaLink(goalId, selected.groupKey, selected.itemId, true);
      }
    });
  }

  // ツリービュー用：年間目標にマンダラリンクを追加
  async addTreeYearlyMandalaLink(goalId, groupKey, itemId) {
    try {
      if (!window.firebaseAuth?.currentUser) {
        console.warn('User not logged in');
        return;
      }

      const mandalaKey = `${groupKey}-${itemId}`;

      // Firestoreからマンダラリンクを取得
      const { doc, getDoc } = this.getFirebaseRefs();
      const goalRef = doc(
        window.db,
        'allowed_users',
        window.firebaseAuth.currentUser.uid,
        'goals',
        goalId
      );

      const docSnap = await getDoc(goalRef);
      const mandalaLinks = docSnap?.data()?.mandalaLinks || [];

      // 重複チェック
      if (mandalaLinks.some(link => link.groupKey === groupKey && link.itemId === itemId)) {
        alert(`${mandalaKey} は既に関連付けられています`);
        return;
      }

      // 新しいマンダラリンクを追加
      mandalaLinks.push({ groupKey, itemId });

      // Firestoreに保存
      await this.saveYearlyMandalaLinks(goalId, mandalaLinks);

      // DOM更新
      const mandalaContainer = document.querySelector(`.tree-mandala-links-container[data-goal-id="${goalId}"]`);
      if (mandalaContainer) {
        // 空メッセージがあれば削除
        const emptyMsg = mandalaContainer.querySelector('div[style*="color: #999"]');
        if (emptyMsg) emptyMsg.remove();

        // 新しいマンダラリンク要素を作成
        const mandalaText = this.mChartItems.find(item => item.value === mandalaKey)?.text || mandalaKey;
        const linkElement = document.createElement('div');
        linkElement.className = 'tree-mandala-link-item';
        linkElement.dataset.groupKey = groupKey;
        linkElement.dataset.itemId = itemId;
        linkElement.style.cssText = 'font-size: 0.9em; margin: 4px 0; padding: 4px 8px; background: #fff3cd; border-radius: 3px; display: flex; justify-content: space-between; align-items: center;';
        
        linkElement.innerHTML = `
          <span>🔗 ${mandalaKey}: ${mandalaText}</span>
          <button class="tree-remove-mandala-btn" style="font-size: 0.8em; padding: 2px 6px; background: #e74c3c; color: white; border: none; border-radius: 2px; cursor: pointer;">
            ❌
          </button>
        `;

        const removeBtn = linkElement.querySelector('.tree-remove-mandala-btn');
        removeBtn.addEventListener('click', async () => {
          const updatedLinks = mandalaLinks.filter(link => 
            !(link.groupKey === groupKey && link.itemId === itemId)
          );
          
          await this.saveYearlyMandalaLinks(goalId, updatedLinks);
          linkElement.remove();
          
          // 削除後にコンテナが空になったら、空メッセージを表示
          if (mandalaContainer.children.length === 0) {
            mandalaContainer.innerHTML = '<div style="color: #999; font-size: 0.9em;">マンダラ項目が関連付けられていません</div>';
          }
        });

        mandalaContainer.appendChild(linkElement);
      }

      console.log('[addTreeYearlyMandalaLink] Added:', { goalId, groupKey, itemId });
    } catch (error) {
      console.error('[addTreeYearlyMandalaLink] Error:', error);
      alert('マンダラリンクの追加に失敗しました');
    }
  }

  // マンダラ選択モーダル（プルダウン形式）
  showMandalaSelectionModal(targetId, options, onSelect) {
    console.log('[showMandalaSelectionModal] START - targetId:', targetId, 'options:', options);
    
    const modal = document.createElement('div');
    modal.className = 'selection-modal';
    modal.innerHTML = `
      <div class="selection-modal-content">
        <div class="selection-modal-header">
          <h3>🔗 マンダラ項目を選択</h3>
          <button class="selection-modal-close" onclick="this.closest('.selection-modal').remove()">✕</button>
        </div>
        <div class="selection-modal-body">
          <label for="mandala-select">関連付けるマンダラ項目を選択してください：</label>
          <select id="mandala-select" class="selection-dropdown">
            <option value="">-- 選択してください --</option>
            ${options.map(opt => {
              const isMain = /-0$/.test(opt.key);
              return `<option value="${opt.key}" data-group-key="${opt.groupKey}" data-item-id="${opt.itemId}"${isMain ? ' disabled style="color:#888;background:#f5f5f5;"' : ''}>${opt.key}: ${opt.text}${isMain ? '（選択不可）' : ''}</option>`;
            }).join('')}
          </select>
          <div class="selection-modal-actions">
            <button class="btn-cancel" onclick="this.closest('.selection-modal').remove()">キャンセル</button>
            <button class="btn-select" onclick="window._localYearlyGoalsManager.handleMandalaSelection('${targetId}', this)">選択</button>
          </div>
        </div>
      </div>
    `;
    
    console.log('[showMandalaSelectionModal] Modal HTML created, appending to body');
    document.body.appendChild(modal);
    console.log('[showMandalaSelectionModal] Modal appended');
    
    modal._onSelect = onSelect;
    
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        modal.remove();
      }
    });
  }

  // マンダラ選択の処理
  handleMandalaSelection(targetId, button) {
    console.log('[handleMandalaSelection] START - targetId:', targetId);
    
    const modal = button.closest('.selection-modal');
    const select = modal.querySelector('#mandala-select');
    const selectedOption = select.options[select.selectedIndex];
    
    console.log('[handleMandalaSelection] selectedOption:', selectedOption.value);
    
    if (selectedOption.value) {
      const selected = {
        key: selectedOption.value,
        groupKey: selectedOption.dataset.groupKey,
        itemId: selectedOption.dataset.itemId,
        text: selectedOption.textContent.split(': ')[1]
      };
      
      console.log('[handleMandalaSelection] Calling onSelect:', selected);
      modal._onSelect(selected);
      modal.remove();
    } else {
      alert('項目を選択してください');
    }
  }

  // ガイドエリアを確保
  ensureQuarterGuideExists(yearlyGoalId) {
    console.log('[ensureQuarterGuideExists] START - yearlyGoalId:', yearlyGoalId, 'mode:', this.mode);
    const quartersList = document.querySelector(`.quarter-goals-list[data-goal-id="${yearlyGoalId}"]`);
    console.log('[ensureQuarterGuideExists] quartersList found:', !!quartersList);
    if (!quartersList) {
      console.log('[ensureQuarterGuideExists] quartersList not found, returning');
      return;
    }

    let guideElement = quartersList.querySelector('.quarter-guide');
    console.log('[ensureQuarterGuideExists] existing guideElement found:', !!guideElement);
    
    if (!guideElement) {
      guideElement = document.createElement('div');
      guideElement.className = 'quarter-guide';
      console.log('[ensureQuarterGuideExists] Created new guideElement');

      const storageKey = `quarterGuideVisible_${yearlyGoalId}`;
      const dsKey = `guide_${yearlyGoalId}`;
      let isVisible = true;
      try {
        const stored = localStorage.getItem(storageKey);
        if (stored !== null) isVisible = stored === 'true';
      } catch (e) {
        console.log('[ensureQuarterGuideExists] localStorage error:', e);
      }

      console.log('[ensureQuarterGuideExists] isVisible:', isVisible, 'mode:', this.mode, 'displaySettings[' + dsKey + ']:', this.displaySettings[dsKey]);
      
      if (this.mode === 'guide') {
        if (this.displaySettings[dsKey] === false) isVisible = false;
        console.log('[ensureQuarterGuideExists] Mode is "guide", isVisible after displaySettings check:', isVisible);
        
        const initialContent = '初期化中...';
        console.log('[ensureQuarterGuideExists] Setting initial content:', initialContent);
        
        guideElement.innerHTML = `
          <div class="guide-header" style="display:flex;align-items:center;justify-content:space-between;gap:1rem;">
            <span>📖 操作ガイド・状況確認</span>
            <button type="button" class="guide-toggle-btn" style="font-size:0.9em;padding:2px 10px;border-radius:6px;border:1px solid #d68910;background:#fffbe6;color:#d68910;cursor:pointer;">
              ${isVisible ? '非表示' : '表示'}
            </button>
          </div>
          <div class="guide-content">
            ${initialContent}
          </div>
        `;
        guideElement.style.display = isVisible ? 'block' : 'none';
        console.log('[ensureQuarterGuideExists] Set display:', guideElement.style.display);
      } else {
        console.log('[ensureQuarterGuideExists] Mode is not "guide" (mode=' + this.mode + '), setting empty');
        guideElement.innerHTML = '';
        guideElement.style.display = 'none';
      }
      
      quartersList.insertBefore(guideElement, quartersList.firstChild);
      console.log('[ensureQuarterGuideExists] Inserted guideElement as first child');

      const toggleBtn = guideElement.querySelector('.guide-toggle-btn');
      console.log('[ensureQuarterGuideExists] toggleBtn found:', !!toggleBtn);
      if (toggleBtn) {
        toggleBtn.addEventListener('click', async () => {
          const nowVisible = guideElement.style.display !== 'none';
          guideElement.style.display = nowVisible ? 'none' : 'block';
          toggleBtn.textContent = nowVisible ? '表示' : '非表示';
          this.displaySettings[dsKey] = !nowVisible;
          await this.saveUserSettings();
          console.log('[ensureQuarterGuideExists] Toggle clicked, new visibility:', !nowVisible);
        });
      }
    }
    console.log('[ensureQuarterGuideExists] END');
  }

  // ガイド内容を更新
  async updateQuarterGuide(yearlyGoalId) {
    console.log('[updateQuarterGuide] START - yearlyGoalId:', yearlyGoalId);
    console.log('[updateQuarterGuide] Current call stack timing info');
    const guideElement = document.querySelector(`.quarter-goals-list[data-goal-id="${yearlyGoalId}"] .quarter-guide .guide-content`);
    console.log('[updateQuarterGuide] guideElement found:', !!guideElement);
    if (!guideElement) {
      console.log('[updateQuarterGuide] guideElement not found, returning early');
      return;
    }
    
    // 最も重要：Firestoreのデータと比較
    console.log('[updateQuarterGuide] === CRITICAL: Checking Firestore data ===');
    try {
      const goalRef = db.collection('users').doc(this.userId).collection('goals').doc(yearlyGoalId);
      const quarterGoalsRef = goalRef.collection('quarterGoals');
      const snapshot = await quarterGoalsRef.get();
      console.log('[updateQuarterGuide] Firestore quarterGoals count:', snapshot.docs.length);
      snapshot.docs.forEach(doc => {
        console.log('[updateQuarterGuide]   Doc:', doc.id, '- data:', doc.data());
      });
    } catch (e) {
      console.log('[updateQuarterGuide] Error reading Firestore:', e);
    }

    const yearlyMandalaLinks = this.collectMandalaLinks(yearlyGoalId);
    console.log('[updateQuarterGuide] yearlyMandalaLinks:', yearlyMandalaLinks, 'length:', yearlyMandalaLinks.length);
    
    const quartersList = document.querySelector(`.quarter-goals-list[data-goal-id="${yearlyGoalId}"]`);
    console.log('[updateQuarterGuide] quartersList found:', !!quartersList);
    if (!quartersList) {
      console.log('[updateQuarterGuide] quartersList not found, returning early');
      return;
    }

    const quarterItems = quartersList.querySelectorAll('.quarter-goal-item');
    console.log('[updateQuarterGuide] quarterItems count:', quarterItems.length);
    console.log('[updateQuarterGuide] quartersList.children count:', quartersList.children.length);
    
    // Debug: quarterListの中身を確認
    const allChildren = Array.from(quartersList.children);
    console.log('[updateQuarterGuide] quartersList children:', allChildren.map(el => ({
      className: el.className,
      quarterId: el.dataset?.quarterId,
      tag: el.tagName
    })));
    
    const usedMandalaKeys = new Set();
    
    quarterItems.forEach((quarterItem, idx) => {
      const quarterId = quarterItem.dataset.quarterId;
      const mandalaLinks = this.quartersManager.collectQuarterMandalaLinks(quarterId);
      console.log(`[updateQuarterGuide] quarterItem[${idx}] quarterId:`, quarterId, 'mandalaLinks count:', mandalaLinks.length);
      console.log(`[updateQuarterGuide]   mandalaLinks detail:`, mandalaLinks);
      mandalaLinks.forEach(link => {
        usedMandalaKeys.add(`${link.groupKey}-${link.itemId}`);
      });
    });

    console.log('[updateQuarterGuide] usedMandalaKeys:', Array.from(usedMandalaKeys));
    console.log('[updateQuarterGuide] Comparison - yearlyMandalaLinks vs usedMandalaKeys:');
    yearlyMandalaLinks.forEach(link => {
      const key = `${link.groupKey}-${link.itemId}`;
      const isUsed = usedMandalaKeys.has(key);
      console.log(`  ${key}: used=${isUsed}`);
    });

    const unusedMandalaItems = yearlyMandalaLinks.filter(link => {
      const mandalaKey = `${link.groupKey}-${link.itemId}`;
      return !usedMandalaKeys.has(mandalaKey);
    });

    console.log('[updateQuarterGuide] unusedMandalaItems:', unusedMandalaItems, 'count:', unusedMandalaItems.length);

    let guideContent = '';
    if (yearlyMandalaLinks.length > 0) {
      // ✅ 色分けで識別可能になったため、件数表示は不要
      // 未選択項目がある場合も完成時も、ガイドは非表示
      guideContent = '';  // ガイドセクション全体を非表示
    } else {
      guideContent = `
        <div class="guide-section info">
          <p style="margin: 0; font-size: 0.85rem;">💡 年間目標でマンダラ項目を設定すると、ここに表示されます</p>
        </div>
      `;
    }
    console.log('[updateQuarterGuide] Final guideContent:', guideContent);
    console.log('[updateQuarterGuide] Setting innerHTML on guideElement');
    guideElement.innerHTML = guideContent;
    console.log('[updateQuarterGuide] END - innerHTML updated');
  }

  // クォーター用マンダラ選択モーダル
  async showQuarterMandalaSelectionModal(quarterId, yearlyGoalId) {
    const yearlyMandalaLinks = this.collectMandalaLinks(yearlyGoalId);
    
    if (yearlyMandalaLinks.length === 0) {
      alert('年間目標でマンダラ項目が設定されていません。\n先に年間目標でマンダラ項目を関連付けてください。');
      return;
    }

    const availableOptions = yearlyMandalaLinks.map(link => {
      const mandalaKey = `${link.groupKey}-${link.itemId}`;
      const mandalaText = this.mandalaData[mandalaKey] || mandalaKey;
      return {
        key: mandalaKey,
        text: mandalaText,
        groupKey: link.groupKey,
        itemId: link.itemId
      };
    });

    this.showMandalaSelectionModal(quarterId, availableOptions, (selected) => {
      this.quartersManager.addQuarterMandalaLinkDirect(quarterId, selected.groupKey, selected.itemId);
      this.updateQuarterGuide(yearlyGoalId);
    });
  }

  // クォーター用習慣選択モーダル
  async showQuarterHabitSelectionModal(quarterId) {
    try {
      let trackerFlagItems = [];
      if (window.firebaseAuth?.currentUser) {
        const { collection, getDocs } = this.getFirebaseRefs();
        const mChartRef = collection(window.db, "allowed_users", window.firebaseAuth.currentUser.uid, "mChart");
        const mChartSnapshot = await getDocs(mChartRef);
        mChartSnapshot.forEach(doc => {
          const data = doc.data();
          if (data.trackerFlag === true) {
            trackerFlagItems.push({
              id: doc.id,
              name: data.title || data.text || doc.id,
              isHabitTarget: true
            });
          }
        });
      }

      // オプションをソート
      trackerFlagItems.sort((a, b) => {
        return a.name.localeCompare(b.name, 'ja');
      });

      // クォーター目標に紐づいているマンダラ項目を取得
      const goalsList = document.getElementById('yearlyGoalsList');
      const quarterItem = goalsList.querySelector(`.tree-quarter-item[data-quarter-id="${quarterId}"]`);
      let mandalaOptions = [];

      if (quarterItem) {
        const mandalaContainer = quarterItem.querySelector(`.tree-quarter-mandala-links-container[data-quarter-id="${quarterId}"]`);
        if (mandalaContainer) {
          const mandalaLinks = Array.from(mandalaContainer.querySelectorAll('.tree-quarter-mandala-link-item')).map(el => ({
            groupKey: el.dataset.groupKey,
            itemId: el.dataset.itemId
          }));

          mandalaOptions = mandalaLinks.map(link => {
            const mandalaKey = `${link.groupKey}-${link.itemId}`;
            const mandalaText = this.mChartItems.find(item => item.value === mandalaKey)?.text || mandalaKey;
            return {
              id: mandalaKey,
              name: mandalaText,
              groupKey: link.groupKey,
              itemId: link.itemId
            };
          });
        }
      }

      if (trackerFlagItems.length === 0 && mandalaOptions.length === 0) {
        alert('習慣項目が見つかりません。\n先にマンダラ項目を関連付けるか、習慣トラッカーを作成してください。');
        return;
      }

      this.showHabitSelectionModal(quarterId, trackerFlagItems, (selected) => {
        this.addTreeQuarterHabitLink(quarterId, selected.id, selected.name);
      }, false, mandalaOptions);
    } catch (error) {
      console.error('習慣項目選択でエラー:', error);
      alert('習慣項目の選択に失敗しました');
    }
  }

  // ツリービュー用：クォーターに習慣リンクを追加
  async addTreeQuarterHabitLink(quarterId, habitId, habitName) {
    try {
      const goalsList = document.getElementById('yearlyGoalsList');
      const habitsList = goalsList.querySelector(`.tree-habits-list[data-quarter-id="${quarterId}"]`);
      
      if (!habitsList) {
        console.error('習慣リストが見つかりません:', quarterId);
        return;
      }

      // 重複チェック
      const existingLink = habitsList.querySelector(`[data-habit-id="${habitId}"]`);
      if (existingLink) {
        alert('既に追加されている習慣です');
        return;
      }

      // UI に追加
      const habitElement = document.createElement('div');
      habitElement.className = 'tree-habit-link-item';
      habitElement.dataset.habitId = habitId;
      habitElement.style.cssText = 'font-size: 0.9em; margin: 4px 0; padding: 4px 8px; background: #ecf0f1; border-radius: 3px; display: flex; justify-content: space-between; align-items: center;';
      
      habitElement.innerHTML = `
        <span>🎯 ${habitName}</span>
        <button class="tree-remove-habit-btn" style="font-size: 0.8em; padding: 2px 6px; background: #e74c3c; color: white; border: none; border-radius: 2px; cursor: pointer;">
          ❌
        </button>
      `;
      
      const removeBtn = habitElement.querySelector('.tree-remove-habit-btn');
      removeBtn.addEventListener('click', async () => {
        habitElement.remove();
        await this.saveTreeQuarterData(quarterId, null);
      });
      
      habitsList.appendChild(habitElement);

      // Firestore に保存
      await this.saveTreeQuarterData(quarterId, null);
      console.log('✅ 習慣リンクを追加しました:', habitId);

    } catch (error) {
      console.error('習慣リンク追加エラー:', error);
      alert('習慣の追加に失敗しました');
    }
  }

  // 習慣選択モーダル
  showHabitSelectionModal(quarterId, options, onSelect = null, showTypeLabel = false, mandalaOptions = []) {
    // オプションを名前でソート（昇順）
    const sortedOptions = [...options].sort((a, b) => {
      return a.name.localeCompare(b.name, 'ja');
    });
    
    const modal = document.createElement('div');
    modal.className = 'selection-modal';
    modal.innerHTML = `
      <div class="selection-modal-content">
        <div class="selection-modal-header">
          <h3>🎯 習慣項目を選択</h3>
          <button class="selection-modal-close" onclick="this.closest('.selection-modal').remove()">✕</button>
        </div>
        <div class="selection-modal-body">
          <label for="habit-select">関連付ける習慣項目を選択してください：</label>
          <select id="habit-select" class="selection-dropdown">
            <option value="">-- 選択してください --</option>
            ${sortedOptions.map(opt => {
              let label = `${opt.id}: ${opt.name}`;
              if (showTypeLabel) {
                if (opt.isMandalaItem) label += '（クォーター目標のマンダラ項目由来）';
                else if (opt.isHabitTarget) label += '（習慣トラッカー対象）';
              }
              return `<option value="${opt.id}" data-name="${opt.name}">${label}</option>`;
            }).join('')}
          </select>
          <div class="selection-modal-actions">
            <button class="btn-cancel" onclick="this.closest('.selection-modal').remove()">キャンセル</button>
            <button class="btn-select" onclick="window._localYearlyGoalsManager.handleHabitSelection('${quarterId}', this)">選択</button>
            ${mandalaOptions.length > 0 ? `<button class="btn-create" style="background: #f39c12;" onclick="window._localYearlyGoalsManager.handleHabitCreate('${quarterId}', this)">新規作成</button>` : ''}
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    
    modal._onSelect = onSelect || ((selected) => {
      this.quartersManager.addQuarterHabitLinkDirect(quarterId, selected.id, selected.name);
    });
    modal._mandalaOptions = mandalaOptions;
    modal._quarterId = quarterId;

    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        modal.remove();
      }
    });
  }

  // 習慣選択の処理
  handleHabitSelection(quarterId, button) {
    const modal = button.closest('.selection-modal');
    const select = modal.querySelector('#habit-select');
    const selectedOption = select.options[select.selectedIndex];
    
    if (selectedOption.value) {
      const selected = {
        id: selectedOption.value,
        name: selectedOption.dataset.name
      };
      
      modal._onSelect(selected);
      modal.remove();
    } else {
      alert('項目を選択してください');
    }
  }

  // 習慣新規作成の処理（モーダルから）
  async handleHabitCreate(quarterId, button) {
    try {
      const modal = button.closest('.selection-modal');
      const mandalaOptions = modal._mandalaOptions || [];

      if (mandalaOptions.length === 0) {
        alert('新規作成するには、マンダラ項目が関連付けられていることが必要です');
        return;
      }

      // 複数のマンダラ項目がある場合は選択させる
      let selectedMandalaId = null;
      
      if (mandalaOptions.length === 1) {
        selectedMandalaId = mandalaOptions[0].id;
      } else {
        // 複数の場合、ユーザーに選択させる
        const mandalaList = mandalaOptions.map(opt => `${opt.id}: ${opt.name}`).join('\n');
        const selectedText = prompt(
          `複数のマンダラ項目が関連付けられています。新規習慣をどのマンダラ項目の下に作成しますか？\n\n${mandalaList}\n\n例：2-2`,
          mandalaOptions[0].id
        );
        
        if (!selectedText) return; // キャンセル
        
        // 選択されたマンダラIDを確認
        selectedMandalaId = mandalaOptions.find(opt => opt.id === selectedText.trim())?.id;
        if (!selectedMandalaId) {
          alert('選択されたマンダラ項目が見つかりません');
          return;
        }
      }

      // 簡易的な新規習慣作成フォーム
      const habitName = prompt('新規習慣の名前を入力してください：');
      if (!habitName) return;

      // 既存の習慣をすべて確認して、親マンダラIDで始まるものを検索
      const { collection, getDocs } = this.getFirebaseRefs();
      const mChartRef = collection(window.db, "allowed_users", window.firebaseAuth.currentUser.uid, "mChart");
      const mChartSnapshot = await getDocs(mChartRef);
      
      let nextNumber = 1;
      mChartSnapshot.forEach(doc => {
        const habitId = doc.id;
        // 親マンダラIDの一段下かチェック: 例「2-2-1」は「2-2」の子
        const match = habitId.match(new RegExp(`^${selectedMandalaId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-(\\d+)$`));
        if (match) {
          const num = parseInt(match[1]);
          nextNumber = Math.max(nextNumber, num + 1);
        }
      });

      const finalId = `${selectedMandalaId}-${nextNumber}`;
      const confirmCreate = confirm(`新規習慣を作成します\n\n名前：${habitName}\nID：${finalId}\n\n※IDは後から編集できます`);
      if (!confirmCreate) return;

      // Firestoreに新規習慣を追加（指定されたIDで作成）
      const { doc, setDoc, serverTimestamp, getDoc } = this.getFirebaseRefs();

      // quarterドキュメントから親マンダラ名を取得
      const quarterRef = doc(window.db, 'allowed_users', window.firebaseAuth.currentUser.uid, 'goals', quarterId);
      const quarterDoc = await getDoc(quarterRef);
      const quarterData = quarterDoc.data() || {};
      
      // 選択されたマンダラ項目の親マンダラ名を取得
      const parentMandalaItem = this.mChartItems.find(item => item.value === selectedMandalaId);
      const parentName = parentMandalaItem?.text || selectedMandalaId;

      const newHabitData = {
        id: finalId,
        parentId: selectedMandalaId,
        color: '#ffffff',
        title: habitName,
        text: habitName,
        trackerFlag: true,
        aggregationType: 'symbols',
        type: '',
        checkinTiming: ['morning', 'evening', 'night'],
        createdAt: serverTimestamp(),
        createdFrom: 'quarter_goals',
        description: '',
        habitTarget: true,
        inputType: 'symbols',
        isHabit: true,
        monitoringType: 'weekly',
        parentName: parentName,
        quarterId: quarterId,
        category: 'implementation',
        linkedMandalaItems: [selectedMandalaId]
      };

      // setDocを使用して、指定されたIDでドキュメントを作成
      const docRef = doc(mChartRef, finalId);
      await setDoc(docRef, newHabitData);
      console.log('✅ 新規習慣を作成:', finalId, newHabitData);

      // クォーターに紐づけ
      await this.addTreeQuarterHabitLink(quarterId, finalId, habitName);
      
      modal.remove();
      alert(`✅ 習慣「${habitName}」を作成し、クォーターに紐づけました\nID: ${finalId}`);
    } catch (error) {
      console.error('[handleHabitCreate] Error:', error);
      alert('習慣の作成に失敗しました');
    }
  }

  // 習慣項目新規登録モーダルを表示
  async showHabitCreateModal(quarterId) {
    try {
      if (!window.firebaseAuth?.currentUser) {
        alert('ログインしてください');
        return;
      }

      // クォーターに紐づいているマンダラ項目を取得
      const mandalaLinks = this.quartersManager.collectQuarterMandalaLinks(quarterId);
      const mandalaOptions = mandalaLinks.map(link => {
        const mandalaKey = `${link.groupKey}-${link.itemId}`;
        const mandalaText = this.mandalaData[mandalaKey] || mandalaKey;
        return {
          id: mandalaKey,
          name: mandalaText,
          groupKey: link.groupKey,
          itemId: link.itemId
        };
      });

      const { collection, addDoc, serverTimestamp, doc, setDoc, getDoc } = this.getFirebaseRefs();
      
      // 新規習慣登録モーダルを表示
      showHabitCreateModal({
        mandalaOptions: mandalaOptions,
        onSave: async (formData) => {
          try {
            // 新規習慣項目をmChartに作成
            const mChartRef = collection(window.db, 'allowed_users', window.firebaseAuth.currentUser.uid, 'mChart');
            
            // ログ種別に応じてaggregationTypeを設定
            let aggregationType = '';
            let aggregationConfig = {};
            
            if (formData.logConfig.type === 'symbols') {
              aggregationType = 'symbols';
            } else if (formData.logConfig.type === 'integer') {
              aggregationType = 'integer';
              aggregationConfig.unit = formData.logConfig.unit || '';
            } else if (formData.logConfig.type === 'decimal') {
              aggregationType = 'decimal';
              aggregationConfig.unit = formData.logConfig.unit || '';
            } else if (formData.logConfig.type === 'choices') {
              aggregationType = 'choices';
              aggregationConfig.choices = formData.logConfig.choices || [];
            }
            
            const newHabitData = {
              title: formData.title,
              text: formData.title,
              trackerFlag: true,
              aggregationType: aggregationType,
              ...aggregationConfig,
              checkinTiming: formData.checkinTiming,
              isPrivate: false,
              createdAt: serverTimestamp(),
              type: 'custom'
            };
            
            const docRef = await addDoc(mChartRef, newHabitData);
            console.log('✅ 新規習慣項目を作成:', docRef.id, newHabitData);
            
            // 選択されたマンダラ項目との紐付けをmChartに記録
            if (formData.mandalaItems && formData.mandalaItems.length > 0) {
              const habitRef = doc(window.db, 'allowed_users', window.firebaseAuth.currentUser.uid, 'mChart', docRef.id);
              const linkedMandalaKeys = formData.mandalaItems.map(item => item.id);
              await setDoc(habitRef, { linkedMandalaItems: linkedMandalaKeys }, { merge: true });
              console.log('✅ マンダラ項目との紐付けを記録:', linkedMandalaKeys);
            }
            
            // クォーターに紐づけ
            if (quarterId) {
              await this.quartersManager.addQuarterHabitLinkDirect(
                quarterId,
                docRef.id,
                formData.title
              );
            }
            
            alert(`✅ 習慣項目「${formData.title}」を作成しました`);
          } catch (error) {
            console.error('習慣項目作成エラー:', error);
            alert('習慣項目の作成に失敗しました');
          }
        }
      });
    } catch (error) {
      console.error('習慣新規登録モーダルエラー:', error);
      alert('習慣新規登録モーダルを開くのに失敗しました');
    }
  }

  // マンダラ項目に紐づいた習慣のみを表示するモーダル
  async showHabitSelectionForMandalaItem(quarterId, mandalaKey, groupKey, itemId) {
    try {
      // 全ての習慣を取得（trackerFlag=true）
      let allHabits = [];
      if (window.firebaseAuth?.currentUser) {
        const { collection, getDocs } = this.getFirebaseRefs();
        const mChartRef = collection(window.db, "allowed_users", window.firebaseAuth.currentUser.uid, "mChart");
        const mChartSnapshot = await getDocs(mChartRef);
        mChartSnapshot.forEach(doc => {
          const data = doc.data();
          if (data.trackerFlag === true) {
            const linkedMandalaItems = data.linkedMandalaItems || [];
            const habitId = doc.id;
            
            // このマンダラ項目に紐づいた習慣を検索
            // 1. linkedMandalaItems配列に含まれている場合
            // 2. または、習慣IDがマンダラキーで始まる場合（例: 2-2-1, 2-2-2など）
            const isLinkedByArray = linkedMandalaItems.includes(mandalaKey);
            const isLinkedByIdPattern = habitId.startsWith(`${mandalaKey}-`) && habitId.split('-').length === 3;
            
            if (isLinkedByArray || isLinkedByIdPattern) {
              allHabits.push({
                id: doc.id,
                name: data.title || data.text || doc.id,
                isHabitTarget: true,
                linkedMandalaItems: linkedMandalaItems // 紐づけ状態を保持
              });
            }
          }
        });
      }

      // ソート（昇順）
      allHabits.sort((a, b) => {
        return a.name.localeCompare(b.name, 'ja');
      });

      // 既存の習慣がない場合は、新規作成のみ実行
      if (allHabits.length === 0) {
        const confirmCreate = confirm(`このマンダラ項目 (${mandalaKey}) に紐づいた習慣項目が見つかりません。\n\n新規作成しますか？`);
        if (confirmCreate) {
          // 新規作成モーダルを表示
          const mandalaLinks = this.quartersManager.collectQuarterMandalaLinks(quarterId);
          const mandalaOptions = mandalaLinks.map(link => {
            const linkKey = `${link.groupKey}-${link.itemId}`;
            const linkText = this.mandalaData[linkKey] || linkKey;
            return {
              id: linkKey,
              name: linkText,
              groupKey: link.groupKey,
              itemId: link.itemId
            };
          });

          showHabitCreateModal({
            mandalaOptions: mandalaOptions,
            preselectedMandala: mandalaKey,
            onSave: async (formData) => {
              try {
                const { collection, getDocs, query, where, doc, setDoc, serverTimestamp } = this.getFirebaseRefs();
                const mChartRef = collection(window.db, 'allowed_users', window.firebaseAuth.currentUser.uid, 'mChart');
                
                let aggregationType = '';
                let aggregationConfig = {};
                
                if (formData.logConfig.type === 'symbols') {
                  aggregationType = 'symbols';
                } else if (formData.logConfig.type === 'integer') {
                  aggregationType = 'integer';
                  aggregationConfig.unit = formData.logConfig.unit || '';
                } else if (formData.logConfig.type === 'decimal') {
                  aggregationType = 'decimal';
                  aggregationConfig.unit = formData.logConfig.unit || '';
                } else if (formData.logConfig.type === 'choices') {
                  aggregationType = 'choices';
                  aggregationConfig.choices = formData.logConfig.choices || [];
                }

                // マンダラアイテムIDベースのドキュメントIDを生成
                const linkedMandalaItems = (formData.mandalaItems || []).map(item => item.id);
                let habitId;
                
                if (linkedMandalaItems.length > 0 && mandalaKey) {
                  // マンダラアイテムIDをベースに連番を生成（例: 2-2-1, 2-2-2...）
                  
                  // 同じマンダラアイテムにリンクされた習慣を検索
                  const existingHabitsQuery = query(
                    mChartRef,
                    where('linkedMandalaItems', 'array-contains', mandalaKey)
                  );
                  const existingHabitsSnapshot = await getDocs(existingHabitsQuery);
                  
                  // 既存の習慣IDから最大の連番を取得
                  let maxSequence = 0;
                  const prefix = `${mandalaKey}-`;
                  existingHabitsSnapshot.forEach(habitDoc => {
                    const docId = habitDoc.id;
                    if (docId.startsWith(prefix)) {
                      const parts = docId.split('-');
                      if (parts.length === 3) {
                        const sequence = parseInt(parts[2]);
                        if (!isNaN(sequence) && sequence > maxSequence) {
                          maxSequence = sequence;
                        }
                      }
                    }
                  });
                  
                  // 新しい連番を割り当て
                  habitId = `${mandalaKey}-${maxSequence + 1}`;
                  console.log(`[習慣作成] Generated habit ID: ${habitId} (base: ${mandalaKey}, sequence: ${maxSequence + 1})`);
                } else {
                  // マンダラアイテムにリンクされていない場合は、タイムスタンプベースのID
                  habitId = `habit_${Date.now()}`;
                  console.log(`[習慣作成] Generated timestamp-based habit ID: ${habitId}`);
                }

                const habitDocRef = doc(window.db, 'allowed_users', window.firebaseAuth.currentUser.uid, 'mChart', habitId);
                
                await setDoc(habitDocRef, {
                  title: formData.title,
                  text: formData.title,
                  trackerFlag: true,
                  aggregationType: aggregationType,
                  ...aggregationConfig,
                  linkedMandalaItems: linkedMandalaItems,
                  checkinTiming: formData.checkinTiming || [],
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp()
                });

                // クォーターに紐づけ
                if (quarterId) {
                  await this.quartersManager.addQuarterHabitLinkDirect(
                    quarterId,
                    habitId,
                    formData.title
                  );
                }
                
                alert(`✅ 習慣項目「${formData.title}」を作成しました (ID: ${habitId})`);
              } catch (error) {
                console.error('習慣項目作成エラー:', error);
                alert('習慣項目の作成に失敗しました');
              }
            }
          });
        }
        return;
      }

      // 既存の習慣がある場合は、「新規作成」または「既存から選択」メニューを表示
      this.showMandalaHabitActionMenu(quarterId, mandalaKey, groupKey, itemId, allHabits);
    } catch (error) {
      console.error('マンダラ項目の習慣選択でエラー:', error);
      alert('習慣項目の取得に失敗しました。');
    }
  }

  // マンダラ項目用の習慣アクションメニュー（新規作成 or 既存から選択）
  showMandalaHabitActionMenu(quarterId, mandalaKey, groupKey, itemId, existingHabits) {
    const modal = document.createElement('div');
    modal.className = 'action-menu-modal';
    modal.innerHTML = `
      <div class="action-menu-content">
        <div class="action-menu-header">
          <h3>🔗 ${mandalaKey} の習慣を追加</h3>
          <button class="action-menu-close" onclick="this.closest('.action-menu-modal').remove()">✕</button>
        </div>
        <div class="action-menu-body">
          <p>どのような方法で習慣を追加しますか？</p>
          <div class="action-menu-buttons">
            <button class="action-btn action-btn-create" onclick="window._localYearlyGoalsManager.handleCreateNewForMandala('${quarterId}', '${mandalaKey}', '${groupKey}', '${itemId}', this)">
              ✨ 新規作成
            </button>
            <button class="action-btn action-btn-select" onclick="window._localYearlyGoalsManager.handleShowExistingHabitsForMandala('${quarterId}', '${mandalaKey}', this)">
              📋 既存から選択
            </button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    // モーダルのデータを保存
    modal._existingHabits = existingHabits;

    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        modal.remove();
      }
    });
  }

  // マンダラ項目用：新規作成を実行
  handleCreateNewForMandala(quarterId, mandalaKey, groupKey, itemId, button) {
    const modal = button.closest('.action-menu-modal');
    modal.remove();

    // 新規作成モーダルを表示
    const mandalaLinks = this.quartersManager.collectQuarterMandalaLinks(quarterId);
    const mandalaOptions = mandalaLinks.map(link => {
      const linkKey = `${link.groupKey}-${link.itemId}`;
      const linkText = this.mandalaData[linkKey] || linkKey;
      return {
        id: linkKey,
        name: linkText,
        groupKey: link.groupKey,
        itemId: link.itemId
      };
    });

    showHabitCreateModal({
      mandalaOptions: mandalaOptions,
      preselectedMandala: mandalaKey,
      onSave: async (formData) => {
        try {
          const { collection, addDoc, serverTimestamp } = this.getFirebaseRefs();
          const mChartRef = collection(window.db, 'allowed_users', window.firebaseAuth.currentUser.uid, 'mChart');
          
          let aggregationType = '';
          let aggregationConfig = {};
          
          if (formData.logConfig.type === 'symbols') {
            aggregationType = 'symbols';
          } else if (formData.logConfig.type === 'integer') {
            aggregationType = 'integer';
            aggregationConfig.unit = formData.logConfig.unit || '';
          } else if (formData.logConfig.type === 'decimal') {
            aggregationType = 'decimal';
            aggregationConfig.unit = formData.logConfig.unit || '';
          } else if (formData.logConfig.type === 'choices') {
            aggregationType = 'choices';
            aggregationConfig.choices = formData.logConfig.choices || [];
          }

          const docRef = await addDoc(mChartRef, {
            title: formData.title,
            text: formData.title,
            trackerFlag: true,
            aggregationType: aggregationType,
            ...aggregationConfig,
            linkedMandalaItems: (formData.mandalaItems || []).map(item => item.id),
            checkinTiming: formData.checkinTiming || [],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          });

          // クォーターに紐づけ
          if (quarterId) {
            await this.quartersManager.addQuarterHabitLinkDirect(
              quarterId,
              docRef.id,
              formData.title
            );
          }
          
          alert(`✅ 習慣項目「${formData.title}」を作成しました`);
        } catch (error) {
          console.error('習慣項目作成エラー:', error);
          alert('習慣項目の作成に失敗しました');
        }
      }
    });
  }

  // マンダラ項目用：既存の習慣から選択
  handleShowExistingHabitsForMandala(quarterId, mandalaKey, button) {
    const actionModal = button.closest('.action-menu-modal');
    const existingHabits = actionModal._existingHabits;
    actionModal.remove();

    // 選択モーダルを表示
    const modal = document.createElement('div');
    modal.className = 'selection-modal';
    modal.innerHTML = `
      <div class="selection-modal-content">
        <div class="selection-modal-header">
          <h3>🔗 ${mandalaKey} - 習慣を選択</h3>
          <button class="selection-modal-close" onclick="this.closest('.selection-modal').remove()">✕</button>
        </div>
        <div class="selection-modal-body">
          <label for="habit-select">習慣項目を選択してください：</label>
          <select id="habit-select" class="selection-dropdown">
            <option value="">-- 選択してください --</option>
            ${existingHabits.map(habit => {
              // 紐づけ状態を確認
              const isCurrentlyLinked = habit.linkedMandalaItems && habit.linkedMandalaItems.includes(mandalaKey);
              const statusText = isCurrentlyLinked ? '' : ' ⚠️ (紐づけ解除済み)';
              return `<option value="${habit.id}" data-name="${habit.name}" data-linked="${isCurrentlyLinked}">${habit.id}: ${habit.name}${statusText}</option>`;
            }).join('')}
          </select>
          <div id="habitLinkWarning" style="display: none; margin-top: 1rem; padding: 0.75rem; background: #fff3cd; border: 1px solid #ffc107; border-radius: 4px; color: #856404; font-size: 0.9rem;">
            ⚠️ この習慣は現在マンダラ項目「${mandalaKey}」との紐づけが解除されています。<br>
            選択すると、四半期目標に追加されますが、マンダラ項目との紐づけは自動的には復元されません。<br>
            必要に応じて習慣の編集から紐づけを追加してください。
          </div>
          <div class="selection-modal-actions">
            <button class="btn-cancel" onclick="this.closest('.selection-modal').remove()">キャンセル</button>
            <button class="btn-select" onclick="window._localYearlyGoalsManager.handleHabitSelectionForMandala('${quarterId}', '${mandalaKey}', this)">選択</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    // セレクトボックスの変更時に警告を表示
    const select = modal.querySelector('#habit-select');
    const warning = modal.querySelector('#habitLinkWarning');
    select.addEventListener('change', () => {
      const selectedOption = select.options[select.selectedIndex];
      const isLinked = selectedOption?.dataset?.linked === 'true';
      warning.style.display = isLinked ? 'none' : 'block';
    });

    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        modal.remove();
      }
    });
  }

  // マンダラ項目の習慣選択を処理
  async handleHabitSelectionForMandala(quarterId, mandalaKey, button) {
    const modal = button.closest('.selection-modal');
    const select = modal.querySelector('#habit-select');
    const selectedHabitId = select.value;
    const selectedHabitName = select.options[select.selectedIndex]?.dataset?.name || '';
    const isLinked = select.options[select.selectedIndex]?.dataset?.linked === 'true';

    if (!selectedHabitId) {
      alert('習慣項目を選択してください。');
      return;
    }

    // 紐づけが解除されている場合、復元するか確認
    if (!isLinked) {
      const shouldRelink = confirm(
        `習慣「${selectedHabitName}」はマンダラ項目「${mandalaKey}」との紐づけが解除されています。\n\n` +
        `紐づけを復元しますか？\n\n` +
        `「OK」: 紐づけを復元して四半期目標に追加\n` +
        `「キャンセル」: 紐づけは復元せず、四半期目標のみに追加`
      );

      if (shouldRelink) {
        try {
          // Firestoreで習慣の紐づけを更新
          const { doc, getDoc, updateDoc, arrayUnion, serverTimestamp } = this.getFirebaseRefs();
          const uid = window.firebaseAuth?.currentUser?.uid;
          if (!uid) {
            alert('ログインが必要です');
            return;
          }

          const habitRef = doc(window.db, 'allowed_users', uid, 'mChart', selectedHabitId);
          const habitSnap = await getDoc(habitRef);

          if (habitSnap.exists()) {
            const habitData = habitSnap.data();
            const currentLinks = habitData.linkedMandalaItems || [];
            
            // マンダラ項目を追加（重複チェック）
            if (!currentLinks.includes(mandalaKey)) {
              const updatedLinks = [...currentLinks, mandalaKey];
              await updateDoc(habitRef, {
                linkedMandalaItems: updatedLinks,
                updatedAt: serverTimestamp()
              });
              console.log(`[handleHabitSelectionForMandala] ✅ 紐づけを復元: ${selectedHabitId} -> ${mandalaKey}`);
            }
          }
        } catch (error) {
          console.error('[handleHabitSelectionForMandala] 紐づけ復元エラー:', error);
          alert('紐づけの復元に失敗しました。四半期目標には追加されます。');
        }
      }
    }

    // 習慣とマンダラ項目をリンク
    await this.quartersManager.addQuarterHabitLinkDirect(quarterId, selectedHabitId, selectedHabitName);
    modal.remove();
  }

  // クォーター習慣リンクを削除（quartersManagerへの委譲）
  async removeQuarterHabitLink(quarterId, habitId) {
    return this.quartersManager.removeQuarterHabitLink(quarterId, habitId);
  }
}

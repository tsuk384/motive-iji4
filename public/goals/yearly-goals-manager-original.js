// YearlyGoalsManager クラスの定義と export
// 
// 年間目標とクォーター目標の管理を担当するメインクラス
// Firestore との連携、UI の更新、イベントハンドラの設定を行う
export class YearlyGoalsManager {
  constructor() {
    this.yearlyGoalsData = {
      yearlyGoals: []
    };
    this.mandalaData = {}; // mChartデータのキャッシュ（名前用）
    this.mChartItems = []; // mChartアイテムの配列（階層構造用）
    this.authListenerSetup = false; // 認証リスナー設定フラグ
    this.mode = 'guide'; // guide, expert, review
    this.displaySettings = {}; // 表示/非表示設定キャッシュ
    this.init();
  }

  async init() {
    console.log('YearlyGoalsManager initialized');
    await this.loadUserSettings();
    this.setupModeSelector();
    this.setupEventListeners();
    this.setupAuthListener(); // 認証リスナーを設定
  }

  // Firestoreからユーザー設定を取得し反映（modeのみ）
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

  // Firestoreにユーザー設定を保存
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
      // firebaseUtilsが初期化されているか確認
      if (!window.firebaseUtils.initialized) {
        console.log('firebaseUtilsの初期化を待機中...');
        // 初期化をトリガー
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

  // モード切り替えUIを画面上部に追加
  setupModeSelector() {
    if (document.getElementById('modeSelector')) return;
    const container = document.body;
    const modeDiv = document.createElement('div');
    modeDiv.style = 'position:sticky;top:0;z-index:1000;background:#fff;padding:8px 0 0 8px;';
    modeDiv.innerHTML = `
      <label style="font-weight:bold;">モード切替：</label>
      <select id="modeSelector">
        <option value="guide">1️⃣ ガイドモード</option>
        <option value="expert">2️⃣ 玄人モード</option>
        <option value="review">3️⃣ 振り返りモード</option>
      </select>
      <span id="modeDesc" style="margin-left:1em;color:#666;font-size:0.95em;"></span>
    `;
    container.prepend(modeDiv);
    const selector = document.getElementById('modeSelector');
    const desc = document.getElementById('modeDesc');
    const updateDesc = (mode) => {
      if (mode === 'guide') desc.textContent = 'ガイド・状況確認あり、達成度評価枠なし';
      else if (mode === 'expert') desc.textContent = 'ガイドなし、達成度評価枠なし';
      else if (mode === 'review') desc.textContent = '達成度評価枠あり';
    };
    selector.value = this.mode;
    updateDesc(this.mode);
    selector.addEventListener('change', async (e) => {
      this.mode = e.target.value;
      updateDesc(this.mode);
      await this.saveUserSettings();
      this.refreshAllGoalsDisplay();
    });
  }

  // すべての目標・クォーターの表示をモードに合わせて再描画
  refreshAllGoalsDisplay() {
    // 年間目標リストを再描画
    const goalsList = document.getElementById('yearlyGoalsList');
    if (!goalsList) return;
    // 既存内容を保存し再描画（簡易実装: reload）
    this.loadYearlyGoals();
  }

  // 基本的なイベントリスナー設定
  setupEventListeners() {
    // ページ読み込み完了後に実行
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        this.setupBasicEventListeners();
      });
    } else {
      this.setupBasicEventListeners();
    }
  }

  // 基本的なイベントリスナー設定（実装）
  setupBasicEventListeners() {
    // 年間目標追加ボタン
    // HTMLでは id="addYearlyGoal" を使っているためそれに合わせる
    const addYearlyGoalBtn = document.getElementById('addYearlyGoal');
    if (addYearlyGoalBtn) {
      addYearlyGoalBtn.addEventListener('click', () => this.addYearlyGoal());
    }

    // その他の基本的なイベントリスナーをここに追加可能
    console.log('基本的なイベントリスナーを設定しました');
  }

  // Firebase関数の安全な参照を取得 - 修正版
  getFirebaseRefs() {
    // より確実にFirebase関数を取得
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

    // 関数が見つからない場合のエラーハンドリング
    const missingFunctions = [];
    Object.keys(refs).forEach(key => {
      if (!refs[key] || typeof refs[key] !== 'function') {
        missingFunctions.push(key);
      }
    });

    if (missingFunctions.length > 0) {
      console.warn('一部のFirebase関数が利用できません:', missingFunctions);
      
      // フォールバック: firebase-utilsから関数を取得を試行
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

  // 重複防止のためのフラグ
  static isLoading = false;

  // メインの読み込み処理を更新 - 重複防止版
  async loadYearlyGoals() {
    // 重複実行防止
    if (YearlyGoalsManager.isLoading) {
      console.log('既に読み込み処理が実行中のため、スキップします');
      return;
    }
    
    YearlyGoalsManager.isLoading = true;
    
    try {
      console.log('=== loadYearlyGoals開始 ===');
      
      if (!window.firebaseAuth?.currentUser) {
        console.log('ユーザーがログインしていないため、データの読み込みをスキップします');
        const goalsList = document.getElementById('yearlyGoalsList');
        if (goalsList) {
          goalsList.innerHTML = '<p style="text-align: center; color: #666;">ログインしてください</p>';
        }
        return;
      }

      // マンダラデータを先に読み込み
      await this.loadMandalaData();
      
      const { collection, getDocs } = this.getFirebaseRefs();
      
      const goalsList = document.getElementById('yearlyGoalsList');
      if (!goalsList) return;
      
      goalsList.innerHTML = '';
      
      // 年間目標データを読み込み
      const goalsRef = collection(window.db, "allowed_users", window.firebaseAuth.currentUser.uid, "goals");
      const goalsSnapshot = await getDocs(goalsRef);
      
      let yearlyGoals = [];
      let migratedCount = 0;
      
      if (!goalsSnapshot.empty) {
        goalsSnapshot.forEach((docSnap) => {
          const data = docSnap.data();
          console.log('読み込んだドキュメント:', docSnap.id, data);
          
          // 新形式の年間目標（yearly_goal_で始まる）
          if (data.text && docSnap.id.startsWith('yearly_goal_')) {
            yearlyGoals.push({ ...data, id: docSnap.id });
          }
          
          // 旧形式のyearlyドキュメント（マイグレーション対象）
          if (docSnap.id === 'yearly' && data.yearlyGoals && Array.isArray(data.yearlyGoals)) {
            console.log('旧形式の年間目標データを発見:', data.yearlyGoals);
            
            data.yearlyGoals.forEach((oldGoal, index) => {
              if (oldGoal && (oldGoal.text || oldGoal.title)) {
                const convertedGoal = {
                  id: oldGoal.id || `yearly_goal_migrated_${Date.now()}_${index}`,
                  text: oldGoal.text || oldGoal.title || '',
                  mandalaLinks: oldGoal.mandalaLinks || [],
                  createdAt: oldGoal.createdAt || new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                  year: oldGoal.year || new Date().getFullYear(),
                  migrated: true
                };
                
                // 重複チェック（IDまたはテキストで）
                const isDuplicate = yearlyGoals.some(existing => 
                  existing.id === convertedGoal.id || 
                  (existing.text === convertedGoal.text && existing.text.length > 10)
                );
                
                if (!isDuplicate) {
                  yearlyGoals.push(convertedGoal);
                  migratedCount++;
                }
              }
            });
          }
        });
      }
      
      console.log(`年間目標を ${yearlyGoals.length} 個発見しました（うち${migratedCount}個がマイグレーション対象）`);
      
      if (yearlyGoals.length === 0) {
        goalsList.innerHTML = '<p style="text-align: center; color: #666;">まだ年間目標がありません。「新しい年間目標を追加」ボタンから作成してください。</p>';
      } else {
        // 年間目標を復元
        for (const goalData of yearlyGoals) {
          await this.restoreYearlyGoalWithQuarters(goalData);
          
          // マイグレーション済みデータを新形式で保存
          if (goalData.migrated) {
            console.log('旧形式データを新形式に保存中:', goalData.id);
            await this.saveYearlyGoalData(goalData);
          }
        }
      }
      
    } catch (error) {
      console.error('年間目標の読み込みに失敗:', error);
      const goalsList = document.getElementById('yearlyGoalsList');
      if (goalsList) {
        goalsList.innerHTML = `
          <div style="text-align: center; color: #e74c3c; padding: 1rem; border: 2px solid #e74c3c; border-radius: 8px; background: #fdf2f2;">
            <h4>データの読み込みに失敗しました</h4>
            <p>エラー詳細: ${error.message}</p>
            <button onclick="location.reload()" style="background: #e74c3c; color: white; border: none; padding: 0.5rem 1rem; border-radius: 4px; cursor: pointer;">
              ページを再読み込み
            </button>
          </div>
        `;
      }
    } finally {
      YearlyGoalsManager.isLoading = false;
    }
  }

  // マンダラデータの読み込み（年間目標用）- 修正版
  async loadMandalaData() {
    try {
      if (!window.firebaseAuth?.currentUser) {
        console.log('ユーザーがログインしていないため、マンダラデータの読み込みをスキップします');
        return;
      }

      console.log('マンダラデータ読み込み開始');
      
      const { collection, getDocs } = this.getFirebaseRefs();
      
      // 正しいパスでマンダラデータを取得
      const mandalaCollectionRef = collection(window.db, 'allowed_users', window.firebaseAuth.currentUser.uid, 'mChart');
      const mandalaSnapshot = await getDocs(mandalaCollectionRef);

      if (!mandalaSnapshot.empty) {
        // コレクションからデータを構築
        this.mandalaData = {};
        mandalaSnapshot.forEach(doc => {
          const data = doc.data();
          this.mandalaData[doc.id] = data.title || data.text || ''; // titleまたはtextフィールドを使用
        });
        
        this.mChartItems = this.getMandalaStructure();
        console.log('マンダラデータ読み込み完了:', Object.keys(this.mandalaData).length, '個のアイテム');
        console.log('マンダラデータ詳細:', this.mandalaData);
      } else {
        console.log('マンダラデータが見つかりません（コレクションが空）');
        this.mandalaData = {};
        this.mChartItems = [];
      }
    } catch (error) {
      console.error('マンダラデータの読み込みエラー:', error);
      this.mandalaData = {};
      this.mChartItems = [];
    }
  }

  // マンダラの階層構造を生成（年間目標用）- 修正版
  getMandalaStructure() {
    const items = [];
    try {
      console.log('マンダラ構造生成開始。利用可能なデータ:', Object.keys(this.mandalaData));

      // 中央目標（0-0）
      if (this.mandalaData['0-0']) {
        items.push({ value: '0-0', text: `🎯 中央目標: ${this.mandalaData['0-0']}` });
      }

      // 8つの大目標（1-0 〜 8-0）とその小目標
      for (let i = 1; i <= 8; i++) {
        const mainKey = `${i}-0`;
        if (this.mandalaData[mainKey]) {
          items.push({ value: mainKey, text: `📋 大目標${i}: ${this.mandalaData[mainKey]}` });
        }
        for (let j = 1; j <= 8; j++) {
          const subKey = `${i}-${j}`;
          if (this.mandalaData[subKey]) {
            items.push({ value: subKey, text: `  └ 小目標${i}-${j}: ${this.mandalaData[subKey]}` });
          }
        }
      }
    } catch (e) {
      console.warn('getMandalaStructure error:', e);
    }
    return items;
  }

  // 年間目標項目のイベントリスナー設定（改善版）
  setupGoalEventListeners(goalContainer) {
    const goalId = goalContainer.dataset.goalId;
    
    // 保存ボタン
    const saveBtn = goalContainer.querySelector('.save-goal-btn');
    saveBtn.addEventListener('click', () => this.saveYearlyGoal(goalId));
    
    // 削除ボタン
    const deleteBtn = goalContainer.querySelector('.delete-goal-btn');
    deleteBtn.addEventListener('click', () => this.deleteYearlyGoal(goalId));
    
    // マンダラ項目追加ボタン
    const addMandalaBtn = goalContainer.querySelector('.add-mandala-link-btn');
    addMandalaBtn.addEventListener('click', () => this.showYearlyMandalaSelectionModal(goalId));

    // クォーター目標追加ボタン
    const addQuarterBtn = goalContainer.querySelector('.add-quarter-goal-btn');
    addQuarterBtn.addEventListener('click', () => this.addQuarterGoal(goalId));
  }

  // マンダラ選択モーダル表示（仮実装）
  showMandalaSelectionModal(goalId) {
    // 簡易実装 - 後で詳細なモーダルに置き換え可能
    console.log('マンダラ選択モーダル:', goalId);
    alert('マンダラ選択機能は準備中です');
  }

  // マンダラリンクを追加（実装版）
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
      return;
    }

    // マンダラデータからテキストを取得
    const mandalaKey = `${groupKey}-${itemId}`;
    const mandalaText = this.mandalaData[mandalaKey] || `${groupKey}-${itemId}`;

    // リンク要素を作成
    const linkElement = document.createElement('div');
    linkElement.className = 'mandala-link-item';
    linkElement.dataset.groupKey = groupKey;
    linkElement.dataset.itemId = itemId;
    
    linkElement.innerHTML = `
      <span class="mandala-link-text">🔗 ${mandalaText}</span>
      <span class="mandala-link-id">(${mandalaKey})</span>
  <button class="remove-mandala-link-btn" onclick="_localYearlyGoalsManager.removeMandalaLink('${goalId}', '${groupKey}', '${itemId}')">
        ❌
      </button>
    `;

    linksContainer.appendChild(linkElement);

    if (shouldSave) {
      this.saveYearlyGoal(goalId);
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
    }
  }

  // マンダラリンクを収集（実装版）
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

  // マンダラ選択モーダル表示（年間目標用）
  showYearlyMandalaSelectionModal(goalId) {
    // 利用可能なマンダラ項目を取得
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

    // プルダウン選択モーダルを表示
    this.showMandalaSelectionModal(goalId, availableOptions, (selected) => {
      this.addMandalaLink(goalId, selected.groupKey, selected.itemId, true);
    });
  }

  // クォーター目標を追加（新機能）
  addQuarterGoal(yearlyGoalId) {
    const quartersList = document.querySelector(`.quarter-goals-list[data-goal-id="${yearlyGoalId}"]`);
    if (!quartersList) return;

    // "目標がありません"メッセージを削除
    const noGoalsMsg = quartersList.querySelector('.no-quarter-goals');
    if (noGoalsMsg) {
      noGoalsMsg.remove();
    }

    const quarterId = `quarter_${Date.now()}`;
    const showGuide = this.mode === 'guide';
    const showAchievement = this.mode === 'review';

  const quarterItem = document.createElement('div');
  quarterItem.className = 'quarter-goal-item';
  quarterItem.dataset.quarterId = quarterId;

    let achievementSection = '';
    if (showAchievement) {
      achievementSection = `
        <div class="quarter-achievement-section">
          <div class="achievement-title">🎯 達成度評価</div>
          <div class="achievement-selector">
            <label>
              <input type="radio" name="achievement_${quarterId}" value="◯" data-quarter-id="${quarterId}">
              <span class="achievement-label good">◯ 達成</span>
            </label>
            <label>
              <input type="radio" name="achievement_${quarterId}" value="△" data-quarter-id="${quarterId}">
              <span class="achievement-label partial">△ 部分達成</span>
            </label>
            <label>
              <input type="radio" name="achievement_${quarterId}" value="✕" data-quarter-id="${quarterId}">
              <span class="achievement-label poor">✕ 未達成</span>
            </label>
          </div>
          <div class="criteria-section">
            <div class="criteria-header">
              <label class="criteria-toggle">
                <input type="checkbox" class="criteria-visibility-toggle" data-quarter-id="${quarterId}">
                📝 判断基準を設定・表示
              </label>
            </div>
            <div class="criteria-content" style="display: none;">
              <textarea 
                class="criteria-input" 
                placeholder="達成度の判断基準を記述してください...&#10;例：&#10;◯：売上目標100万円を達成&#10;△：売上目標の80%以上を達成&#10;✕：売上目標の80%未満"
                data-quarter-id="${quarterId}"
              ></textarea>
            </div>
          </div>
        </div>
      `;
    }

    quarterItem.innerHTML = `
      <div class="quarter-goal-header">
        <div class="quarter-goal-title">📋 クォーター目標</div>
        <div class="quarter-goal-id">ID: ${quarterId}</div>
        <div class="quarter-goal-actions">
          <button class="quarter-goal-btn save-quarter-btn" data-quarter-id="${quarterId}">💾 保存</button>
          <button class="quarter-goal-btn delete-quarter-btn" data-quarter-id="${quarterId}">🗑️ 削除</button>
        </div>
      </div>
      <div class="quarter-goal-content">
        <textarea 
          class="quarter-goal-input" 
          placeholder="このクォーターで達成したい具体的な目標を記述してください..."
          data-quarter-id="${quarterId}"
        ></textarea>
        <div class="quarter-meta-info">
          <select class="quarter-period-select" data-quarter-id="${quarterId}">
            <option value="">期間を選択</option>
            <option value="Q1">Q1 (1-3月)</option>
            <option value="Q2">Q2 (4-6月)</option>
            <option value="Q3">Q3 (7-9月)</option>
            <option value="Q4">Q4 (10-12月)</option>
            <option value="H1">上半期 (1-6月)</option>
            <option value="H2">下半期 (7-12月)</option>
            <option value="custom">カスタム期間</option>
          </select>
          <select class="quarter-status-select" data-quarter-id="${quarterId}">
            <option value="">ステータス</option>
            <option value="planning">📝 計画中</option>
            <option value="not-started">📋 未着手</option>
            <option value="in-progress">🔄 実行中</option>
            <option value="review">📊 見直し中</option>
            <option value="completed">✅ 完了</option>
            <option value="on-hold">⏸️ 保留</option>
            <option value="cancelled">❌ 中止</option>
          </select>
        </div>
        ${achievementSection}
      </div>
      <div class="quarter-mandala-section">
        <div class="quarter-mandala-title">🔗 関連マンダラ項目</div>
        <div class="quarter-mandala-ids" data-quarter-id="${quarterId}"></div>
        <button class="add-quarter-mandala-btn" data-quarter-id="${quarterId}">➕ マンダラ項目を追加</button>
      </div>
      <div class="quarter-habits-section">
        <div class="quarter-habits-title">🎯 関連習慣項目</div>
        <div class="quarter-habits-ids" data-quarter-id="${quarterId}"></div>
        <button class="add-quarter-habit-btn" data-quarter-id="${quarterId}">➕ 習慣項目を追加</button>
      </div>
    `;

    quartersList.appendChild(quarterItem);
    this.setupQuarterGoalEventListeners(quarterItem);
    if (showGuide) {
      this.ensureQuarterGuideExists(yearlyGoalId);
      this.updateQuarterGuide(yearlyGoalId);
    }
  }

  // クォーター目標のイベントリスナー設定
  setupQuarterGoalEventListeners(quarterItem) {
    const quarterId = quarterItem.dataset.quarterId;
    const yearlyGoalId = quarterItem.dataset.yearlyGoalId;
    
    // 保存ボタン
    const saveBtn = quarterItem.querySelector('.save-quarter-btn');
    saveBtn.addEventListener('click', () => this.saveQuarterGoal(yearlyGoalId, quarterId));
    
    // 削除ボタン
    const deleteBtn = quarterItem.querySelector('.delete-quarter-btn');
    if (deleteBtn) deleteBtn.addEventListener('click', () => this.deleteQuarterGoal(yearlyGoalId, quarterId));
    // マンダラ項目追加ボタン
    const addMandalaBtn = quarterItem.querySelector('.add-quarter-mandala-btn');
    if (addMandalaBtn) addMandalaBtn.addEventListener('click', () => this.showQuarterMandalaSelectionModal(quarterId, yearlyGoalId));
    // 習慣項目追加ボタン
    const addHabitBtn = quarterItem.querySelector('.add-quarter-habit-btn');
    if (addHabitBtn) addHabitBtn.addEventListener('click', () => this.showQuarterHabitSelectionModal(quarterId));
    // 判断基準表示切り替え
    const criteriaToggle = quarterItem.querySelector('.criteria-visibility-toggle');
    const criteriaContent = quarterItem.querySelector('.criteria-content');
    if (criteriaToggle && criteriaContent) {
      criteriaToggle.addEventListener('change', (e) => {
        criteriaContent.style.display = e.target.checked ? 'block' : 'none';
      });
    }
    // 達成度変更時のガイド更新
    const achievementRadios = quarterItem.querySelectorAll('input[type="radio"]');
    if (achievementRadios && achievementRadios.length > 0) {
      achievementRadios.forEach(radio => {
        radio.addEventListener('change', () => this.updateQuarterGuide(yearlyGoalId));
      });
    }
  }

  // クォーター用マンダラ選択モーダル（年間目標の関連項目から選択）
  showQuarterMandalaSelectionModal(quarterId, yearlyGoalId) {
    // 年間目標で設定された関連マンダラ項目を取得
    const yearlyMandalaLinks = this.collectMandalaLinks(yearlyGoalId);
    
    if (yearlyMandalaLinks.length === 0) {
      alert('年間目標でマンダラ項目が設定されていません。\n先に年間目標でマンダラ項目を関連付けてください。');
      return;
    }

    // 候補リストを作成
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

    // モーダルを作成
    this.showMandalaSelectionModal(quarterId, availableOptions, (selected) => {
      this.addQuarterMandalaLinkDirect(quarterId, selected.groupKey, selected.itemId);
      this.updateQuarterGuide(yearlyGoalId);
    });
  }

  // マンダラ選択モーダル（プルダウン形式）
  showMandalaSelectionModal(quarterId, options, onSelect) {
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
              // 大項目（-0で終わる）は選択不可
              const isMain = /-0$/.test(opt.key);
              return `<option value="${opt.key}" data-group-key="${opt.groupKey}" data-item-id="${opt.itemId}"${isMain ? ' disabled style="color:#888;background:#f5f5f5;"' : ''}>${opt.key}: ${opt.text}${isMain ? '（選択不可）' : ''}</option>`;
            }).join('')}
          </select>
          <div class="selection-modal-actions">
            <button class="btn-cancel" onclick="this.closest('.selection-modal').remove()">キャンセル</button>
            <button class="btn-select" onclick="_localYearlyGoalsManager.handleMandalaSelection('${quarterId}', this)">選択</button>
          </div>
        </div>
      </div>
    `;
    
    document.body.appendChild(modal);
    
    // 選択後のコールバックを保存
    modal._onSelect = onSelect;
    
    // モーダル外クリックで閉じる
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        modal.remove();
      }
    });
  }

  // マンダラ選択の処理
  handleMandalaSelection(quarterId, button) {
    const modal = button.closest('.selection-modal');
    const select = modal.querySelector('#mandala-select');
    const selectedOption = select.options[select.selectedIndex];
    
    if (selectedOption.value) {
      const selected = {
        key: selectedOption.value,
        groupKey: selectedOption.dataset.groupKey,
        itemId: selectedOption.dataset.itemId,
        text: selectedOption.textContent.split(': ')[1]
      };
      
      modal._onSelect(selected);
      modal.remove();
    } else {
      alert('項目を選択してください');
    }
  }

  // クォーター目標削除（データベース削除対応版）
  async deleteQuarterGoal(yearlyGoalId, quarterId) {
    if (!confirm('このクォーター目標を削除しますか？')) return;

    try {
      const { doc, deleteDoc } = this.getFirebaseRefs();
      
      // データベースから削除
      const quarterDocRef = doc(window.db, "allowed_users", window.firebaseAuth.currentUser.uid, "goals", quarterId);
      await deleteDoc(quarterDocRef);
      
      console.log('データベースからクォーター目標を削除:', quarterId);

      // UIから削除
      const quarterItem = document.querySelector(`[data-quarter-id="${quarterId}"]`);
      if (quarterItem) {
        quarterItem.remove();
      }

      // リストが空になった場合のメッセージ表示
      const quartersList = document.querySelector(`.quarter-goals-list[data-goal-id="${yearlyGoalId}"]`);
      if (quartersList && quartersList.children.length === 0) {
        quartersList.innerHTML = `
          <div class="no-quarter-goals">
            まだクォーター目標がありません。<br>
            「クォーター目標を追加」ボタンから作成してください。
          </div>
        `;
      }

      alert('クォーター目標を削除しました');
      
    } catch (error) {
      console.error('クォーター目標の削除に失敗:', error);
      alert('削除に失敗しました: ' + error.message);
    }
  }

  // クォーター目標読み込み（where関数なしでも動作する版）- 修正版
  async loadQuarterGoalsForYearly(yearlyGoalId) {
    if (!window.firebaseAuth?.currentUser) return;

    try {
      const quartersList = document.querySelector(`.quarter-goals-list[data-goal-id="${yearlyGoalId}"]`);
      if (!quartersList) return;

      // 既存の内容をクリア（ガイド以外のクォーター目標のみ削除）
      Array.from(quartersList.children).forEach(child => {
        if (!child.classList.contains('quarter-guide')) {
          child.remove();
        }
      });

      // ガイドを先に確保（innerHTMLクリアで削除されないようにするため）
      this.ensureQuarterGuideExists(yearlyGoalId);

      let hasQuarterGoals = false;

      // 新形式のクォーター目標読み込み（全件取得してフィルタリング）
      try {
        const { collection, getDocs } = this.getFirebaseRefs();
        const quarterGoalsRef = collection(window.db, "allowed_users", window.firebaseAuth.currentUser.uid, "goals");
        const querySnapshot = await getDocs(quarterGoalsRef);

        if (!querySnapshot.empty) {
          querySnapshot.forEach((docSnap) => {
            const quarterData = docSnap.data();
            // yearlyGoalIdで緩やかにフィルタリング（型違いや空白も許容）
            if (
              quarterData.yearlyGoalId &&
              quarterData.yearlyGoalId.toString().trim() === yearlyGoalId.toString().trim()
            ) {
              hasQuarterGoals = true;
              console.log("quarterData:", quarterData);
              this.restoreQuarterGoal(quarterData);
            }
          });
        }
      } catch (newFormatError) {
        console.log('新形式のクォーター目標読み込みでエラー:', newFormatError.message);
      }

      // 旧形式のクォーター目標読み込み
      await this.loadQuarterGoalsFromOldFormat(yearlyGoalId, hasQuarterGoals);

      // クォーター目標が見つからない場合のメッセージ
      if (!hasQuarterGoals && quartersList.children.length === 0) {
        quartersList.innerHTML = `
          <div class="no-quarter-goals">
            まだクォーター目標がありません。<br>
            「クォーター目標を追加」ボタンから作成してください。
          </div>
        `;
      }

      // ガイドを更新
      this.updateQuarterGuide(yearlyGoalId);
      
    } catch (error) {
      console.error('クォーター目標の読み込みに失敗:', error);
      
      // エラー時のフォールバック
      const quartersList = document.querySelector(`.quarter-goals-list[data-goal-id="${yearlyGoalId}"]`);
      if (quartersList) {
        quartersList.innerHTML = `
          <div class="no-quarter-goals error">
            クォーター目標の読み込みに失敗しました。<br>
            <button onclick="_localYearlyGoalsManager.loadQuarterGoalsForYearly('${yearlyGoalId}')">
              再読み込み
            </button>
          </div>
        `;
      }
    }
  }

  // 旧形式クォーター目標読み込み（仮実装）
  async loadQuarterGoalsFromOldFormat(yearlyGoalId, hasNewFormat = false) {
    try {
      const { doc, getDoc } = this.getFirebaseRefs();
      
      if (!doc || !getDoc) {
        console.log('旧形式読み込み用の関数が利用できません');
        return;
      }

      const quarterlyDocRef = doc(window.db, "allowed_users", window.firebaseAuth.currentUser.uid, "goals", "quarterly");
      const quarterlySnap = await getDoc(quarterlyDocRef);
      
      if (quarterlySnap.exists()) {
        const quarterlyData = quarterlySnap.data();
        console.log('旧形式のクォーター目標データを確認中:', quarterlyData);
        
        if (quarterlyData.quarters) {
          const relatedQuarters = Object.values(quarterlyData.quarters).filter(
            quarter => quarter && quarter.yearlyGoalId === yearlyGoalId
          );
          
          if (relatedQuarters.length > 0) {
            console.log(`年間目標 ${yearlyGoalId} に関連する旧形式クォーター目標を ${relatedQuarters.length} 個発見`);
            
            relatedQuarters.forEach(quarterData => {
              this.restoreQuarterGoal(quarterData);
            });
          }
        }
      }
    } catch (error) {
      console.error('旧形式のクォーター目標読み込みエラー:', error);
    }
  }

  // 必要な残りのメソッドを追加（continued...）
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

  // クォーター目標保存（新構造対応）- 実際のデータベース保存版
  async saveQuarterGoal(yearlyGoalId, quarterId) {
    if (!window.firebaseAuth?.currentUser) {
      alert('ログインが必要です');
      return;
    }

    const quarterItem = document.querySelector(`[data-quarter-id="${quarterId}"]`);
    if (!quarterItem) return;

    const goalInput = quarterItem.querySelector('.quarter-goal-input');
    const periodSelect = quarterItem.querySelector('.quarter-period-select');
    const statusSelect = quarterItem.querySelector('.quarter-status-select');
    const criteriaInput = quarterItem.querySelector('.criteria-input');
    const criteriaToggle = quarterItem.querySelector('.criteria-visibility-toggle');

    // 達成度評価の取得
    const achievementRadio = quarterItem.querySelector('input[name^="achievement_"]:checked');
    const achievement = achievementRadio ? achievementRadio.value : '';

    const goalText = goalInput ? goalInput.value.trim() : '';
    const period = periodSelect ? periodSelect.value : '';
    const status = statusSelect ? statusSelect.value : '';
    const criteria = criteriaInput ? criteriaInput.value.trim() : '';
    const showCriteria = criteriaToggle ? criteriaToggle.checked : false;

    if (!goalText) {
      alert('クォーター目標を入力してください');
      return;
    }

    try {
      // マンダラリンクを収集
      const mandalaLinks = this.collectQuarterMandalaLinks(quarterId);
      
      // 習慣リンクを収集
      const habitLinks = this.collectQuarterHabitLinks(quarterId);
      
      const quarterData = {
        id: quarterId,
        yearlyGoalId: yearlyGoalId,
        text: goalText,
        period: period,
        status: status,
        achievement: achievement,
        criteria: criteria,
        showCriteria: showCriteria,
        mandalaLinks: mandalaLinks,
        habitLinks: habitLinks,
        createdAt: quarterItem.dataset.created || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        year: new Date().getFullYear()
      };

      // 作成日時を記録
      quarterItem.dataset.created = quarterData.createdAt;

      // データベースに保存
      await this.saveQuarterGoalData(quarterData);

      alert('クォーター目標を保存しました！');
      this.showSaveIndicator(quarterId, 'quarter');
      this.updateQuarterGuide(yearlyGoalId);
      
    } catch (error) {
      console.error('クォーター目標の保存に失敗:', error);
      alert('保存に失敗しました: ' + error.message);
    }
  }

  // クォーター目標のマンダラリンクを収集
  collectQuarterMandalaLinks(quarterId) {
    const quarterItem = document.querySelector(`[data-quarter-id="${quarterId}"]`);
    if (!quarterItem) return [];

    const mandalaLinks = [];
    const linkElements = quarterItem.querySelectorAll('.quarter-mandala-link-item');
    
    linkElements.forEach(linkElement => {
      const groupKey = linkElement.dataset.groupKey;
      const itemId = linkElement.dataset.itemId;
      
      if (groupKey && itemId) {
        const mandalaKey = `${groupKey}-${itemId}`;
        const itemData = this.mandalaData[mandalaKey];
        
        mandalaLinks.push({
          groupKey: groupKey,
          itemId: itemId,
          title: itemData || mandalaKey
        });
      }
    });

    return mandalaLinks;
  }

  // 習慣リンクを収集
  collectQuarterHabitLinks(quarterId) {
    const quarterItem = document.querySelector(`[data-quarter-id="${quarterId}"]`);
    if (!quarterItem) return [];

    const habitLinks = [];
    const linkElements = quarterItem.querySelectorAll('.quarter-habit-link-item');
    
    linkElements.forEach(linkElement => {
      const habitId = linkElement.dataset.habitId;
      const habitText = linkElement.querySelector('.habit-link-text')?.textContent || '';
      
      if (habitId) {
        habitLinks.push({
          habitId: habitId,
          habitName: habitText.trim(),
          isImplementation: habitId.startsWith('impl_')
        });
      }
    });

    console.log('習慣リンク収集結果:', habitLinks);
    return habitLinks;
  }

  // クォーター目標データ保存（内部用）- 権限エラー対応版
  async saveQuarterGoalData(quarterData) {
    try {
      if (!window.firebaseAuth?.currentUser) {
        console.log('ユーザーがログインしていないため、クォーター目標の保存をスキップします');
        return;
      }

      const { doc, setDoc } = this.getFirebaseRefs();
      
      if (!doc || !setDoc) {
        console.error('クォーター目標の保存に必要な関数が利用できません');
        throw new Error('Firebase関数が利用できません');
      }
      
      const docRef = doc(window.db, "allowed_users", window.firebaseAuth.currentUser.uid, "goals", quarterData.id);
      const saveData = {
        id: quarterData.id,
        yearlyGoalId: quarterData.yearlyGoalId,
        text: quarterData.text,
        period: quarterData.period,
        status: quarterData.status,
        achievement: quarterData.achievement || '',
        criteria: quarterData.criteria || '',
        showCriteria: quarterData.showCriteria || false,
        mandalaLinks: quarterData.mandalaLinks || [],
        habitLinks: quarterData.habitLinks || [],
        createdAt: quarterData.createdAt,
        updatedAt: new Date().toISOString(),
        year: quarterData.year || new Date().getFullYear()
      };
      
      await setDoc(docRef, saveData, { merge: true });
      console.log('クォーター目標データ保存完了:', quarterData.id);
      
    } catch (error) {
      console.error('クォーター目標データの保存に失敗:', error);
      
      if (error.code === 'permission-denied') {
        console.error('権限エラー - クォーター目標の保存をスキップします');
        // UIにエラーメッセージを表示
        alert('クォーター目標の保存に失敗しました（権限エラー）\nFirestoreのセキュリティルールを確認してください');
        throw error;
      } else {
        throw error;
      }
    }
  }

  // 年間目標データ保存（実装版）- 追加
  async saveYearlyGoal(goalId) {
    if (!window.firebaseAuth?.currentUser) {
      alert('ログインが必要です');
      return;
    }

    const goalContainer = document.querySelector(`[data-goal-id="${goalId}"]`);
    if (!goalContainer) return;

    const goalInput = goalContainer.querySelector('.yearly-goal-input');
    const goalText = goalInput.value.trim();
    
    if (!goalText) {
      alert('年間目標を入力してください');
      return;
    }

    try {
      // マンダラリンクを収集
      const mandalaLinks = this.collectMandalaLinks(goalId);
      
      const goalData = {
        id: goalId,
        text: goalText,
        mandalaLinks: mandalaLinks,
        createdAt: goalContainer.dataset.created || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        year: new Date().getFullYear()
      };

      // 作成日時を記録
      goalContainer.dataset.created = goalData.createdAt;

      // データベースに保存
      await this.saveYearlyGoalData(goalData);

      alert('年間目標を保存しました！');
      this.showSaveIndicator(goalId, 'yearly');
      
    } catch (error) {
      console.error('年間目標の保存に失敗:', error);
      alert('保存に失敗しました: ' + error.message);
    }
  }

  // 保存インジケーター表示
  showSaveIndicator(id, type) {
    console.log(`${type}目標 ${id} の保存が完了しました`);
    
    // 簡易的な保存完了表示
    const selector = type === 'yearly' ? 
      `.save-goal-btn[data-goal-id="${id}"]` : 
      `.save-quarter-btn[data-quarter-id="${id}"]`;
    
    const saveBtn = document.querySelector(selector);
    if (saveBtn) {
      const originalText = saveBtn.textContent;
      saveBtn.textContent = '✅ 保存済み';
      saveBtn.style.backgroundColor = '#27ae60';
      
      setTimeout(() => {
        saveBtn.textContent = originalText;
        saveBtn.style.backgroundColor = '';
      }, 2000);
    }
  }

  // 年間目標データ保存（内部用）- 追加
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

  // 認証状態監視（重複防止版）
  setupAuthListener() {
    if (this.authListenerSetup) {
      console.log('認証リスナーは既に設定済みです');
      return;
    }
    this.authListenerSetup = true;

    let checkCount = 0;
    const maxChecks = 50;

    const checkAuth = () => {
      checkCount++;
      
      // Firebase関数の詳細チェック
      const firebaseStatus = {
        firebaseAuth: !!window.firebaseAuth,
        db: !!window.db,
        onAuthStateChanged: !!window.onAuthStateChanged,
        collection: !!window.collection,
        doc: !!window.doc,
        query: !!window.query,
        where: !!window.where,
        getDocs: !!window.getDocs
      };
      
      console.log(`[${checkCount}/${maxChecks}] Firebase初期化チェック中...`, firebaseStatus);
      
      // 基本的なFirebase機能が利用可能かチェック（whereなしでも続行）
      const basicFunctionsReady = window.firebaseAuth && window.db && window.onAuthStateChanged;
      const firestoreFunctionsReady = window.collection && window.doc && window.getDocs;
      
      if (basicFunctionsReady && firestoreFunctionsReady) {
        console.log('Firebase初期化完了を確認しました（where関数は', window.where ? '利用可能' : '利用不可', '）');
        
        // 認証状態変更の監視を開始
        window.onAuthStateChanged(window.firebaseAuth, (user) => {
          console.log('認証状態変更:', { user: !!user, uid: user?.uid, email: user?.email });
          
          if (user) {
            console.log('ユーザーがログイン中:', user.email);
            console.log('年間目標の読み込みを開始します...');
            
            // 遅延を入れてからデータ読み込み開始
            setTimeout(() => {
              this.loadYearlyGoals().then(() => {
                console.log('年間目標の読み込み処理が完了しました');
              }).catch(error => {
                console.error('年間目標の読み込み処理でエラー:', error);
              });
            }, 1500);
            
          } else {
            console.log('ユーザーがログアウト中');
            const goalsList = document.getElementById('yearlyGoalsList');
            if (goalsList) {
              goalsList.innerHTML = '<p style="text-align: center; color: #666;">ログインしてください</p>';
            }
          }
        });
        
        return; // 初期化完了なので終了
      } 
      
      if (checkCount < maxChecks) {
        console.log(`Firebase初期化待機中... (${checkCount}/${maxChecks})`);
        const missingFunctions = Object.keys(firebaseStatus).filter(key => !firebaseStatus[key]);
        if (missingFunctions.length > 0) {
          console.log('不足している機能:', missingFunctions);
        }
        setTimeout(checkAuth, 300);
      } else {
        console.error('Firebase初期化がタイムアウトしました（where関数は利用できませんが続行します）');
        console.log('最終的な状態:', firebaseStatus);
        
        // where関数がなくても基本機能があれば続行
        if (basicFunctionsReady && firestoreFunctionsReady) {
          console.log('where関数なしで認証リスナーを開始します');
          window.onAuthStateChanged(window.firebaseAuth, (user) => {
            if (user) {
              console.log('ユーザーがログイン中:', user.email);
              setTimeout(() => {
                this.loadYearlyGoals().then(() => {
                  console.log('年間目標の読み込み処理が完了しました');
                }).catch(error => {
                  console.error('年間目標の読み込み処理でエラー:', error);
                });
              }, 1500);
            } else {
              console.log('ユーザーがログアウト中');
              const goalsList = document.getElementById('yearlyGoalsList');
              if (goalsList) {
                goalsList.innerHTML = '<p style="text-align: center; color: #666;">ログインしてください</p>';
              }
            }
          });
        } else {
          const goalsList = document.getElementById('yearlyGoalsList');
          if (goalsList) {
            goalsList.innerHTML = '<p style="text-align: center; color: #e74c3c;">Firebase初期化に失敗しました。ページを再読み込みしてください。</p>';
          }
        }
      }
    };

    // 初回チェックを遅延実行
    setTimeout(checkAuth, 300);
  }

  // 年間目標とクォーター目標を一緒に復元（追加が必要な関数）
  async restoreYearlyGoalWithQuarters(goalData) {
    console.log('年間目標復元開始:', goalData.id);
    // 年間目標を復元
    this.restoreYearlyGoal(goalData);
    
    // 関連するクォーター目標を読み込み
    await this.loadQuarterGoalsForYearly(goalData.id);
    
    // ガイドを更新
    this.updateQuarterGuide(goalData.id);
  }

  // 年間目標復元（追加が必要な関数）
  restoreYearlyGoal(goalData) {
    console.log('年間目標復元開始:', goalData);
    
    const goalsList = document.getElementById('yearlyGoalsList');
    if (!goalsList) {
      console.error('yearlyGoalsListエレメントが見つかりません');
      return;
    }
    
    const goalId = goalData.id;
    
    // 新構造に合わせたHTML生成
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
    this.setupGoalEventListeners(goalContainer);
    // 常時ガイド表示: 年間目標を復元するときに操作ガイドと状況を常に表示する
    try {
      this.ensureQuarterGuideExists(goalId);
      this.updateQuarterGuide(goalId);
    } catch (e) {
      console.warn('ガイド表示の初期化に失敗しました:', e);
    }
    
    console.log('DOM要素追加完了。マンダラリンク復元開始...');

    // マンダラリンクを復元（必ず一度クリアしてから再描画）
    const linksContainer = document.querySelector(`.mandala-links-container[data-goal-id="${goalId}"]`);
    if (linksContainer) linksContainer.innerHTML = '';
    if (goalData.mandalaLinks && Array.isArray(goalData.mandalaLinks)) {
      goalData.mandalaLinks.forEach((link, index) => {
        let groupKey = link.groupKey || link.groupName;
        let itemId = link.itemId || link.itemName;
        if (groupKey && itemId) {
          this.addMandalaLink(goalId, groupKey, itemId, false);
        }
      });
    }
  }

  // クォーター目標復元（追加が必要な関数）
  restoreQuarterGoal(quarterData) {
    // まずクォーターIDと年間目標IDを決定してから非同期処理を行う
    const yearlyGoalId = quarterData.yearlyGoalId;
    const quarterId = quarterData.id;

    // quarterId の格納形式が様々（string, number, array, quarterIds）なので
    // 柔軟にマッチするヘルパーを用意する
    const matchesQuarter = (data) => {
      if (!data) return false;
      const target = String(quarterId);
      // 単一 field: quarterId
      if (data.quarterId !== undefined) {
        if (Array.isArray(data.quarterId)) {
          if (data.quarterId.map(String).includes(target)) return true;
        } else if (String(data.quarterId) === target) {
          return true;
        }
      }
      // 複数形 field: quarterIds
      if (data.quarterIds !== undefined) {
        if (Array.isArray(data.quarterIds)) {
          if (data.quarterIds.map(String).includes(target)) return true;
        } else if (String(data.quarterIds) === target) {
          return true;
        }
      }
      return false;
    };

    // --- mChartからquarterIdで紐づくIDを抽出し、関連マンダラ項目・関連習慣項目を自動表示 ---
    (async () => {
      try {
        if (!window.firebaseAuth?.currentUser) return;
        // firebaseUtilsの初期化を確認
        if (window.firebaseUtils && !window.firebaseUtils.initialized && typeof window.firebaseUtils.initialize === 'function') {
          await window.firebaseUtils.initialize();
        }
        const { collection, getDocs } = this.getFirebaseRefs();
        const mChartRef = collection(window.db, "allowed_users", window.firebaseAuth.currentUser.uid, "mChart");
        const querySnapshot = await getDocs(mChartRef);
        // 関連マンダラ項目: quarterId一致のID
        const mandalaContainer = document.querySelector(`.quarter-mandala-ids[data-quarter-id="${quarterId}"]`);
        if (mandalaContainer) {
          mandalaContainer.innerHTML = '';
          querySnapshot.forEach(doc => {
            const data = doc.data();
            if (matchesQuarter(data)) {
              const parts = doc.id.split('-');
              if (parts.length >= 2) {
                this.addQuarterMandalaLinkDirect(quarterId, parts[0], parts[1] || '', false);
              }
            }
          });
        }
        // 関連習慣項目: quarterId一致かつtrackerFlag=true
        const habitsContainer = document.querySelector(`.quarter-habits-ids[data-quarter-id="${quarterId}"]`);
        if (habitsContainer) {
          habitsContainer.innerHTML = '';
          querySnapshot.forEach(doc => {
            const data = doc.data();
            if (matchesQuarter(data) && data.trackerFlag === true) {
              this.addQuarterHabitLinkDirect(quarterId, doc.id, data.title || doc.id);
            }
          });
        }
      } catch(e) {
        console.warn('クォーター関連データの読み込みに失敗:', e.message);
      }
    })();

    const quartersList = document.querySelector(`.quarter-goals-list[data-goal-id="${yearlyGoalId}"]`);
    if (!quartersList) return;

    // "目標がありません"メッセージを削除
    const noGoalsMsg = quartersList.querySelector('.no-quarter-goals');
    if (noGoalsMsg) {
      noGoalsMsg.remove();
    }

    const showAchievement = this.mode === 'review';

    const quarterItem = document.createElement('div');
    quarterItem.className = 'quarter-goal-item';
    quarterItem.dataset.quarterId = quarterId;
    // 必ずyearlyGoalIdをセット
    quarterItem.dataset.yearlyGoalId = yearlyGoalId;

    let achievementSection = '';
    if (showAchievement) {
      achievementSection = `
        <div class="quarter-achievement-section">
          <div class="achievement-title">🎯 達成度評価</div>
          <div class="achievement-selector">
            <label>
              <input type="radio" name="achievement_${quarterId}" value="◯" data-quarter-id="${quarterId}" ${quarterData.achievement === '◯' ? 'checked' : ''}>
              <span class="achievement-label good">◯ 達成</span>
            </label>
            <label>
              <input type="radio" name="achievement_${quarterId}" value="△" data-quarter-id="${quarterId}" ${quarterData.achievement === '△' ? 'checked' : ''}>
              <span class="achievement-label partial">△ 部分達成</span>
            </label>
            <label>
              <input type="radio" name="achievement_${quarterId}" value="✕" data-quarter-id="${quarterId}" ${quarterData.achievement === '✕' ? 'checked' : ''}>
              <span class="achievement-label poor">✕ 未達成</span>
            </label>
          </div>
          <div class="criteria-section">
            <div class="criteria-header">
              <label class="criteria-toggle">
                <input type="checkbox" class="criteria-visibility-toggle" data-quarter-id="${quarterId}" ${quarterData.showCriteria ? 'checked' : ''}>
                📝 判断基準を設定・表示
              </label>
            </div>
            <div class="criteria-content" style="display: ${quarterData.showCriteria ? 'block' : 'none'};">
              <textarea 
                class="criteria-input" 
                placeholder="達成度の判断基準を記述してください...&#10;例：&#10;◯：売上目標100万円を達成&#10;△：売上目標の80%以上を達成&#10;✕：売上目標の80%未満"
                data-quarter-id="${quarterId}"
              >${quarterData.criteria || ''}</textarea>
            </div>
          </div>
        </div>
      `;
    }

    quarterItem.innerHTML = `
      <div class="quarter-goal-header">
        <div class="quarter-goal-title">📋 クォーター目標</div>
        <div class="quarter-goal-id">ID: ${quarterId}</div>
        <div class="quarter-goal-actions">
          <button class="quarter-goal-btn save-quarter-btn" data-quarter-id="${quarterId}">💾 保存</button>
          <button class="quarter-goal-btn delete-quarter-btn" data-quarter-id="${quarterId}">🗑️ 削除</button>
        </div>
      </div>
      <div class="quarter-goal-content">
        <textarea 
          class="quarter-goal-input" 
          placeholder="このクォーターで達成したい具体的な目標を記述してください..."
          data-quarter-id="${quarterId}"
        >${quarterData.text || ''}</textarea>
        <div class="quarter-meta-info">
          <select class="quarter-period-select" data-quarter-id="${quarterId}">
            <option value="">期間を選択</option>
            <option value="Q1" ${quarterData.period === 'Q1' ? 'selected' : ''}>Q1 (1-3月)</option>
            <option value="Q2" ${quarterData.period === 'Q2' ? 'selected' : ''}>Q2 (4-6月)</option>
            <option value="Q3" ${quarterData.period === 'Q3' ? 'selected' : ''}>Q3 (7-9月)</option>
            <option value="Q4" ${quarterData.period === 'Q4' ? 'selected' : ''}>Q4 (10-12月)</option>
            <option value="H1" ${quarterData.period === 'H1' ? 'selected' : ''}>上半期 (1-6月)</option>
            <option value="H2" ${quarterData.period === 'H2' ? 'selected' : ''}>下半期 (7-12月)</option>
            <option value="custom" ${quarterData.period === 'custom' ? 'selected' : ''}>カスタム期間</option>
          </select>
          <select class="quarter-status-select" data-quarter-id="${quarterId}">
            <option value="">ステータス</option>
            <option value="planning" ${quarterData.status === 'planning' ? 'selected' : ''}>📝 計画中</option>
            <option value="not-started" ${quarterData.status === 'not-started' ? 'selected' : ''}>📋 未着手</option>
            <option value="in-progress" ${quarterData.status === 'in-progress' ? 'selected' : ''}>🔄 実行中</option>
            <option value="review" ${quarterData.status === 'review' ? 'selected' : ''}>📊 見直し中</option>
            <option value="completed" ${quarterData.status === 'completed' ? 'selected' : ''}>✅ 完了</option>
            <option value="on-hold" ${quarterData.status === 'on-hold' ? 'selected' : ''}>⏸️ 保留</option>
            <option value="cancelled" ${quarterData.status === 'cancelled' ? 'selected' : ''}>❌ 中止</option>
          </select>
        </div>
        ${achievementSection}
      </div>
      <div class="quarter-mandala-section">
        <div class="quarter-mandala-title">🔗 関連マンダラ項目
          <button class="toggle-mandala-btn" data-quarter-id="${quarterId}" style="margin-left:1em;">表示/非表示</button>
        </div>
        <div class="quarter-mandala-ids" data-quarter-id="${quarterId}"></div>
        <button class="add-quarter-mandala-btn" data-quarter-id="${quarterId}">➕ マンダラ項目を追加</button>
      </div>
      <div class="quarter-habits-section">
        <div class="quarter-habits-title">🎯 関連習慣項目
          <button class="toggle-habits-btn" data-quarter-id="${quarterId}" style="margin-left:1em;">表示/非表示</button>
        </div>
        <div class="quarter-habits-ids" data-quarter-id="${quarterId}"></div>
        <button class="add-quarter-habit-btn" data-quarter-id="${quarterId}">➕ 習慣項目を追加</button>
      </div>
    `;
    // 表示/非表示トグルボタンのイベント設定
    setTimeout(async () => {
      const mandalaBtn = quarterItem.querySelector('.toggle-mandala-btn');
      const mandalaIds = quarterItem.querySelector('.quarter-mandala-ids');
      const habitsBtn = quarterItem.querySelector('.toggle-habits-btn');
      const habitsIds = quarterItem.querySelector('.quarter-habits-ids');
      // Firestoreからクォーターgoalドキュメントを取得し、表示状態を反映
      let showMandala = true, showHabits = true;
      if (window.firebaseUtils && window.firebaseAuth?.currentUser) {
        try {
          // firebaseUtilsの初期化を確認
          if (!window.firebaseUtils.initialized && typeof window.firebaseUtils.initialize === 'function') {
            console.log('firebaseUtilsの初期化を待機中...');
            await window.firebaseUtils.initialize();
          }
          const doc = await window.firebaseUtils.getUserDocument('goals', quarterId);
          if (doc) {
            if (doc.hasOwnProperty('showMandala')) showMandala = doc.showMandala;
            if (doc.hasOwnProperty('showHabits')) showHabits = doc.showHabits;
          }
        } catch(e) {
          console.warn('クォーター表示設定の読み込みに失敗:', e.message);
        }
      }
      if (mandalaBtn && mandalaIds) {
        mandalaIds.style.display = showMandala ? '' : 'none';
        try {
          mandalaBtn.addEventListener('click', async () => {
            const nowHidden = mandalaIds.style.display === 'none';
            mandalaIds.style.display = nowHidden ? '' : 'none';
            // Firestoreに保存
            if (window.firebaseUtils && window.firebaseAuth?.currentUser) {
              try {
                if (!window.firebaseUtils.initialized && typeof window.firebaseUtils.initialize === 'function') {
                  await window.firebaseUtils.initialize();
                }
                await window.firebaseUtils.saveUserDocument('goals', quarterId, { showMandala: !nowHidden });
              } catch(e) {
                console.warn('マンダラ表示設定の保存に失敗:', e.message);
              }
            }
          });
        } catch(e) { console.warn('toggle-mandala-btn addEventListener error', e); }
      }
      if (habitsBtn && habitsIds) {
        habitsIds.style.display = showHabits ? '' : 'none';
        try {
          habitsBtn.addEventListener('click', async () => {
            const nowHidden = habitsIds.style.display === 'none';
            habitsIds.style.display = nowHidden ? '' : 'none';
            // Firestoreに保存
            if (window.firebaseUtils && window.firebaseAuth?.currentUser) {
              try {
                if (!window.firebaseUtils.initialized && typeof window.firebaseUtils.initialize === 'function') {
                  await window.firebaseUtils.initialize();
                }
                await window.firebaseUtils.saveUserDocument('goals', quarterId, { showHabits: !nowHidden });
              } catch (error) {
                console.error('習慣表示設定の保存に失敗:', error.message);
              }
            }
          });
        } catch(e) { console.warn('toggle-habits-btn addEventListener error', e); }
      }
    }, 0);

    quartersList.appendChild(quarterItem);
    this.setupQuarterGoalEventListeners(quarterItem);

    // マンダラリンクを復元（必ず一度クリアしてから再描画）
    const mandalaContainer = document.querySelector(`.quarter-mandala-ids[data-quarter-id="${quarterId}"]`);
    if (mandalaContainer) mandalaContainer.innerHTML = '';
    if (quarterData.mandalaLinks && Array.isArray(quarterData.mandalaLinks)) {
      quarterData.mandalaLinks.forEach(link => {
        this.addQuarterMandalaLinkDirect(quarterId, link.groupKey, link.itemId);
      });
    }
    // 習慣リンクを復元（必ず一度クリアしてから再描画）
    const habitsContainer = document.querySelector(`.quarter-habits-ids[data-quarter-id="${quarterId}"]`);
    if (habitsContainer) habitsContainer.innerHTML = '';
    if (quarterData.habitLinks && Array.isArray(quarterData.habitLinks)) {
      (async () => {
        let mChartMap = {};
        if (window.firebaseAuth?.currentUser) {
          const { collection, getDocs } = this.getFirebaseRefs();
          const mChartRef = collection(window.db, "allowed_users", window.firebaseAuth.currentUser.uid, "mChart");
          const querySnapshot = await getDocs(mChartRef);
          querySnapshot.forEach(doc => {
            mChartMap[doc.id] = doc.data();
          });
        }
        quarterData.habitLinks.forEach(link => {
          const habitId = link.habitId;
          let habitName = link.habitName || link.name || habitId;
          if (/^\d+-\d+-\d+$/.test(habitId) && mChartMap[habitId] && mChartMap[habitId].title) {
            habitName = mChartMap[habitId].title;
          }
          this.addQuarterHabitLinkDirect(quarterId, habitId, habitName);
        });
      })();
    }

    // mChartからquarterId一致の実施項目・小項目を自動で表示
    (async () => {
      if (!window.firebaseAuth?.currentUser) return;
      const { collection, getDocs } = this.getFirebaseRefs();
      const mChartRef = collection(window.db, "allowed_users", window.firebaseAuth.currentUser.uid, "mChart");
      const querySnapshot = await getDocs(mChartRef);
      querySnapshot.forEach(doc => {
        const data = doc.data();
        // デバッグ: 各ドキュメントの quarter フィールドを確認
        try { console.debug('mChart doc check', doc.id, { quarterId: data.quarterId, quarterIds: data.quarterIds, type: data.type, parentId: data.parentId }); } catch(e) {}
        // 実施項目（implementation）
        if (data.type === 'implementation' && typeof matchesQuarter === 'function' && matchesQuarter(data)) {
          this.addQuarterHabitLinkDirect(quarterId, doc.id, data.title || doc.id);
        }
        // 小項目（parentIdがあり、quarterId一致）
        if (data.parentId && typeof matchesQuarter === 'function' && matchesQuarter(data)) {
          this.addQuarterHabitLinkDirect(quarterId, doc.id, data.title || doc.id);
        }
      });
    })();
  }

  // クォーター用マンダラリンク直接追加（実装版）
  addQuarterMandalaLinkDirect(quarterId, groupKey, itemId) {
    console.log('クォーター用マンダラリンク直接追加:', { quarterId, groupKey, itemId });
    const mandalaContainer = document.querySelector(`.quarter-mandala-ids[data-quarter-id="${quarterId}"]`);
    if (!mandalaContainer) {
      console.error('マンダラコンテナが見つかりません:', quarterId);
      return;
    }
    // Firestore: quarterIdsに追加
    if (window.firebaseAuth?.currentUser && window.db && window.doc && window.updateDoc && window.arrayUnion) {
      const mandalaDocId = `${groupKey}-${itemId}`;
      const mandalaDocRef = window.doc(window.db, "allowed_users", window.firebaseAuth.currentUser.uid, "mChart", mandalaDocId);
      window.updateDoc(mandalaDocRef, { quarterIds: window.arrayUnion(quarterId) });
    }
    // 重複チェック
    const existingLink = mandalaContainer.querySelector(`[data-group-key="${groupKey}"][data-item-id="${itemId}"]`);
    if (existingLink) {
      console.log('既に存在するマンダラリンクです');
      return;
    }
    // マンダラデータからテキストを取得
    const mandalaKey = `${groupKey}-${itemId}`;
    const mandalaText = this.mandalaData[mandalaKey] || mandalaKey;
    // リンク要素を作成
    const linkElement = document.createElement('div');
    linkElement.className = 'quarter-mandala-link-item';
    linkElement.dataset.groupKey = groupKey;
    linkElement.dataset.itemId = itemId;
    linkElement.innerHTML = `
      <span class="mandala-link-text">🔗 ${mandalaText}</span>
      <span class="mandala-link-id">(${mandalaKey})</span>
      <button class="remove-quarter-mandala-link-btn" onclick="_localYearlyGoalsManager.removeQuarterMandalaLink('${quarterId}', '${groupKey}', '${itemId}')">
        ❌
      </button>
    `;
    mandalaContainer.appendChild(linkElement);
  }

  // クォーター用マンダラリンク削除
  removeQuarterMandalaLink(quarterId, groupKey, itemId) {
    // Firestore: quarterIdsから削除
    if (window.firebaseAuth?.currentUser && window.db && window.doc && window.updateDoc && window.arrayRemove) {
      const mandalaDocId = `${groupKey}-${itemId}`;
      const mandalaDocRef = window.doc(window.db, "allowed_users", window.firebaseAuth.currentUser.uid, "mChart", mandalaDocId);
      window.updateDoc(mandalaDocRef, { quarterIds: window.arrayRemove(quarterId) });
    }
    const linkElement = document.querySelector(
      `.quarter-mandala-ids[data-quarter-id="${quarterId}"] [data-group-key="${groupKey}"][data-item-id="${itemId}"]`
    );
    if (linkElement) {
      linkElement.remove();
      // 年間目標IDを取得してガイドを更新
      const quarterItem = document.querySelector(`[data-quarter-id="${quarterId}"]`);
      if (quarterItem) {
        const yearlyGoalId = quarterItem.dataset.yearlyGoalId;
        this.updateQuarterGuide(yearlyGoalId);
      }
    }
  }

  // 操作説明エリアを確保
  ensureQuarterGuideExists(yearlyGoalId) {
    const quartersSection = document.querySelector(`.quarters-section[data-goal-id="${yearlyGoalId}"] .quarter-goals-list, .quarter-goals-list[data-goal-id="${yearlyGoalId}"]`);
    if (!quartersSection) return;

    let guideElement = quartersSection.querySelector('.quarter-guide');
    if (!guideElement) {
      guideElement = document.createElement('div');
      guideElement.className = 'quarter-guide';

      // localStorageで状態管理
      const storageKey = `quarterGuideVisible_${yearlyGoalId}`;
      const dsKey = `guide_${yearlyGoalId}`;
      let isVisible = true;
      try {
        const stored = localStorage.getItem(storageKey);
        if (stored !== null) isVisible = stored === 'true';
      } catch (e) {}

      if (this.mode === 'guide') {
        // Firestoreの設定を反映
        if (this.displaySettings[dsKey] === false) isVisible = false;
        guideElement.innerHTML = `
          <div class="guide-header" style="display:flex;align-items:center;justify-content:space-between;gap:1rem;">
            <span>📖 操作ガイド・状況確認</span>
            <button type="button" class="guide-toggle-btn" style="font-size:0.9em;padding:2px 10px;border-radius:6px;border:1px solid #d68910;background:#fffbe6;color:#d68910;cursor:pointer;">
              ${isVisible ? '非表示' : '表示'}
            </button>
          </div>
          <div class="guide-content">
            初期化中...
          </div>
        `;
        guideElement.style.display = isVisible ? 'block' : 'none';
      } else {
        guideElement.innerHTML = '';
        guideElement.style.display = 'none';
      }
      
      quartersSection.insertBefore(guideElement, quartersSection.firstChild);

      // トグルボタンのイベント設定（guideElement自体のdisplayのみ切り替え）
      const toggleBtn = guideElement.querySelector('.guide-toggle-btn');
      if (toggleBtn) {
        toggleBtn.addEventListener('click', async () => {
          const nowVisible = guideElement.style.display !== 'none';
          guideElement.style.display = nowVisible ? 'none' : 'block';
          toggleBtn.textContent = nowVisible ? '表示' : '非表示';
          this.displaySettings[dsKey] = !nowVisible;
          await this.saveUserSettings();
        });
      }
    }
  }

  // クォーター目標ガイドの更新
  async updateQuarterGuide(yearlyGoalId) {
    const guideElement = document.querySelector(`.quarter-goals-list[data-goal-id="${yearlyGoalId}"] .quarter-guide .guide-content`);
    if (!guideElement) return;

    // 年間目標で設定されたマンダラ項目を取得
    const yearlyMandalaLinks = this.collectMandalaLinks(yearlyGoalId);
    // クォーター目標で使用されているマンダラ項目を取得
    const quarterItems = document.querySelectorAll(`[data-yearly-goal-id="${yearlyGoalId}"]`);
    const usedMandalaKeys = new Set();
    quarterItems.forEach(quarterItem => {
      const quarterId = quarterItem.dataset.quarterId;
      const mandalaLinks = this.collectQuarterMandalaLinks(quarterId);
      mandalaLinks.forEach(link => {
        usedMandalaKeys.add(`${link.groupKey}-${link.itemId}`);
      });
    });
    // 未使用のマンダラ項目を特定
    const unusedMandalaItems = yearlyMandalaLinks.filter(link => {
      const mandalaKey = `${link.groupKey}-${link.itemId}`;
      return !usedMandalaKeys.has(mandalaKey);
    });

    // --- 追加: 習慣トラッカー対象のうち未設定の警告 ---
    let unusedHabitItems = [];
    try {
      // mChartからtrackerFlag: trueの項目を取得
      const { collection, getDocs } = this.getFirebaseRefs();
      const mChartRef = collection(window.db, "allowed_users", window.firebaseAuth.currentUser.uid, "mChart");
      const mChartSnapshot = await getDocs(mChartRef);
      // クォーター目標で使用されている習慣項目ID一覧
      const usedHabitIds = new Set();
      quarterItems.forEach(quarterItem => {
        const quarterId = quarterItem.dataset.quarterId;
        const habitLinks = this.collectQuarterHabitLinks(quarterId);
        habitLinks.forEach(link => usedHabitIds.add(link.habitId));
      });
      mChartSnapshot.forEach(doc => {
        const data = doc.data();
        if (data.trackerFlag === true) {
          if (!usedHabitIds.has(doc.id)) {
            unusedHabitItems.push({
              id: doc.id,
              name: data.title || data.text || doc.id
            });
          }
        }
      });
    } catch (e) { console.warn('習慣トラッカー警告取得失敗', e); }

    // ガイド内容を生成
    let guideContent = '';
    // 年間目標のマンダラ項目状況
    if (yearlyMandalaLinks.length > 0) {
      guideContent += `
        <div class="guide-section">
          <h4>🔗 年間目標のマンダラ項目 (${yearlyMandalaLinks.length}個)</h4>
          <div class="mandala-status">
      `;
      yearlyMandalaLinks.forEach(link => {
        const mandalaKey = `${link.groupKey}-${link.itemId}`;
        const mandalaText = this.mandalaData[mandalaKey] || mandalaKey;
        const isUsed = usedMandalaKeys.has(mandalaKey);
        guideContent += `
          <span class="mandala-item ${isUsed ? 'used' : 'unused'}">
            ${isUsed ? '✅' : '⚠️'} ${mandalaKey}: ${mandalaText}
          </span>
        `;
      });
      guideContent += `</div>`;
      guideContent += `<p class="guide-note">⚠️ = クォーター目標でまだ選択されていない項目</p>`;
      guideContent += `</div>`;
      // 未使用項目の警告（簡潔版）
      if (unusedMandalaItems.length > 0) {
        guideContent += `
          <div class="guide-section warning">
            <h4>⚠️ 未選択項目があります (${unusedMandalaItems.length}個)</h4>
            <p>年間目標のマンダラ項目の一部がクォーター目標に設定されていません。必要に応じて関連付けを検討してください。</p>
          </div>
        `;
      } else {
        guideContent += `
          <div class="guide-section success">
            <h4>✅ 設定完了</h4>
            <p>年間目標のすべてのマンダラ項目がクォーター目標に設定されています！</p>
          </div>
        `;
      }
    } else {
      guideContent += `
        <div class="guide-section info">
          <h4>💡 ヒント</h4>
          <p>年間目標でマンダラ項目を設定すると、クォーター目標でその項目から選択できるようになります。</p>
        </div>
      `;
    }
    // --- 追加: 習慣トラッカー未設定警告 ---
  // （ガイド欄では非表示に変更）
    guideElement.innerHTML = guideContent;

    // --- 追加: 関連マンダラ項目が関連習慣項目に網羅されているかチェックし、関連習慣項目枠内に警告を表示 ---
    // クォーターごとに処理
  const quarterItemsForMandalaCheck = document.querySelectorAll(`[data-yearly-goal-id="${yearlyGoalId}"]`);
  for (const quarterItem of quarterItemsForMandalaCheck) {
      const quarterId = quarterItem.dataset.quarterId;
      // 関連マンダラ項目
      const mandalaLinks = this.collectQuarterMandalaLinks(quarterId);
      // 関連習慣項目
      const habitLinks = this.collectQuarterHabitLinks(quarterId);
      // mChartキャッシュ
      let mChartMap = {};
      try {
        const { collection, getDocs } = this.getFirebaseRefs();
        const mChartRef = collection(window.db, "allowed_users", window.firebaseAuth.currentUser.uid, "mChart");
        const querySnapshot = await getDocs(mChartRef);
        querySnapshot.forEach(doc => { mChartMap[doc.id] = doc.data(); });
      } catch(e) {}
      // マンダラ項目ごとに、関連習慣項目に紐付いているかチェック
      let notCovered = [];
      mandalaLinks.forEach(link => {
        const mandalaKey = `${link.groupKey}-${link.itemId}`;
        // 関連習慣項目にparentIdまたはparentMandalaIdが一致するものがあるか
        const found = habitLinks.some(h => {
          let parentId = h.habitId;
          if (/^\d+-\d+-\d+$/.test(h.habitId) && mChartMap[h.habitId]) {
            parentId = mChartMap[h.habitId].parentId || mChartMap[h.habitId].parentMandalaId;
          }
          return parentId === mandalaKey;
        });
        if (!found) {
          notCovered.push(mandalaKey);
        }
      });
      // 習慣トラッカー対象で未設定の項目も抽出（関連マンダラ未対応以外）
      let notSetTracker = [];
      try {
        const { collection, getDocs } = this.getFirebaseRefs();
        const mChartRef = collection(window.db, "allowed_users", window.firebaseAuth.currentUser.uid, "mChart");
        const mChartSnapshot = await getDocs(mChartRef);
        // 関連習慣項目ID一覧
        const usedHabitIds = new Set(habitLinks.map(h => h.habitId));
        mChartSnapshot.forEach(doc => {
          const data = doc.data();
          if (data.trackerFlag === true && !usedHabitIds.has(doc.id)) {
            // 関連マンダラ未対応にも含まれていれば除外
            let isMandalaRelated = false;
            if (data.parentId && mandalaLinks.some(link => data.parentId === `${link.groupKey}-${link.itemId}`)) {
              isMandalaRelated = true;
            }
            if (!isMandalaRelated) {
              notSetTracker.push({ id: doc.id, name: data.title || data.text || doc.id });
            }
          }
        });
      } catch(e) {}
      // 警告表示
      const habitsContainer = quarterItem.querySelector('.quarter-habits-ids');
      // --- カード分けしてガイド表示 ---
      let warnElem = habitsContainer.querySelector('.mandala-habit-warning-card');
      let trackerElem = habitsContainer.querySelector('.tracker-habit-warning-card');
      if (this.mode === 'guide') {
        // 関連マンダラ未対応カード
        if (!warnElem) {
          warnElem = document.createElement('div');
          warnElem.className = 'mandala-habit-warning-card';
          warnElem.style.border = '1px solid #f5a623';
          warnElem.style.background = '#fffbe6';
          warnElem.style.margin = '8px 0';
          warnElem.style.padding = '8px';
          habitsContainer.prepend(warnElem);
        }
        if (notCovered.length > 0) {
          warnElem.innerHTML = `<b>⚠️ 関連マンダラ項目で未対応</b><br>${notCovered.join(', ')}<br><span style="font-size:0.9em;">（関連習慣項目に紐付けてください）</span>`;
        } else {
          warnElem.innerHTML = `<b>✅ 関連マンダラ項目は全て習慣項目に紐付いています。</b>`;
        }
        // 習慣トラッカー未設定カード
        if (!trackerElem) {
          trackerElem = document.createElement('div');
          trackerElem.className = 'tracker-habit-warning-card';
          trackerElem.style.border = '1px solid #f5a623';
          trackerElem.style.background = '#fffbe6';
          trackerElem.style.margin = '8px 0';
          trackerElem.style.padding = '8px';
          habitsContainer.appendChild(trackerElem);
        }
        if (notSetTracker.length > 0) {
          trackerElem.innerHTML = `<b>⚠️ 習慣トラッカー対象で未設定</b><ul style="margin-left:1em;">${notSetTracker.map(h => `<li>${h.id}: ${h.name}</li>`).join('')}</ul><span style="font-size:0.9em;">（関連マンダラ項目に紐付かない習慣トラッカー対象）</span>`;
        } else {
          trackerElem.innerHTML = `<b>✅ 関連マンダラ項目に紐付かない習慣トラッカー対象はありません。</b>`;
        }
      } else {
        if (warnElem) warnElem.innerHTML = '';
        if (trackerElem) trackerElem.innerHTML = '';
      }
    }
  }

  // ヘルプモーダル表示
  showQuarterHelpModal() {
    const modal = document.createElement('div');
    modal.className = 'help-modal';
    modal.innerHTML = `
      <div class="help-modal-content">
        <div class="help-modal-header">
          <h2>📝 クォーター目標の作成手順</h2>
          <button class="help-modal-close" onclick="this.closest('.help-modal').remove()">✕</button>
        </div>
        <div class="help-modal-body">
          <ol>
            <li><strong>「➕ クォーター目標を追加」</strong>ボタンでクォーター目標を作成</li>
            <li><strong>目標内容</strong>、<strong>期間</strong>、<strong>ステータス</strong>を設定</li>
            <li><strong>達成度評価</strong>（◯△✕）を設定（任意）</li>
            <li><strong>判断基準</strong>を設定（任意、チェックボックスで表示切り替え）</li>
            <li><strong>年間目標で設定したマンダラ項目</strong>から関連項目を選択</li>
            <li><strong>習慣トラッカー対象項目</strong>を関連付け（年間目標→クォーター目標→習慣の動線）</li>
            <li><strong>「💾 保存」</strong>ボタンで保存</li>
          </ol>
          
          <div class="help-tips">
            <h3>💡 ポイント</h3>
            <ul>
              <li>年間目標でマンダラ項目を設定すると、クォーター目標で選択できるようになります</li>
              <li>習慣項目を関連付けることで、目標→行動の具体的な道筋が作れます</li>
              <li>ガイドエリアで未設定項目を確認し、漏れを防げます</li>
            </ul>
          </div>
        </div>
      </div>
    `;
    
    document.body.appendChild(modal);
    
    // モーダル外クリックで閉じる
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        modal.remove();
      }
    });
  }

  // 習慣項目選択モーダル表示（マンダラ項目＋trackerFlag: true項目も含む）
  async showQuarterHabitSelectionModal(quarterId) {
    try {
      // クォーター目標に設定されたマンダラ項目を取得
      const mandalaLinks = this.collectQuarterMandalaLinks(quarterId);
      // mChartからtrackerFlag: trueの項目も取得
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
      // マンダラ項目から選択肢
      const mandalaOptions = mandalaLinks.map(link => {
        const mandalaKey = `${link.groupKey}-${link.itemId}`;
        const mandalaText = this.mandalaData[mandalaKey] || mandalaKey;
        return {
          id: mandalaKey,
          name: mandalaText,
          groupKey: link.groupKey,
          itemId: link.itemId,
          isMandalaItem: true
        };
      });
      // trackerFlag: true項目から選択肢
      const trackerOptions = trackerFlagItems.map(item => ({
        id: item.id,
        name: item.name,
        isHabitTarget: true
      }));
      // 重複除去（mandalaOptionsとtrackerOptionsでid重複はmandala優先）
      const mandalaIds = new Set(mandalaOptions.map(o => o.id));
      const uniqueTrackerOptions = trackerOptions.filter(o => !mandalaIds.has(o.id));
      // 結合
      const availableOptions = [
        ...mandalaOptions,
        ...uniqueTrackerOptions
      ];
      if (availableOptions.length === 0) {
        alert('関連付け可能な習慣項目が見つかりません。');
        return;
      }
      // 習慣選択モーダルを表示（区別ラベル付き）
      this.showHabitSelectionModal(quarterId, availableOptions, (selected) => {
        this.processHabitSelection(quarterId, selected);
      }, true);
    } catch (error) {
      console.error('習慣項目選択でエラー:', error);
      alert('習慣項目の選択に失敗しました');
    }
  }

  // 習慣選択の処理（マンダラ項目ベース）
  async processHabitSelection(quarterId, selected) {
    try {
      // 選択された項目が既に習慣トラッカー対象かチェック
      const isHabitTarget = await this.checkIfHabitTarget(selected.id);
      
      if (isHabitTarget) {
        // 既に習慣トラッカー対象の場合は設定モーダルを表示
        await this.showHabitSettingsModal(quarterId, selected, true);
        console.log('既存習慣項目の設定モーダル表示:', selected);
      } else {
        // 習慣トラッカー対象でない場合は新規作成モーダルを表示
        await this.showHabitSettingsModal(quarterId, selected, false);
      }
    } catch (error) {
      console.error('習慣選択処理でエラー:', error);
      alert('習慣項目の処理に失敗しました');
    }
  }

  // 習慣トラッカー対象かチェック
  async checkIfHabitTarget(itemId) {
    try {
      if (!window.firebaseAuth?.currentUser) return false;

      const { collection, getDocs } = this.getFirebaseRefs();
      
      // mChartコレクション全体を取得して該当項目を探す
      const mChartRef = collection(window.db, "allowed_users", window.firebaseAuth.currentUser.uid, "mChart");
      const querySnapshot = await getDocs(mChartRef);
      console.log(`習慣トラッカー対象チェック結果 - ${querySnapshot}`);

      let found = false;
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        // IDまたはtitleが一致し、trackerFlag/habitTarget/isHabit/typeいずれかが該当すればOK
        if ((doc.id === itemId || data.title === itemId) && 
            (data.trackerFlag === true || data.habitTarget === true || data.isHabit === true || data.type === 'habit')) {
          found = true;
        }
      });
      
      console.log(`習慣トラッカー対象チェック結果 - ${querySnapshot}: ${itemId}: ${found}`);
      return found;
    } catch (error) {
      console.error('習慣トラッカー対象チェックでエラー:', error);
      return false;
    }
  }

  // 習慣設定モーダル表示（既存・新規対応）
  async showHabitSettingsModal(quarterId, parentItem, isExisting = false) {
    let existingData = null;
    if (isExisting) {
      // 既存の習慣項目データを取得
      existingData = await this.getExistingHabitData(parentItem.id);
    }

    // 既存実施項目の取得（mChartから）
    let implementationItems = [];
    if (window.firebaseAuth?.currentUser) {
      const { collection, getDocs } = this.getFirebaseRefs();
      const mChartRef = collection(window.db, "allowed_users", window.firebaseAuth.currentUser.uid, "mChart");
      const querySnapshot = await getDocs(mChartRef);
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        if (data.type === 'implementation' && data.parentHabitId === parentItem.id && data.quarterId === quarterId) {
          implementationItems.push({
            id: doc.id,
            ...data
          });
        }
      });
    }

    const modal = document.createElement('div');
    modal.className = 'implementation-modal';
    modal.innerHTML = `
      <div class="implementation-modal-content">
        <div class="implementation-modal-header">
          <h3>${isExisting ? '⚙️ 習慣項目設定' : '🎯 習慣項目を作成'}</h3>
          <button class="implementation-modal-close" onclick="this.closest('.implementation-modal').remove()">✕</button>
        </div>
        <div class="implementation-modal-body">
          <div class="parent-item-info">
            <h4>項目: ${parentItem.name}</h4>
            <p>${isExisting ? 'この習慣項目の設定を確認・更新できます。' : 'この項目を習慣トラッカーに追加します。設定を入力してください。'}</p>
          </div>
          <div class="form-group">
          <!-- 実施項目管理UI -->
          <div class="form-group">
            <label>実施項目（ブレイクダウン）</label>
            <div id="implementation-list">
              ${implementationItems.map(item => `
                <div class="implementation-item" data-impl-id="${item.id}">
                  <input type="text" class="implementation-title" value="${item.title || ''}" placeholder="実施項目名" style="width:60%" />
                  <button class="btn-edit-impl" data-impl-id="${item.id}">保存</button>
                  <button class="btn-delete-impl" data-impl-id="${item.id}">削除</button>
                </div>
              `).join('')}
            </div>
            <div style="margin-top:8px;">
              <input type="text" id="new-implementation-title" placeholder="新しい実施項目名" style="width:60%" />
              <button id="add-implementation-btn">追加</button>
            </div>
            <div style="font-size:0.9em;color:#888;">※実施項目は具体的な行動・作業単位で追加してください。各実施項目は小項目ID・クォーターIDと紐づきます。</div>
          </div>
            <label for="input-type">入力種別 *</label>
            <select id="input-type" class="form-select" required>
              <option value="">-- 選択してください --</option>
              <option value="boolean" ${existingData?.aggregationType === 'symbols' ? 'selected' : ''}>チェック式（実施/未実施）</option>
              <option value="integer" ${existingData?.aggregationType === 'integer' ? 'selected' : ''}>整数入力</option>
              <option value="float" ${existingData?.aggregationType === 'float' ? 'selected' : ''}>小数入力</option>
              <option value="time" ${existingData?.aggregationType === 'time' ? 'selected' : ''}>時間入力（分）</option>
              <option value="text" ${existingData?.aggregationType === 'text' ? 'selected' : ''}>テキスト入力</option>
              <option value="rating" ${existingData?.aggregationType === 'rating' ? 'selected' : ''}>評価（1-5段階）</option>
            </select>
          </div>

          <div class="form-group">
            <label>チェックイン表示タイミング *</label>
            <div class="checkin-timing-checkboxes">
              <label><input type="checkbox" name="checkin-timing" value="morning" ${Array.isArray(existingData?.checkinTiming) && existingData.checkinTiming.includes('morning') ? 'checked' : ''}> 朝（Morning）</label>
              <label><input type="checkbox" name="checkin-timing" value="evening" ${Array.isArray(existingData?.checkinTiming) && existingData.checkinTiming.includes('evening') ? 'checked' : ''}> 夕（Evening）</label>
              <label><input type="checkbox" name="checkin-timing" value="night" ${Array.isArray(existingData?.checkinTiming) && existingData.checkinTiming.includes('night') ? 'checked' : ''}> 夜（Night）</label>
            </div>
            <div class="checkin-timing-info">
              <h5>📋 チェックイン表示について</h5>
              <ul>
                <li><strong>朝：</strong> 朝のチェックイン画面にのみ表示</li>
                <li><strong>夕：</strong> 夕方のチェックイン画面にのみ表示</li>
                <li><strong>夜：</strong> 夜のチェックイン画面にのみ表示</li>
                <li>複数選択が可能です。例：朝と夜に表示したい場合は両方にチェックを入れてください。</li>
              </ul>
            </div>
          </div>

          <div class="form-group">
            <label for="monitoring-type">データ集計方法</label>
            <select id="monitoring-type" class="form-select">
              <option value="daily" ${existingData?.monitoringType === 'daily' ? 'selected' : ''}>日次集計</option>
              <option value="weekly" ${existingData?.monitoringType === 'weekly' ? 'selected' : ''}>週次集計</option>
              <option value="weekly2" ${existingData?.monitoringType === 'weekly2' ? 'selected' : ''}>隔週集計</option>
              <option value="monthly" ${existingData?.monitoringType === 'monthly' ? 'selected' : ''}>月次集計</option>
            </select>
            <div class="monitoring-info">
              入力種別の変更時はデータ集計方法も自動的に更新されます。
            </div>
          </div>
          
          <div class="form-group">
            <label for="implementation-description">説明（任意）</label>
            <textarea id="implementation-description" class="form-textarea" 
                      placeholder="この項目の詳細説明があれば入力してください">${existingData?.description || ''}</textarea>
          </div>
        </div>
        
        <div class="implementation-modal-footer">
          <button class="btn-cancel" onclick="this.closest('.implementation-modal').remove()">キャンセル</button>
          <button class="btn-create" onclick="_localYearlyGoalsManager.saveHabitSettings('${quarterId}', '${parentItem.id}', '${parentItem.name}', ${isExisting}, this)">${isExisting ? '設定更新' : '作成'}</button>
        </div>
      </div>
    `;
    
    document.body.appendChild(modal);

    // 実施項目追加
    modal.querySelector('#add-implementation-btn').onclick = async () => {
      const title = modal.querySelector('#new-implementation-title').value.trim();
      if (!title) { alert('実施項目名を入力してください'); return; }
      if (!window.firebaseAuth?.currentUser) { alert('ログインが必要です'); return; }
      const { doc, setDoc, collection, getDocs } = this.getFirebaseRefs();
      // 既存のparentIdの実施項目数をカウント
      let serial = 1;
      try {
        const mChartRef = collection(window.db, "allowed_users", window.firebaseAuth.currentUser.uid, "mChart");
        const querySnapshot = await getDocs(mChartRef);
        const parentId = parentItem.id;
        let maxSerial = 0;
        querySnapshot.forEach((docSnap) => {
          const data = docSnap.data();
          // 形式: parentId-連番
          if (data.type === 'implementation' && data.parentHabitId === parentId) {
            const match = docSnap.id.match(new RegExp(`^${parentId}-(\\d+)$`));
            if (match) {
              const num = parseInt(match[1], 10);
              if (num > maxSerial) maxSerial = num;
            }
          }
        });
        serial = maxSerial + 1;
      } catch(e) { serial = 1; }
      const implId = `${parentItem.id}-${serial}`;
      // Ensure Firestore functions are available
      if (typeof doc !== 'function' || typeof setDoc !== 'function' || typeof getDocs !== 'function') {
        console.error('Firestore helper functions missing', { doc: typeof doc, setDoc: typeof setDoc, getDocs: typeof getDocs });
        alert('Firestore関数が利用できません。初期化を確認してください。');
        return;
      }

      const itemRef = doc(window.db, "allowed_users", window.firebaseAuth.currentUser.uid, "mChart", implId);
      try {
        console.log('Attempting to create implementation item at', itemRef.path, 'data:', { title, parentId: parentItem.id, quarterId });
        await setDoc(itemRef, {
          title,
          type: 'implementation',
          parentMandalaId: parentItem.id, // 小項目ID
          parentHabitId: parentItem.id,
          quarterId,
          createdAt: new Date().toISOString(),
          createdFrom: 'quarter_goals'
        });

        // Confirm write by reading back
        try {
          const { getDoc } = this.getFirebaseRefs();
          if (typeof getDoc === 'function') {
            const createdSnap = await getDoc(itemRef);
            if (createdSnap && createdSnap.exists && createdSnap.data()) {
              console.log('Confirmed implementation doc exists:', implId, createdSnap.data());
            } else {
              console.warn('Write reported success but created doc could not be read:', implId);
            }
          }
        } catch(readBackErr) {
          console.warn('Failed to read back created implementation doc:', readBackErr);
        }

        console.log('Implementation item created:', implId);
      } catch (writeErr) {
        console.error('Failed to create implementation item', implId, writeErr);
        // Surface permission errors specifically
        if (writeErr && writeErr.code === 'permission-denied') {
          alert('Firestoreの書き込みが拒否されました（permission-denied）。セキュリティルールを確認してください。');
        } else {
          alert('実施項目の作成に失敗しました: ' + (writeErr.message || writeErr));
        }
        return;
      }
      // habitLinksにも追加
      const quarterItem = document.querySelector(`[data-quarter-id="${quarterId}"]`);
      if (quarterItem) {
        let habitLinks = [];
        try {
          habitLinks = JSON.parse(quarterItem.dataset.habitLinks || '[]');
        } catch(e) {}
        habitLinks.push({ habitId: implId, habitName: title });
        quarterItem.dataset.habitLinks = JSON.stringify(habitLinks);
        // Persist habitLinks to Firestore (set with merge so doc is created if missing)
        try {
          const { doc, setDoc } = this.getFirebaseRefs();
          if (typeof setDoc === 'function' && typeof doc === 'function') {
            const uid = window.firebaseAuth.currentUser.uid;
            const goalRef = doc(window.db, "allowed_users", uid, "goals", quarterId);
            await setDoc(goalRef, { habitLinks: habitLinks }, { merge: true });
            console.log('Persisted habitLinks to goals doc for', quarterId, habitLinks);
          } else {
            console.warn('setDoc or doc missing, cannot persist habitLinks to goals doc');
          }
        } catch (err) {
          console.error('Failed to persist habitLinks to goals document for', quarterId, err);
        }
      }
      // 画面リロードで即反映
      this.showHabitSettingsModal(quarterId, parentItem, isExisting);
    };
    // 実施項目編集
    modal.querySelectorAll('.btn-edit-impl').forEach(btn => {
      btn.onclick = async () => {
        const implId = btn.dataset.implId;
        const title = modal.querySelector(`.implementation-item[data-impl-id="${implId}"] .implementation-title`).value.trim();
        if (!title) { alert('実施項目名を入力してください'); return; }
        const { doc, updateDoc } = this.getFirebaseRefs();
        const itemRef = doc(window.db, "allowed_users", window.firebaseAuth.currentUser.uid, "mChart", implId);
        await updateDoc(itemRef, { title });
        alert('実施項目を更新しました');
      };
    });
    // 実施項目削除
    modal.querySelectorAll('.btn-delete-impl').forEach(btn => {
      btn.onclick = async () => {
        if (!confirm('この実施項目を削除しますか？')) return;
        const implId = btn.dataset.implId;
        const { doc, deleteDoc } = this.getFirebaseRefs();
        const itemRef = doc(window.db, "allowed_users", window.firebaseAuth.currentUser.uid, "mChart", implId);
        await deleteDoc(itemRef);
        this.showHabitSettingsModal(quarterId, parentItem, isExisting);
      };
    });

    // モーダル外クリックで閉じる
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        modal.remove();
      }
    });
  }

  // 習慣設定を保存（モーダルの作成/更新ボタンから呼ばれる）
  async saveHabitSettings(quarterId, parentId, parentName, isExisting = false, btnElement) {
  console.log('saveHabitSettings called', { quarterId, parentId, parentName, isExisting });
  try {
      if (!window.firebaseAuth?.currentUser) {
        alert('ログインが必要です');
        return;
      }

      const modal = btnElement ? btnElement.closest('.implementation-modal') : document.querySelector('.implementation-modal');
      if (!modal) {
        console.warn('保存対象のモーダルが見つかりません');
      }

      const aggregationType = modal?.querySelector('#input-type')?.value || '';
      const monitoringType = modal?.querySelector('#monitoring-type')?.value || '';
      const description = modal?.querySelector('#implementation-description')?.value.trim() || '';
      const checkboxes = modal ? modal.querySelectorAll('input[name="checkin-timing"]:checked') : [];
      const checkinTiming = Array.from(checkboxes || []).map(c => c.value);

      const { doc, setDoc, getDoc } = this.getFirebaseRefs();
      if (!doc || !setDoc) throw new Error('Firestore関数が利用できません');

      const uid = window.firebaseAuth.currentUser.uid;
      const docRef = doc(window.db, "allowed_users", uid, "mChart", parentId);

      // 既存ドキュメントがあれば作成日時を保持
      let createdAt = new Date().toISOString();
      try {
        const snap = await getDoc(docRef);
        if (snap && snap.exists && snap.data() && snap.data().createdAt) {
          createdAt = snap.data().createdAt;
        }
      } catch(e) {
        // ignore - getDocは無くても問題ない
      }

      const saveData = {
        title: parentName || parentId,
        aggregationType: aggregationType,
        monitoringType: monitoringType,
        checkinTiming: checkinTiming,
        description: description,
        trackerFlag: true,
        isHabit: true,
        type: 'habit',
        updatedAt: new Date().toISOString(),
        createdAt: createdAt
      };

      await setDoc(docRef, saveData, { merge: true });

      alert('習慣設定を保存しました');
      // モーダルを閉じてUIを更新
      if (modal) modal.remove();
      // 再読み込みして反映
      try { await this.loadYearlyGoals(); } catch(e) { console.warn('loadYearlyGoals failed after save', e); }
    } catch (e) {
      console.error('saveHabitSettings error:', e);
      alert('習慣設定の保存に失敗しました: ' + (e.message || e));
    }
  }

  // 既存習慣項目のデータを取得
  async getExistingHabitData(itemId) {
    try {
      if (!window.firebaseAuth?.currentUser) return null;

      const { collection, getDocs } = this.getFirebaseRefs();
      // mChartコレクションから該当項目を取得
      const mChartRef = collection(window.db, "allowed_users", window.firebaseAuth.currentUser.uid, "mChart");
      const querySnapshot = await getDocs(mChartRef);
      let habitData = null;
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        if ((doc.id === itemId || data.title === itemId) && 
            (data.trackerFlag === true || data.isHabit === true || data.type === 'habit')) {
          habitData = { id: doc.id, ...data };
        }
      });
      return habitData;
    } catch (e) {
      console.error('getExistingHabitData error:', e);
      return null;
    }
  }
  // 習慣選択モーダル（プルダウン形式・区別ラベル付き）
  showHabitSelectionModal(quarterId, options, onSelect, showTypeLabel = false) {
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
            ${options.map(opt => {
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
            <button class="btn-select" onclick="_localYearlyGoalsManager.handleHabitSelection('${quarterId}', this)">選択</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    // 選択後のコールバックを保存
    modal._onSelect = onSelect;
    // モーダル外クリックで閉じる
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

  // 習慣トラッカー項目を読み込み
  async loadHabitTrackerItems() {
    try {
      if (!window.firebaseAuth?.currentUser) {
        return [];
      }

      const { collection, getDocs } = this.getFirebaseRefs();
      const habitItems = [];
      
      console.log('習慣トラッカー項目の読み込み開始');

      // チェックインアプリのトラッカーデータから習慣項目を取得
      try {
        const trackerRef = collection(window.db, "allowed_users", window.firebaseAuth.currentUser.uid, "tracker");
        const trackerSnapshot = await getDocs(trackerRef);
        
        if (!trackerSnapshot.empty) {
          trackerSnapshot.forEach(doc => {
            const data = doc.data();
            console.log('tracker document:', doc.id, data);
            
            // trackerドキュメントから習慣項目を抽出
            if (data.title || data.name || data.text) {
              habitItems.push({
                id: doc.id,
                name: data.title || data.name || data.text || doc.id,
                category: 'tracker',
                source: 'tracker_collection'
              });
            }
          });
        }
      } catch (trackerError) {
        console.log('trackerコレクションからの読み込みエラー:', trackerError.message);
      }

      // mChartから習慣トラッカー対象項目を取得
      try {
        const mChartRef = collection(window.db, "allowed_users", window.firebaseAuth.currentUser.uid, "mChart");
        const mChartSnapshot = await getDocs(mChartRef);
        
        if (!mChartSnapshot.empty) {
          mChartSnapshot.forEach(doc => {
            const data = doc.data();
            console.log('mChart document:', doc.id, data);
            
            // 習慣トラッカー対象として明示的にマークされているか、特定のパターンの項目
            const isHabitTarget = 
              data.trackerFlag === true ||
              data.habitTarget === true ||
              data.isHabit === true ||
              data.type === 'habit' ||
              data.category === 'habit' ||
              doc.id.toLowerCase().includes('habit') ||
              (data.title && data.title.includes('習慣')) ||
              (data.text && data.text.includes('習慣'));

            if (isHabitTarget || data.title || data.text) {
              // 重複チェック
              const existingItem = habitItems.find(item => item.id === doc.id);
              if (!existingItem) {
                habitItems.push({
                  id: doc.id,
                  name: data.title || data.text || data.name || doc.id,
                  category: data.category || 'mChart',
                  isHabitTarget: isHabitTarget,
                  source: 'mChart_collection'
                });
              }
            }
          });
        }
      } catch (mChartError) {
        console.log('mChartコレクションからの読み込みエラー:', mChartError.message);
      }

      // 習慣専用コレクション（存在すれば）
      try {
        const habitsRef = collection(window.db, "allowed_users", window.firebaseAuth.currentUser.uid, "habits");
        const habitsSnapshot = await getDocs(habitsRef);
        
        if (!habitsSnapshot.empty) {
          habitsSnapshot.forEach(doc => {
            const data = doc.data();
            console.log('habits document:', doc.id, data);
            
            const existingItem = habitItems.find(item => item.id === doc.id);
            if (!existingItem) {
              habitItems.push({
                id: doc.id,
                name: data.name || data.title || data.text || doc.id,
                category: 'habit',
                source: 'habits_collection'
              });
            }
          });
        }
      } catch (habitError) {
        console.log('習慣専用コレクションは存在しません:', habitError.message);
      }

      console.log('取得した習慣項目:', habitItems);
      return habitItems;

    } catch (error) {
      console.error('習慣トラッカー項目の読み込みエラー:', error);
      return [];
    }
  }

  // 習慣項目リンクを直接追加（改良版）
  addQuarterHabitLinkDirect(quarterId, habitId, habitName) {
    console.log('習慣項目リンク追加:', { quarterId, habitId, habitName });
    
    const habitsContainer = document.querySelector(`.quarter-habits-ids[data-quarter-id="${quarterId}"]`);
    if (!habitsContainer) {
      console.error('習慣コンテナが見つかりません:', quarterId);
      return;
    }

    // 重複チェック
    const existingLink = habitsContainer.querySelector(`[data-habit-id="${habitId}"]`);
    if (existingLink) {
      console.log('既に存在する習慣リンクです');
      return;
    }

    // タイトルが同一のリンクが既に存在する場合も重複として扱う（別IDだが同名の重複表示を防ぐ）
    try {
      const existingByName = Array.from(habitsContainer.querySelectorAll('.habit-link-text')).find(el => el && el.textContent && el.textContent.trim() === String(habitName).trim());
      if (existingByName) {
        console.log('同名の習慣リンクが既に存在します（表示を重複させません）:', habitName);
        return;
      }
    } catch(e) {
      // ignore DOM errors
    }

  // 実施項目かどうかを判定（5-4や5-4-1など数字-数字形式も実施項目扱い）
  const isImplementation = /^\d+-\d+(-\d+)?$/.test(habitId);
  const iconClass = isImplementation ? '⚙️' : '🎯';
  const typeLabel = isImplementation ? '実施項目' : '習慣項目';

    // リンク要素を作成
    const linkElement = document.createElement('div');
    linkElement.className = `quarter-habit-link-item ${isImplementation ? 'implementation-item' : 'habit-item'}`;
    linkElement.dataset.habitId = habitId;
    
    linkElement.innerHTML = `
      <span class="habit-link-icon">${iconClass}</span>
      <span class="habit-link-text">${habitName}</span>
      <span class="habit-link-type">(${typeLabel})</span>
  <button class="remove-quarter-habit-link-btn" onclick="_localYearlyGoalsManager.removeQuarterHabitLink('${quarterId}', '${habitId}')">
        ❌
      </button>
    `;

    habitsContainer.appendChild(linkElement);
  }

  // 習慣項目リンクを削除
  removeQuarterHabitLink(quarterId, habitId) {
    const linkElement = document.querySelector(
      `.quarter-habits-ids[data-quarter-id="${quarterId}"] [data-habit-id="${habitId}"]`
    );
    
    if (linkElement) {
      linkElement.remove();
    }
  }

  // テスト用：習慣項目を手動作成（デバッグ用）
  async createTestHabitItems() {
    if (!window.firebaseAuth?.currentUser) {
      console.log('ログインが必要です');
      return;
    }

    try {
      const { doc, setDoc } = this.getFirebaseRefs();
      
      const testHabits = [
        { id: 'habit_reading', name: '読書（30分）', category: 'learning' },
        { id: 'habit_exercise', name: '運動（20分）', category: 'health' },
        { id: 'habit_meditation', name: '瞑想（10分）', category: 'mental' },
        { id: 'habit_water', name: '水分摂取（2L）', category: 'health' },
        { id: 'habit_diary', name: '日記を書く', category: 'reflection' }
      ];

      for (const habit of testHabits) {
        const habitRef = doc(window.db, "allowed_users", window.firebaseAuth.currentUser.uid, "tracker", habit.id);
        await setDoc(habitRef, {
          title: habit.name,
          category: habit.category,
          habitTarget: true,
          type: 'habit',
          createdAt: new Date().toISOString()
        });
      }

      console.log('テスト習慣項目を作成しました');
      alert('テスト習慣項目を作成しました');
    } catch (error) {
      console.error('テスト習慣項目の作成に失敗:', error);
    }
  }
}

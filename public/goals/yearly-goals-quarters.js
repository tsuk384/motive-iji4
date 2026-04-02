// クォーター・習慣管理モジュール
// クォーター目標と習慣項目の管理を担当

export class YearlyGoalsQuartersManager {
  constructor(parentManager) {
    this.manager = parentManager;
  }

  // クォーター目標を追加
  addQuarterGoal(yearlyGoalId) {
    const quartersList = document.querySelector(`.quarter-goals-list[data-goal-id="${yearlyGoalId}"]`);
    if (!quartersList) return;

    const noGoalsMsg = quartersList.querySelector('.no-quarter-goals');
    if (noGoalsMsg) {
      noGoalsMsg.remove();
    }

    const quarterId = `quarter_${Date.now()}`;
    const showGuide = this.manager.mode === 'guide';
    const showAchievement = this.manager.mode === 'review';

    const quarterItem = document.createElement('div');
    quarterItem.className = 'quarter-goal-item';
    quarterItem.dataset.quarterId = quarterId;
    quarterItem.dataset.yearlyGoalId = yearlyGoalId;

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
          <button class="quarter-goal-btn delete-quarter-btn" data-quarter-id="${quarterId}">🗑️ 削除</button>
        </div>
      </div>
      <div class="quarter-goal-content">
        <input 
          type="text" 
          class="quarter-goal-text" 
          placeholder="このクォーターで達成したい具体的な目標を記述してください..."
          value=""
          data-quarter-id="${quarterId}"
        >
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
        <div class="quarter-mandala-title">🔗 関連マンダラ項目
          <button class="toggle-mandala-btn" data-quarter-id="${quarterId}" style="margin-left:1em;">表示/非表示</button>
        </div>
        <div class="quarter-mandala-ids" data-quarter-id="${quarterId}" style="max-height: 400px; overflow-y: auto;"></div>
      </div>
    `;

    quartersList.appendChild(quarterItem);
    this.setupQuarterGoalEventListeners(quarterItem);
    
    // 年間目標のすべてのマンダラ項目を表示
    this.displayYearlyMandalaItemsInQuarter(quarterId, yearlyGoalId);
    
    if (showGuide) {
      this.manager.ensureQuarterGuideExists(yearlyGoalId);
      this.manager.updateQuarterGuide(yearlyGoalId);
    }
  }
  // クォーター目標のイベントリスナー設定
  setupQuarterGoalEventListeners(quarterItem) {
    const quarterId = quarterItem.dataset.quarterId;
    const yearlyGoalId = quarterItem.dataset.yearlyGoalId;
    
    // ✅ テキスト入力の自動保存（変更時）
    const textInput = quarterItem.querySelector('.quarter-goal-text');
    if (textInput) {
      // デバウンス用タイマー
      let saveTimer = null;
      
      textInput.addEventListener('input', () => {
        // 既存のタイマーをクリア
        if (saveTimer) clearTimeout(saveTimer);
        
        // 500ms 後に自動保存（ユーザーが入力を終えるのを待つ）
        saveTimer = setTimeout(async () => {
          console.log('[setupQuarterGoalEventListeners] Auto-saving quarter text:', textInput.value);
          
          try {
            const goalText = textInput.value.trim();
            if (!goalText) {
              console.log('[setupQuarterGoalEventListeners] Quarter text is empty, skipping save');
              return;
            }

            const uid = window.firebaseAuth?.currentUser?.uid;
            if (!uid) return;

            // Firebase関数を取得
            const { doc, setDoc } = this.manager.getFirebaseRefs();
            if (!doc || !setDoc) {
              console.error('[setupQuarterGoalEventListeners] Firebase functions not available');
              return;
            }

            // goalsコレクション直下に保存（yearlyGoalIdフィールド付き）
            const quarterRef = doc(
              window.db,
              'allowed_users',
              uid,
              'goals',
              quarterId  // quarter_XXXXX を直接goals直下に保存
            );

            // テキストとyearlyGoalIdを更新
            await setDoc(quarterRef, { 
              text: goalText,
              yearlyGoalId: yearlyGoalId  // yearlyGoalIdを保存
            }, { merge: true });
            console.log('✅ クォーター目標テキストを自動保存しました:', goalText);
          } catch (error) {
            console.error('[setupQuarterGoalEventListeners] Auto-save error:', error);
          }
        }, 500);
      });
    }
    
    // 削除ボタン
    const deleteBtn = quarterItem.querySelector('.delete-quarter-btn');
    deleteBtn?.addEventListener('click', () => this.deleteQuarterGoal(yearlyGoalId, quarterId));

    // 習慣項目追加ボタン
    const addHabitBtn = quarterItem.querySelector('.add-quarter-habit-btn');
    addHabitBtn?.addEventListener('click', () => {
      // 選択肢を提示するメニューを表示
      this.showHabitActionMenu(quarterId);
    });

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
        radio.addEventListener('change', () => this.manager.updateQuarterGuide(yearlyGoalId));
      });
    }

    // 統合マンダラ・習慣セクション用の表示/非表示トグル
    const integratedBtn = quarterItem.querySelector('.toggle-integrated-btn');
    const integratedContainer = quarterItem.querySelector('.quarter-integrated-container');
    if (integratedBtn && integratedContainer) {
      integratedBtn.addEventListener('click', async () => {
        const nowHidden = integratedContainer.style.display === 'none';
        integratedContainer.style.display = nowHidden ? '' : 'none';
      });
    }

    // 旧構造のマンダラ表示/非表示トグル（互換性）
    const mandalaBtn = quarterItem.querySelector('.toggle-mandala-btn');
    const mandalaIds = quarterItem.querySelector('.quarter-mandala-ids');
    if (mandalaBtn && mandalaIds) {
      mandalaBtn.addEventListener('click', async () => {
        const nowHidden = mandalaIds.style.display === 'none';
        mandalaIds.style.display = nowHidden ? '' : 'none';
      });
    }

    // 旧構造の習慣表示/非表示トグル（互換性）
    const habitsBtn = quarterItem.querySelector('.toggle-habits-btn');
    const habitsIds = quarterItem.querySelector('.quarter-habits-ids');
    if (habitsBtn && habitsIds) {
      habitsBtn.addEventListener('click', async () => {
        const nowHidden = habitsIds.style.display === 'none';
        habitsIds.style.display = nowHidden ? '' : 'none';
      });
    }

    // 習慣編集ボタン（イベント委譲）
    quarterItem.addEventListener('click', async (e) => {
      if (e.target.classList.contains('edit-habit-btn') || e.target.closest('.edit-habit-btn')) {
        const btn = e.target.classList.contains('edit-habit-btn') ? e.target : e.target.closest('.edit-habit-btn');
        const habitId = btn.dataset.habitId;
        const quarterId = btn.dataset.quarterId;
        await this.editHabit(habitId, quarterId);
      }
      
      if (e.target.classList.contains('unlink-habit-btn') || e.target.closest('.unlink-habit-btn')) {
        const btn = e.target.classList.contains('unlink-habit-btn') ? e.target : e.target.closest('.unlink-habit-btn');
        const habitId = btn.dataset.habitId;
        const quarterId = btn.dataset.quarterId;
        const mandalaKey = btn.dataset.mandalaKey;
        await this.unlinkHabit(habitId, quarterId, mandalaKey);
      }
    });
  }

  // クォーター目標を保存
  async saveQuarterGoal(yearlyGoalId, quarterId) {
    if (!window.firebaseAuth?.currentUser) {
      alert('ログインが必要です');
      return;
    }

    const quarterItem = document.querySelector(`.quarter-goal-item[data-quarter-id="${quarterId}"]`);
    if (!quarterItem) return;

    const goalInput = quarterItem.querySelector('.quarter-goal-text');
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
      this.manager.showSaveIndicator(quarterId, 'quarter');
      
      // マンダラリンク状態を更新
      this.displayYearlyMandalaItemsInQuarter(quarterId, yearlyGoalId);
      this.updateYearlyMandalaLinkStatus(yearlyGoalId);
      
      this.manager.updateQuarterGuide(yearlyGoalId);
      
    } catch (error) {
      console.error('クォーター目標の保存に失敗:', error);
      alert('保存に失敗しました: ' + error.message);
    }
  }

  // Firestoreにクォーター目標データを保存
  async saveQuarterGoalData(quarterData) {
    try {
      if (!window.firebaseAuth?.currentUser) {
        console.warn('ユーザーがログインしていません');
        return;
      }

      if (!quarterData || !quarterData.id) {
        throw new Error('有効なクォーター目標データが必要です');
      }

      const { doc, setDoc } = this.manager.getFirebaseRefs();
      
      if (!doc || !setDoc) {
        throw new Error('Firebase関数が利用できません');
      }

      // ステップ1：goalsコレクション直下に保存（yearlyGoalIdフィールド付き）
      const quarterRef = doc(
        window.db, 
        'allowed_users', 
        window.firebaseAuth.currentUser.uid, 
        'goals', 
        quarterData.id  // quarter_XXXXX を直接goals直下に保存
      );
      
      const dataToSave = {
        ...quarterData,
        yearlyGoalId: quarterData.yearlyGoalId,  // 重要：yearlyGoalIdを明示的に追加
        updatedAt: new Date().toISOString()
      };

      await setDoc(quarterRef, dataToSave, { merge: true });
      console.log('[saveQuarterGoalData] Saved quarter to goals collection:', {
        quarterId: quarterData.id,
        yearlyGoalId: quarterData.yearlyGoalId
      });
      this.manager.showSaveIndicator(quarterData.id, 'quarter');

    } catch (error) {
      if (error.code === 'permission-denied') {
        console.error('権限がないため保存できません:', error);
      } else {
        console.error('クォーター目標の保存に失敗:', error);
      }
    }
  }

  // クォーター目標を削除
  async deleteQuarterGoal(yearlyGoalId, quarterId) {
    if (!confirm('このクォーター目標を削除しますか？')) {
      return;
    }

    try {
      const { doc, deleteDoc } = this.manager.getFirebaseRefs();
      
      // 正しいパス: goalsコレクション直下にquarter_XXXXXが保存されている
      const quarterRef = doc(
        window.db, 
        'allowed_users', 
        window.firebaseAuth.currentUser.uid, 
        'goals', 
        quarterId  // quarter_XXXXX
      );
      
      await deleteDoc(quarterRef);

      const quarterItem = document.querySelector(`.quarter-goal-item[data-quarter-id="${quarterId}"]`);
      if (quarterItem) {
        quarterItem.remove();
      }

      console.log('クォーター目標を削除しました:', quarterId);
    } catch (error) {
      console.error('クォーター目標の削除に失敗:', error);
      alert('削除に失敗しました: ' + error.message);
    }
  }

  // クォーターのマンダラリンクを収集
  collectQuarterMandalaLinks(quarterId) {
    const linksContainer = document.querySelector(`[data-quarter-id="${quarterId}"] .quarter-mandala-ids`);
    console.log(`[collectQuarterMandalaLinks] quarterId: ${quarterId}`);
    console.log(`[collectQuarterMandalaLinks] linksContainer found:`, !!linksContainer);
    
    if (!linksContainer) {
      console.log(`[collectQuarterMandalaLinks] ERROR: linksContainer not found for quarterId: ${quarterId}`);
      return [];
    }

    console.log(`[collectQuarterMandalaLinks] linksContainer.innerHTML:`, linksContainer.innerHTML.substring(0, 200));
    
    const links = [];
    // linked クラスを持つ要素のみを収集（紐づいているもの）
    const linkElements = linksContainer.querySelectorAll('[data-group-key].linked');
    
    console.log(`[collectQuarterMandalaLinks] linkElements found with selector '[data-group-key].linked':`, linkElements.length);
    
    // デバッグ：全要素を表示
    const allElements = linksContainer.querySelectorAll('[data-group-key]');
    console.log(`[collectQuarterMandalaLinks] all elements with [data-group-key]:`, allElements.length);
    allElements.forEach(el => {
      console.log(`  - groupKey=${el.dataset.groupKey}, itemId=${el.dataset.itemId}, classList=${el.className}`);
    });
    
    linkElements.forEach(element => {
      const groupKey = element.dataset.groupKey;
      const itemId = element.dataset.itemId;
      if (groupKey && itemId) {
        links.push({ groupKey, itemId });
      }
    });

    console.log(`[collectQuarterMandalaLinks] Final result (${quarterId}):`, links);
    return links;
  }

  // クォーター用マンダラリンク直接追加
  addQuarterMandalaLinkDirect(quarterId, groupKey, itemId) {
    console.log('🔗 addQuarterMandalaLinkDirect START:', { quarterId, groupKey, itemId });
    const mandalaContainer = document.querySelector(`[data-quarter-id="${quarterId}"] .quarter-mandala-ids`);
    if (!mandalaContainer) {
      console.error('マンダラコンテナが見つかりません:', quarterId);
      return;
    }

    const quarterItem = document.querySelector(`.quarter-goal-item[data-quarter-id="${quarterId}"]`);
    const yearlyGoalId = quarterItem?.dataset.yearlyGoalId;
    
    const itemElement = mandalaContainer.querySelector(`[data-group-key="${groupKey}"][data-item-id="${itemId}"]`);
    console.log(`  → itemElement found:`, !!itemElement);
    
    if (itemElement) {
      console.log(`  → Before: classList=`, itemElement.className);
      itemElement.classList.remove('unlinked');
      itemElement.classList.add('linked');
      console.log(`  → After: classList=`, itemElement.className);
    } else {
      console.log(`  → No itemElement found with selector [data-group-key="${groupKey}"][data-item-id="${itemId}"]`);
    }

    // DOM 更新後、次のフレームで Firestore に保存（DOM 更新反映を待つ）
    if (yearlyGoalId) {
      requestAnimationFrame(() => {
        console.log('  → requestAnimationFrame: Firestore に保存開始');
        // 重要: await で保存完了を待つ必要があるため、非同期IIFE を使用
        (async () => {
          await this.saveQuarterMandalaLinks(quarterId, yearlyGoalId);
        })();
      });
    } else {
      console.log('  → yearlyGoalId not found, skipping save');
    }
  }

  // クォーター用マンダラリンク削除
  removeQuarterMandalaLink(quarterId, groupKey, itemId) {
    console.log('🗑️ removeQuarterMandalaLink START:', { quarterId, groupKey, itemId });
    const mandalaContainer = document.querySelector(`[data-quarter-id="${quarterId}"] .quarter-mandala-ids`);
    if (!mandalaContainer) {
      console.error('マンダラコンテナが見つかりません:', quarterId);
      return;
    }

    const itemElement = mandalaContainer.querySelector(`[data-group-key="${groupKey}"][data-item-id="${itemId}"]`);
    console.log(`  → itemElement found:`, !!itemElement);
    
    if (itemElement) {
      console.log(`  → Before: classList=`, itemElement.className);
      itemElement.classList.remove('linked');
      itemElement.classList.add('unlinked');
      console.log(`  → After: classList=`, itemElement.className);
    } else {
      console.log(`  → No itemElement found with selector [data-group-key="${groupKey}"][data-item-id="${itemId}"]`);
    }

    // DOM 更新後、次のフレームで Firestore に保存（DOM 更新反映を待つ）
    const quarterItem = document.querySelector(`.quarter-goal-item[data-quarter-id="${quarterId}"]`);
    const yearlyGoalId = quarterItem?.dataset.yearlyGoalId;
    if (yearlyGoalId) {
      requestAnimationFrame(() => {
        console.log('  → requestAnimationFrame: Firestore に保存開始');
        // 重要: await で保存完了を待つ必要があるため、非同期IIFE を使用
        (async () => {
          await this.saveQuarterMandalaLinks(quarterId, yearlyGoalId);
        })();
      });
    } else {
      console.log('  → yearlyGoalId not found, skipping save');
    }
  }

  // クォーター側の現在のマンダラリンク状態を Firestore に保存
  async saveQuarterMandalaLinks(quarterId, yearlyGoalId) {
    console.log('saveQuarterMandalaLinks START:', { quarterId, yearlyGoalId });
    try {
      if (!window.firebaseAuth?.currentUser) {
        console.warn('ユーザーがログインしていません');
        return;
      }

      // 現在のリンク状態を収集
      console.log('  → 現在のリンク状態を収集中...');
      const mandalaLinks = this.collectQuarterMandalaLinks(quarterId);
      console.log('  → 保存するマンダラリンク:', mandalaLinks);

      // Firestore に保存（正しいパス：goals直下のquarter_XXXXX）
      const { doc, setDoc } = this.manager.getFirebaseRefs();
      
      if (!doc || !setDoc) {
        console.error('Firebase関数が利用できません');
        return;
      }

      console.log('  → Firestoreパスで保存中...');
      const quarterRef = doc(
        window.db,
        'allowed_users',
        window.firebaseAuth.currentUser.uid,
        'goals',
        quarterId  // quarter_XXXXX を直接 goals 直下に
      );

      console.log('  → Firestore に書き込み中...');
      await setDoc(quarterRef, { mandalaLinks }, { merge: true });
      console.log('  → ✅ マンダラリンクを保存しました');

      // 年間目標側のマンダラリンク状態を更新（非同期処理を待つ）
      console.log('  → UI を更新中...');
      await this.displayYearlyMandalaItemsInQuarter(quarterId, yearlyGoalId, mandalaLinks);
      this.updateYearlyMandalaLinkStatus(yearlyGoalId);
      console.log('  → ✅ UI を更新完了');
    } catch (error) {
      console.error('  ❌ マンダラリンク保存エラー:', error);
    }
  }

  // DOM から習慣項目リンクを収集
  collectQuarterHabitLinks(quarterId) {
    // 統合コンテナから取得（新構造）、または旧コンテナから取得（互換性）
    let habitsContainer = document.querySelector(`[data-quarter-id="${quarterId}"] .quarter-integrated-container .quarter-habits-ids`);
    if (!habitsContainer) {
      habitsContainer = document.querySelector(`[data-quarter-id="${quarterId}"] .quarter-habits-ids`);
    }
    
    if (!habitsContainer) {
      console.log('[collectQuarterHabitLinks] habitsContainer not found:', quarterId);
      return [];
    }

    const habitElements = habitsContainer.querySelectorAll('.quarter-habit-link-item');
    const habitLinks = Array.from(habitElements).map(el => ({
      habitId: el.dataset.habitId,
      habitName: el.querySelector('.habit-link-text')?.textContent || ''
    }));

    console.log('[collectQuarterHabitLinks] Collected habits:', habitLinks);
    return habitLinks;
  }

  // 習慣項目リンクを Firestore に保存
  async saveQuarterHabitLinks(quarterId, yearlyGoalId) {
    try {
      console.log('[saveQuarterHabitLinks] START:', { quarterId, yearlyGoalId });
      
      const habitLinks = this.collectQuarterHabitLinks(quarterId);
      console.log('[saveQuarterHabitLinks] habitLinks to save:', habitLinks);

      const uid = window.firebaseAuth?.currentUser?.uid;
      if (!uid) {
        console.error('[saveQuarterHabitLinks] User not authenticated');
        return false;
      }

      // 正しいパス：goals/{quarterId} に直接保存
      const { doc, setDoc } = this.manager.getFirebaseRefs();
      if (!doc || !setDoc) {
        console.error('[saveQuarterHabitLinks] Firebase functions not available');
        return false;
      }

      const quarterRef = doc(
        window.db,
        'allowed_users',
        uid,
        'goals',
        quarterId  // quarter_XXXXX を直接 goals 直下に
      );

      console.log('[saveQuarterHabitLinks] Saving to Firestore path:', `allowed_users/${uid}/goals/${quarterId}`);
      
      // 習慣リンクを更新（他のフィールドはそのまま）
      await setDoc(quarterRef, { habitLinks }, { merge: true });
      console.log('[saveQuarterHabitLinks] ✅ 習慣項目を保存しました:', habitLinks);
      
      // 保存後、実際に保存されたか確認
      const { getDoc } = this.manager.getFirebaseRefs();
      const savedDoc = await getDoc(quarterRef);
      console.log('[saveQuarterHabitLinks] Verification - saved data:', savedDoc.data());
      
      return true;
    } catch (error) {
      console.error('[saveQuarterHabitLinks] Error:', error);
      return false;
    }
  }

  // クォーター目標のマンダラ表示を更新
  async refreshMandalaDisplayForQuarter(quarterId, yearlyGoalId) {
    console.log('[refreshMandalaDisplayForQuarter] START:', { quarterId, yearlyGoalId });
    
    try {
      const uid = window.firebaseAuth?.currentUser?.uid;
      if (!uid) {
        console.error('[refreshMandalaDisplayForQuarter] User not logged in');
        return;
      }
      
      const { doc, getDoc } = this.manager.getFirebaseRefs();
      const quarterRef = doc(window.db, 'allowed_users', uid, 'goals', quarterId);
      const quarterDoc = await getDoc(quarterRef);
      
      if (quarterDoc.exists()) {
        const mandalaLinks = quarterDoc.data().mandalaLinks || [];
        console.log('[refreshMandalaDisplayForQuarter] Reloading with mandalaLinks:', mandalaLinks);
        await this.displayYearlyMandalaItemsInQuarter(quarterId, yearlyGoalId, mandalaLinks);
      }
    } catch (error) {
      console.error('[refreshMandalaDisplayForQuarter] Error:', error);
    }
  }

  // 習慣項目リンクを直接追加
  async addQuarterHabitLinkDirect(quarterId, habitId, habitName) {
    console.log('習慣項目リンク追加:', { quarterId, habitId, habitName });
    
    // クォーター要素を確認（.quarter-goal-item を明示的に指定）
    const quarterItem = document.querySelector(`.quarter-goal-item[data-quarter-id="${quarterId}"]`);
    console.log('  quarterItem found:', !!quarterItem);
    
    if (!quarterItem) {
      console.error('  ❌ クォーター要素が見つかりません:', quarterId);
      return;
    }
    
    // 習慣セクションを確認
    const habitsSection = quarterItem.querySelector('.quarter-habits-section');
    console.log('  habitsSection found:', !!habitsSection);
    
    // 統合コンテナから探す（新構造）、またはクォーター習慣IDsから探す（旧構造）
    let habitsContainer = quarterItem.querySelector('.quarter-integrated-container .quarter-habits-ids');
    if (!habitsContainer) {
      habitsContainer = quarterItem.querySelector('.quarter-habits-ids');
    }
    
    console.log('  habitsContainer found:', !!habitsContainer);
    
    if (!habitsContainer) {
      console.error('  ❌ 習慣コンテナが見つかりません:', quarterId);
      console.error('  quarterItem HTML (first 1500 chars):', quarterItem.innerHTML.substring(0, 1500));
      console.error('  quarterItem classes:', quarterItem.className);
      console.error('  quarterItem children count:', quarterItem.children.length);
      console.error('  quarterItem children:', Array.from(quarterItem.children).map(c => c.className));
      return;
    }

    // 重複チェック（quarterItemは既に取得済み）
    const existingLink = quarterItem.querySelector(`[data-habit-id="${habitId}"]`);
    const yearlyGoalId = quarterItem.dataset.yearlyGoalId;
    
    if (existingLink) {
      console.log('既に存在する習慣リンクです');
      // 既存の場合でもマンダラ表示を更新
      if (yearlyGoalId) {
        await this.refreshMandalaDisplayForQuarter(quarterId, yearlyGoalId);
      }
      return;
    }

    // リンク要素を作成
    const linkElement = document.createElement('div');
    linkElement.className = 'quarter-habit-link-item';
    linkElement.dataset.habitId = habitId;
    
    linkElement.innerHTML = `
      <span class="habit-link-icon">🎯</span>
      <span class="habit-link-id" style="font-size: 0.8rem; color: #999; margin-right: 0.5rem;">[${habitId}]</span>
      <span class="habit-link-text">${habitName}</span>
      <button class="remove-quarter-habit-link-btn" onclick="window._localYearlyGoalsManager.removeQuarterHabitLink('${quarterId}', '${habitId}')">
        ❌
      </button>
    `;

    habitsContainer.appendChild(linkElement);

    // Firestore に保存
    if (yearlyGoalId) {
      await this.saveQuarterHabitLinks(quarterId, yearlyGoalId);
      
      // マンダラアイテムの表示を更新（習慣が追加されたことを反映）
      await this.refreshMandalaDisplayForQuarter(quarterId, yearlyGoalId);
    }
  }

  // 習慣項目リンクを削除
  async removeQuarterHabitLink(quarterId, habitId) {
    const linkElement = document.querySelector(
      `[data-quarter-id="${quarterId}"] .quarter-habits-ids [data-habit-id="${habitId}"]`
    );
    
    if (linkElement) {
      linkElement.remove();
    }

    // Firestore に保存
    const quarterElement = document.querySelector(`.quarter-goal-item[data-quarter-id="${quarterId}"]`);
    const yearlyGoalId = quarterElement?.dataset.yearlyGoalId;
    if (yearlyGoalId) {
      await this.saveQuarterHabitLinks(quarterId, yearlyGoalId);
      
      // 習慣削除後、マンダラ項目の表示を再更新（削除した習慣が関連マンダラから削除されるように）
      console.log('[removeQuarterHabitLink] Refreshing mandala display after habit removal');
      // Firestore から現在のmandalaLinksを取得して、displayYearlyMandalaItemsInQuarter を呼び出す
      try {
        const uid = window.firebaseAuth?.currentUser?.uid;
        if (uid) {
          const { doc, getDoc } = this.manager.getFirebaseRefs();
          const quarterRef = doc(window.db, 'allowed_users', uid, 'goals', quarterId);
          const quarterDoc = await getDoc(quarterRef);
          if (quarterDoc.exists()) {
            const mandalaLinks = quarterDoc.data().mandalaLinks || [];
            await this.displayYearlyMandalaItemsInQuarter(quarterId, yearlyGoalId, mandalaLinks);
          }
        }
      } catch (error) {
        console.error('[removeQuarterHabitLink] Error refreshing mandala display:', error);
      }
    }
  }

  // クォーター目標側：年間目標のすべてのマンダラ項目を表示し、紐づき状態を視覚化
  async displayYearlyMandalaItemsInQuarter(quarterId, yearlyGoalId, savedMandalaLinks = null) {
    console.log('[displayYearlyMandalaItemsInQuarter] START:', { quarterId, yearlyGoalId, savedMandalaLinks });
    // 統合コンテナから取得（新構造）、または旧コンテナから取得（互換性）
    let mandalaContainer = document.querySelector(`[data-quarter-id="${quarterId}"] .quarter-integrated-container .quarter-mandala-ids`);
    if (!mandalaContainer) {
      mandalaContainer = document.querySelector(`[data-quarter-id="${quarterId}"] .quarter-mandala-ids`);
    }
    
    if (!mandalaContainer) {
      console.log('[displayYearlyMandalaItemsInQuarter] ERROR: mandalaContainer not found for', quarterId);
      return;
    }

    // 年間目標の全マンダラリンクを取得
    const yearlyMandalaLinks = this.manager.collectMandalaLinks(yearlyGoalId);
    console.log(`[displayYearlyMandalaItemsInQuarter] yearlyMandalaLinks (${yearlyGoalId}):`, yearlyMandalaLinks);
    
    // 現在のクォーター側で紐づいているマンダラリンクを取得
    // 優先順: 1) 引数で渡された savedMandalaLinks（Firestore から取得したデータ） 2) Firestore から直接取得 3) DOM から取得
    let quarterMandalaLinks;
    if (savedMandalaLinks && Array.isArray(savedMandalaLinks)) {
      console.log(`[displayYearlyMandalaItemsInQuarter] Using savedMandalaLinks from argument:`, savedMandalaLinks);
      quarterMandalaLinks = savedMandalaLinks;
    } else if (window.firebaseAuth?.currentUser) {
      // Firestore から直接取得を試みる
      console.log('[displayYearlyMandalaItemsInQuarter] Attempting to load mandalaLinks from Firestore');
      try {
        const { doc, getDoc } = this.manager.getFirebaseRefs();
        const quarterRef = doc(
          window.db,
          'allowed_users',
          window.firebaseAuth.currentUser.uid,
          'goals',
          quarterId
        );
        const quarterSnap = await getDoc(quarterRef);
        const firestoreMandalaLinks = quarterSnap.data()?.mandalaLinks;
        
        if (firestoreMandalaLinks && Array.isArray(firestoreMandalaLinks)) {
          console.log('[displayYearlyMandalaItemsInQuarter] Loaded mandalaLinks from Firestore:', firestoreMandalaLinks);
          quarterMandalaLinks = firestoreMandalaLinks;
        } else {
          console.log('[displayYearlyMandalaItemsInQuarter] No mandalaLinks in Firestore, collecting from DOM');
          quarterMandalaLinks = this.collectQuarterMandalaLinks(quarterId);
        }
      } catch (error) {
        console.error('[displayYearlyMandalaItemsInQuarter] Error loading from Firestore, falling back to DOM:', error);
        quarterMandalaLinks = this.collectQuarterMandalaLinks(quarterId);
      }
    } else {
      console.log('[displayYearlyMandalaItemsInQuarter] savedMandalaLinks not provided, collecting from DOM');
      quarterMandalaLinks = this.collectQuarterMandalaLinks(quarterId);
    }
    
    console.log(`[displayYearlyMandalaItemsInQuarter] quarterMandalaLinks (${quarterId}):`, quarterMandalaLinks);
    const linkedMandalaKeys = new Set(quarterMandalaLinks.map(link => `${link.groupKey}-${link.itemId}`));
    console.log(`[displayYearlyMandalaItemsInQuarter] linkedMandalaKeys:`, linkedMandalaKeys);

    // クォーター側の習慣リンクを取得
    // 優先順: 1) Firestore から取得 2) DOM から取得（フォールバック）
    let habitLinks = [];
    if (window.firebaseAuth?.currentUser) {
      try {
        const { doc, getDoc } = this.manager.getFirebaseRefs();
        const quarterRef = doc(
          window.db,
          'allowed_users',
          window.firebaseAuth.currentUser.uid,
          'goals',
          quarterId
        );
        const quarterSnap = await getDoc(quarterRef);
        
        console.log('[displayYearlyMandalaItemsInQuarter] quarterSnap.exists():', quarterSnap.exists());
        if (quarterSnap.exists()) {
          console.log('[displayYearlyMandalaItemsInQuarter] quarterSnap.data():', quarterSnap.data());
          const firestoreHabitLinks = quarterSnap.data()?.habitLinks;
          
          if (firestoreHabitLinks && Array.isArray(firestoreHabitLinks)) {
            console.log('[displayYearlyMandalaItemsInQuarter] Loaded habitLinks from Firestore:', firestoreHabitLinks);
            habitLinks = firestoreHabitLinks;
          } else {
            console.log('[displayYearlyMandalaItemsInQuarter] No habitLinks in Firestore, collecting from DOM. firestoreHabitLinks:', firestoreHabitLinks);
            habitLinks = this.collectQuarterHabitLinks(quarterId);
          }
        } else {
          console.log('[displayYearlyMandalaItemsInQuarter] Quarter document does not exist, collecting from DOM');
          habitLinks = this.collectQuarterHabitLinks(quarterId);
        }
      } catch (error) {
        console.error('[displayYearlyMandalaItemsInQuarter] Error loading habitLinks from Firestore:', error);
        habitLinks = this.collectQuarterHabitLinks(quarterId);
      }
    } else {
      habitLinks = this.collectQuarterHabitLinks(quarterId);
    }
    
    console.log('[displayYearlyMandalaItemsInQuarter] habitLinks:', habitLinks);
    
    // 習慣のFirebaseデータを取得して、linkedMandalaItems を確認
    const habitsByMandala = {};
    if (window.firebaseAuth?.currentUser) {
      console.log('[displayYearlyMandalaItemsInQuarter] ログイン状態確認: OK');
      const { collection, getDocs } = this.manager.getFirebaseRefs();
      const mChartRef = collection(window.db, "allowed_users", window.firebaseAuth.currentUser.uid, "mChart");
      
      try {
        const mChartSnapshot = await getDocs(mChartRef);
        console.log('[displayYearlyMandalaItemsInQuarter] Firebase mChart取得完了, ドキュメント数:', mChartSnapshot.size);
        
        const habitDataMap = {};
        mChartSnapshot.forEach(doc => {
          const data = doc.data();
          habitDataMap[doc.id] = data;
          console.log(`[displayYearlyMandalaItemsInQuarter]   mChart doc (${doc.id}):`, {
            title: data.title,
            trackerFlag: data.trackerFlag,
            linkedMandalaItems: data.linkedMandalaItems
          });
        });
        
        console.log('[displayYearlyMandalaItemsInQuarter] habitDataMap created:', Object.keys(habitDataMap).length, 'items');
        
        // クォーター側の習慣ごとに、linkedMandalaItems を確認
        habitLinks.forEach(habit => {
          console.log(`[displayYearlyMandalaItemsInQuarter] Processing habit: ${habit.habitId}`);
          const habitData = habitDataMap[habit.habitId];
          if (!habitData) {
            console.log(`[displayYearlyMandalaItemsInQuarter]   WARNING: habitData not found for ${habit.habitId}`);
            return;
          }
          
          console.log(`[displayYearlyMandalaItemsInQuarter]   habitData found:`, habitData);
          
          if (habitData && habitData.linkedMandalaItems) {
            console.log(`[displayYearlyMandalaItemsInQuarter]   linkedMandalaItems:`, habitData.linkedMandalaItems);
            habitData.linkedMandalaItems.forEach(mandalaKey => {
              console.log(`[displayYearlyMandalaItemsInQuarter]     Adding habit to mandalaKey: ${mandalaKey}`);
              if (!habitsByMandala[mandalaKey]) {
                habitsByMandala[mandalaKey] = [];
              }
              habitsByMandala[mandalaKey].push({
                habitId: habit.habitId,
                habitName: habitData.title || habitData.text || habit.habitId
              });
            });
          } else {
            console.log(`[displayYearlyMandalaItemsInQuarter]   No linkedMandalaItems found for ${habit.habitId}`);
          }
        });
        
        console.log('[displayYearlyMandalaItemsInQuarter] habitsByMandala (after Firebase check):', habitsByMandala);
      } catch (error) {
        console.error('[displayYearlyMandalaItemsInQuarter] Firebase取得エラー:', error);
      }
    } else {
      console.log('[displayYearlyMandalaItemsInQuarter] ログイン状態: OFF - habitsByMandala は空');
    }
    
    // DOM再確認：コンテナが存在するか（別のGoalで置き換わっていないか）
    mandalaContainer = document.querySelector(`[data-quarter-id="${quarterId}"] .quarter-integrated-container .quarter-mandala-ids`);
    if (!mandalaContainer) {
      mandalaContainer = document.querySelector(`[data-quarter-id="${quarterId}"] .quarter-mandala-ids`);
    }
    if (!mandalaContainer) {
      console.log('[displayYearlyMandalaItemsInQuarter] WARNING: mandalaContainer was replaced during async operation for', quarterId);
      return;
    }
    
    // マンダラ項目を表示
    this._renderMandalaItems(quarterId, mandalaContainer, yearlyMandalaLinks, linkedMandalaKeys, habitsByMandala);
  }

  // マンダラ項目をレンダリング（内部メソッド）
  _renderMandalaItems(quarterId, mandalaContainer, yearlyMandalaLinks, linkedMandalaKeys, habitsByMandala) {
    console.log('[_renderMandalaItems] START with habitsByMandala:', habitsByMandala);
    
    // コンテナをクリア
    mandalaContainer.innerHTML = '';
    console.log(`[_renderMandalaItems] Cleared mandalaContainer`);

    // 年間目標の全マンダラ項目を表示（昇順でソート）
    const sortedMandalaLinks = [...yearlyMandalaLinks].sort((a, b) => {
      const keyA = parseInt(a.groupKey || '0');
      const keyB = parseInt(b.groupKey || '0');
      const idA = parseInt(a.itemId || '0');
      const idB = parseInt(b.itemId || '0');
      
      if (keyA !== keyB) return keyA - keyB;
      return idA - idB;
    });

    console.log('[_renderMandalaItems] sortedMandalaLinks:', sortedMandalaLinks.map(l => `${l.groupKey}-${l.itemId}`));

    sortedMandalaLinks.forEach(link => {
      const mandalaKey = `${link.groupKey}-${link.itemId}`;
      const mandalaText = this.manager.mandalaData[mandalaKey] || mandalaKey;
      const isLinked = linkedMandalaKeys.has(mandalaKey);

      console.log(`[_renderMandalaItems] Rendering ${mandalaKey}:`, {
        text: mandalaText,
        isLinked,
        relatedHabits: habitsByMandala[mandalaKey] ? habitsByMandala[mandalaKey].length : 0
      });

      // マンダラ項目のコンテナ（階層構造）
      const mandalaContainer_item = document.createElement('div');
      mandalaContainer_item.style.marginBottom = '1.5rem';
      mandalaContainer_item.style.borderRadius = '8px';
      mandalaContainer_item.style.overflow = 'hidden';
      mandalaContainer_item.style.boxShadow = '0 2px 8px rgba(0,0,0,0.08)';

      // マンダラ項目本体（ヘッダー）
      const mandalaHeaderRow = document.createElement('div');
      mandalaHeaderRow.className = 'mandala-header-row';
      mandalaHeaderRow.style.display = 'flex';
      mandalaHeaderRow.style.alignItems = 'center';
      mandalaHeaderRow.style.padding = '1rem';
      mandalaHeaderRow.style.background = isLinked ? '#f0f9ff' : '#f9fafb';
      mandalaHeaderRow.style.borderLeft = isLinked ? '4px solid #3498db' : '4px solid #bdc3c7';
      mandalaHeaderRow.style.gap = '1rem';
      mandalaHeaderRow.style.justifyContent = 'space-between';
      
      const itemElement = document.createElement('div');
      itemElement.className = `quarter-mandala-link-item ${isLinked ? 'linked' : 'unlinked'}`;
      itemElement.dataset.groupKey = link.groupKey;
      itemElement.dataset.itemId = link.itemId;
      itemElement.dataset.linked = isLinked ? 'true' : 'false';
      itemElement.style.cursor = 'pointer';
      itemElement.style.flex = '1';
      itemElement.style.padding = '0.5rem';
      itemElement.style.borderRadius = '6px';
      itemElement.style.transition = 'all 0.3s ease';
      itemElement.style.background = isLinked ? '#dbeafe' : '#f3f4f6';
      
      itemElement.innerHTML = `
        <div style="display: flex; flex-direction: column; gap: 0.25rem;">
          <span class="mandala-link-text" style="font-weight: 600; color: #2c3e50; font-size: 1rem;">${mandalaText}</span>
          <span class="mandala-link-id" style="font-size: 0.8rem; color: #999;">ID: ${mandalaKey}</span>
        </div>
      `;
      
      // クリック時に有効/無効を切り替え
      itemElement.addEventListener('click', (e) => {
        e.stopPropagation();
        this.toggleQuarterMandalaLink(quarterId, link.groupKey, link.itemId);
      });

      itemElement.addEventListener('mouseenter', () => {
        itemElement.style.background = isLinked ? '#bae6fd' : '#e5e7eb';
      });

      itemElement.addEventListener('mouseleave', () => {
        itemElement.style.background = isLinked ? '#dbeafe' : '#f3f4f6';
      });
      
      // マンダラ項目に紐づいた習慣を追加するボタン
      const addHabitBtn = document.createElement('button');
      addHabitBtn.className = 'add-habit-to-mandala-btn';
      addHabitBtn.innerHTML = '➕ 習慣追加';
      addHabitBtn.style.padding = '0.6rem 1.2rem';
      addHabitBtn.style.background = '#f97316';
      addHabitBtn.style.color = 'white';
      addHabitBtn.style.border = 'none';
      addHabitBtn.style.borderRadius = '6px';
      addHabitBtn.style.cursor = 'pointer';
      addHabitBtn.style.fontWeight = '600';
      addHabitBtn.style.transition = 'all 0.3s ease';
      addHabitBtn.style.fontSize = '0.9rem';

      addHabitBtn.addEventListener('mouseenter', () => {
        addHabitBtn.style.background = '#ea580c';
        addHabitBtn.style.transform = 'translateY(-2px)';
      });

      addHabitBtn.addEventListener('mouseleave', () => {
        addHabitBtn.style.background = '#f97316';
        addHabitBtn.style.transform = 'translateY(0)';
      });

      addHabitBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.showHabitSelectionForMandalaItem(quarterId, mandalaKey, link.groupKey, link.itemId);
      });
      
      mandalaHeaderRow.appendChild(itemElement);
      mandalaHeaderRow.appendChild(addHabitBtn);
      mandalaContainer_item.appendChild(mandalaHeaderRow);
      // マンダラに関連する習慣項目を表示
      const relatedHabits = habitsByMandala[mandalaKey] || [];
      console.log(`[_renderMandalaItems]   ${mandalaKey} relatedHabits:`, relatedHabits);
      
      if (relatedHabits.length > 0) {
        const habitsSubContainer = document.createElement('div');
        habitsSubContainer.style.background = '#fafafa';
        habitsSubContainer.style.padding = '0.75rem 1rem';
        habitsSubContainer.style.borderTop = '1px solid #e5e7eb';
        habitsSubContainer.style.display = 'flex';
        habitsSubContainer.style.flexDirection = 'column';
        habitsSubContainer.style.gap = '0.5rem';
        
        relatedHabits.forEach((habit, index) => {
          console.log(`[_renderMandalaItems]     Habit ${index}: ${habit.habitId} (${habit.habitName})`);
          
          const habitElement = document.createElement('div');
          habitElement.style.padding = '0.75rem';
          habitElement.style.background = 'white';
          habitElement.style.borderRadius = '6px';
          habitElement.style.borderLeft = '3px solid #667eea';
          habitElement.style.display = 'flex';
          habitElement.style.alignItems = 'center';
          habitElement.style.gap = '0.75rem';
          habitElement.style.justifyContent = 'space-between';
          
          habitElement.innerHTML = `
            <div style="display: flex; align-items: center; gap: 0.5rem; flex: 1;">
              <span style="font-size: 1.2rem;">🎯</span>
              <span style="flex: 1; font-weight: 500; color: #2c3e50;">${habit.habitName}</span>
            </div>
            <div style="display: flex; align-items: center; gap: 0.5rem;">
              <span style="font-size: 0.75rem; color: #fff; background: #667eea; padding: 0.25rem 0.75rem; border-radius: 12px; white-space: nowrap;">${habit.habitId}</span>
              <button class="edit-habit-btn" data-habit-id="${habit.habitId}" data-quarter-id="${quarterId}" style="padding: 0.25rem 0.5rem; background: #3498db; color: white; border: none; border-radius: 4px; cursor: pointer; font-size: 0.75rem;">✏️ 編集</button>
              <button class="unlink-habit-btn" data-habit-id="${habit.habitId}" data-quarter-id="${quarterId}" data-mandala-key="${mandalaKey}" style="padding: 0.25rem 0.5rem; background: #e74c3c; color: white; border: none; border-radius: 4px; cursor: pointer; font-size: 0.75rem;">🔗 解除</button>
            </div>
          `;
          habitsSubContainer.appendChild(habitElement);
        });
        
        mandalaContainer_item.appendChild(habitsSubContainer);
      }

      mandalaContainer.appendChild(mandalaContainer_item);
      console.log(`[_renderMandalaItems]   Created element for ${mandalaKey}`);
    });
    
    console.log('[_renderMandalaItems] END: DOM elements created');
  }

  // クォーター用マンダラリンク：クリックで有効/無効を切り替え
  toggleQuarterMandalaLink(quarterId, groupKey, itemId) {
    // 統合コンテナから取得（新構造）、または旧コンテナから取得（互換性）
    let mandalaContainer = document.querySelector(`[data-quarter-id="${quarterId}"] .quarter-integrated-container .quarter-mandala-ids`);
    if (!mandalaContainer) {
      mandalaContainer = document.querySelector(`[data-quarter-id="${quarterId}"] .quarter-mandala-ids`);
    }
    
    if (!mandalaContainer) return;

    const itemElement = mandalaContainer.querySelector(`[data-group-key="${groupKey}"][data-item-id="${itemId}"]`);
    if (!itemElement) return;

    const isCurrentlyLinked = itemElement.classList.contains('linked');
    
    if (isCurrentlyLinked) {
      // 現在リンク済み → リンク解除
      console.log('🗑️ removeQuarterMandalaLink:', { quarterId, groupKey, itemId });
      this.removeQuarterMandalaLink(quarterId, groupKey, itemId);
    } else {
      // 現在未リンク → リンク追加
      console.log('🔗 addQuarterMandalaLinkDirect:', { quarterId, groupKey, itemId });
      this.addQuarterMandalaLinkDirect(quarterId, groupKey, itemId);
    }
  }

  // 年間目標側：クォーター目標のマンダラ紐づき状態を反映
  updateYearlyMandalaLinkStatus(yearlyGoalId) {
    const yearlyGoalSection = document.querySelector(`[data-goal-id="${yearlyGoalId}"]`);
    if (!yearlyGoalSection) {
      console.log('updateYearlyMandalaLinkStatus: yearlyGoalSection not found:', yearlyGoalId);
      return;
    }

    const mandalaContainer = yearlyGoalSection.querySelector('.mandala-links-container');
    if (!mandalaContainer) {
      console.log('updateYearlyMandalaLinkStatus: mandalaContainer not found');
      return;
    }

    // 年間目標の全マンダラリンクを取得
    const yearlyMandalaLinks = this.manager.collectMandalaLinks(yearlyGoalId);
    console.log('updateYearlyMandalaLinkStatus: yearlyMandalaLinks:', yearlyMandalaLinks);
    
    // この年間目標に関連するすべてのクォーター目標を取得
    const quartersList = document.querySelector(`.quarter-goals-list[data-goal-id="${yearlyGoalId}"]`);
    if (!quartersList) {
      console.log('updateYearlyMandalaLinkStatus: quartersList not found');
      return;
    }

    const quarterItems = quartersList.querySelectorAll('.quarter-goal-item');
    const linkedMandalaKeysInQuarters = new Set();

    // すべてのクォーター目標から紐づいているマンダラを収集
    quarterItems.forEach(quarterItem => {
      const quarterMandalaLinks = this.collectQuarterMandalaLinks(quarterItem.dataset.quarterId);
      console.log('  Quarter', quarterItem.dataset.quarterId, 'mandalaLinks:', quarterMandalaLinks);
      quarterMandalaLinks.forEach(link => {
        linkedMandalaKeysInQuarters.add(`${link.groupKey}-${link.itemId}`);
      });
    });

    console.log('updateYearlyMandalaLinkStatus: linkedMandalaKeysInQuarters:', linkedMandalaKeysInQuarters);

    // 年間目標側のマンダラリンク要素に、紐づき状態を反映
    mandalaContainer.querySelectorAll('.mandala-link-item').forEach(linkElement => {
      const groupKey = linkElement.dataset.groupKey;
      const itemId = linkElement.dataset.itemId;
      const mandalaKey = `${groupKey}-${itemId}`;
      const isLinkedInQuarter = linkedMandalaKeysInQuarters.has(mandalaKey);

      console.log(`  ${mandalaKey}: isLinkedInQuarter=${isLinkedInQuarter}`);

      linkElement.classList.remove('linked-in-quarter', 'not-linked-in-quarter');
      linkElement.classList.add(isLinkedInQuarter ? 'linked-in-quarter' : 'not-linked-in-quarter');
    });
  }

  // 習慣項目追加アクションメニュー
  showHabitActionMenu(quarterId) {
    const modal = document.createElement('div');
    modal.className = 'habit-action-menu';
    modal.style.position = 'fixed';
    modal.style.top = '0';
    modal.style.left = '0';
    modal.style.width = '100%';
    modal.style.height = '100%';
    modal.style.background = 'rgba(0,0,0,0.5)';
    modal.style.display = 'flex';
    modal.style.justifyContent = 'center';
    modal.style.alignItems = 'center';
    modal.style.zIndex = '10000';

    modal.innerHTML = `
      <div style="background: white; border-radius: 12px; padding: 2rem; max-width: 450px; width: 90%; box-shadow: 0 10px 40px rgba(0,0,0,0.3);">
        <h3 style="margin-top: 0; margin-bottom: 1.5rem; color: #2c3e50; text-align: center;">🎯 習慣項目を追加</h3>
        <div style="display: flex; flex-direction: column; gap: 1rem;">
          <button class="habit-action-btn create-btn" style="padding: 1rem; border: 2px solid #27ae60; background: #f0fdf4; color: #2d5016; border-radius: 8px; font-size: 1rem; font-weight: 600; cursor: pointer; transition: all 0.3s;">
            ➕ 新しい習慣項目を作成
          </button>
          <button class="habit-action-btn select-linked-btn" style="padding: 1rem; border: 2px solid #f59e0b; background: #fffbf0; color: #92400e; border-radius: 8px; font-size: 1rem; font-weight: 600; cursor: pointer; transition: all 0.3s;">
            🔗 マンダラ項目に紐づく習慣から選択
          </button>
          <button class="habit-action-btn select-all-btn" style="padding: 1rem; border: 2px solid #3498db; background: #f0f9ff; color: #1e3a8a; border-radius: 8px; font-size: 1rem; font-weight: 600; cursor: pointer; transition: all 0.3s;">
            � すべての習慣項目から選択
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    // ボタンのイベント
    const createBtn = modal.querySelector('.create-btn');
    const selectLinkedBtn = modal.querySelector('.select-linked-btn');
    const selectAllBtn = modal.querySelector('.select-all-btn');

    createBtn.addEventListener('click', () => {
      modal.remove();
      this.manager.showHabitCreateModal(quarterId);
    });

    selectLinkedBtn.addEventListener('click', () => {
      modal.remove();
      this.showQuarterHabitSelectionModal(quarterId, 'linked');
    });

    selectAllBtn.addEventListener('click', () => {
      modal.remove();
      this.showQuarterHabitSelectionModal(quarterId, 'all');
    });

    // 背景クリックで閉じる
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        modal.remove();
      }
    });
  }

  // クォーター用：習慣選択モーダルを表示
  async showQuarterHabitSelectionModal(quarterId, mode) {
    const quarterItem = document.querySelector(`.quarter-goal-item[data-quarter-id="${quarterId}"]`);
    if (!quarterItem) return;

    const yearlyGoalId = quarterItem.dataset.yearlyGoalId;
    const habitsContainer = quarterItem.querySelector('.quarter-habits-ids');
    
    // 既に追加されている習慣IDを取得
    const existingHabitIds = new Set(
      Array.from(habitsContainer.querySelectorAll('.quarter-habit-link-item')).map(el => el.dataset.habitId)
    );

    try {
      // Firestoreからマンダラに紐づく習慣またはすべての習慣を取得
      const { collection, query, where, getDocs } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
      const db = window.db;
      const uid = window.firebaseAuth.currentUser.uid;

      let habits = [];
      if (mode === 'linked') {
        // マンダラ項目に紐づく習慣を取得
        const mChartRef = collection(db, 'allowed_users', uid, 'mChart');
        const q = query(mChartRef, where('linkedMandalaItems', '!=', undefined));
        const snapshot = await getDocs(q);
        habits = snapshot.docs
          .map(doc => ({
            id: doc.id,
            title: doc.data().title || doc.data().text || doc.id,
            linkedMandalaItems: doc.data().linkedMandalaItems || []
          }))
          .filter(h => h.linkedMandalaItems.length > 0 && !existingHabitIds.has(h.id));
      } else {
        // すべての習慣を取得
        const mChartRef = collection(db, 'allowed_users', uid, 'mChart');
        const snapshot = await getDocs(mChartRef);
        habits = snapshot.docs
          .map(doc => ({
            id: doc.id,
            title: doc.data().title || doc.data().text || doc.id,
            linkedMandalaItems: doc.data().linkedMandalaItems || []
          }))
          .filter(h => !existingHabitIds.has(h.id));
      }

      // モーダルを作成
      const modal = document.createElement('div');
      modal.className = 'habit-selection-modal';
      modal.style.position = 'fixed';
      modal.style.top = '0';
      modal.style.left = '0';
      modal.style.width = '100%';
      modal.style.height = '100%';
      modal.style.background = 'rgba(0,0,0,0.5)';
      modal.style.display = 'flex';
      modal.style.justifyContent = 'center';
      modal.style.alignItems = 'center';
      modal.style.zIndex = '10001';

      const modeTitle = mode === 'linked' ? 'マンダラ項目に紐づく習慣' : 'すべての習慣';
      let habitListHTML = habits.map(h => `
        <div style="padding: 0.75rem; border-bottom: 1px solid #eee; cursor: pointer; hover: background-color: #f5f5f5;" 
             onclick="window._localYearlyGoalsManager.quartersManager.addQuarterHabitLinkDirect('${quarterId}', '${h.id}')">
          <div style="font-weight: 600;">${h.title}</div>
          <div style="font-size: 0.85rem; color: #999;">ID: ${h.id}</div>
          ${h.linkedMandalaItems.length > 0 ? `<div style="font-size: 0.8rem; color: #667eea;">紐づくマンダラ: ${h.linkedMandalaItems.join(', ')}</div>` : ''}
        </div>
      `).join('');

      modal.innerHTML = `
        <div style="background: white; border-radius: 12px; padding: 2rem; max-width: 600px; width: 90%; max-height: 70vh; overflow-y: auto; box-shadow: 0 10px 40px rgba(0,0,0,0.3);">
          <h3 style="margin-top: 0; margin-bottom: 1.5rem; color: #2c3e50; text-align: center;">🎯 ${modeTitle}から選択</h3>
          ${habits.length === 0 
            ? `<div style="text-align: center; color: #999; padding: 2rem;">該当する習慣がありません</div>`
            : `<div style="border: 1px solid #ddd; border-radius: 8px; overflow: hidden;">${habitListHTML}</div>`
          }
          <button onclick="this.closest('.habit-selection-modal').remove()" 
            style="width: 100%; margin-top: 1rem; padding: 0.75rem; background: #e0e0e0; border: none; border-radius: 8px; cursor: pointer; font-weight: 600;">
            キャンセル
          </button>
        </div>
      `;

      document.body.appendChild(modal);

      // 背景クリックで閉じる
      modal.addEventListener('click', (e) => {
        if (e.target === modal) {
          modal.remove();
        }
      });

    } catch (error) {
      console.error('習慣の取得に失敗:', error);
      alert('習慣の取得に失敗しました');
    }
  }

  // マンダラ項目の習慣選択を表示
  showHabitSelectionForMandalaItem(quarterId, mandalaKey, groupKey, itemId) {
    this.manager.showHabitSelectionForMandalaItem(quarterId, mandalaKey, groupKey, itemId);
  }

  // 習慣を編集
  async editHabit(habitId, quarterId) {
    console.log('[editHabit] START:', { habitId, quarterId });

    try {
      const uid = window.firebaseAuth?.currentUser?.uid;
      if (!uid) {
        alert('ログインが必要です');
        return;
      }

      // Firestoreから習慣データを取得
      const { doc, getDoc } = this.manager.getFirebaseRefs();
      const habitRef = doc(window.db, 'allowed_users', uid, 'mChart', habitId);
      const habitSnap = await getDoc(habitRef);

      if (!habitSnap.exists()) {
        alert('習慣が見つかりませんでした');
        return;
      }

      const habitData = habitSnap.data();
      console.log('[editHabit] Habit data:', habitData);

      // マンダラ項目リストを取得
      const mandalaLinks = this.collectQuarterMandalaLinks(quarterId);
      const mandalaOptions = mandalaLinks.map(link => {
        const linkKey = `${link.groupKey}-${link.itemId}`;
        const linkText = this.manager.mandalaData[linkKey] || linkKey;
        return {
          id: linkKey,
          name: linkText,
          groupKey: link.groupKey,
          itemId: link.itemId
        };
      });

      // 編集用モーダルを表示
      const { showHabitCreateModal } = await import('../common/modal-manager.js');
      
      showHabitCreateModal({
        mandalaOptions: mandalaOptions,
        editMode: true,
        habitId: habitId,
        existingData: {
          title: habitData.title,
          mandalaItems: (habitData.linkedMandalaItems || []).map(key => {
            const text = this.manager.mandalaData[key] || key;
            const [groupKey, itemId] = key.split('-');
            return { id: key, name: text, groupKey, itemId };
          }),
          logConfig: {
            type: habitData.aggregationType || 'symbols',
            unit: habitData.aggregationConfig?.unit || '',
            choices: habitData.aggregationConfig?.choices || []
          }
        },
        onSave: async (formData) => {
          try {
            const { doc, updateDoc, serverTimestamp } = this.manager.getFirebaseRefs();
            const habitRef = doc(window.db, 'allowed_users', uid, 'mChart', habitId);

            const updateData = {
              title: formData.title,
              linkedMandalaItems: (formData.mandalaItems || []).map(item => item.id),
              aggregationType: formData.logConfig.type,
              aggregationConfig: {},
              updatedAt: serverTimestamp()
            };

            if (formData.logConfig.type === 'integer' || formData.logConfig.type === 'decimal') {
              updateData.aggregationConfig.unit = formData.logConfig.unit || '';
            } else if (formData.logConfig.type === 'choices') {
              updateData.aggregationConfig.choices = formData.logConfig.choices || [];
            }

            await updateDoc(habitRef, updateData);
            console.log('[editHabit] ✅ 習慣を更新しました');

            // UIを更新
            const yearlyGoalId = document.querySelector(`.quarter-goal-item[data-quarter-id="${quarterId}"]`)?.dataset.yearlyGoalId;
            if (yearlyGoalId) {
              await this.refreshMandalaDisplayForQuarter(quarterId, yearlyGoalId);
            }
          } catch (error) {
            console.error('[editHabit] Error saving:', error);
            alert('習慣の更新に失敗しました');
          }
        }
      });

    } catch (error) {
      console.error('[editHabit] Error:', error);
      alert('習慣の編集に失敗しました');
    }
  }

  // 習慣の紐づけを解除
  async unlinkHabit(habitId, quarterId, mandalaKey) {
    console.log('[unlinkHabit] START:', { habitId, quarterId, mandalaKey });

    const confirm = window.confirm(`習慣「${habitId}」とマンダラ項目「${mandalaKey}」の紐づけを解除しますか？\n\n※習慣自体は削除されず、この四半期目標での表示のみ解除されます。`);
    if (!confirm) return;

    try {
      const uid = window.firebaseAuth?.currentUser?.uid;
      if (!uid) {
        alert('ログインが必要です');
        return;
      }

      // Firestoreから習慣データを取得
      const { doc, getDoc, updateDoc, arrayRemove, serverTimestamp } = this.manager.getFirebaseRefs();
      const habitRef = doc(window.db, 'allowed_users', uid, 'mChart', habitId);
      const habitSnap = await getDoc(habitRef);

      if (!habitSnap.exists()) {
        alert('習慣が見つかりませんでした');
        return;
      }

      const habitData = habitSnap.data();
      const linkedMandalaItems = habitData.linkedMandalaItems || [];

      // マンダラ項目から削除
      const updatedLinks = linkedMandalaItems.filter(item => item !== mandalaKey);

      // Firestoreを更新
      await updateDoc(habitRef, {
        linkedMandalaItems: updatedLinks,
        updatedAt: serverTimestamp()
      });

      console.log('[unlinkHabit] ✅ 紐づけを解除しました');

      // UIを更新
      const yearlyGoalId = document.querySelector(`.quarter-goal-item[data-quarter-id="${quarterId}"]`)?.dataset.yearlyGoalId;
      if (yearlyGoalId) {
        await this.refreshMandalaDisplayForQuarter(quarterId, yearlyGoalId);
      }

    } catch (error) {
      console.error('[unlinkHabit] Error:', error);
      alert('紐づけの解除に失敗しました');
    }
  }
}



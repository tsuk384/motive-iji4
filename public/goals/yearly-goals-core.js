// 年間目標管理モジュール
// 年間目標の読み込み、保存、削除を担当

export class YearlyGoalsCoreManager {
  constructor(parentManager) {
    this.manager = parentManager;
  }

  // メインの読み込み処理
  async loadYearlyGoals() {
    if (this.manager.constructor.isLoading) {
      console.log('既に読み込み処理が実行中のため、スキップします');
      return;
    }
    
    this.manager.constructor.isLoading = true;
    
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

      await this.manager.mandalaManager.loadMandalaData();
      
      const { collection, getDocs } = this.manager.getFirebaseRefs();
      
      const goalsList = document.getElementById('yearlyGoalsList');
      if (!goalsList) return;
      
      goalsList.innerHTML = '';
      
      const goalsRef = collection(window.db, "allowed_users", window.firebaseAuth.currentUser.uid, "goals");
      const goalsSnapshot = await getDocs(goalsRef);
      
      let yearlyGoals = [];
      let migratedCount = 0;
      let quartersToRestore = []; // 後で処理するクォーター目標
      const quarterGoalMap = {}; // クォーター目標のyearlyGoalIdマッピング
      
      if (!goalsSnapshot.empty) {
        goalsSnapshot.forEach((docSnap) => {
          const data = docSnap.data();
          console.log('読み込んだドキュメント:', docSnap.id, data);
          
          // 新形式の年間目標（yearly_goal_で始まる）
          if (data.text && docSnap.id.startsWith('yearly_goal_')) {
            yearlyGoals.push({ ...data, id: docSnap.id });
          }
          
          // 古いクォーター目標形式（quarter_で始まる）
          if (docSnap.id.startsWith('quarter_')) {
            console.log('古い形式のクォーター目標を発見:', docSnap.id, data);
            // 重要：yearlyGoalIdを記録する
            if (data.yearlyGoalId) {
              quarterGoalMap[docSnap.id] = data.yearlyGoalId;
              console.log('クォーター->年間目標マッピング記録:', docSnap.id, '->', data.yearlyGoalId);
            } else if (data.text) {
              // yearlyGoalIdが無い場合は、テキストから関連する年間目標を探す
              console.log('yearlyGoalIdが無いため、テキスト検索を試みます:', data.text);
            }
            quartersToRestore.push({ ...data, id: docSnap.id });
          }
          
          // 旧形式の年間目標（yearly ドキュメント）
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
      console.log(`古いクォーター目標を ${quartersToRestore.length} 個発見しました`);
      
      // ステップ：yearlyGoalIdが無いquarter文書を修正（マイグレーション）
      if (quartersToRestore.length > 0) {
        console.log('[loadYearlyGoals] Attempting to migrate quarters without yearlyGoalId...');
        await this.migrateQuartersToNewStructure(yearlyGoals, quartersToRestore);
      }
      
      if (yearlyGoals.length === 0) {
        goalsList.innerHTML = '<p style="text-align: center; color: #666;">まだ年間目標がありません。「新しい年間目標を追加」ボタンから作成してください。</p>';
      } else {
        // 常に詳細ビューを表示（階層表示は廃止）
        console.log('[loadYearlyGoals] Displaying detail view (tree view disabled)');
        for (const goalData of yearlyGoals) {
          await this.manager.restoreYearlyGoal(goalData);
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
      this.manager.constructor.isLoading = false;
    }
  }

  // 年間目標項目のイベントリスナー設定
  setupGoalEventListeners(goalContainer) {
    const goalId = goalContainer.dataset.goalId;
    
    // 年間目標テキストの自動保存
    const goalTextInput = goalContainer.querySelector('.goal-text');
    if (goalTextInput) {
      let saveTimer = null;
      
      goalTextInput.addEventListener('input', () => {
        // 既存のタイマーをクリア
        if (saveTimer) clearTimeout(saveTimer);
        
        // 800ms 後に自動保存（ユーザーが入力を終えるのを待つ）
        saveTimer = setTimeout(async () => {
          const goalText = goalTextInput.value.trim();
          if (goalText) {
            console.log('[setupGoalEventListeners] Auto-saving yearly goal:', goalText);
            
            // 自動保存
            const goalData = {
              id: goalId,
              text: goalText,
              year: new Date().getFullYear(),
              updatedAt: new Date().toISOString(),
              mandalaLinks: this.manager.mandalaManager.collectMandalaLinks(goalId)
            };
            
            await this.saveYearlyGoalData(goalData);
          }
        }, 800);
      });
    }
    
    const saveBtn = goalContainer.querySelector('.save-goal-btn');
    saveBtn.addEventListener('click', () => this.saveYearlyGoal(goalId));
    
    const deleteBtn = goalContainer.querySelector('.delete-goal-btn');
    deleteBtn.addEventListener('click', () => this.deleteYearlyGoal(goalId));
    
    const addMandalaBtn = goalContainer.querySelector('.add-mandala-link-btn');
    addMandalaBtn.addEventListener('click', () => this.manager.mandalaManager.showYearlyMandalaSelectionModal(goalId));
  }

  // 年間目標の保存処理
  async saveYearlyGoal(goalId) {
    if (!window.firebaseAuth?.currentUser) {
      console.warn('ユーザーがログインしていません');
      return;
    }

    const goalElement = document.querySelector(`[data-goal-id="${goalId}"]`);
    if (!goalElement) return;

    const goalText = goalElement.querySelector('.goal-text')?.value || '';

    if (!goalText) {
      console.warn('目標テキストが空です');
      return;
    }

    const goalData = {
      id: goalId,
      text: goalText,
      year: new Date().getFullYear(),
      updatedAt: new Date().toISOString(),
      mandalaLinks: this.manager.mandalaManager.collectMandalaLinks(goalId)
    };

    await this.saveYearlyGoalData(goalData);
  }

  // Firestoreに年間目標データを保存
  async saveYearlyGoalData(goalData) {
    try {
      if (!window.firebaseAuth?.currentUser) {
        console.warn('ユーザーがログインしていません');
        return;
      }

      if (!goalData || !goalData.id) {
        throw new Error('有効な目標データが必要です');
      }

      const { doc, setDoc } = this.manager.getFirebaseRefs();
      
      if (!doc || !setDoc) {
        throw new Error('Firebase関数が利用できません');
      }

      const goalRef = doc(window.db, 'allowed_users', window.firebaseAuth.currentUser.uid, 'goals', goalData.id);
      
      const dataToSave = {
        ...goalData,
        updatedAt: new Date().toISOString()
      };

      await setDoc(goalRef, dataToSave, { merge: true });
      console.log('年間目標データを保存しました:', goalData.id);
      this.manager.showSaveIndicator(goalData.id, 'yearly');

    } catch (error) {
      if (error.code === 'permission-denied') {
        console.error('権限がないため保存できません:', error);
      } else {
        console.error('年間目標の保存に失敗:', error);
      }
    }
  }

  // 年間目標の削除
  async deleteYearlyGoal(goalId) {
    if (!window.firebaseAuth?.currentUser) {
      console.warn('ユーザーがログインしていません');
      return;
    }

    if (!confirm('この年間目標とすべてのクォーター目標を削除しますか？')) {
      return;
    }

    try {
      const { collection, getDocs, deleteDoc, doc } = this.manager.getFirebaseRefs();
      
      // 関連するクォーター目標を削除
      const quarterGoalsRef = collection(window.db, 'allowed_users', window.firebaseAuth.currentUser.uid, 'goals', goalId, 'quarterGoals');
      const quarterSnapshot = await getDocs(quarterGoalsRef);
      
      for (const quarterDoc of quarterSnapshot.docs) {
        await deleteDoc(quarterDoc.ref);
      }

      // 年間目標自体を削除
      const goalRef = doc(window.db, 'allowed_users', window.firebaseAuth.currentUser.uid, 'goals', goalId);
      await deleteDoc(goalRef);

      // UI から削除
      const goalContainer = document.querySelector(`[data-goal-id="${goalId}"]`);
      if (goalContainer) {
        goalContainer.remove();
      }


      console.log('年間目標を削除しました:', goalId);
    } catch (error) {
      console.error('年間目標の削除に失敗:', error);
    }
  }

  // quarter文書をgoalsコレクション直下に移行し、yearlyGoalIdを追加
  async migrateQuartersToNewStructure(yearlyGoals, quarters) {
    try {
      console.log('[migrateQuartersToNewStructure] Starting migration...');
      const { doc, setDoc, collection, getDocs } = this.manager.getFirebaseRefs();
      
      // すべての既存quarter文書をチェック
      const goalsRef = collection(window.db, 'allowed_users', window.firebaseAuth.currentUser.uid, 'goals');
      const allDocs = await getDocs(goalsRef);
      
      let migratedCount = 0;
      
      for (const docSnap of allDocs.docs) {
        const data = docSnap.data();
        const docId = docSnap.id;
        
        // quarter_で始まる文書を処理
        if (docId.startsWith('quarter_')) {
          // yearlyGoalIdが無い場合、追加する
          if (!data.yearlyGoalId) {
            console.log(`[migrateQuartersToNewStructure] Found quarter without yearlyGoalId: ${docId}`);
            
            // テキストから関連する年間目標を探すか、またはここで推定できる情報がなければスキップ
            // 注意：完全な自動マイグレーションは難しいため、ユーザーが明示的に設定する必要がある
            console.log(`[migrateQuartersToNewStructure] Quarter ${docId} needs yearlyGoalId assignment (manual):`);
          } else {
            console.log(`[migrateQuartersToNewStructure] Quarter ${docId} already has yearlyGoalId: ${data.yearlyGoalId}`);
            migratedCount++;
          }
        }
      }
      
      console.log(`[migrateQuartersToNewStructure] Migration check complete. ${migratedCount} quarters have yearlyGoalId.`);
      
    } catch (error) {
      console.error('[migrateQuartersToNewStructure] Error during migration:', error);
    }
  }
}


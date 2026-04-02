

// UI管理モジュール
// モード選択、イベント管理、画面更新を担当

// UI管理モジュール
// モード選択、ワークフロー選択、イベント管理、画面更新を担当

export class YearlyGoalsUIManager {
  constructor(parentManager) {
    this.manager = parentManager;
    this.currentWorkflow = 'operations'; // デフォルトはオペレーションモード
  }

  // モード切り替えUIをpage-subtitleの下に追加
  setupModeSelector() {
    if (document.getElementById('modeSelector')) return;
    
    // page-subtitleの下に挿入するためにpage-headerの後を探す
    const pageHeader = document.querySelector('.page-header');
    const pageSubtitle = document.querySelector('.page-subtitle');
    const insertTarget = pageSubtitle ? pageSubtitle.parentElement : pageHeader;
    
    const modeDiv = document.createElement('div');
    modeDiv.style = 'background:#fff;padding:1rem;margin:1rem 0;border-radius:8px;border-left:4px solid #667eea;box-shadow:0 2px 8px rgba(0,0,0,0.08);';
    modeDiv.innerHTML = `
      <div style="display:flex;gap:2rem;flex-wrap:wrap;align-items:center;">
        <div style="display:flex;align-items:center;gap:0.5rem;">
          <label style="font-weight:bold;color:#333;">モード切替：</label>
          <select id="modeSelector" style="margin:0;padding:0.5rem;border:1px solid #ddd;border-radius:4px;font-size:1rem;">
            <option value="guide">1️⃣ ガイドモード</option>
            <option value="expert">2️⃣ 玄人モード</option>
            <option value="review">3️⃣ 振り返りモード</option>
          </select>
          <span id="modeDesc" style="color:#666;font-size:0.95em;"></span>
        </div>
        <div style="display:flex;align-items:center;gap:0.5rem;">
          <label style="font-weight:bold;color:#333;">表示形式：</label>
          <select id="viewSelector" style="margin:0;padding:0.5rem;border:1px solid #ddd;border-radius:4px;font-size:1rem;">
            <option value="detailed">詳細表示</option>
            <option value="tree">階層表示</option>
          </select>
        </div>
      </div>
    `;
    if (insertTarget) {
      insertTarget.insertAdjacentElement('afterend', modeDiv);
    } else {
      document.body.prepend(modeDiv);
    }
    const selector = document.getElementById('modeSelector');
    const viewSelector = document.getElementById('viewSelector');
    const desc = document.getElementById('modeDesc');
    const updateDesc = (mode) => {
      if (mode === 'guide') desc.textContent = 'ガイド・状況確認あり、達成度評価枠なし';
      else if (mode === 'expert') desc.textContent = 'ガイドなし、達成度評価枠なし';
      else if (mode === 'review') desc.textContent = '達成度評価枠あり';
    };
    selector.value = this.manager.mode;
    updateDesc(this.manager.mode);
    
    // ビュー設定
    const savedView = this.manager.displaySettings?.view || 'tree';
    viewSelector.value = savedView;
    
    selector.addEventListener('change', async (e) => {
      this.manager.mode = e.target.value;
      updateDesc(this.manager.mode);
      await this.manager.saveUserSettings();
      this.refreshAllGoalsDisplay();
    });
    
    viewSelector.addEventListener('change', async (e) => {
      if (!this.manager.displaySettings) {
        this.manager.displaySettings = {};
      }
      this.manager.displaySettings.view = e.target.value;
      await this.manager.saveUserSettings();
      this.refreshAllGoalsDisplay();
    });
  }

  // ワークフローセレクター初期化
  setupWorkflowSelector() {
    const selector = document.getElementById('workflowSelector');
    if (!selector) return;

    const steps = selector.querySelectorAll('.workflow-step');
    steps.forEach(step => {
      step.addEventListener('click', (e) => {
        this.setWorkflow(step.dataset.step);
      });
    });

    // 初期状態を設定
    this.setWorkflow(this.currentWorkflow);
  }

  // ワークフロー設定
  setWorkflow(workflow) {
    this.currentWorkflow = workflow;
    
    // UIボタンの更新
    const selector = document.getElementById('workflowSelector');
    if (selector) {
      selector.querySelectorAll('.workflow-step').forEach(step => {
        step.classList.remove('active');
        if (step.dataset.step === workflow) {
          step.classList.add('active');
        }
      });
    }

    // コンテナにワークフロー属性を設定
    const container = document.querySelector('.container');
    if (container) {
      container.setAttribute('data-workflow', workflow);
    }

    // ワークフローに応じたUIの有効/無効を設定
    this.updateWorkflowUI(workflow);

    console.log(`ワークフローを変更: ${workflow}`);
  }

  // ワークフロー別UI更新
  updateWorkflowUI(workflow) {
    const addGoalBtn = document.getElementById('addYearlyGoal');
    
    switch(workflow) {
      case 'yearly-goals':
        // 年間目標設定モード
        if (addGoalBtn) addGoalBtn.style.display = 'block';
        document.title = '📅 年間目標設定 | Checkin App';
        // データを再読み込み
        this.manager.loadYearlyGoals();
        break;
        
      case 'quarter-goals':
        // クォーター目標設定モード - 詳細ビューをリロード
        if (addGoalBtn) addGoalBtn.style.display = 'none';
        document.title = '📊 クォーター目標設定 | Checkin App';
        // データを再読み込みして詳細ビューを表示
        this.manager.loadYearlyGoals();
        break;
        
      case 'operations':
        // 運用モード
        if (addGoalBtn) addGoalBtn.style.display = 'none';
        document.title = '📈 運用管理 | Checkin App';
        // データを再読み込みして階層表示を表示
        this.manager.loadYearlyGoals();
        break;
    }
  }

  // すべての目標・クォーターの表示をモードに合わせて再描画
  refreshAllGoalsDisplay() {
    const goalsList = document.getElementById('yearlyGoalsList');
    if (!goalsList) return;
    this.manager.loadYearlyGoals();
  }

  // 基本的なイベントリスナー設定
  setupEventListeners() {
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
    const addYearlyGoalBtn = document.getElementById('addYearlyGoal');
    if (addYearlyGoalBtn) {
      addYearlyGoalBtn.addEventListener('click', () => this.manager.addYearlyGoal());
    }
    console.log('基本的なイベントリスナーを設定しました');
  }

  // 保存インジケータ表示
  showSaveIndicator(id, type) {
    const element = document.getElementById(id);
    if (!element) return;
    
    const btn = element.querySelector('.save-btn');
    if (btn) {
      btn.textContent = '保存中...';
      btn.disabled = true;
      setTimeout(() => {
        btn.textContent = '保存';
        btn.disabled = false;
      }, 2000);
    }
  }
}

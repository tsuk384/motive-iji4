// マンダラリンク管理モジュール
// マンダラデータの読み込み、リンク管理を担当

export class YearlyGoalsMandalaManager {
  constructor(parentManager) {
    this.manager = parentManager;
  }

  // マンダラデータの読み込み
  async loadMandalaData() {
    try {
      if (!window.firebaseAuth?.currentUser) {
        console.log('ユーザーがログインしていないため、マンダラデータの読み込みをスキップします');
        return;
      }

      console.log('マンダラデータ読み込み開始');
      
      const { collection, getDocs } = this.manager.getFirebaseRefs();
      
      const mandalaCollectionRef = collection(window.db, 'allowed_users', window.firebaseAuth.currentUser.uid, 'mChart');
      const mandalaSnapshot = await getDocs(mandalaCollectionRef);

      if (!mandalaSnapshot.empty) {
        this.manager.mandalaData = {};
        mandalaSnapshot.forEach(doc => {
          const data = doc.data();
          this.manager.mandalaData[doc.id] = data.title || data.text || '';
        });
        
        this.manager.mChartItems = this.getMandalaStructure();
        console.log('マンダラデータ読み込み完了:', Object.keys(this.manager.mandalaData).length, '個のアイテム');
      } else {
        console.log('マンダラデータが見つかりません（コレクションが空）');
        this.manager.mandalaData = {};
        this.manager.mChartItems = [];
      }
    } catch (error) {
      console.error('マンダラデータの読み込みエラー:', error);
      this.manager.mandalaData = {};
      this.manager.mChartItems = [];
    }
  }

  // マンダラの階層構造を生成
  getMandalaStructure() {
    const items = [];
    try {
      console.log('マンダラ構造生成開始。利用可能なデータ:', Object.keys(this.manager.mandalaData));

      if (this.manager.mandalaData['0-0']) {
        items.push({ value: '0-0', text: `🎯 中央目標: ${this.manager.mandalaData['0-0']}` });
      }

      for (let i = 1; i <= 8; i++) {
        const mainKey = `${i}-0`;
        if (this.manager.mandalaData[mainKey]) {
          items.push({ value: mainKey, text: `📋 大目標${i}: ${this.manager.mandalaData[mainKey]}` });
        }
        for (let j = 1; j <= 8; j++) {
          const subKey = `${i}-${j}`;
          if (this.manager.mandalaData[subKey]) {
            items.push({ value: subKey, text: `  └ 小目標${i}-${j}: ${this.manager.mandalaData[subKey]}` });
          }
        }
      }
    } catch (e) {
      console.warn('getMandalaStructure error:', e);
    }
    return items;
  }

  // マンダラリンクを追加
  addMandalaLink(goalId, groupKey, itemId, shouldSave = true) {
    console.log('マンダラリンク追加:', { goalId, groupKey, itemId });
    
    const linksContainer = document.querySelector(`.mandala-links-container[data-goal-id="${goalId}"]`);
    if (!linksContainer) {
      console.error('マンダラリンクコンテナが見つかりません:', goalId);
      return;
    }

    const existingLink = linksContainer.querySelector(`[data-group-key="${groupKey}"][data-item-id="${itemId}"]`);
    if (existingLink) {
      console.log('既に存在するマンダラリンクです');
      return;
    }

    const mandalaKey = `${groupKey}-${itemId}`;
    const mandalaText = this.manager.mandalaData[mandalaKey] || `${groupKey}-${itemId}`;

    const linkElement = document.createElement('div');
    linkElement.className = 'mandala-link-item';
    linkElement.dataset.groupKey = groupKey;
    linkElement.dataset.itemId = itemId;
    
    linkElement.innerHTML = `
      <span class="mandala-link-text">🔗 ${mandalaText}</span>
      <span class="mandala-link-id">(${mandalaKey})</span>
      <button class="remove-mandala-link-btn" onclick="_localYearlyGoalsManager.mandalaManager.removeMandalaLink('${goalId}', '${groupKey}', '${itemId}')">
        ❌
      </button>
    `;

    linksContainer.appendChild(linkElement);

    if (shouldSave) {
      this.manager.coreManager.saveYearlyGoal(goalId);
    }
  }

  // マンダラリンクを削除
  removeMandalaLink(goalId, groupKey, itemId) {
    const linkElement = document.querySelector(
      `.mandala-links-container[data-goal-id="${goalId}"] [data-group-key="${groupKey}"][data-item-id="${itemId}"]`
    );
    
    if (linkElement) {
      linkElement.remove();
      this.manager.coreManager.saveYearlyGoal(goalId);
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

  // マンダラ選択モーダル表示（年間目標用）
  showYearlyMandalaSelectionModal(goalId) {
    const availableOptions = this.manager.mChartItems.map(item => ({
      key: item.value,
      text: item.text,
      groupKey: item.value.split('-')[0],
      itemId: item.value.split('-')[1]
    }));

    if (availableOptions.length === 0) {
      alert('マンダラ項目が見つかりません。\n先にマンダラチャートを作成してください。');
      return;
    }

    this.showMandalaSelectionModal(goalId, availableOptions, (selected) => {
      this.addMandalaLink(goalId, selected.groupKey, selected.itemId, true);
    });
  }

  // マンダラ選択モーダル表示（汎用）
  showMandalaSelectionModal(goalId, options, onSelect) {
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.style = 'display:flex;position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);z-index:2000;justify-content:center;align-items:center;';
    
    const content = document.createElement('div');
    content.style = 'background:white;padding:2rem;border-radius:8px;max-width:500px;width:90%;';
    
    content.innerHTML = `
      <h3>マンダラ項目を選択</h3>
      <select id="mandalaSelector" style="width:100%;padding:0.5rem;margin:1rem 0;font-size:1rem;">
        <option value="">-- 選択してください --</option>
        ${options.map(opt => `<option value="${opt.key}">${opt.text}</option>`).join('')}
      </select>
      <div style="display:flex;gap:1rem;margin-top:1rem;">
        <button id="mandalaSelectBtn" style="flex:1;padding:0.5rem;background:#3498db;color:white;border:none;border-radius:4px;cursor:pointer;">
          選択
        </button>
        <button id="mandalaCancelBtn" style="flex:1;padding:0.5rem;background:#95a5a6;color:white;border:none;border-radius:4px;cursor:pointer;">
          キャンセル
        </button>
      </div>
    `;
    
    modal.appendChild(content);
    document.body.appendChild(modal);
    
    const selector = document.getElementById('mandalaSelector');
    const selectBtn = document.getElementById('mandalaSelectBtn');
    const cancelBtn = document.getElementById('mandalaCancelBtn');
    
    selectBtn.addEventListener('click', () => {
      const selected = options.find(opt => opt.key === selector.value);
      if (selected) {
        onSelect(selected);
        modal.remove();
      }
    });
    
    cancelBtn.addEventListener('click', () => modal.remove());
    
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.remove();
    });
  }
}

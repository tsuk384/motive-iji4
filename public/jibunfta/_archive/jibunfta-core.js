// Jibunfta Core Functions
class JibunftaCore {
  constructor() {
    this.currentViewMode = 'full';
    this.currentNinePosition = { x: 1, y: 1 };
    this.jibunftaDataCache = {};
    this.init();
  }

  init() {
    console.log('JibunftaCore initialized');
    this.setupEventListeners();
  }

  // IDマップ作成
  createJibunftaIdMap() {
    const idMap = {};
    for (let row = 0; row < 9; row++) {
      for (let col = 0; col < 9; col++) {
        const id = `cell_${row}_${col}`;
        idMap[id] = { row, col };
      }
    }
    return idMap;
  }

  // マンダラテーブル生成
  generateJibunftaTable() {
    const table = document.createElement('table');
    table.id = 'jibunftaTable';
    
    for (let i = 0; i < 9; i++) {
      const row = document.createElement('tr');
      for (let j = 0; j < 9; j++) {
        const cell = document.createElement('td');
        const cellId = `cell_${i}_${j}`;
        cell.id = cellId;
        cell.setAttribute('data-row', i);
        cell.setAttribute('data-col', j);
        
        // セルタイプの判定とクラス追加
        const cellType = this.getCellType(i, j);
        if (cellType) cell.classList.add(cellType);
        
        // グループ境界線の追加
        this.addGroupBorders(cell, i, j);
        
        // クリックイベント
        cell.addEventListener('click', () => this.editCell(cellId));
        
        // ID表示ラベル
        const idLabel = document.createElement('div');
        idLabel.className = 'id-label';
        idLabel.textContent = cellId;
        cell.appendChild(idLabel);
        
        row.appendChild(cell);
      }
      table.appendChild(row);
    }
    
    return table;
  }

  // セルタイプ判定
  getCellType(row, col) {
    // 中心セル (4,4)
    if (row === 4 && col === 4) return 'center';
    
    // 目標セル (各3x3グリッドの中心)
    const goalPositions = [
      [1,1], [1,4], [1,7],
      [4,1], [4,7],
      [7,1], [7,4], [7,7]
    ];
    if (goalPositions.some(([r, c]) => r === row && c === col)) return 'goal';
    
    // メジャーセル (中心の3x3グリッド内で中心以外)
    if (row >= 3 && row <= 5 && col >= 3 && col <= 5 && !(row === 4 && col === 4)) {
      return 'major';
    }
    
    return null;
  }

  // グループ境界線追加
  addGroupBorders(cell, row, col) {
    if (row === 2 || row === 5) cell.classList.add('bottom-group');
    if (row === 3 || row === 6) cell.classList.add('top-group');
    if (col === 2 || col === 5) cell.classList.add('right-group');
    if (col === 3 || col === 6) cell.classList.add('left-group');
  }

  // セル編集
  editCell(cellId) {
    console.log('[editCell] cellId:', cellId, '_currentViewingUid:', window._currentViewingUid);
    const cell = document.getElementById(cellId);
    if (!cell) return;
    
    const currentText = cell.textContent.replace(/cell_\d+_\d+/, '').trim();
    const newText = prompt('テキストを入力してください:', currentText);
    
    if (newText !== null) {
      cell.innerHTML = `<div class="id-label">${cellId}</div>${newText}`;
      this.saveCellData(cellId, newText);
    }
  }

  // セルデータ保存
  async saveCellData(cellId, content) {
    if (!window.firebaseAuth?.currentUser) return;
    
    // 他のユーザーのデータを見ている場合はそのユーザーのUIDを使用、自分のデータの場合は自分のUID
    const targetUid = window._currentViewingUid || window.firebaseAuth.currentUser.uid;
    
    console.log('[saveCellData] cellId:', cellId, 'targetUid:', targetUid, 'currentUser.uid:', window.firebaseAuth.currentUser.uid, '_currentViewingUid:', window._currentViewingUid);
    
    try {
      const docRef = window.doc(window.db, "allowed_users", targetUid, "jibunfta", "data");
      const updates = {};
      updates[cellId] = {
        content: content,
        updatedAt: window.serverTimestamp()
      };
      
      await window.setDoc(docRef, updates, { merge: true });
      this.jibunftaDataCache[cellId] = content;
      console.log(`セル ${cellId} を保存しました (uid: ${targetUid})`);
    } catch (error) {
      console.error('セルデータの保存に失敗:', error);
    }
  }

  // データ読み込み
  async loadJibunftaData() {
    if (!window.firebaseAuth?.currentUser) return;
    
    try {
      const docRef = window.doc(window.db, "allowed_users", window.firebaseAuth.currentUser.uid, "jibunfta", "data");
      const docSnap = await window.getDoc(docRef);
      
      if (docSnap.exists()) {
        const data = docSnap.data();
        this.jibunftaDataCache = {};
        
        Object.keys(data).forEach(cellId => {
          if (data[cellId].content) {
            this.jibunftaDataCache[cellId] = data[cellId].content;
            const cell = document.getElementById(cellId);
            if (cell) {
              cell.innerHTML = `<div class="id-label">${cellId}</div>${data[cellId].content}`;
            }
          }
        });
        
        console.log('自分FTAデータを読み込みました');
      }
    } catch (error) {
      console.error('自分FTAデータの読み込みに失敗:', error);
    }
  }

  // 9マス表示モード切り替え
  toggleViewMode() {
    this.currentViewMode = this.currentViewMode === 'full' ? 'nine' : 'full';
    this.updateDisplay();
  }

  // 表示更新
  updateDisplay() {
    const fullTable = document.getElementById('jibunftaTable');
    const nineMode = document.querySelector('.nine-cell-mode');
    const toggleBtn = document.getElementById('viewModeToggle');
    
    if (this.currentViewMode === 'nine') {
      if (fullTable) fullTable.style.display = 'none';
      if (nineMode) nineMode.style.display = 'block';
      if (toggleBtn) {
        toggleBtn.textContent = '📋 全体表示';
        toggleBtn.classList.add('active');
      }
      this.updateNineCellDisplay();
    } else {
      if (fullTable) fullTable.style.display = 'table';
      if (nineMode) nineMode.style.display = 'none';
      if (toggleBtn) {
        toggleBtn.textContent = '🔍 9マス表示';
        toggleBtn.classList.remove('active');
      }
    }
  }

  // 9マス表示更新
  updateNineCellDisplay() {
    const { x, y } = this.currentNinePosition;
    const startRow = y * 3;
    const startCol = x * 3;
    
    for (let i = 0; i < 9; i++) {
      const row = Math.floor(i / 3);
      const col = i % 3;
      const cellId = `cell_${startRow + row}_${startCol + col}`;
      const nineCell = document.querySelector(`.nine-cell-item[data-index="${i}"]`);
      
      if (nineCell && this.jibunftaDataCache[cellId]) {
        nineCell.textContent = this.jibunftaDataCache[cellId];
      }
    }
    
    this.updatePositionIndicator();
  }

  // 位置インジケーター更新
  updatePositionIndicator() {
    const dots = document.querySelectorAll('.position-dot');
    dots.forEach((dot, index) => {
      const x = index % 3;
      const y = Math.floor(index / 3);
      dot.classList.toggle('active', x === this.currentNinePosition.x && y === this.currentNinePosition.y);
    });
  }

  // イベントリスナー設定
  setupEventListeners() {
    // ID表示切り替え
    const toggleIdDisplay = document.getElementById('toggleIdDisplay');
    if (toggleIdDisplay) {
      toggleIdDisplay.addEventListener('change', (e) => {
        const labels = document.querySelectorAll('.id-label');
        labels.forEach(label => {
          label.style.display = e.target.checked ? 'block' : 'none';
        });
      });
    }

    // 表示モード切り替え
    const viewModeToggle = document.getElementById('viewModeToggle');
    if (viewModeToggle) {
      viewModeToggle.addEventListener('click', () => this.toggleViewMode());
    }

    // 認証状態監視
    if (window.firebaseAuth && window.onAuthStateChanged) {
      window.onAuthStateChanged(window.firebaseAuth, (user) => {
        if (user) {
          setTimeout(() => {
            this.loadJibunftaData();
          }, 1000);
        }
      });
    }
  }

  // 斜め矢印設定
  setupDiagonalArrows() {
    const container = document.querySelector('.nine-cell-container');
    if (!container) return;

    // 既存の斜め矢印を削除
    container.querySelectorAll('.nav-arrows.diagonal').forEach(arrow => arrow.remove());

    const diagonalDirections = [
      { id: 'diag-up-left', class: 'up-left', label: '↖', dx: -1, dy: -1 },
      { id: 'diag-up-right', class: 'up-right', label: '↗', dx: 1, dy: -1 },
      { id: 'diag-down-left', class: 'down-left', label: '↙', dx: -1, dy: 1 },
      { id: 'diag-down-right', class: 'down-right', label: '↘', dx: 1, dy: 1 }
    ];

    diagonalDirections.forEach(({ id, class: className, label, dx, dy }) => {
      const btn = this.createDiagonalArrow(className, label, () => {
        if (
          this.currentNinePosition.x + dx >= 0 && this.currentNinePosition.x + dx <= 2 &&
          this.currentNinePosition.y + dy >= 0 && this.currentNinePosition.y + dy <= 2
        ) {
          this.currentNinePosition.x += dx;
          this.currentNinePosition.y += dy;
          this.updateNineCellDisplay();
        }
      });
      btn.id = id;
      container.appendChild(btn);
    });
  }

  // 斜め矢印作成
  createDiagonalArrow(direction, label, onClick) {
    const arrow = document.createElement('button');
    arrow.className = `nav-arrows diagonal ${direction}`;
    arrow.textContent = label;
    arrow.addEventListener('click', onClick);
    return arrow;
  }
}

// グローバルインスタンス作成
window.jibunftaCore = new JibunftaCore();

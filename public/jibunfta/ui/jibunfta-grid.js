// グリッド表示・更新機能
import { formatCellText, adjustFontSizeForCell, logToScreen, showImportLoadingOverlay, hideImportLoadingOverlay, parseCSVLine, updateImportProgress } from '../core/jibunfta-utils.js';
import { idMap, createJibunftaIdMap } from '../core/jibunfta-constants.js';
import { getMandalaData, saveMandalaCell, getMandalaCell, deleteMandalaCell } from '../data/jibunfta-mandala.js';
import { createBaseline, getBaselineList, revertToBaselineById, deleteBaseline } from '../data/jibunfta-baseline.js';
import { getDoc, doc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import authManager from '../../common/auth-manager.js';

export function updateOverviewGrid(uid, db, jibunftaDataCache, selectedMajorId, privateMode, currentViewingUid) {
  console.log('[updateOverviewGrid] Start - selectedMajorId:', selectedMajorId, 'privateMode:', privateMode);
  const overviewGrid = document.getElementById('overviewGrid');
  if (!overviewGrid) {
    console.warn('[updateOverviewGrid] overviewGrid element not found');
    return;
  }
  const currentUid = authManager.isAuthenticated() ? authManager.getCurrentUser()?.uid : null;
  const isOwnJibunfta = uid === currentUid;
  overviewGrid.innerHTML = '';
  const overviewIds = ['1-0','2-0','3-0','4-0','0-0','5-0','6-0','7-0','8-0'];
  overviewIds.forEach(cellId => {
    const cellData = jibunftaDataCache[cellId] || {};
    const cellDiv = document.createElement('div');
    cellDiv.className = 'jibunfta-cell';
    let displayText = formatCellText(cellData.title || '', 30);
    
    console.log(`[updateOverviewGrid] Cell ${cellId}:`, { 
      title: cellData.title, 
      isPrivate: cellData.isPrivate, 
      privateMode,
      isOwnJibunfta,
      displayTextBefore: displayText
    });

    // Hide private cells when viewing other users' data
    if (!isOwnJibunfta && cellData.isPrivate) {
      displayText = '';
    } else if (isOwnJibunfta && privateMode && cellData.isPrivate) {
      // Show open lock icon when viewing own data with private mode ON
      displayText = '🔓';
    } else if (isOwnJibunfta && cellData.isPrivate) {
      // Show locked icon for private items when viewing own data
      displayText = '🔒 ' + displayText;
    }
    
    console.log(`[updateOverviewGrid] Cell ${cellId} final text: "${displayText}"`);
    
    cellDiv.textContent = displayText;
    adjustFontSizeForCell(cellDiv);
    if (cellId === '0-0') cellDiv.classList.add('center'); else cellDiv.classList.add('major');
    if (cellData.trackerFlag) cellDiv.classList.add('tracker');
    if (cellId === selectedMajorId) cellDiv.classList.add('selected');
    
    // Allow viewing all users' data, but only allow editing for own data
    if (!isOwnJibunfta) {
      cellDiv.style.opacity = '0.7';
      cellDiv.style.cursor = 'default';
      cellDiv.onclick = async () => {
        // View-only: just update the detail grid
        // If this item is private, don't show details
        let cd = await getMandalaCell(uid, cellId, db);
        if (!cd || typeof cd !== 'object') cd = {};
        if (cd.isPrivate) {
          alert('このデータはプライベート設定されており、表示できません。');
          return;
        }
        window._selectedMajorId = cellId;
        updateDetailGrid(uid, cellId, db, jibunftaDataCache, privateMode);
      };
    } else {
      cellDiv.onclick = async () => {
        if (!authManager.isAuthenticated()) { alert('編集にはログインが必要です'); return; }
        if (cellId === '0-0') {
          let cd = await getMandalaCell(uid, cellId, db);
          if (!cd || typeof cd !== 'object') cd = {};
          const { showEditModal } = await import('./edit-modal.js');
          showEditModal({ id: cellId, title: cd.title || displayText, type: cd.type || '', color: cd.color || '#ffffff', trackerFlag: Boolean(cd.trackerFlag), parentId: '-', aggregationType: cd.aggregationType || '', isPrivate: Boolean(cd.isPrivate), symbols: cd.symbols || ['〇', '△', '×'], checkinTiming: cd.checkinTiming || [] }, async (edited) => {
            edited.title = formatCellText(edited.title, 30);
            jibunftaDataCache[cellId] = edited;
            cellDiv.textContent = edited.title;
            adjustFontSizeForCell(cellDiv);
            await saveMandalaCell(uid, cellId, edited, db);
            // 中心セル（0-0）を編集した場合、ページをリロードして確実に反映させる
            console.log('[Center Cell] Center cell edited, reloading page');
            setTimeout(() => {
              console.log('[Center Cell] Executing page reload');
              location.reload();
            }, 1000);
          }, false, async (itemId) => {
            await deleteMandalaCell(uid, itemId, db);
            jibunftaDataCache[itemId] = {};
            cellDiv.textContent = '';
          });
        } else {
          // Update selected major ID and re-render grids
          const { _selectedMajorId } = await import('../jibunfta.js');
          // Get the current module's internal state via the function parameter we have
          // For now, we need to export updateSelectedMajor or use a callback
          // Temporarily update and re-render
          window._selectedMajorId = cellId;
          updateDetailGrid(uid, cellId, db, jibunftaDataCache, privateMode);
        }
      };
    }
    overviewGrid.appendChild(cellDiv);
  });
}

export function updateDetailGrid(uid, majorId, db, jibunftaDataCache, privateMode, currentViewingUid) {
  console.log('[updateDetailGrid] Start - majorId:', majorId, 'privateMode:', privateMode);
  const detailGrid = document.getElementById('detailGrid');
  const detailTitle = document.getElementById('detailTitle');
  if (!detailGrid || !detailTitle) {
    console.error('[updateDetailGrid] Required elements not found:', { detailGrid: !!detailGrid, detailTitle: !!detailTitle });
    return;
  }
  const currentUid = authManager.isAuthenticated() ? authManager.getCurrentUser()?.uid : null;
  const isOwnJibunfta = uid === currentUid;
  console.log('[updateDetailGrid] Context:', { isOwnJibunfta, uid, currentUid, currentViewingUid });
  
  if (!majorId) { 
    detailGrid.innerHTML = '<div style="grid-column: 1/-1; text-align: center; color: #7f8c8d;">左側の項目を選択してください</div>'; 
    detailTitle.textContent = '📝 詳細表示'; 
    return; 
  }
  const majorData = jibunftaDataCache[majorId] || {};
  detailTitle.textContent = `📝 ${majorData.title || majorId} の詳細`;
  detailGrid.innerHTML = '';
  const majorNum = majorId.split('-')[0];
  const detailIds = [`${majorNum}-1`,`${majorNum}-2`,`${majorNum}-3`,`${majorNum}-4`, majorId, `${majorNum}-5`,`${majorNum}-6`,`${majorNum}-7`,`${majorNum}-8`];
  
  console.log('[updateDetailGrid] Rendering cells:', detailIds);
  
  detailIds.forEach((cellId) => {
    const cellData = jibunftaDataCache[cellId] || {};
    const cellDiv = document.createElement('div'); 
    cellDiv.className = 'jibunfta-cell';
    let displayText = formatCellText(cellData.title || '', 30);
    
    console.log(`[updateDetailGrid] Cell ${cellId}:`, { 
      title: cellData.title, 
      isPrivate: cellData.isPrivate, 
      privateMode,
      isOwnJibunfta,
      displayTextBefore: displayText
    });

    // Hide private cells when viewing other users' data
    if (!isOwnJibunfta && cellData.isPrivate) {
      displayText = '';
    } else if (isOwnJibunfta && privateMode && cellData.isPrivate) {
      // Show open lock icon when viewing own data with private mode ON
      displayText = '🔓';
    } else if (isOwnJibunfta && cellData.isPrivate) {
      // Show locked icon for private items when viewing own data
      displayText = '🔒 ' + displayText;
    }
    
    console.log(`[updateDetailGrid] Cell ${cellId} final text: "${displayText}"`);
    
    cellDiv.textContent = displayText; 
    adjustFontSizeForCell(cellDiv);
    if (cellId === majorId) cellDiv.classList.add('major'); else cellDiv.classList.add('goal');
    if (cellData.trackerFlag) cellDiv.classList.add('tracker');
    
    // Allow viewing all users' data, but only allow editing for own data
    if (!isOwnJibunfta) {
      cellDiv.style.opacity = '0.7';
      cellDiv.style.cursor = 'default';
      // Don't open modal for detail view when viewing other users' data
    } else {
      cellDiv.onclick = async () => {
        if (!authManager.isAuthenticated()) { alert('編集にはログインが必要です'); return; }
        let cd = await getMandalaCell(uid, cellId, db); 
        if (!cd || typeof cd !== 'object') cd = {};
        const parentId = cellId === majorId ? '0-0' : majorId;
        const { showEditModal } = await import('./edit-modal.js');
        showEditModal({ 
          id: cellId, 
          title: cd.title || displayText, 
          type: cd.type || '', 
          color: cd.color || '#ffffff', 
          trackerFlag: Boolean(cd.trackerFlag), 
          parentId: parentId, 
          aggregationType: cd.aggregationType || '', 
          isPrivate: Boolean(cd.isPrivate), 
          symbols: cd.symbols || ['\u25cb', '\u25b3', '\u00d7'], 
          checkinTiming: cd.checkinTiming || [] 
        }, async (edited) => {
          edited.title = formatCellText(edited.title, 30);
          jibunftaDataCache[cellId] = edited;
          cellDiv.textContent = edited.title; 
          adjustFontSizeForCell(cellDiv);
          cellDiv.classList.remove('goal', 'major');
          if (cellId === majorId) cellDiv.classList.add('major'); else cellDiv.classList.add('goal');
          await saveMandalaCell(uid, cellId, edited, db);
          // 周囲のセルをFirebaseから再取得して同期
          console.log('[Detail Cell] Reloading all surrounding cells');
          const majorNum = majorId.split('-')[0];
          const surroundingIds = [`${majorNum}-1`,`${majorNum}-2`,`${majorNum}-3`,`${majorNum}-4`, majorId, `${majorNum}-5`,`${majorNum}-6`,`${majorNum}-7`,`${majorNum}-8`];
          for (const id of surroundingIds) {
            const cellData = await getMandalaCell(uid, id, db);
            if (cellData) jibunftaDataCache[id] = cellData;
          }
          // ページをリロードして確実に反映させる
          console.log('[Detail Cell] Reloading page to ensure all changes are displayed');
          setTimeout(() => {
            console.log('[Detail Cell] Executing page reload');
            location.reload();
          }, 1000);
      }, false, async (itemId) => {
        await deleteMandalaCell(uid, itemId, db);
        jibunftaDataCache[itemId] = {};
        cellDiv.textContent = '';
        cellDiv.classList.remove('goal', 'major');
      });
      };
    }
    detailGrid.appendChild(cellDiv);
  });
}

export async function renderChart(uid, db, jibunftaDataCache, privateMode, currentViewingUid, updateDisplay = true) {
  try {
    logToScreen('renderChart開始 - uid: ' + uid);
    const container = document.getElementById('chartContainer');
    const matrix = Array.isArray(idMap) ? idMap : createJibunftaIdMap();
    if (!authManager.isAuthenticated()) { 
      logToScreen('認証されていません。チャートをクリア');
      if (container) container.innerHTML = ''; 
      return; 
    }
    const currentUid = authManager.getCurrentUser()?.uid; 
    logToScreen('currentUid: ' + currentUid + ', targetUid: ' + uid);
    const isOwnJibunfta = uid === currentUid;
    
    // Check access for other users' FTA
    if (!isOwnJibunfta) {
      const currentUserRole = authManager.getRole();
      const isAdmin = currentUserRole.admin === true;
      const isClientManager = currentUserRole.clientManager === true;
      const isPartner = currentUserRole.partner === true;
      
      console.log('[renderChart] Checking access - currentUserRole:', currentUserRole, 'isAdmin:', isAdmin, 'isPartner:', isPartner);
      
      if (!isAdmin && !isClientManager && !isPartner) {
        // Regular user - check shared data
        try {
          const sharedDocRef = doc(db, 'allowed_users', currentUid, 'shared_data', uid);
          console.log('[renderChart] Checking shared_data for currentUid:', currentUid, 'targetUid:', uid);
          const sharedDocSnap = await getDoc(sharedDocRef);
          console.log('[renderChart] sharedDocSnap.exists():', sharedDocSnap.exists());
          if (!sharedDocSnap.exists()) {
            console.log('[renderChart] Access denied - not shared with', uid);
            if (container) {
              const deniedMessage = document.createElement('div');
              deniedMessage.style.padding = '2rem';
              deniedMessage.style.textAlign = 'center';
              deniedMessage.style.color = '#d32f2f';
              deniedMessage.style.fontSize = '1.1rem';
              deniedMessage.innerHTML = `
                <div style="margin-bottom: 1rem;">🔒 アクセス権限がありません</div>
                <div style="font-size: 0.9rem; color: '#999';">このユーザーはあなたとFTAデータを共有していません</div>
              `;
              container.innerHTML = '';
              container.appendChild(deniedMessage);
            }
            return;
          }
        } catch (error) {
          console.error('[renderChart] Error checking shared data:', error);
          if (container) {
            const errorMessage = document.createElement('div');
            errorMessage.style.padding = '2rem';
            errorMessage.style.textAlign = 'center';
            errorMessage.style.color = '#d32f2f';
            errorMessage.innerHTML = 'エラーが発生しました。アクセスを確認してください。';
            container.innerHTML = '';
            container.appendChild(errorMessage);
          }
          return;
        }
      }
    }
    
    logToScreen('FTAデータ取得中...');
    const dataArr = await getMandalaData(uid, db, currentViewingUid);
    logToScreen('取得データ数: ' + dataArr.length);
    Object.keys(jibunftaDataCache).forEach(key => delete jibunftaDataCache[key]);
    // Store original data for export (full titles)
    dataArr.forEach(cell => { 
      jibunftaDataCache[cell.id] = cell; 
    });
    const data = {}; 
    dataArr.forEach(cell => { data[cell.id] = cell; });
    
    if (updateDisplay) {
      // Show empty message if no data
      if (dataArr.length === 0) {
        if (container) {
          const emptyMessage = document.createElement('div');
          emptyMessage.style.padding = '2rem';
          emptyMessage.style.textAlign = 'center';
          emptyMessage.style.color = '#999';
          emptyMessage.style.fontSize = '1.1rem';
          if (isOwnJibunfta) {
            emptyMessage.innerHTML = `
              <div style="margin-bottom: 1rem;">📭 まだFuture Tree Analysisを作成していません</div>
              <div style="font-size: 0.9rem; color: #aaa;">セルをクリックして入力を開始してください</div>
            `;
          } else {
            emptyMessage.innerHTML = `
              <div style="margin-bottom: 1rem;">📭 このユーザーはまだFuture Tree Analysisを作成していません</div>
            `;
          }
          container.innerHTML = '';
          container.appendChild(emptyMessage);
        }
        return;
      }
      
      const table = document.createElement('table');
      function getGroupClass(r, c) { 
        let cls = []; 
        if (r % 3 === 0) cls.push('top-group'); 
        if (c % 3 === 0) cls.push('left-group'); 
        if (r % 3 === 2) cls.push('bottom-group'); 
        if (c % 3 === 2) cls.push('right-group'); 
        return cls.join(' '); 
      }
      
      for (let r = 0; r < 9; r++) {
        const row = document.createElement('tr');
        for (let c = 0; c < 9; c++) {
          const cellId = matrix[r] ? matrix[r][c] : undefined; 
          const cellData = data[cellId] || {}; 
          const td = document.createElement('td');
          let displayText = formatCellText(cellData.title || '', 30);
          if (!isOwnJibunfta && cellData.isPrivate) {
            displayText = '';
          } else if (isOwnJibunfta && privateMode && cellData.isPrivate) {
            displayText = '🔓';
          } else if (isOwnJibunfta && cellData.isPrivate) {
            displayText = '🔒 ' + displayText;
          }
          td.textContent = displayText;
          td.style.maxWidth = '56px';
          td.style.minWidth = '56px';
          td.style.width = '56px';
          adjustFontSizeForCell(td);
          if (r === 4 && c === 4) td.classList.add('center'); 
          else if (cellData.type === '目標') td.classList.add('goal'); 
          else if (cellData.type === '大項目') td.classList.add('major');
          if (cellData.trackerFlag) { 
            td.style.backgroundColor = '#e8f5e8'; 
            td.style.color = '#4a7c8a'; 
            td.style.fontWeight = '700'; 
            td.style.border = '2px solid #a8d8a8'; 
          }
          td.className += ' ' + getGroupClass(r, c);
          
          // Disable editing for other users' data
          if (!isOwnJibunfta) {
            td.style.pointerEvents = 'none';
            td.style.opacity = '0.7';
            td.style.cursor = 'not-allowed';
          } else {
            td.onclick = async () => {
              try {
                if (!authManager.isAuthenticated()) { alert('編集にはログインが必要です'); return; }
                let cd = await getMandalaCell(uid, cellId, db); 
                if (!cd || typeof cd !== 'object') cd = {};
                const { showEditModal } = await import('./edit-modal.js');
                await showEditModal({ 
                  id: matrix[r] ? matrix[r][c] : undefined, 
                  title: cd.title || td.textContent, 
                  type: cd.type || '', 
                  color: cd.color || '#ffffff', 
                  trackerFlag: Boolean(cd.trackerFlag), 
                  parentId: getParentId(r, c), 
                  aggregationType: cd.aggregationType || '', 
                  isPrivate: Boolean(cd.isPrivate), 
                  symbols: cd.symbols || ['〇', '△', '×'], 
                  checkinTiming: cd.checkinTiming || [] 
                }, async (edited) => {
                  edited.title = formatCellText(edited.title, 30);
                  let displayTitle = edited.title; 
                  if (isOwnJibunfta && edited.isPrivate) displayTitle = '🔒 ' + displayTitle; 
                  td.textContent = displayTitle; 
                  adjustFontSizeForCell(td);
                  td.classList.remove('goal', 'major'); 
                  if (r === 4 && c === 4) td.classList.add('center'); 
                  else if (edited.type === '目標') td.classList.add('goal'); 
                  else if (edited.type === '大項目') td.classList.add('major');
                  jibunftaDataCache[cellId] = edited; 
                  if (cellId && typeof cellId === 'string' && cellId !== '') await saveMandalaCell(uid, cellId, edited, db);
                  
                  // 編集セルが大項目（XX-0形式）の場合、周囲の8つのセルも同期する
                  if (cellId && cellId.includes('-')) {
                    const parts = cellId.split('-');
                    if (parts[1] === '0') {
                      console.log('[Grid Cell Edit] Major cell edited, syncing all surrounding cells');
                      const majorNum = parts[0];
                      const surroundingIds = [`${majorNum}-1`,`${majorNum}-2`,`${majorNum}-3`,`${majorNum}-4`, cellId, `${majorNum}-5`,`${majorNum}-6`,`${majorNum}-7`,`${majorNum}-8`];
                      
                      // 周囲のセルをFirebaseから再取得してキャッシュを更新
                      console.log('[Grid Cell Edit] Reloading surrounding cells from Firebase');
                      for (const id of surroundingIds) {
                        if (id !== cellId) {
                          const cellData = await getMandalaCell(uid, id, db);
                          if (cellData) {
                            jibunftaDataCache[id] = cellData;
                            console.log('[Grid Cell Edit] Reloaded cell from Firebase:', id);
                          }
                        }
                      }
                      
                      // ページをリロードして確実に反映させる
                      console.log('[Grid Cell Edit] Reloading page to ensure all changes are displayed');
                      setTimeout(() => {
                        console.log('[Grid Cell Edit] Executing page reload');
                        location.reload();
                      }, 1000);
                    }
                  }
                }, false, async (itemId) => {
                  await deleteMandalaCell(uid, itemId, db);
                  jibunftaDataCache[itemId] = {};
                  td.textContent = '';
                  td.classList.remove('goal', 'major');
                });
              } catch (err) {
                logToScreen('セルクリックエラー: ' + err.message);
                console.error('Cell click error:', err);
              }
            };
          }
          row.appendChild(td);
        }
        table.appendChild(row);
      }
      
      if (container) {
        container.innerHTML = '';
        container.appendChild(table);
        
        // Log table cell size info
        setTimeout(() => {
          const cells = table.querySelectorAll('td');
          console.log('=== テーブルセルサイズ情報 ===');
          console.log('総セル数:', cells.length);
          
          let minWidth = Infinity;
          let maxWidth = 0;
          let totalWidth = 0;
          
          cells.forEach((cell, index) => {
            const width = cell.offsetWidth;
            const height = cell.offsetHeight;
            totalWidth += width;
            minWidth = Math.min(minWidth, width);
            maxWidth = Math.max(maxWidth, width);
            
            if (index < 9 || index >= cells.length - 9) {
              console.log(`セル[${Math.floor(index/9)},${index%9}]: 幅=${width}px, 高さ=${height}px, テキスト="${cell.textContent}"`);
            }
          });
          
          console.log('最小幅:', minWidth + 'px');
          console.log('最大幅:', maxWidth + 'px');
          console.log('平均幅:', (totalWidth / cells.length).toFixed(2) + 'px');
          console.log('テーブル幅:', table.offsetWidth + 'px');
        }, 100);
      }
    }
    
    logToScreen('renderChart完了');
  } catch (err) {
    logToScreen('renderChart エラー: ' + err.message);
    console.error('renderChart error:', err);
  }
}

function getParentId(r, c) {
  const matrix = Array.isArray(idMap) ? idMap : createJibunftaIdMap();
  const cellId = matrix[r] ? matrix[r][c] : undefined;
  if (cellId === '0-0') return '-';
  if (cellId && cellId.endsWith('-0') && cellId !== '0-0') return '0-0';
  if (cellId && cellId.includes('-')) {
    const parts = cellId.split('-');
    const majorNum = parts[0];
    const minorNum = parts[1];
    if (minorNum !== '0') return `${majorNum}-0`;
  }
  return '';
}

export function exportMandalaToExcel(uid, db, jibunftaDataCache) {
  if (!uid) {
    alert('ユーザー情報が取得できません。ログインしてください。');
    return;
  }

  if (!jibunftaDataCache || Object.keys(jibunftaDataCache).length === 0) {
    alert('エクスポートするデータがありません。チャートを描画してからもう一度試してください。');
    return;
  }

  try {
    const data = jibunftaDataCache;
    const csvLines = [];
    
    csvLines.push('🧩 自分FTA');
    csvLines.push('エクスポート日時: ' + new Date().toLocaleString('ja-JP'));
    for (let i = 0; i < 8; i++) {
      csvLines.push('');
    }
    
    const matrix = Array.isArray(idMap) ? idMap : createJibunftaIdMap();
    
    for (let r = 0; r < 9; r++) {
      const row = [''];
      for (let c = 0; c < 9; c++) {
        const cellId = matrix[r] ? matrix[r][c] : '';
        const cellData = data[cellId] || {};
        const displayText = cellData.title || '';
        row.push(`"${displayText.replace(/"/g, '""')}"`);
      }
      csvLines.push(row.join(','));
    }
    
    const csvContent = csvLines.join('\n');
    const bom = new Uint8Array([0xEF, 0xBB, 0xBF]);
    const blob = new Blob([bom, csvContent], { type: 'text/csv;charset=utf-8;' });
    
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    const fileName = `自分FTA_${new Date().toISOString().split('T')[0]}.csv`;
    
    link.setAttribute('href', url);
    link.setAttribute('download', fileName);
    link.style.visibility = 'hidden';
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    logToScreen('自分FTAをCSVでエクスポートしました: ' + fileName);
  } catch (error) {
    console.error('エクスポートエラー:', error);
    alert('エクスポート中にエラーが発生しました: ' + error.message);
  }
}

export async function importMandalaFromCSV(uid, file, db, jibunftaDataCache, authManager) {
  if (!uid || !db) {
    alert('ユーザー情報またはデータベースが取得できません。');
    return;
  }

  // Confirm baseline creation before import
  const createBaselineBeforeImport = confirm('現在のチャート内容を保存版として保存しますか？\n\n※インポート前の状態が保存されます。');
  if (createBaselineBeforeImport) {
    const baselineName = prompt('保存版の名前を入力してください:\n\n(例: インポート前, 2025年1月版など)');
    if (baselineName && baselineName.trim() !== '') {
      showImportLoadingOverlay();
      const success = await createBaseline(uid, baselineName, db, authManager);
      hideImportLoadingOverlay();
      if (!success) {
        const continueImport = confirm('保存版の作成に失敗しましたが、インポートを続行しますか？');
        if (!continueImport) {
          return;
        }
      } else {
        alert(`「${baselineName}」という保存版を作成しました！`);
      }
    }
  }

  showImportLoadingOverlay();

  try {
    logToScreen('CSVインポート開始');
    
    const text = await file.text();
    const lines = text.split('\n');
    
    const matrix = Array.isArray(idMap) ? idMap : createJibunftaIdMap();
    let importedCount = 0;
    const totalCells = 81;
    let cellIndex = 0;
    
    for (let r = 10; r < 19 && r < lines.length; r++) {
      const line = lines[r];
      const cells = line.trim() ? parseCSVLine(line) : [];
      
      for (let c = 1; c < 10; c++) {
        let cellText = cells.length > c ? cells[c].trim() : '';
        cellText = formatCellText(cellText, 30);
        const rowIndex = r - 10;
        const colIndex = c - 1;
        
        cellIndex++;
        
        if (rowIndex < 9 && colIndex < 9) {
          const cellId = matrix[rowIndex] ? matrix[rowIndex][colIndex] : '';
          
          if (cellId) {
            const docRef = doc(db, 'allowed_users', uid, 'mChart', cellId);
            const currentData = await getDoc(docRef);
            const existingData = currentData.exists() ? currentData.data() : {};
            
            await setDoc(docRef, {
              ...existingData,
              id: cellId,
              title: cellText,
              updatedAt: serverTimestamp()
            }, { merge: true });
            
            jibunftaDataCache[cellId] = {
              ...jibunftaDataCache[cellId],
              title: cellText
            };
            
            if (cellText) {
              importedCount++;
            }
          }
        }
        
        updateImportProgress(cellIndex, totalCells);
      }
    }
    
    logToScreen(`CSVインポート完了 - インポート: ${importedCount}項目`);
    updateImportProgress(100, 100);
    
    let alertMessage = `インポート完了！\nインポート: ${importedCount}項目\n\n⚠️ 注意: インポート時にプライベート設定は解除されます。\n(将来のアップデートで修正予定です)`;
    alert(alertMessage);
    
    logToScreen('画面を再描画中...');
    hideImportLoadingOverlay();
  } catch (error) {
    console.error('CSVインポートエラー:', error);
    alert('CSVインポート中にエラーが発生しました: ' + error.message);
    logToScreen('CSVインポートエラー: ' + error.message);
    hideImportLoadingOverlay();
  }
}

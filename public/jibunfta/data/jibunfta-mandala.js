// Mandala データ操作機能
import { collection, getDocs, setDoc, doc, getDoc, serverTimestamp, deleteDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { idMap, createJibunftaIdMap } from '../core/jibunfta-constants.js';
import { logToScreen, formatCellText } from '../core/jibunfta-utils.js';

export async function getMandalaData(uid, db, currentViewingUid = null, jibunftaDataCache = {}) {
  if (!db) {
    logToScreen('データベースが初期化されていません');
    return [];
  }
  try {
    // If viewing another user's shared data
    if (currentViewingUid && currentViewingUid !== uid) {
      logToScreen(`共有データ取得中 - 共有元: ${uid}, 共有先: ${currentViewingUid}`);
      // 共有データを取得：allowed_users/{currentViewingUid}/shared_data/{uid}
      const { shareGetSharedData } = await import('../common/share-utils.js');
      const sharedMChart = await shareGetSharedData(currentViewingUid, db, uid, 'mChart');
      logToScreen(`共有データ取得結果: ${sharedMChart ? `${sharedMChart.length}件` : 'null'}`);
      if (sharedMChart && Array.isArray(sharedMChart)) {
        logToScreen(`共有データから取得 - 結果数: ${sharedMChart.length}`);
        return sharedMChart;
      } else {
        logToScreen(`共有データが見つかりません。このユーザーと共有されていない可能性があります。`);
        return [];
      }
    }
    
    logToScreen(`FTAデータ取得開始 - UID: ${uid}`);
    const collectionRef = collection(db, 'allowed_users', uid, 'mChart');
    const snapshot = await getDocs(collectionRef);
    const result = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    logToScreen(`データ変換完了 - 結果数: ${result.length}`);
    
    // If data is empty and viewing own data, try to initialize
    if (result.length === 0 && uid === uid) {  // Note: this should be compared to _uid
      logToScreen('初期 FTA データを作成中...');
      await initializeMandalaData(uid, db);
      // Re-fetch
      const retrySnapshot = await getDocs(collectionRef);
      const retryResult = retrySnapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      logToScreen(`再取得 - 結果数: ${retryResult.length}`);
      return retryResult;
    }
    
    return result;
  } catch (error) {
    logToScreen(`FTAデータ取得エラー詳細 - Code: ${error.code}, Message: ${error.message}`);
    console.error('FTAデータ取得エラー:', error);
    return [];
  }
}

export async function saveMandalaCell(uid, cellId, cellData, db) {
  if (!db) return;
  try {
    const docRef = doc(db, 'allowed_users', uid, 'mChart', cellId);
    await setDoc(docRef, { ...cellData, id: cellId, updatedAt: serverTimestamp() }, { merge: true });
  } catch (error) {
    console.error('FTAセル保存エラー:', error);
  }
}

export async function deleteMandalaCell(uid, cellId, db) {
  if (!db) return;
  try {
    // Reset cell title
    const docRef = doc(db, 'allowed_users', uid, 'mChart', cellId);
    await setDoc(docRef, { 
      title: '', 
      type: '',
      color: '#ffffff',
      trackerFlag: false,
      aggregationType: '',
      isPrivate: false,
      symbols: ['〇', '△', '×'],
      checkinTiming: [],
      updatedAt: serverTimestamp() 
    }, { merge: true });
    console.log(`セル ${cellId} を削除しました`);
  } catch (error) {
    console.error('FTAセル削除エラー:', error);
  }
}

export async function getMandalaCell(uid, cellId, db) {
  if (!db) {
    logToScreen('データベースが初期化されていません');
    return null;
  }
  try {
    const docRef = doc(db, 'allowed_users', uid, 'mChart', cellId);
    const docSnap = await getDoc(docRef);
    return docSnap.exists() ? docSnap.data() : null;
  } catch (error) {
    console.error('FTAセル取得エラー:', error);
    return null;
  }
}

// Initialize FTA data template
async function initializeMandalaData(uid, db) {
  if (!db) return;
  try {
    logToScreen('初期 FTA テンプレートを作成中...');
    const matrix = Array.isArray(idMap) ? idMap : createJibunftaIdMap();
    
    // Create empty documents for all cells
    const createPromises = [];
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const cellId = matrix[r][c];
        if (cellId) {
          const docRef = doc(db, 'allowed_users', uid, 'mChart', cellId);
          const emptyCell = {
            id: cellId,
            title: '',
            detail: '',
            isPrivate: false,
            symbols: ['〇', '△', '×'],
            checkinTiming: [],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          };
          createPromises.push(setDoc(docRef, emptyCell, { merge: true }));
        }
      }
    }
    
    await Promise.all(createPromises);
    logToScreen('初期 FTA テンプレート作成完了');
  } catch (error) {
    console.error('初期 FTA データ作成エラー:', error);
    logToScreen('初期化エラー: ' + error.message);
  }
}

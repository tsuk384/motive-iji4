// Baseline（保存版）機能
import { collection, getDocs, setDoc, doc, getDoc, serverTimestamp, query, orderBy, deleteDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { logToScreen, updateImportProgress } from '../core/jibunfta-utils.js';
import { getMandalaData } from './jibunfta-mandala.js';

export async function createBaseline(uid, baselineName = null, db, authManager) {
  if (!db) {
    logToScreen('データベースが初期化されていません');
    return false;
  }
  try {
    logToScreen('保存版作成開始...');
    
    // Check user plan
    const plan = await authManager.getUserPlan(uid);
    const limit = authManager.getBaselineLimit(plan);
    logToScreen(`ユーザープラン: ${plan}, 保存版上限: ${limit}`);
    
    // Get existing baselines
    const baselineListRef = collection(db, 'allowed_users', uid, 'baselines');
    const baselineList = await getDocs(baselineListRef);
    
    if (baselineList.size >= limit) {
      logToScreen(`保存版数が上限に達しています: ${baselineList.size}/${limit}`);
      alert(`保存版は${limit}個まで保存できます。\n\n現在: ${baselineList.size}/${limit}\n${plan === 'premium' ? 'プレミアムプランでアップグレードしてください' : 'プレミアムプランにアップグレードすると100個まで保存できます'}`);
      return false;
    }
    
    const currentMandalaData = await getMandalaData(uid, db, null, {});
    
    if (!currentMandalaData || currentMandalaData.length === 0) {
      logToScreen('取得するデータがありません');
      alert('保存版を作成するデータがありません。チャートを作成してからもう一度試してください。');
      return false;
    }
    
    // Use provided name or default to timestamp
    const finalName = baselineName && baselineName.trim() 
      ? baselineName.trim()
      : `保存版 - ${new Date().toLocaleString('ja-JP')}`;
    
    const baselineData = {
      uid: uid,
      createdAt: serverTimestamp(),
      name: finalName,
      cells: {}
    };
    
    // Save current FTA data to baseline
    currentMandalaData.forEach(cell => {
      baselineData.cells[cell.id] = {
        id: cell.id,
        title: cell.title || '',
        type: cell.type || '',
        color: cell.color || '#ffffff',
        trackerFlag: Boolean(cell.trackerFlag),
        aggregationType: cell.aggregationType || '',
        isPrivate: Boolean(cell.isPrivate),
        symbols: cell.symbols || ['〇', '△', '×'],
        checkinTiming: cell.checkinTiming || []
      };
    });
    
    // Create new baseline with timestamp key
    const timestamp = new Date().getTime();
    const baselineId = `baseline_${timestamp}`;
    const baselineRef = doc(db, 'allowed_users', uid, 'baselines', baselineId);
    await setDoc(baselineRef, baselineData);
    
    // Keep latest baseline too
    const latestRef = doc(db, 'allowed_users', uid, 'baselines', 'latest');
    await setDoc(latestRef, baselineData);
    
    logToScreen(`保存版作成完了: "${finalName}" (${baselineList.size + 1}/${limit})`);
    return true;
  } catch (error) {
    logToScreen(`保存版作成エラー: ${error.message}`);
    console.error('保存版作成エラー:', error);
    return false;
  }
}

export async function getBaseline(uid, db) {
  if (!db) {
    logToScreen('データベースが初期化されていません');
    return null;
  }
  try {
    logToScreen(`保存版取得開始 - uid: ${uid}`);
    const baselineRef = doc(db, 'allowed_users', uid, 'baselines', 'latest');
    const baselineSnap = await getDoc(baselineRef);
    if (baselineSnap.exists()) {
      logToScreen('保存版取得成功 - cells数: ' + Object.keys(baselineSnap.data().cells || {}).length);
      return baselineSnap.data();
    } else {
      logToScreen('保存版ドキュメントが存在しません');
      return null;
    }
  } catch (error) {
    logToScreen(`保存版取得エラー: ${error.message}`);
    console.error('保存版取得エラー:', error);
    return null;
  }
}

export async function getBaselineList(uid, db) {
  if (!db) {
    logToScreen('データベースが初期化されていません');
    return [];
  }
  try {
    logToScreen(`保存版リスト取得開始 - uid: ${uid}`);
    const baselineListRef = collection(db, 'allowed_users', uid, 'baselines');
    const snapshot = await getDocs(query(baselineListRef, orderBy('createdAt', 'desc')));
    
    const baselines = [];
    snapshot.forEach(doc => {
      if (doc.id !== 'latest') {  // Exclude latest document
        baselines.push({
          id: doc.id,
          ...doc.data()
        });
      }
    });
    
    logToScreen(`保存版リスト取得完了 - ${baselines.length}個`);
    return baselines;
  } catch (error) {
    logToScreen(`保存版リスト取得エラー: ${error.message}`);
    console.error('保存版リスト取得エラー:', error);
    return [];
  }
}

export async function revertToBaselineById(uid, baselineId, db, jibunftaDataCache) {
  if (!db) {
    logToScreen('データベースが初期化されていません');
    return false;
  }
  try {
    logToScreen(`指定IDの保存版から復元開始 - baselineId: ${baselineId}`);
    const baselineRef = doc(db, 'allowed_users', uid, 'baselines', baselineId);
    const baselineSnap = await getDoc(baselineRef);
    
    if (!baselineSnap.exists()) {
      logToScreen('指定された保存版が見つかりません');
      return false;
    }
    
    const baseline = baselineSnap.data();
    if (!baseline.cells) {
      logToScreen('保存版のcellsプロパティが見つかりません');
      return false;
    }
    
    // Calculate total tasks (delete + restore)
    const currentData = await getMandalaData(uid, db);
    const cellsToRestore = Object.keys(baseline.cells).length;
    const totalTasks = currentData.length + cellsToRestore;
    let completedTasks = 0;
    
    // Step 1: Delete all current FTA cells
    logToScreen('ステップ1: 現在のセルをすべて削除中...');
    for (const cell of currentData) {
      const docRef = doc(db, 'allowed_users', uid, 'mChart', cell.id);
      await deleteDoc(docRef);
      completedTasks++;
      updateImportProgress(completedTasks, totalTasks);
    }
    logToScreen(`現在のセル削除完了 - ${currentData.length}個削除`);
    
    // Step 2: Restore baseline data
    logToScreen(`ステップ2: 保存版から復元中 - ${cellsToRestore}個のセル`);
    let count = 0;
    for (const [cellId, cellData] of Object.entries(baseline.cells)) {
      const docRef = doc(db, 'allowed_users', uid, 'mChart', cellId);
      await setDoc(docRef, { ...cellData, updatedAt: serverTimestamp() });
      jibunftaDataCache[cellId] = cellData;
      count++;
      completedTasks++;
      updateImportProgress(completedTasks, totalTasks);
    }
    
    logToScreen(`保存版への復元完了 - ${count}個のセルを復元`);
    // Set progress to 100%
    updateImportProgress(100, 100);
    return true;
  } catch (error) {
    logToScreen(`保存版復元エラー: ${error.message}`);
    console.error('保存版復元エラー:', error);
    return false;
  }
}

export async function revertToBaseline(uid, db, jibunftaDataCache) {
  // For backward compatibility, restore latest baseline
  return await revertToBaselineById(uid, 'latest', db, jibunftaDataCache);
}

export async function deleteBaseline(uid, baselineId, db) {
  if (!db) {
    logToScreen('データベースが初期化されていません');
    return false;
  }
  try {
    logToScreen(`保存版削除開始 - baselineId: ${baselineId}`);
    const baselineRef = doc(db, 'allowed_users', uid, 'baselines', baselineId);
    await deleteDoc(baselineRef);
    logToScreen(`保存版削除完了 - ${baselineId}`);
    return true;
  } catch (error) {
    logToScreen(`保存版削除エラー: ${error.message}`);
    console.error('保存版削除エラー:', error);
    return false;
  }
}

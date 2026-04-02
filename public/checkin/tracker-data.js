// tracker-data.js — data access functions for the tracker page.
import { getDocs, collection, doc, getDoc, setDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// Load mChart items for a user. Returns array of items.
export async function loadMChart(uid, dbInstance) {
  if (!uid || !dbInstance) return [];
  try {
    const snapshot = await getDocs(collection(dbInstance, "allowed_users", uid, "mChart"));
    const items = [];
    snapshot.forEach(docSnap => {
      const data = docSnap.data();
      // docSnap.id is the document ID from Firestore - use it if data.id is missing
      if (!data.id) {
        data.id = docSnap.id;
        console.warn('Item missing id field, using document ID:', docSnap.id, data);
      }
      items.push(data);
    });
    console.log('loadMChart: total items =', items.length);
    return items;
  } catch (error) {
    console.error('loadMChart error (tracker-data):', error);
    return [];
  }
}

export function generateId(base) {
  const suffix = Math.random().toString(36).slice(2, 7);
  return `${base}-${suffix}`;
}

// リアルタイムリスナー管理
let mChartUnsubscribe = null;

// mChartのリアルタイムリスナーを設定
export function subscribeMChartChanges(uid, dbInstance, onChangesCallback) {
  if (!uid || !dbInstance) return null;
  
  try {
    // 既存のリスナーがあればクリーンアップ
    if (mChartUnsubscribe) {
      mChartUnsubscribe();
    }
    
    const mChartRef = collection(dbInstance, "allowed_users", uid, "mChart");
    
    // リアルタイムリスナーを設定
    mChartUnsubscribe = onSnapshot(
      mChartRef,
      (snapshot) => {
        const items = [];
        snapshot.forEach(docSnap => {
          const data = docSnap.data();
          if (!data.id) {
            data.id = docSnap.id;
          }
          items.push(data);
        });
        console.log('[subscribeMChartChanges] mChart updated, total items =', items.length);
        onChangesCallback(items);
      },
      (error) => {
        console.error('[subscribeMChartChanges] Error listening to mChart:', error);
      }
    );
    
    return mChartUnsubscribe; // 解除用関数を返す
  } catch (error) {
    console.error('[subscribeMChartChanges] Error setting up listener:', error);
    return null;
  }
}

// リアルタイムリスナーをクリーンアップ
export function unsubscribeMChartChanges() {
  if (mChartUnsubscribe) {
    mChartUnsubscribe();
    mChartUnsubscribe = null;
  }
}

export async function getTrackingResults(userUid = null, dbInstance = null) {
  const targetUid = userUid;
  const dbToUse = dbInstance;
  if (!targetUid || !dbToUse) return {};
  try {
    console.log('getTrackingResults: loading habits for', targetUid);
    // The app stores habit results with one document per DATE under
    // allowed_users/{uid}/habits/{date} where fields are { detailId: value }
    // Build trackingData in the shape { detailId: { date: value } }
    const snapshot = await getDocs(collection(dbToUse, "allowed_users", targetUid, "habits"));
    const data = {};
    snapshot.forEach(docSnap => {
      const date = docSnap.id;
      const d = docSnap.data() || {};
      Object.keys(d).forEach(detailId => {
        data[detailId] = data[detailId] || {};
        data[detailId][date] = d[detailId];
      });
    });
    console.log('getTrackingResults: loaded dates=', snapshot.size, 'detailKeys=', Object.keys(data).length);
    return data;
  } catch (error) {
    console.error('getTrackingResults error:', error);
    return {};
  }
}

export async function saveTrackingResult(detailId, date, value, userUid = null, dbInstance = null, currentUserUid = null) {
  const targetUid = userUid;
  const dbToUse = dbInstance;
  if (!targetUid || !dbToUse) return;

  // Validate detailId to prevent saving with undefined keys
  if (!detailId || detailId === 'undefined' || typeof detailId !== 'string' || detailId.trim() === '') {
    throw new Error('Invalid detailId: cannot save tracking result with undefined or invalid ID');
  }

  // パートナー権限チェック：パートナーはクライアント以外のデータを編集できない
  if (currentUserUid) {
    try {
      const currentUserRef = doc(dbToUse, 'allowed_users', currentUserUid);
      const currentUserSnap = await getDoc(currentUserRef);
      const currentUserRole = currentUserSnap.data()?.userSettings?.role || {};
      
      // パートナーロールを持っている且つ、自分のデータではない場合は拒否
      if (currentUserRole.partner === true && currentUserUid !== targetUid) {
        console.warn('[saveTrackingResult] Partner cannot edit other user\'s tracker data', {
          currentUserUid,
          targetUid
        });
        throw new Error('パートナーは他のユーザーのトラッカーデータを編集できません');
      }
      
      // adminロールを持っている場合は許可（全員のデータを編集可能）
      if (currentUserRole.admin === true) {
        console.log('[saveTrackingResult] Admin write permitted', { currentUserUid, targetUid });
      }
    } catch (error) {
      if (error.message.includes('パートナー')) {
        throw error;
      }
      console.warn('[saveTrackingResult] Failed to check user role:', error);
      // ロールチェック失敗時も続行（後方互換性）
    }
  }

  try {
    const docRef = doc(dbToUse, "allowed_users", targetUid, "habits", date);
    const currentDoc = await getDoc(docRef);
    const currentData = currentDoc.exists() ? currentDoc.data() : {};
    currentData[detailId] = value;
    console.log('saveTrackingResult: writing to', docRef.path, { detailId, date, value });
    await setDoc(docRef, currentData, { merge: true });
    console.log('saveTrackingResult: write succeeded', { detailId, date, value });
  } catch (error) {
    console.error('saveTrackingResult error:', error);
    // keep behavior consistent for callers that await/try-catch
    throw error;
  }
}

// Settings helpers
export async function loadUserSettings(uid, dbInstance) {
  if (!uid || !dbInstance) return {};
  try {
    const docRef = doc(dbInstance, "allowed_users", uid, "userSettings", "tracker");
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) return docSnap.data();
    return {};
  } catch (error) {
    console.error('loadUserSettings error:', error);
    return {};
  }
}

export async function saveUserSettings(uid, dbInstance, page, settings) {
  if (!uid || !dbInstance) return;
  try {
    const docRef = doc(dbInstance, "allowed_users", uid, "userSettings", page);
    const settingsData = { ...settings, page, lastUpdated: new Date().toISOString() };
    await setDoc(docRef, settingsData);
    return true;
  } catch (error) {
    console.error('saveUserSettings error:', error);
    return false;
  }
}

export async function getAllUserSettings(uid, dbInstance) {
  if (!uid || !dbInstance) return {};
  try {
    const snapshot = await getDocs(collection(dbInstance, "allowed_users", uid, "userSettings"));
    const allSettings = {};
    snapshot.forEach(snap => { allSettings[snap.id] = snap.data(); });
    return allSettings;
  } catch (error) {
    console.error('getAllUserSettings error:', error);
    return {};
  }
}

export async function updateColumnVisibilitySetting(uid, dbInstance, columnName, isVisible) {
  if (!uid || !dbInstance) return;
  try {
    const currentSettings = await loadUserSettings(uid, dbInstance);
    currentSettings.columnVisibility = { ...(currentSettings.columnVisibility || {}), [columnName]: isVisible };
    await saveUserSettings(uid, dbInstance, 'tracker', currentSettings);
  } catch (error) {
    console.error('updateColumnVisibilitySetting error:', error);
  }
}

export async function saveDateFilterSetting(uid, dbInstance, filterValue) {
  if (!uid || !dbInstance) return;
  try {
    const currentSettings = await loadUserSettings(uid, dbInstance);
    currentSettings.dateFilter = filterValue;
    await saveUserSettings(uid, dbInstance, 'tracker', currentSettings);
    return true;
  } catch (error) {
    console.error('saveDateFilterSetting error:', error);
    return false;
  }
}

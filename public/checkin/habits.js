// habits.js - 習慣トラッカー関連機能

import { db, auth } from './firebase.js';
import { getTodayJSTString } from './ui.js';
import { collection, getDocs, doc, setDoc, getDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { getTrackingResults, saveTrackingResult } from "./tracker-data.js";

// 習慣項目を読み込む
export async function loadHabitItems(user, mode) {
  console.log("習慣トラッカー項目の読み込み開始:", { userId: user?.uid, mode });
  
  if (!user || !db) {
    console.error("ユーザーまたはFirebaseが初期化されていません");
    return;
  }

  try {
    const mChartRef = collection(db, "allowed_users", user.uid, "mChart");
    const mChartSnap = await getDocs(mChartRef);
    
    console.log("mChartコレクション確認結果:", { 
      empty: mChartSnap.empty, 
      size: mChartSnap.size 
    });
    
    if (mChartSnap.empty) {
      console.log("mChartデータが見つかりません");
      return;
    }

    const habitItems = [];
    mChartSnap.forEach(doc => {
      const data = doc.data();
      if (data.trackerFlag === true && 
          data.checkinTiming && 
          data.checkinTiming.includes(mode)) {
        habitItems.push({
          id: doc.id,
          title: data.title || doc.id,
          aggregationType: data.aggregationType || "symbols",
          icon: data.icon || "",
          unit: data.unit || "",
          ...data
        });
        console.log("習慣項目を追加:", { id: doc.id, title: data.title, timing: data.checkinTiming });
      }
    });

    console.log("フィルタリング結果:", { 
      total: habitItems.length, 
      mode: mode 
    });

    return habitItems;

  } catch (error) {
    console.error("習慣トラッカー項目の読み込みでエラー:", error);
    return [];
  }
}

// チェックイン画面に習慣項目を表示
export async function renderHabitItemsInCheckin(habitItems, mode) {
  console.log("習慣項目をUIに表示:", habitItems.length);
  
  const existingSection = document.getElementById("habit-items-section");
  if (existingSection) {
    existingSection.remove();
  }

  const habitSection = document.createElement("div");
  habitSection.id = "habit-items-section";
  habitSection.className = "section";
  habitSection.innerHTML = `
    <h2>📈 今日の習慣記録</h2>
    <div class="habit-items-container" id="habit-items-container">
      <!-- 習慣項目がここに追加されます -->
    </div>
  `;

  const form = document.getElementById("checkin-form");
  const submitBtn = form?.querySelector(".submit-btn") || form?.querySelector('button[type="submit"]');
  
  if (form && submitBtn) {
    if (Array.from(form.childNodes).includes(submitBtn)) {
      form.insertBefore(habitSection, submitBtn);
    } else {
      form.appendChild(habitSection);
    }
  } else if (form) {
    form.appendChild(habitSection);
  }

  const container = document.getElementById("habit-items-container");
  habitItems.forEach(item => {
    const itemDiv = document.createElement("div");
    itemDiv.className = "habit-item";
    itemDiv.dataset.habitId = item.id;
    
    const icon = item.icon || "📝";
    const title = item.title || item.id;
    const unit = item.unit || "";
    
    console.log("習慣項目UI作成:", { 
      id: item.id, 
      title: item.title, 
      aggregationType: item.aggregationType 
    });
    
    if (item.aggregationType === "symbols") {
      itemDiv.innerHTML = `
        <div class="habit-item-header">
          <div class="habit-icon">${icon}</div>
          <div class="habit-title">${title}</div>
        </div>
        <div class="habit-input symbols-input">
          <button type="button" class="symbol-btn" data-value="〇" data-habit-id="${item.id}" title="良好">〇</button>
          <button type="button" class="symbol-btn" data-value="△" data-habit-id="${item.id}" title="普通">△</button>
          <button type="button" class="symbol-btn" data-value="×" data-habit-id="${item.id}" title="不十分">×</button>
          <button type="button" class="symbol-btn" data-value="-" data-habit-id="${item.id}" title="対象外">-</button>
        </div>
      `;
      console.log("シンボル入力UIを作成:", item.id);
    } else {
      itemDiv.innerHTML = `
        <div class="habit-item-header">
          <div class="habit-icon">${icon}</div>
          <div class="habit-title">${title}</div>
        </div>
        <div class="habit-input number-input">
          <input type="number" 
                 class="habit-number-input" 
                 data-habit-id="${item.id}"
                 placeholder="数値を入力"
                 min="0"
                 step="0.1">
          ${unit ? `<div class="habit-unit">${unit}</div>` : ''}
        </div>
      `;
      console.log("数値入力UIを作成:", item.id);
    }
    
    container.appendChild(itemDiv);
  });

  setupHabitItemListeners();
  await loadTodayHabitDataOnly(mode);
}

// 習慣項目のイベントリスナーを設定
export function setupHabitItemListeners() {
  document.querySelectorAll('.symbol-btn').forEach(btn => {
    btn.addEventListener('click', async function() {
      const habitId = this.dataset.habitId;
      const value = this.dataset.value;
      
      document.querySelectorAll(`[data-habit-id="${habitId}"]`).forEach(otherBtn => {
        otherBtn.classList.remove('selected');
      });
      
      this.classList.add('selected');
      
      console.log("習慣記録選択:", { habitId, value });
      
      if (auth?.currentUser && db) {
        const today = getTodayJSTString();
        try {
          await saveTrackingResult(habitId, today, value, auth.currentUser.uid, db, auth.currentUser.uid);
          console.log("習慣記録を即座に保存:", { habitId, date: today, value });
        } catch (error) {
          console.error("習慣記録の即座保存でエラー:", error);
        }
      }
    });
  });

  document.querySelectorAll('.habit-number-input').forEach(input => {
    input.addEventListener('input', async function() {
      const habitId = this.dataset.habitId;
      const value = parseFloat(this.value);
      
      if (!isNaN(value) && this.value.trim() !== "") {
        console.log("習慣記録入力:", { habitId, value });
        
        if (auth?.currentUser && db) {
          const today = getTodayJSTString();
          try {
            await saveTrackingResult(habitId, today, value, auth.currentUser.uid, db, auth.currentUser.uid);
          } catch (error) {
            console.error("習慣記録の即座保存でエラー:", error);
          }
        }
      }
    });
  });
}

// 今日の習慣データを読み込み（習慣データのみ）
export async function loadTodayHabitDataOnly(mode) {
  if (!auth?.currentUser || !db) return;

  const uid = auth.currentUser.uid;
  const today = getTodayJSTString();

  try {
    const ref = doc(db, "allowed_users", uid, "habits", today);
    const snap = await getDoc(ref);

    if (snap.exists()) {
      const data = snap.data();
      console.log("今日の習慣データ:", data);

      Object.keys(data).forEach(habitId => {
        const value = data[habitId];
        const btn = document.querySelector(`[data-habit-id="${habitId}"][data-value="${value}"]`);
        if (btn) {
          document.querySelectorAll(`[data-habit-id="${habitId}"]`).forEach(b => b.classList.remove('selected'));
          btn.classList.add('selected');
        } else {
          const input = document.querySelector(`[data-habit-id="${habitId}"]`);
          if (input && !isNaN(value)) {
            input.value = value;
          }
        }
      });
    }
  } catch (error) {
    console.error("習慣データ読み込みエラー:", error);
  }
}

// 習慣データを収集
export function collectHabitData() {
  const habitData = {};

  document.querySelectorAll('.symbol-btn.selected').forEach(btn => {
    const habitId = btn.dataset.habitId;
    const value = btn.dataset.value;
    habitData[habitId] = value;
  });

  document.querySelectorAll('.habit-number-input').forEach(input => {
    const habitId = input.dataset.habitId;
    const value = input.value;
    if (value && !isNaN(parseFloat(value))) {
      habitData[habitId] = parseFloat(value);
    }
  });

  return habitData;
}

// 習慣データをコレクションに保存
export async function saveHabitDataToCollection(user, date, habitData) {
  if (!db || !user) return;

  try {
    const ref = doc(db, "allowed_users", user.uid, "habits", date);
    await setDoc(ref, habitData, { merge: true });
    console.log("習慣データをコレクションに保存:", { date, habitCount: Object.keys(habitData).length });
  } catch (error) {
    console.error("習慣データ保存エラー:", error);
  }
}

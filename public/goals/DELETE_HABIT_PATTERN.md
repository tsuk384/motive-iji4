# mChart習慣削除時のクリーンアップパターン

## 問題
mChart上で習慣を削除しても、quarterly goalsのhabitLinksが更新されない  
→ 関連習慣表示が残る

## 解決方法
習慣削除時に、`linkedMandalaItems`を使用して関連quarters をスキャンし、habitLinksを更新

## 実装パターン

```javascript
/**
 * mChart上で習慣を削除する際のクリーンアップ処理
 * 
 * 1. 削除対象のhabitIdから linkedMandalaItems を取得
 * 2. それに関連する全quarters をクエリ
 * 3. 各quarter の habitLinks から該当habitを削除
 * 4. Firestoreに保存
 */
async deleteHabitWithQuarterCleanup(habitId) {
  const uid = window.firebaseAuth?.currentUser?.uid;
  if (!uid) return;

  const { doc, deleteDoc, collection, getDocs, setDoc, query, where } = this.getFirebaseRefs();
  
  try {
    // Step 1: 削除対象習慣のlinkedMandalaItems を取得
    const mChartRef = doc(window.db, 'allowed_users', uid, 'mChart', habitId);
    const mChartDoc = await getDoc(mChartRef);
    const linkedMandalaItems = mChartDoc.data()?.linkedMandalaItems || [];
    
    console.log(`[deleteHabitWithCleanup] habitId: ${habitId}, linkedMandalaItems:`, linkedMandalaItems);
    
    // Step 2: 該当mandala項目に紐づくquarters を検出
    // → quarterの mandalaLinks に該当itemがあるquarters を調べる
    const goalsRef = collection(window.db, 'allowed_users', uid, 'goals');
    const allGoalDocs = await getDocs(goalsRef);
    
    const affectedQuarters = [];
    
    for (const goalDoc of allGoalDocs.docs) {
      const goalData = goalDoc.data();
      
      // quarterドキュメント判定（yearlyGoalIdを持つ）
      if (!goalData.yearlyGoalId) continue;
      
      const mandalaLinks = goalData.mandalaLinks || [];
      const hasLinkedMandala = mandalaLinks.some(link => 
        linkedMandalaItems.includes(`${link.groupKey}-${link.itemId}`)
      );
      
      if (hasLinkedMandala) {
        affectedQuarters.push({
          quarterId: goalDoc.id,
          habitLinks: goalData.habitLinks || []
        });
      }
    }
    
    console.log(`[deleteHabitWithCleanup] Found ${affectedQuarters.length} affected quarters`);
    
    // Step 3: 各quarterのhabitLinksから該当habitを削除
    for (const quarter of affectedQuarters) {
      const updatedHabitLinks = quarter.habitLinks.filter(h => h.habitId !== habitId);
      const quarterRef = doc(window.db, 'allowed_users', uid, 'goals', quarter.quarterId);
      
      await setDoc(quarterRef, { habitLinks: updatedHabitLinks }, { merge: true });
      console.log(`[deleteHabitWithCleanup] Updated quarter ${quarter.quarterId}`);
      
      // UI再描画
      const yearlyGoalId = (await getDoc(quarterRef)).data().yearlyGoalId;
      if (window._localYearlyGoalsManager && yearlyGoalId) {
        await window._localYearlyGoalsManager.quartersManager.displayYearlyMandalaItemsInQuarter(
          quarter.quarterId,
          yearlyGoalId
        );
      }
    }
    
    // Step 4: mChartから習慣を削除
    await deleteDoc(mChartRef);
    console.log(`[deleteHabitWithCleanup] Deleted habit ${habitId}`);
    
  } catch (error) {
    console.error('[deleteHabitWithCleanup] Error:', error);
  }
}
```

## 注意点

1. **linkedMandalaItems がmChartドキュメントに保存されているかを確認**
   - 新規作成時に設定: `linkedMandalaItems: (formData.mandalaItems || []).map(item => item.id)`
   - 編集時に更新されているか？ → 確認必要

2. **quarters のスキャン方法**
   - 全goalsコレクションを読む（インデックス検索より単純で確実）
   - mandalaLinks配列にマッチするquarters を判定

3. **UI再描画**
   - habitLinks更新後、displayYearlyMandalaItemsInQuarter を呼び出し
   - UIで関連習慣表示を自動更新

## テスト手順

1. mChart上で習慣を作成し、マンダラ項目（例: 2-2）に紐づけ
2. quarterの関連マンダラ項目に習慣が表示されることを確認
3. mChart上で習慣を削除
4. Firestore確認：
   - mChart: habitId ドキュメント削除
   - quarter: habitLinks から該当habitId削除
5. UI確認：quarter の関連習慣表示が消える


# デバッグチェックリスト - "undefined" 問題

## 準備
- [ ] ブラウザを開く (`localhost:5000/public/public/goals/yearly-goals.html`)
- [ ] 開発者ツール開く (`F12`)
- [ ] `Console` タブを選択
- [ ] このドキュメントを参照しながら検査

## ステップ 1: 初期化フローを確認

コンソールで以下のログを探す：

```
[restoreYearlyGoalWithQuarters] START: goal_id
```

**チェック項目:**
- [ ] このログが表示されているか
- [ ] goal_id は正しい値か（例: `goal_1234567890`）
- [ ] 複数の goal_id が表示されているか（複数の年間目標がある場合）

## ステップ 2: クォーター目標読み込みを確認

以下のログを探す：
```
[loadQuarterGoalsForYearly] START
[loadQuarterGoalsForYearly] quarterSnapshot.empty: false, count: N
```

**チェック項目:**
- [ ] `quarterSnapshot.empty: false` か（quarters が存在するか）
- [ ] count は期待値か
- [ ] 各 quarter の処理ログが出ているか

## ステップ 3: クォーター目標の復元を確認

以下のログを探す：
```
[restoreQuarterGoal] Full quarterData: { ... }
```

**重要: このログの内容をチェック:**

<details>
<summary>クリックして詳細を表示</summary>

ログに含まれるべきプロパティ:
- `id` - クォーター ID（例: `"q_123"`）
- `text` - 目標テキスト（"undefined" でないか確認）
- `yearlyGoalId` - 親の年間目標 ID
- `achievement` - 達成度（`null`, `"◯"`, `"△"`, `"✕"` など）
- `mandalaLinks` - マンダラリンク配列
- `habitLinks` - 習慣リンク配列

**問題の兆候:**
```javascript
Full quarterData: { 
  id: "q_123",
  text: undefined,  // ❌ これが問題！
  ...
}
```

</details>

## ステップ 4: ガイド要素の初期化を確認

以下のログを探す：
```
[ensureQuarterGuideExists] START - yearlyGoalId: ..., mode: ...
```

**チェック項目:**
- [ ] `mode: "guide"` か？
- [ ] `mode: "guide"` でない場合、ガイドは表示されません（正常動作）
- [ ] `quartersList found: true` か？

## ステップ 5: ガイドコンテンツの更新を確認

以下のログを探す：
```
[updateQuarterGuide] START
[updateQuarterGuide] Final guideContent: <div class="guide-section
```

**重要: HTML 内容をチェック:**

<details>
<summary>クリックして詳細を表示</summary>

`Final guideContent` に以下が含まれていないか確認:
- `undefined` テキスト
- 空白の値（例: `${undefined}`）
- 不完全な HTML

**正常な出力例:**
```html
<div class="guide-section info">
  <p style="...">💡 年間目標でマンダラ項目を設定すると、ここに表示されます</p>
</div>
```

**問題の兆候:**
```html
<div class="guide-section warning">
  <h4>未紐づき: undefined個 / undefined個</h4>
  ↑ ↑ これが問題！
```

</details>

## ステップ 6: マンダラリンク情報を確認

以下のログを探す：
```
[updateQuarterGuide] yearlyMandalaLinks: [...], length: N
[updateQuarterGuide] quarterItems count: N
[updateQuarterGuide] usedMandalaKeys: [...]
[updateQuarterGuide] unusedMandalaItems: [...], count: N
```

**チェック項目:**
- [ ] `yearlyMandalaLinks.length` は期待値か
- [ ] `quarterItems.count` は期待値か
- [ ] `unusedMandalaItems.count` は正しく計算されているか

## ステップ 7: DOM が正しく構成されているか確認

コンソールで以下を実行:
```javascript
// ガイド要素の確認
document.querySelector('.quarter-guide')
document.querySelector('.guide-content')

// クォーター目標のリストを確認
document.querySelectorAll('.quarter-goal-item')

// マンダラセクションを確認
document.querySelector('.quarter-mandala-ids')
```

**期待される結果:**
- すべてが `HTMLElement` オブジェクトとして返される（`null` でない）

## ステップ 8: コンソールでログをフィルター

ブラウザのコンソールで以下を入力してフィルター:
```
[undefined
```

この検索で "undefined" を含むログが見つかるか確認

## 問題を見つけたら

"undefined" を見つけたら、以下の情報をメモ:

1. **"undefined" が表示されている場所**
   - 例: ガイドセクションのカウンター、クォーター目標のテキスト

2. **その直前のログ**
   ```
   例: [updateQuarterGuide] yearlyMandalaLinks の値
   ```

3. **データ構造**
   - Firestore から取得されたデータ
   - クォーター目標オブジェクト
   - マンダラリンク配列

4. **期待されるデータ**
   - どの値が "undefined" であるべきでないか

## よくある問題と解決

### 問題 1: 初期化ログが表示されない
**原因**: アプリケーションが初期化されていない
**解決**: 
- ページをリロード（Ctrl+R）
- コンソールをクリア
- もう一度ログを確認

### 問題 2: "undefined" がガイドテキストに表示
**原因**: `unusedMandalaItems.length` が undefined
**解決**: 
- `yearlyMandalaLinks` が正しく取得されているか確認
- `collectMandalaLinks()` メソッドの実行結果を確認

### 問題 3: クォーター目標が表示されない
**原因**: Firestore のクエリが失敗している
**解決**:
- `loadQuarterGoalsForYearly` のログを確認
- `quarterSnapshot.empty: true` か確認
- Firebase ネットワークを確認

## デバッグ用 JavaScript コマンド

コンソールで実行可能:

```javascript
// 現在のモード確認
console.log('Current mode:', document.querySelector('.page-title'))

// ガイド要素の確認
console.log('Guide element:', document.querySelector('.guide-content'))

// ガイド内容を確認
console.log('Guide content:', document.querySelector('.guide-content').innerHTML)

// クォーター目標を確認
document.querySelectorAll('.quarter-goal-item').forEach((item, i) => {
  console.log(`Quarter ${i}:`, {
    id: item.dataset.quarterId,
    text: item.querySelector('.quarter-goal-text')?.value
  })
})
```

## 完了チェック

すべてのチェックが完了したら:

- [ ] ログパターンを理解した
- [ ] "undefined" の出現箇所を特定した
- [ ] 問題の原因を推測できた
- [ ] 次のステップを決定した

## レポート作成

問題を報告する際は以下を含める:

1. スクリーンショット（"undefined" が表示されている）
2. コンソールログの該当部分（コピペ）
3. ステップ 3 の `Full quarterData` オブジェクト
4. ステップ 5 の `Final guideContent` HTML
5. ブラウザと OS 情報

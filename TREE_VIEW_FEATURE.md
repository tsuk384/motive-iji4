# 階層表示（ツリービュー）機能

## 概要
年間目標とクォーター目標の表示形式に「階層表示」が追加されました。従来の詳細表示と階層表示をスイッチして使用できます。

## 表示形式の切り替え

ページ上部の「表示形式」ドロップダウンメニューから以下のいずれかを選択できます：

### 詳細表示（デフォルト）
- 従来の詳細な表示形式
- 年間目標とクォーター目標が並んで表示される
- マンダラ項目や習慣項目などすべての詳細情報が表示される

### 階層表示
- シンプルな階層構造で表示
- 形式例：
  ```
  ➖ ID: yearly_goal_2-2 チェックインを実施する
    🎯チェックインを実施する ID quarter_2-2-1
    🎯毎日チェックインを実施する ID quarter_2-2-2
  
  ➖ ID: yearly_goal_2-7 3行日誌をつける
    🎯毎日チェックインを実施する ID quarter_2-7-1
  ```

## 機能詳細

### 開閉ボタン（➕/➖）
- 各年間目標の左側にある開閉ボタンをクリックすると、クォーター目標の表示/非表示を切り替えられます
- ➖：展開状態
- ➕：折りたたみ状態

### 状態の保存
- 開閉状態はブラウザのローカルストレージに保存されます
- ページをリロードしても開閉状態が維持されます

### ID表示
- 各目標のIDが明確に表示されるため、ID指定での操作が容易です
- 年間目標ID：`ID: yearly_goal_xxx`形式
- クォーター目標ID：`ID quarter_xxx`形式

## 実装詳細

### 追加されたメソッド

#### YearlyGoalsManager
- `restoreYearlyGoalAsTree(goalData, quartersData)`: ツリー形式で年間目標を描画

#### YearlyGoalsCoreManager
- `loadQuartersForTreeView(yearlyGoalId)`: ツリービュー用のクォーターデータを読み込み

### 追加されたCSS
`yearly-goals.css`に以下のクラスが追加されました：
- `.yearly-goal-tree-container`: ツリーコンテナ
- `.tree-yearly-goal-item`: 年間目標アイテム
- `.tree-collapse-btn`: 開閉ボタン
- `.tree-yearly-goal-content`: 年間目標コンテンツ
- `.tree-yearly-label`: 年間目標ラベル
- `.tree-yearly-text`: 年間目標テキスト
- `.tree-quarters-container`: クォーター目標コンテナ
- `.tree-quarter-item`: クォーター目標アイテム
- `.tree-item-label`: アイテムラベル
- `.tree-item-id`: アイテムID
- `.tree-no-quarters`: クォーター目標なしメッセージ

### レスポンシブ対応
モバイル端末での表示にも対応しており、768px以下の画面サイズで適切にレイアウトが調整されます。

## 使用方法

1. 「年間目標 & クォーター管理」ページを開く
2. ページ上部の「表示形式」ドロップダウンで「階層表示」を選択
3. 年間目標が階層形式で表示されます
4. ➕/➖ボタンでクォーター目標の表示/非表示を切り替え

## ビュー設定の永続化
- ユーザー設定に表示形式が保存されます
- `displaySettings.view`に値が保存されます
- `localStorage`または`Firebase`に永続化されます

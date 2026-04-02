# 未紐づきバグ - デバッグガイド

## 問題の状況
- Firestore に正しくマンダラリンクが保存されている
- DOM にも正しくリンク状態が反映されている (`linked` クラスが付いている)
- しかし、ガイド表示では「未紐づき: 6個 / 6個」と表示される

## 根本原因の仮説
`updateQuarterGuide()` メソッドが、以下の理由で不正確なカウントをしている可能性：

1. **タイミング問題**: ガイド作成時点では quarter items がまだ DOM に存在しない
   - `quartersList.querySelectorAll('.quarter-goal-item')` が 0 件を返す
   - そのため `usedMandalaKeys` が空のセットになる
   - 結果として全マンダラ項目が「未使用」と判定される

2. **後続更新の失敗**: ガイド作成後、quarter items が追加されても updateQuarterGuide() が再度呼ばれない可能性

## 新しいログが示すもの

### updateQuarterGuide() のログ

```
[updateQuarterGuide] quartersList.children count: X
[updateQuarterGuide] quartersList children: [
  { className: "...", quarterId: "quarter_1755840430293", tag: "DIV" },
  ...
]
```

**ここで重要**: children の中に `quarter-goal-item` クラスを持つ要素が含まれているかを確認

### Firestore データ検証

```
[updateQuarterGuide] Firestore quarterGoals count: N
[updateQuarterGuide]   Doc: quarter_1755840430293 - data: { mandalaLinks: [...], ... }
```

**ここで重要**: mandalaLinks アレイが正しく保存されているかを確認

### 紐づけ状態の比較

```
[updateQuarterGuide] Comparison - yearlyMandalaLinks vs usedMandalaKeys:
  5-3: used=true
  5-4: used=true
  5-6: used=true
  3-3: used=true
  2-2: used=true
  2-7: used=false
```

**ここで重要**: 実際にどの項目が「使用済み」として検出されているかを確認

## デバッグ手順

### 1. ブラウザコンソールで以下を実行：

```javascript
// F12 でコンソール開く
// "updateQuarterGuide" で検索
// 最初の呼び出しを見る
```

### 2. 確認ポイント

#### A. quarterItems が見つかっているか？
```
[updateQuarterGuide] quarterItems count: X
```
- **X = 0 の場合**: タイミング問題が原因
- **X > 0 の場合**: 別の問題

#### B. quartersList.children に quarter-goal-item があるか？
```
[updateQuarterGuide] quartersList children: [
  { className: "quarter-goal-item", ... },
  ...
]
```

#### C. usedMandalaKeys が正しく集計されているか？
```
[updateQuarterGuide] usedMandalaKeys: ["5-3", "5-4", "5-6", "3-3", "2-2"]
```
- 最後の比較で all が `used=false` なら、usedMandalaKeys が空の可能性

#### D. Firestore には正しく保存されているか？
```
[updateQuarterGuide] Firestore quarterGoals count: 2
[updateQuarterGuide]   Doc: quarter_1755840430293 - data: { mandalaLinks: [...] }
```

## 予想される問題パターン

### パターン 1: DOM タイミング問題
```
[updateQuarterGuide] quarterItems count: 0  ← 見つからない！
[updateQuarterGuide] quartersList.children count: 1  ← ガイド要素だけ
```
**解決策**: updateQuarterGuide() を quarter items 追加後に呼ぶようにする

### パターン 2: DOM セレクタ問題
```
[updateQuarterGuide] quarterItems count: 0  ← セレクタが間違っている
[updateQuarterGuide] quartersList children: [
  { className: "quarterly-goal-item", ... }  ← クラス名が異なる
]
```
**解決策**: セレクタを正しいクラス名に修正

### パターン 3: collectQuarterMandalaLinks() の問題
```
[updateQuarterGuide] quarterItem[0] quarterId: quarter_1755840430293, mandalaLinks count: 0
[collectQuarterMandalaLinks] linksContainer found: false  ← コンテナが見つからない
```
**解決策**: collectQuarterMandalaLinks() が正しい DOM 構造を想定していない

### パターン 4: Firestore と DOM の同期ズレ
```
[updateQuarterGuide] Firestore quarterGoals count: 2
[updateQuarterGuide] quarterItems count: 0  ← DOM にはない
```
**解決策**: 非同期処理の順序を調整

## 実行方法

1. ブラウザを開く (F12)
2. コンソールをクリア
3. 年間目標ページをリロード
4. 以下を検索:
   - `[updateQuarterGuide]`
   - `[collectQuarterMandalaLinks]`

すべてのログを画面キャプチャして、どのパターンに該当するか確認してください。


# クイックスタート - コンソール デバッグ ガイド

## ⚡ 30秒で始める

### 1️⃣ アプリを開く
```
http://localhost:5000/public/public/goals/yearly-goals.html
```

### 2️⃣ 開発者ツールを開く
```
F12  (または Ctrl+Shift+I)
```

### 3️⃣ Console タブを選択
```
"Console" タブをクリック
```

### 4️⃣ "undefined" を検索
```
Ctrl+F (または Cmd+F)
"undefined" と入力
```

### 5️⃣ ログを確認
```
"undefined" の直前のログを読む
→ 原因を特定
```

---

## 🔍 主要なログを見る場所

### ガイドセクションに "undefined" が表示される場合

```
[updateQuarterGuide] Final guideContent: ...
```
↑ このログを見て HTML に "undefined" がないか確認

### クォーター目標のテキストが "undefined" の場合

```
[restoreQuarterGoal] Full quarterData: { text: ..., ... }
```
↑ `text` フィールドの値を確認

### マンダラリンク情報が "undefined" の場合

```
[updateQuarterGuide] yearlyMandalaLinks: ..., length: ...
[updateQuarterGuide] unusedMandalaItems: ..., count: ...
```
↑ これらのログで値を確認

---

## 📋 チェックリスト (2分で完了)

- [ ] ブラウザコンソール開いた
- [ ] "undefined" を検索した
- [ ] 見つかった（または見つからない）
- [ ] 直前のログを確認した
- [ ] その値が期待値か判定した

---

## 🎯 "undefined" が出ている 3つの場所

### 場所 1: ガイドの数字
```
未紐づき: undefined個 / 3個
           ↑ これ
```
→ ログ: `[updateQuarterGuide] unusedMandalaItems`

### 場所 2: クォーター目標のテキスト
```
【クォーター目標】
undefined
↑ ここ
```
→ ログ: `[restoreQuarterGoal] Full quarterData`

### 場所 3: その他テキスト
```
その他テキストが undefined
```
→ ログ: その直前のコンソール出力を確認

---

## 📊 ログの見方

### ✅ 正常な例
```
[updateQuarterGuide] Final guideContent: <div class="guide-section info">
  <p>💡 年間目標でマンダラ項目を設定すると...</p>
</div>
```

### ❌ 問題がある例
```
[updateQuarterGuide] Final guideContent: <div class="guide-section warning">
  <h4>未紐づき: undefined個 / 3個</h4>
                 ↑ これが問題！
</div>
```

---

## 🔧 クイックコマンド (コンソールにペースト)

### ガイド要素を確認
```javascript
document.querySelector('.guide-content').innerHTML
```

### クォーター目標のテキストを確認
```javascript
document.querySelector('.quarter-goal-text')?.value
```

### マンダラリンク数を確認
```javascript
document.querySelectorAll('.quarter-mandala-link-item').length
```

### すべてのログをフィルター (ガイド関連のみ)
```
[updateQuarterGuide で検索
```

---

## 📚 詳しい情報は

- **CONSOLE_LOGGING_GUIDE.md** - 全ログの詳細説明
- **DEBUG_CHECKLIST.md** - ステップバイステップ手順
- **IMPLEMENTATION_SUMMARY.md** - 実装の詳細

---

## 💡 よくある質問

**Q: ログが表示されない**
```
→ ページをリロード (Ctrl+R)
→ コンソールをクリア
```

**Q: ログが多すぎる**
```
→ 検索機能で絞込 (Ctrl+F)
→ "[updateQuarterGuide]" で検索
```

**Q: "undefined" が見つからない**
```
→ コンソール全体を見直す
→ ネットワークエラーを確認
→ Firestore の接続を確認
```

**Q: 何をするべき？**
```
→ "undefined" の直前のログを見る
→ その値が正しいか判定する
→ 値が期待と違えば、Firestore データを確認
```

---

## 🚀 完了！

このガイドで "undefined" の原因を特定できるはずです。

見つかったら:
1. ログの値を記録
2. 期待値との差分を確認
3. Firestore または JavaScript ロジックを修正

Good luck! 🎯

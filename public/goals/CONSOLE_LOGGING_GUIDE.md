# コンソールログガイド - 年間目標アプリ

## 概要
このドキュメントは、`yearly-goals-manager.js` に追加された包括的なコンソールログシステムの説明です。
"undefined" のバグを追跡し、データフローを理解するために使用します。

## ログ出力パターン

すべてのログは以下のパターンで出力されます：
```
[メソッド名] ログメッセージ
```

例：
```
[restoreQuarterGoal] START: { quarterId: "quarter_123", yearlyGoalId: "goal_456" }
[restoreQuarterGoal] quartersList found: true
[ensureQuarterGuideExists] Mode is "guide", isVisible after displaySettings check: true
```

## 追跡するメインフロー

### 1. 年間目標読み込み開始
```
[restoreYearlyGoalWithQuarters] START: goal_id
  ↓
[restoreYearlyGoal] 年間目標をDOMに追加
  ↓
[loadQuarterGoalsForYearly] START
[loadQuarterGoalsForYearly] quarterSnapshot.empty: false, count: N
```

### 2. クォーター目標の復元
```
[loadQuarterGoalsForYearly] Processing quarter[0]: { id, text, ... }
  ↓
[restoreQuarterGoal] START: { quarterId, yearlyGoalId }
[restoreQuarterGoal] Full quarterData: { ... }  ← データ構造を確認
[restoreQuarterGoal] Creating quarterItem innerHTML with text: "目標テキスト"
[restoreQuarterGoal] innerHTML set successfully
[restoreQuarterGoal] quarterItem appended to quartersList
```

### 3. ガイドセクションの初期化
```
[ensureQuarterGuideExists] START - yearlyGoalId: goal_id, mode: guide
[ensureQuarterGuideExists] quartersList found: true
[ensureQuarterGuideExists] Created new guideElement
[ensureQuarterGuideExists] Mode is "guide", isVisible: true
[ensureQuarterGuideExists] Setting initial content: 初期化中...
[ensureQuarterGuideExists] Inserted guideElement as first child
```

### 4. ガイドコンテンツの更新
```
[updateQuarterGuide] START - yearlyGoalId: goal_id
[updateQuarterGuide] guideElement found: true
[updateQuarterGuide] yearlyMandalaLinks: [...], length: 3
[updateQuarterGuide] quarterItems count: 2
[updateQuarterGuide] usedMandalaKeys: [ "マンダラキー1", "マンダラキー2" ]
[updateQuarterGuide] unusedMandalaItems: [...], count: 1
[updateQuarterGuide] Final guideContent: <div class="guide-section ...>
[updateQuarterGuide] Setting innerHTML on guideElement
[updateQuarterGuide] END - innerHTML updated
```

## 重要なチェックポイント

### undefined の探し方

**「undefined」が表示される可能性のある場所**：

1. **ガイドコンテンツ内** - `updateQuarterGuide` が呼ばれているか確認
   ```
   [updateQuarterGuide] Final guideContent: ...
   ```
   このログで HTML 内に "undefined" が含まれているか確認

2. **クォーター目標のテキスト** - `restoreQuarterGoal` で確認
   ```
   [restoreQuarterGoal] Creating quarterItem innerHTML with text: "目標テキスト"
   ```
   このログが "undefined" を示していないか確認

3. **マンダラリンク情報** - `displayYearlyMandalaItemsInQuarter` で確認
   ```
   [displayYearlyMandalaItemsInQuarter] yearlyMandalaLinks: [...], length: N
   ```

### データフロー検査

クォーター目標が正しく読み込まれているか確認：
```
[loadQuarterGoalsForYearly] Processing quarter[0]: 
  - id が正しく設定されているか
  - text が正しく設定されているか
  - yearlyGoalId が正しく設定されているか
```

ガイドが正しく初期化されているか確認：
```
[ensureQuarterGuideExists] Mode is "guide", isVisible: true
  ↓ (mode が "guide" でない場合は、ガイドは表示されません)
```

## コンソール開き方

ブラウザの開発者ツール：
- **Chrome/Edge**: `F12` → `Console` タブ
- **Firefox**: `F12` → `Console` タブ
- **Safari**: `Cmd+Option+I` → `Console` タブ

## ログレベル

- ✅ `console.log()` - 通常の情報
- ⚠️ `console.warn()` - 警告（エラーではない）
- ❌ `console.error()` - エラー（実行を中断する可能性）

## 関連メソッドの追加ログ

### restoreQuarterGoal メソッド
```javascript
[restoreQuarterGoal] START
[restoreQuarterGoal] Full quarterData: { ... }  // 完全なデータ
[restoreQuarterGoal] quartersList found: true
[restoreQuarterGoal] Creating quarterItem innerHTML with text: "..."
[restoreQuarterGoal] innerHTML set successfully
[restoreQuarterGoal] Calling displayYearlyMandalaItemsInQuarter
[restoreQuarterGoal] requestAnimationFrame - restoring mandalaLinks
[restoreQuarterGoal] END
```

### ensureQuarterGuideExists メソッド
```javascript
[ensureQuarterGuideExists] START - yearlyGoalId: ..., mode: ...
[ensureQuarterGuideExists] quartersList found: true
[ensureQuarterGuideExists] isVisible: true, mode: guide
[ensureQuarterGuideExists] Setting initial content: 初期化中...
[ensureQuarterGuideExists] Inserted guideElement as first child
[ensureQuarterGuideExists] toggleBtn found: true
[ensureQuarterGuideExists] END
```

### updateQuarterGuide メソッド
```javascript
[updateQuarterGuide] START - yearlyGoalId: ...
[updateQuarterGuide] guideElement found: true
[updateQuarterGuide] yearlyMandalaLinks: [...], length: ...
[updateQuarterGuide] quarterItems count: ...
[updateQuarterGuide] usedMandalaKeys: [...]
[updateQuarterGuide] unusedMandalaItems: [...], count: ...
[updateQuarterGuide] Final guideContent: ...  // ← "undefined" が含まれているか確認
[updateQuarterGuide] END
```

## トラブルシューティング

### シナリオ 1: ガイドが表示されない
**確認**: 
```
[ensureQuarterGuideExists] Mode is "guide"
```
- `mode: "guide"` ならば、ガイド作成が実行される
- `mode: "operations"` や他の値ならば、ガイドは表示されない

### シナリオ 2: "undefined" が表示される
**確認ステップ**:
1. `[restoreQuarterGoal] Full quarterData` で各フィールドが `undefined` でないか確認
2. `[updateQuarterGuide] Final guideContent` で HTML に "undefined" が含まれているか確認
3. `[displayYearlyMandalaItemsInQuarter] yearlyMandalaLinks` で配列が正しいか確認

### シナリオ 3: DOM 要素が見つからない
**確認**: 
```
[ensureQuarterGuideExists] quartersList found: false
[restoreQuarterGoal] quartersList found: false
```
- 原因: 親要素が未作成
- 解決: DOM レンダリングの順序を確認

## コンソール出力の例

### 正常なフロー
```
[restoreYearlyGoalWithQuarters] START: goal_123
[restoreYearlyGoal] 年間目標をDOMに追加
[loadQuarterGoalsForYearly] START - yearlyGoalId: goal_123
[loadQuarterGoalsForYearly] quarterSnapshot.empty: false, count: 2
[loadQuarterGoalsForYearly] Processing quarter[0]: { id: "q_1", text: "Q1目標", yearlyGoalId: "goal_123" }
[restoreQuarterGoal] START: { quarterId: "q_1", yearlyGoalId: "goal_123" }
[restoreQuarterGoal] Full quarterData: { id: "q_1", text: "Q1目標", ... }
[restoreQuarterGoal] innerHTML set successfully
[restoreQuarterGoal] END
[ensureQuarterGuideExists] START - yearlyGoalId: goal_123, mode: guide
[ensureQuarterGuideExists] Setting initial content: 初期化中...
[updateQuarterGuide] START - yearlyGoalId: goal_123
[updateQuarterGuide] Final guideContent: <div class="guide-section info">...
[updateQuarterGuide] END
```

## 次のステップ

ブラウザの開発者ツール（コンソール）を開き、アプリケーションを使用して：

1. コンソールのログを確認
2. "undefined" と表示されている箇所の前後のログを確認
3. そのログから対応するメソッドの実行状況を追跡
4. データフロー（Firestore → オブジェクト → DOM）を確認

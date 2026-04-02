# 実施ステップ1: リポジトリ比較分析レポート

生成日時: 2026-04-01

## 対象リポジトリ

1. **jibunfta_moti_sb** (現在のリポジトリ)
2. **jibunfta_moti2** (motive-iji2)
3. **JibunFTA(moti)** (motive-iji-future-treeanalysis)

---

## firebase.json 比較結果

### 概要
3つのリポジトリのfirebase.json構造は**ほぼ同一**です。唯一の差分は`hosting.site`の値のみです。

### 詳細比較

| 項目 | jibunfta_moti_sb | jibunfta_moti2 | JibunFTA(moti) |
|------|------------------|-----------------|-----------------|
| **hosting.site** | motive-iji-sandobox | motive-iji2 | motive-iji-future-treeanalysis |
| hosting.public | public | public | public |
| hosting.headers | 同一 | 同一 | 同一 |
| hosting.rewrites | 同一 (空) | 同一 (空) | 同一 (空) |
| functions.source | functions | functions | functions |
| firestore.rules | firestore.rules | firestore.rules | firestore.rules |
| firestore.indexes | firestore.indexes.json | firestore.indexes.json | firestore.indexes.json |
| emulators | 同一 | 同一 | 同一 |

### 共通設定（すべてのリポジトリで同一）

```json
{
  "hosting": {
    "headers": [
      {
        "source": "**",
        "headers": [
          { "key": "X-Content-Type-Options", "value": "nosniff" },
          { "key": "Cross-Origin-Opener-Policy", "value": "same-origin-allow-popups" }
        ]
      }
    ],
    "rewrites": []
  },
  "functions": {
    "source": "functions"
  },
  "firestore": {
    "rules": "firestore.rules",
    "indexes": "firestore.indexes.json"
  },
  "emulators": {
    "auth": { "port": 9099 },
    "firestore": { "port": 8080 },
    "hosting": { "port": 5000 },
    "ui": { "enabled": false }
  }
}
```

### 差異部分（カスタマイズ必要な項目）

**hosting.site** - Firebase Hosting プロジェクト識別子

| リポジトリ | 値 |
|-----------|-----|
| jibunfta_moti_sb | `motive-iji-sandobox` |
| jibunfta_moti2 | `motive-iji2` |
| JibunFTA(moti) | `motive-iji-future-treeanalysis` |

---

## 結論と推奨事項

### ✅ 検出された主要な発見

1. **構造の共通性**: 3つのリポジトリのfirebase.json構造は完全に同一
2. **カスタマイズポイント**: 唯一の差分は `hosting.site` の値（Firebase プロジェクトID）
3. **自動化の可能性**: 差分が最小限のため、自動スクリプト化は非常に効率的に実施可能

### 📋 次ステップへの推奨

1. **実施ステップ2**: 共通テンプレートとカスタマイズ対象を分類
   - テンプレート: firebase.json（hosting.site除く）
   - カスタマイズ対象: hosting.site の値

2. **実施ステップ3**: 新規リポジトリ向けに以下を自動生成
   - motive-iji3: `hosting.site: "motive-iji3"`
   - motive-iji4: `hosting.site: "motive-iji4"`

---

## その他の確認項目

- ✅ firestore.rules: リポジトリ間で異なる可能性があるが、今回の調査では確認不可（別ファイル）
- ✅ firestore.indexes.json: リポジトリ間で異なる可能性があるが、今回の調査では確認不可（別ファイル）
- ✅ ソースコード（public, functions ディレクトリ）: 詳細な比較は実施ステップ2で実施予定

---

**報告者**: Automated Comparison Script
**完了日**: 2026-04-01

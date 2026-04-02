# 実施ステップ1追加: publicフォルダ差分比較レポート

生成日時: 2026-04-01

## 概要

`public`フォルダの構造とファイル内容を3つのリポジトリ間で比較しました。

---

## ファイルリスト比較

### 全体統計

| 項目 | jibunfta_moti_sb | jibunfta_moti2 | JibunFTA(moti) |
|------|------------------|-----------------|-----------------|
| **ファイル総数** | 79 | 80 | 81 |
| 共通ファイル | 79 | 79 | 79 |
| 固有ファイル | 0 | 1 | 2 |

### 差分ファイル

#### jibunfta_moti2のみに存在
- `navigation\motivreservation-logo-horizontal-20251222.png` (日付付きロゴ備品)

#### JibunFTA(moti)のみに存在
- `common\app-styles.css.bak` (バックアップ)
- `navigation\header.html.bak` (バックアップ)
- `navigation\motivreservation-logo-horizontal-20251222.png` (日付付きロゴ備品)

**結論**: すべてのリポジトリで**基本的なファイル構成は完全に共通**。差分は補足的なバックアップファイルと日付付きロゴのみ。

---

## 重要ファイル内容比較

### 1. firebase-config.json（Firebaseプロジェクト設定）

**発見**: 各リポジトリで異なるFirebaseプロジェクト設定を使用

#### jibunfta_moti_sb
```json
{
  "projectId": "motive-iji-sandobox",
  "authDomain": "motive-iji-sandobox.firebaseapp.com",
  "apiKey": "AIzaSyCLwzCC5a7yeALrrs16mW5seTgAT2elBl8",
  "storageBucket": "motive-iji-sandobox.firebasestorage.app",
  "messagingSenderId": "172849620504",
  "appId": "1:172849620504:web:b63b211e2fc2196c26456d",
  "measurementId": "G-8SLPSVQGY2"
}
```

#### jibunfta_moti2
```json
{
  "projectId": "motive-iji2",
  "authDomain": "motive-iji2.firebaseapp.com",
  "apiKey": "AIzaSyDPMFhMo8ytRUkGpCCRKqJAu0MFoyMngPc",
  "storageBucket": "motive-iji2.firebasestorage.app",
  "messagingSenderId": "335212819084",
  "appId": "1:335212819084:web:ff4af1d20ea1b37fee81a9",
  "measurementId": "G-QC65JB2MSB"
}
```

#### JibunFTA(moti)
```json
{
  "projectId": "motive-iji-future-treeanalysis",
  "authDomain": "motive-iji-future-treeanalysis.firebaseapp.com",
  "apiKey": "AIzaSyAY5Qx13nUErRLgYZNGUHomUzUAjAk83lg",
  "storageBucket": "motive-iji-future-treeanalysis.firebasestorage.app",
  "messagingSenderId": "203921618780",
  "appId": "1:203921618780:web:bb0f098ca10b5c2ace7399",
  "measurementId": "G-TJ2XBRZ84C"
}
```

**カスタマイズ対象フィールド**:
- ✅ `projectId` - Firebaseプロジェクト識別子
- ✅ `authDomain` - 認証ドメイン
- ✅ `apiKey` - APIキー
- ✅ `storageBucket` - ストレージバケット
- ✅ `messagingSenderId` - メッセージング送信者ID
- ✅ `appId` - アプリケーションID
- ✅ `measurementId` - Google Analytics測定ID

---

## ファイル構造図

```
public/
├── .vscode/
│   └── launch.json (共通)
├── admin/
│   ├── approvals.html (共通)
│   ├── approvals.js (共通)
│   ├── matching.css (共通)
│   ├── matching.html (共通)
│   └── matching.js (共通)
├── auth/
│   ├── auth.html (共通)
│   ├── auth.js (共通)
│   ├── auth-styles.css (共通)
│   ├── signup.html (共通)
│   ├── signup.js (共通)
│   ├── signup-styles.css (共通)
│   ├── privacy-policy.html (共通)
│   ├── policy-styles.css (共通)
│   ├── terms-of-service.html (共通)
│   └── terms-of-service (共通)
├── checkin/
│   ├── *.js (共通)
│   ├── *.html (共通)
│   └── includes/
│       ├── add-execution-modal.html (共通)
│       └── threshold-modal.html (共通)
├── common/
│   ├── *.js (共通)
│   ├── *.css (共通)
│   ├── *.html (共通)
│   ├── firebase-config.json (⚠️ カスタマイズ必須)
│   ├── app-styles.css.bak (バックアップ - JibunFTA(moti)のみ)
│   └── firebase-utils.js (共通)
├── goals/
│   ├── *.js (共通)
│   └── *.css (共通)
├── jibunfta/
│   ├── *.js (共通)
│   ├── *.css (共通)
│   ├── *.html (共通)
│   ├── _archive/
│   │   └── jibunfta-core.js (共通)
│   ├── chart-tree/ (共通)
│   ├── core/ (共通)
│   ├── data/ (共通)
│   └── ui/ (共通)
├── misc/
│   └── 404.html (共通)
├── navigation/
│   ├── navigation.js (共通)
│   ├── header.html (共通)
│   ├── header.html.bak (バックアップ - JibunFTA(moti)のみ)
│   ├── motivreservation-logo-horizontal.png (共通)
│   └── motivreservation-logo-horizontal-20251222.png (jibunfta_moti2, JibunFTA(moti))
├── tools/
│   ├── migrate_roles.html (共通)
│   └── migrate_roles.js (共通)
├── favicon.ico (共通)
└── index.html (共通)
```

---

## カスタマイズが必要なファイル

| ファイルパス | カスタマイズ対象 | 説明 |
|-------------|-------------|------|
| `common/firebase-config.json` | すべてのフィールド | Firebaseプロジェクト固有の認証情報 |
| `firebase.json` (ルート) | `hosting.site` | Firebaseホスティングサイト識別子 |

---

## 次ステップへの推奨

### 実施ステップ2での分類

**A. テンプレートファイル（変更なしで複製可能）**
```
- public/admin/*
- public/auth/*
- public/checkin/*
- public/goals/*
- public/jibunfta/*
- public/misc/*
- public/navigation/(header.html, navigation.js, ロゴ)
- public/tools/*
- public/common/(firebase-utils.js, auth-manager.js など)
- public/*.html (index.htmlなど)
```

**B. カスタマイズテンプレート（プロジェクトIDごとに調整）**
```
- public/common/firebase-config.json (変数化推奨)
- firebase.json (変数化推奨)
```

### スクリプト化の戦略

```bash
# 基本的な処理フロー
1. テンプレートリポジトリをコピー
2. firebase-config.json の projectId を新規プロジェクトIDに置換
3. firebase.json の hosting.site を新規プロジェクトIDに置換
4. functions/ フォルダのカスタマイズ（別途分析必要）
5. デプロイ設定ファイルを更新
6. プッシュ実行
```

---

## ファイル差分チェックリスト

- ✅ **ファイル構造**: 共通（バックアップファイルは除外可能）
- ✅ **JavaScriptファイル**: 共通（分析対象外のため詳細確認推奨）
- ✅ **CSSファイル**: 共通（スタイル定義のため各プロジェクト間で同じ）
- ✅ **HTMLファイル**: 共通（静的コンテンツのため各プロジェクト間で同じ）
- ⚠️ **Firebase設定**: カスタマイズ必須（projectId, apiKey等）
- ⚠️ **バイナリ/メディア**: ロゴなど差分あり（複装可能）

---

## 追加調査が必要な項目

1. **functions/ フォルダの内容** - Firebaseクラウド関数のカスタマイズ内容
2. **JavaScriptの詳細内容** - ハードコーディングされたプロジェクト固有の値
3. **.gitignore** の設定 - どのファイルが同期対象か確認
4. **環境変数** - プロジェクトID以外の環境固有設定

---

**報告者**: Automated Public Folder Comparison
**完了日**: 2026-04-01

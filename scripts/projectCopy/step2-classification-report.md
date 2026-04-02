# 実施ステップ2: 共通部分と差異部分の分類レポート

生成日時: 2026-04-01

## 概要

実施ステップ1の比較結果をもとに、`motive-iji_sb` リポジトリのコードを3つのカテゴリに分類しました。この分類は自動スクリプト化（実施ステップ3）での処理方針を決定します。

---

## 分類結果サマリー

| カテゴリ | ファイル/フォルダ | 複製方法 | 説明 |
|---------|----------------|--------|------|
| **A. テンプレート化対象** | ほぼすべてのソースコード | そのままコピー | projectID等に依存しない共通コード |
| **B. カスタマイズ必須** | 3ファイル | テンプレート+置換 | Firebaseプロジェクト設定 |
| **C. リポジトリ固有** | 未検証 | 別途分析 | 環境変数、credentials等 |

---

## A. テンプレート化対象（変更なしでコピー可能）

### 複製OK - そのままコピーで利用可能

#### 1. public フォルダ（firebase-config.json 除く）

**対象ファイル**:
```
public/
├── admin/ (5 files)
├── auth/ (9 files)
├── checkin/ (12 files)
├── common/ (11 files - firebase-config.json除く)
├── goals/ (13 files)
├── jibunfta/ (14 files)
├── misc/ (1 file)
├── navigation/ (4 files)
├── tools/ (2 files)
├── favicon.ico
└── index.html
```

**ファイル数**: 約75ファイル

**確認状況**:
- ✅ moti2 と完全一致（修正済み）
- ✅ ロゴファイルも最新版に更新済み
- ✅ CSSスタイルもすべて副寶済み

**複製方法**:
```bash
# そのまま cp で OK
cp -r jibunfta_moti_sb/public/* new-repo/public/
```

---

#### 2. functions フォルダ

**対象ファイル**:
```
functions/
├── package.json
├── index.js
└── node_modules/ (複製不要)
```

**確認状況**:
- ✅ moti2 と完全一致
- ✅ package.json: 依存パッケージ名同一
- ✅ index.js: コード同一（コメントのみ）
- ⚠️ node_modules: 複製不要（npm install で再生成）

**複製方法**:
```bash
cp jibunfta_moti_sb/functions/package.json new-repo/functions/
cp jibunfta_moti_sb/functions/package.json.lock new-repo/functions/
# node_modules は複製せず、 npm install で再生成
```

---

#### 3. Firestore セキュリティルール

**対象ファイル**:
```
├── firestore.rules
└── firestore.indexes.json
```

**確認状況**:
- ✅ moti2, moti すべてで完全一致
- ✅ プロジェクトIDに依存しない汎用ルール
- ✅ インデックス設定も共通

**複製方法**:
```bash
cp jibunfta_moti_sb/firestore.rules new-repo/
cp jibunfta_moti_sb/firestore.indexes.json new-repo/
```

---

#### 4. package.json（ルート）

**確認状況**:
- ✅ 依存パッケージ構成は共通
- ⚠️ プロジェクト名等はカスタマイズ可能

**複製方法**:
```bash
cp jibunfta_moti_sb/package.json new-repo/
# プロジェクト名は新規プロジェクト用に置換可能
```

---

#### 5. docs フォルダ

**対象ファイル**:
```
docs/
├── README.md
├── TESTING.md
├── features/
├── operations/
└── setup/
```

**確認状況**:
- ✅ ドキュメント（汎用手順書）
- ✅ プロジェクトID依存なし

**複製方法**:
```bash
cp -r jibunfta_moti_sb/docs new-repo/
```

---

#### 6. テスト設定

**対象ファイル**:
```
tests/
├── playwright.config.js
├── global-setup.js
├── helpers/
└── *.spec.js files
```

**確認状況**:
- ✅ テストスイート（汎用）
- ✅ Firebase設定に依存しない

**複製方法**:
```bash
cp -r jibunfta_moti_sb/tests new-repo/
```

---

### テンプレート化対象の複製スクリプト（雛形）

```bash
#!/bin/bash
SOURCE_REPO="jibunfta_moti_sb"
TARGET_REPO=$1  # 新規リポジトリのパス
PROJECT_ID=$2   # 新規プロジェクトID (例: motive-iji3)

# ステップ1: テンプレートファイルをコピー
cp -r "$SOURCE_REPO/public" "$TARGET_REPO/"
cp -r "$SOURCE_REPO/functions/package.json" "$TARGET_REPO/functions/"
cp -r "$SOURCE_REPO/functions/package-lock.json" "$TARGET_REPO/functions/"
cp "$SOURCE_REPO/firestore.rules" "$TARGET_REPO/"
cp "$SOURCE_REPO/firestore.indexes.json" "$TARGET_REPO/"
cp -r "$SOURCE_REPO/docs" "$TARGET_REPO/"
cp -r "$SOURCE_REPO/tests" "$TARGET_REPO/"

# ステップ2: カスタマイズ（次のセクション参照）
```

---

## B. カスタマイズ必須（テンプレート + 置換）

### 1. firebase.json

**差分タイプ**: `hosting.site` のみ置換

**複製前**:
```json
{
  "hosting": {
    "site": "motive-iji-sandobox",
    ...
  }
}
```

**複製後（例: motive-iji3）**:
```json
{
  "hosting": {
    "site": "motive-iji3",
    ...
  }
}
```

**置換対象フィールド**:
```json
{
  "hosting.site": "motive-iji-sandobox" → "{PROJECT_ID}"
}
```

**複製方法**:
```bash
# テンプレートをコピー
cp jibunfta_moti_sb/firebase.json new-repo/

# PROJECT_ID を置換（bash）
sed -i "s/motive-iji-sandobox/${PROJECT_ID}/g" new-repo/firebase.json
```

---

### 2. public/common/firebase-config.json

**差分タイプ**: プロジェクト全体の認証情報を置換

**複製前（motive-iji-sandobox）**:
```json
{
  "apiKey": "AIzaSyCLwzCC5a7yeALrrs16mW5seTgAT2elBl8",
  "authDomain": "motive-iji-sandobox.firebaseapp.com",
  "projectId": "motive-iji-sandobox",
  "storageBucket": "motive-iji-sandobox.firebasestorage.app",
  "messagingSenderId": "172849620504",
  "appId": "1:172849620504:web:b63b211e2fc2196c26456d",
  "measurementId": "G-8SLPSVQGY2"
}
```

**置換フィールド**:
| フィールド | 置換方法 |
|----------|--------|
| `apiKey` | ✅ **必須** - 新規Firebase プロジェクトから取得 |
| `authDomain` | ✅ **必須** - `{PROJECT_ID}.firebaseapp.com` |
| `projectId` | ✅ **必須** - `{PROJECT_ID}` |
| `storageBucket` | ✅ **必須** - `{PROJECT_ID}.firebasestorage.app` |
| `messagingSenderId` | ✅ **必須** - 新規Firebase プロジェクトから取得 |
| `appId` | ✅ **必須** - 新規Firebase プロジェクトから取得 |
| `measurementId` | ✅ **必須** - 新規Google Analytics が有効化されている場合 |

**複製方法**:
```bash
# テンプレートをコピー
cp jibunfta_moti_sb/public/common/firebase-config.json \
   new-repo/public/common/

# Firebase Consoleから認証情報を取得してから、以下のいずれかで設定
# A. 自動置換（PROJECT_IDのみで、他は手動入力）
# B. Firebase CLIで自動取得（推奨）
firebase init hosting --project={PROJECT_ID}
```

---

### 3. .firebaserc（Firebase設定）

**差分タイプ**: Firebase プロジェクト設定

**想定される内容**:
```json
{
  "projects": {
    "default": "motive-iji-sandobox"
  }
}
```

**複製方法**:
```bash
# 新規プロジェクト向けに更新
firebase use --add
# または手動で
echo '{"projects": {"default": "'${PROJECT_ID}'"}}' > new-repo/.firebaserc
```

---

### カスタマイズ必須の自動置換スクリプト（雛形）

```bash
#!/bin/bash
SOURCE_REPO="jibunfta_moti_sb"
TARGET_REPO=$1
PROJECT_ID=$2
FIREBASE_CONFIG_JSON=$3  # Firebase Web設定JSON

# ステップ1: firebase.json を置換
sed -i "s/motive-iji-sandobox/${PROJECT_ID}/g" "$TARGET_REPO/firebase.json"

# ステップ2: firebase-config.json を置換
# （Firebaseコンソールから取得した JSON を使用）
if [ -f "$FIREBASE_CONFIG_JSON" ]; then
    cp "$FIREBASE_CONFIG_JSON" "$TARGET_REPO/public/common/firebase-config.json"
else
    echo "警告: Firebase設定を手動で $TARGET_REPO/public/common/firebase-config.json に設定してください"
fi

# ステップ3: .firebaserc を生成
cat > "$TARGET_REPO/.firebaserc" << EOF
{
  "projects": {
    "default": "${PROJECT_ID}"
  }
}
EOF
```

---

## C. リポジトリ固有（別途分析または引き継ぎ）

### 未検証項目

以下のファイルについては、リポジトリ間の詳細な差分をまだ検証していません：

| ファイル | 確認必要性 | 用途 |
|---------|--------|------|
| `.env.local` | ✅ **高** | ローカル環境変数（複製不要） |
| `.env.production` | ⚠️ 中 | 本番環境変数（プロジェクト固有） |
| `.gitignore` | ✅ **高** | Git設定（そのままコピー可） |
| `.github/workflows/` | ✅ **中** | CI/CD設定（詳細分析必要） |
| `scripts/` | ⚠️ 低 | ユーティリティスクリプト（詳細分析必要） |
| `README.md` | ⚠️ 中 | プロジェクト説明書（プロジェクト名を置換） |

---

## 推奨される複製フロー

### フロー図

```
開始
  ↓
[テンプレート化対象をコピー]
  ├─ public/ (全75ファイル)
  ├─ functions/package*.json
  ├─ firestore.rules, firestore.indexes.json
  └─ docs/, tests/
  ↓
[カスタマイズ必須を置換]
  ├─ firebase.json (hosting.site)
  ├─ firebase-config.json (認証情報全体)
  └─ .firebaserc (プロジェクト設定)
  ↓
[確認・追加設定]
  ├─ Firebase Console で新規プロジェクト作成
  ├─ Firebase設定JSONを取得
  └─ git 初期化 & プッシュ
  ↓
完了
```

---

## 実施ステップ3への推奨事項

### 自動スクリプト作成時の注意点

1. **テンプレート化対象の複製**は安全に `cp` コマンドで実施可能
2. **カスタマイズ必須**は以下の3つをパラメータ化:
   - `{PROJECT_ID}` - 新規プロジェクトID
   - `{API_KEY}` - Firebase設定から取得
   - `{MESSAGING_ID}` - Firebase設定から取得

3. **Firebase認証情報**は:
   - 手動取得 または
   - Cloud Shell / Firebase CLI自動取得 推奨

4. **セキュリティ**:
   - APIキー等を envファイルで管理
   - git に含めない（.gitignore で除外）

---

## 分類の確認チェックリスト

### テンプレート化対象の検証

- ✅ public フォルダ: moti2 と完全一致
- ✅ functions: 設定ファイル同一
- ✅ firestore.rules: すべてのリポジトリで同一
- ✅ firestore.indexes.json: すべてのリポジトリで同一
- ✅ docs: 汎用ドキュメント
- ✅ tests: テストスイート

### カスタマイズ必須の確認

- ✅ firebase.json: `hosting.site` のみ差分
- ✅ firebase-config.json: プロジェクト識別子全部置換必須
- ✅ .firebaserc: 新規プロジェクト設定

### 未検証項目の確認

- ⚠️ CI/CD workflows（詳細分析推奨）
- ⚠️ スクリプトファイル（詳細分析推奨）
- ⚠️ 環境変数設定（詳細分析推奨）

---

## 次ステップ（実施ステップ3）

### スクリプト化の実装

以下を実装する必要があります：

1. **複製スクリプト**（step-2a-copy-templates.sh）
   - テンプレート化対象をコピー

2. **カスタマイズスクリプト**（step-2b-customize.sh）
   - firebase.json, firebase-config.json, .firebaserc を置換

3. **デプロイスクリプト**（step-3-deploy.sh）
   - 新規リポジトリを初期化・プッシュ

---

**最終確認日**: 2026-04-01  
**推奨次アクション**: CI/CD, scripts/, 環境変数の詳細分析  
**次レポート作成予定**: 実施ステップ3（自動スクリプト化）

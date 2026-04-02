# ステップ3: Node.js 自動スクリプト実行ガイド

生成日時: 2026年4月2日

## 概要

このガイドでは、Node.js 自動スクリプト（`copy-to-repos.js`）を使用して、`motive-iji_sb` から `motive-iji3`、`motive-iji4` へのコード複製・デプロイを自動化します。

**主な機能:**
- ✅ GitHub API を使用したリポジトリ自動作成
- ✅ ソースコード自動複製
- ✅ Firebase 設定の対話的入力
- ✅ Git コミット＆プッシュの自動実行
- ✅ Firebase デプロイ手順ガイド

---

## 前提条件

### 1. GitHub Personal Access Token の取得

**手順:**

1. GitHub にサインイン
2. 右上プロフィール → **Settings** → **Developer settings** → **Personal access tokens** → **Tokens (classic)**
3. **Generate new token (classic)** をクリック
4. トークン設定:
   - **Token name**: `motive-copy-script`
   - **Expiration**: 90日以上
   - **Scopes**:
     - ✅ `repo` （フルコントロール）
     - ✅ `admin:repo_hook` （フック管理）
5. **Generate token** をクリック
6. **トークンをコピーして安全に保管** （表示は一度だけです）

### 2. Firebase プロジェクトの事前作成

**各プロジェクト（motive-iji3、motive-iji4）について以下を実施:**

1. [Firebase Console](https://console.firebase.google.com/) にアクセス
2. **プロジェクトを追加** をクリック
3. 設定:
   - **プロジェクト名**: `motive-iji3` （または `motive-iji4`）
   - **Google Analytics**: 有効化（オプション）
4. **プロジェクトを作成** をクリック
5. **Web アプリを追加**:
   - アプリニックネーム: `motive-iji3-web` （など）
   - **Firebase SDK 設定情報をコピー** ← 重要！
6. **Firestore Database を作成**:
   - ロケーション: `asia-northeast1`（東京）
   - セキュリティルール: テストモード（初期段階）

**SDK 設定情報の確認:**
Firebase Console プロジェクト → 左上のギア（⚙️）→ **プロジェクト設定** → **Web アプリの設定**

```json
{
  "apiKey": "AIzaSy...",
  "authDomain": "motive-iji3.firebaseapp.com",
  "projectId": "motive-iji3",
  "storageBucket": "motive-iji3.appspot.com",
  "messagingSenderId": "123456789",
  "appId": "1:123456789:web:abcdef123456",
  "measurementId": "G-ABCDEFGHIJ"
}
```

### 3. Node.js & npm のインストール確認

```bash
node --version   # v18.0.0 以上
npm --version    # 9.0.0 以上
```

インストールされていない場合: https://nodejs.org/

---

## スクリプト実行手順

### ステップ1: 依存パッケージをインストール

```bash
cd scripts\projectCopy
npm install
```

**インストールパッケージ:**
- `axios` - HTTP クライアント（GitHub API 呼び出し）
- `fs-extra` - ファイル操作
- `inquirer` - 対話的プロンプト
- `chalk` - ターミナル着色

### ステップ2: スクリプト実行

```bash
npm start
```

または

```bash
node copy-to-repos.js
```

### ステップ3: 対話的に情報を入力

**入力順序:**

1. **GitHub Personal Access Token**
   ```
   📛 GitHub Personal Access Token を入力してください: [PASTE_YOUR_TOKEN]
   ```

2. **対象プロジェクト選択**
   ```
   対象プロジェクトを選択してください:
   ◯ motive-iji3
   ◯ motive-iji4
   ```
   （スペースキーで選択、Enterで確定）

3. **各プロジェクトの Firebase SDK 設定**
   ```
   motive-iji3 の Firebase SDK 設定を入力してください
   apiKey: [PASTE_FROM_FIREBASE_CONSOLE]
   authDomain: [...]
   projectId: [motive-iji3]
   storageBucket: [...]
   messagingSenderId: [...]
   appId: [...]
   measurementId: [OPTIONAL]
   ```

---

## スクリプト実行フロー

```
┌───────────────────────────────────┐
│ セットアップ確認                   │
│ - GitHub Token 入力               │
│ - 対象プロジェクト選択             │
└───────────────────┬───────────────┘
                    ↓
        ┌─ motive-iji3 ──┐
        │            motive-iji4 ─┐
        ↓                       ↓
    ┌───────────────┐    ┌─────────────┐
    │ リポジトリ作成 │    │リポジトリ作成│
    └───────┬───────┘    └────────┬────┘
            ↓                     ↓
    ┌───────────────┐    ┌─────────────┐
    │ コード複製     │    │ コード複製   │
    └───────┬───────┘    └────────┬────┘
            ↓                     ↓
    ┌───────────────┐    ┌─────────────┐
    │Firebase設定入力│    │Firebase設定入力
    └───────┬───────┘    └────────┬────┘
            ↓                     ↓
    ┌───────────────┐    ┌─────────────┐
    │ ファイル更新   │    │ ファイル更新 │
    └───────┬───────┘    └────────┬────┘
            ↓                     ↓
    ┌───────────────┐    ┌─────────────┐
    │Git初期化＆プッシュ│    │Git初期化＆プッシュ
    └───────────────┘    └─────────────┘
```

---

## 処理ステップ詳細

### ステップ1: リポジトリ作成
- GitHub API で tsuk384 配下にリポジトリを作成
- 既存リポジトリがある場合は確認ダイアログを表示

### ステップ2: ソースコード複製
- `motive-iji_sb` を git clone
- `.git` ディレクトリを削除（新規リポジトリ化のため）

### ステップ3: Firebase SDK 設定入力
- Firebase Console から取得した SDK 設定を対話的に入力

### ステップ4: ファイルのカスタマイズ
- `firebase.json`: `hosting.site` を新プロジェクト ID に更新
- `.firebaserc`: `projectId` を新プロジェクト ID に更新
- `public/common/firebase-config.json`: SDK 設定情報を更新

### ステップ5: Git 初期化＆プッシュ
- `git init` で新規リポジトリを初期化
- リモート URL を設定
- すべてのファイルをステージング
- 初回コミットを作成
- main ブランチにプッシュ

---

## 実行後のステップ

### ステップA: Firestore セキュリティルールの設定

```bash
cd motive-iji3  # または motive-iji4
firebase deploy --only firestore:rules
```

### ステップB: Cloud Functions のデプロイ

```bash
firebase deploy --only functions
```

### ステップC: Firebase Hosting へのデプロイ

```bash
firebase deploy --only hosting
```

### ステップD: 全リソースのデプロイ

```bash
firebase deploy
```

---

## トラブルシューティング

### エラー: "リポジトリはすでに存在します"

**原因**: GitHub に同名リポジトリが既に存在  
**解決策**: スクリプト実行時に「上書きしますか？」の確認で「はい」を選択

### エラー: "GitHub API エラー"

**原因**: Token が無効または期限切れ  
**解決策**: 
1. GitHub Token を再度確認
2. Token を再生成
3. スクリプトを再実行

### エラー: "git push" が失敗

**原因**: リモート URL が正しくない、または権限不足  
**解決策**:
1. `git remote -v` でリモート URL を確認
2. GitHub のアクセス権限を確認
3. Token が有効か確認

### エラー: "Firebase deploy" が失敗

**原因**: Firebase SDK 設定が正しくない  
**解決策**:
1. `firebase login` で再度認証
2. `firebase use --add` でプロジェクトを明示的に選択
3. Firebase Console でプロジェクト ID を確認

---

## ファイル構成

```
scripts/projectCopy/
├── package.json                    # 依存パッケージ定義
├── copy-to-repos.js                # メインスクリプト
├── github-utils.js                 # GitHub API ユーティリティ
├── firebase-utils.js               # Firebase 設定ユーティリティ
├── NODE_SCRIPT_EXECUTION_GUIDE.md  # 本ガイド
└── projectCopy-plan.md             # 全体計画書
```

---

## よくある質問（FAQ）

**Q1: 複数プロジェクトを同時に処理できますか？**  
A: はい。スクリプトで複数プロジェクトを選択すれば、順番に処理されます。

**Q2: スクリプト途中で失敗した場合は？**  
A: 中断したプロジェクトを削除してから、スクリプトを再実行してください。

**Q3: Firebase 設定を後で変更できますか？**  
A: はい。`public/common/firebase-config.json` を編集して、`firebase deploy` で反映します。

**Q4: テスト環境と本番環境を分ける場合は？**  
A: `.firebaserc` で複数環境を定義し、`firebase use [environment]` で切り替えられます。

---

## サポート

問題が発生した場合は、以下を確認してください：

- ✅ GitHub Personal Access Token が有効か
- ✅ Firebase プロジェクトが正しく作成されているか
- ✅ Node.js バージョンが v18.0.0 以上か
- ✅ インターネット接続が安定しているか

---

**作成日**: 2026年4月2日  
**最終更新**: パターン A（Node.js スクリプト） 作成

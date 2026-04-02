# 実施ステップ3: 自動スクリプト化実行ガイド

生成日時: 2026-04-01

## 概要

実施ステップ3では、以下の4つの PowerShell スクリプトを使用して、新規プロジェクト（motive-iji3, motive-iji4等）を自動生成します。

---

## スクリプト一覧

### 1. step3-master.ps1（推奨）

**用途**: 対話型マスタースクリプト  
**機能**: 以下の3つのステップを順番に実行

```bash
.\step3-master.ps1
```

**メリット**:
- ✅ 対話型で選択可能
- ✅ motive-iji3, motive-iji4 の2つを一括生成可能
- ✅ カスタムプロジェクトにも対応
- ✅ Firebase設定の編集をアシスト

---

### 2. step3a-copy-templates.ps1

**用途**: テンプレートファイルの複製  
**機能**: 
- public/, functions/, docs/, tests/ 等をコピー
- ルートレベルの設定ファイルをコピー

**使用方法**:
```powershell
.\step3a-copy-templates.ps1 -ProjectId "motive-iji3" -OutputPath "C:\Users\2carmode\Documents\Develoment\motive-iji3"
```

**パラメータ**:
- `-ProjectId`: 新規プロジェクトID（必須）
- `-OutputPath`: 複製先ディレクトリ（必須）

---

### 3. step3b-customize.ps1

**用途**: Firebase設定等のカスタマイズ  
**機能**:
- firebase.json の `hosting.site` を置換
- .firebaserc をプロジェクトIDに合わせて生成
- firebase-config.json をテンプレート生成（手動編集必須）
- package.json の name フィールドをカスタマイズ

**使用方法**:
```powershell
.\step3b-customize.ps1 -ProjectId "motive-iji3" -RepoPath "C:\path\to\motive-iji3"
```

**パラメータ**:
- `-ProjectId`: プロジェクトID（必須）
- `-RepoPath`: リポジトリパス（必須）
- `-FirebaseConfig`: Firebase Web設定JSON（オプション）

---

### 4. step3c-deploy.ps1

**用途**: Git初期化・デプロイ  
**機能**:
- git init でリポジトリ初期化
- すべてのファイルをステージング＆初回コミット
- リモートを追加
- プッシュ

**使用方法**:
```powershell
.\step3c-deploy.ps1 -RepoPath "C:\path\to\motive-iji3" -GitUrl "https://github.com/user/motive-iji3.git"
```

**パラメータ**:
- `-RepoPath`: リポジトリパス（必須）
- `-GitUrl`: リモートGit URL（オプション）
- `-GitBranch`: 初期ブランチ（デフォルト: main）

---

## 実行方法（推奨：マスタースクリプト）

### ステップ1: PowerShell実行ポリシー確認

Windows PowerShell のスクリプト実行ポリシーが制限されている場合があります。

```powershell
Get-ExecutionPolicy
```

**結果が "Restricted" または "AllSigned" の場合**:

```powershell
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
```

### ステップ2: マスタースクリプト実行

```powershell
cd C:\Users\2carmode\Documents\Develoment\jibunfta_moti_sb\scripts\projectCopy
.\step3-master.ps1
```

### ステップ3: メニューから選択

```
========================================
新規リポジトリ自動生成 - マスタースクリプト
========================================

以下のいずれかを選択してください:

  1. motive-iji3 を生成
  2. motive-iji4 を生成
  3. カスタムプロジェクトを生成
  4. 両方を生成 (motive-iji3, motive-iji4)
  5. 終了

選択: _
```

**例1: motive-iji3 のみ生成**
→ `1` を入力

**例2: motive-iji3 と motive-iji4 を両方生成**
→ `4` を入力

### ステップ4: Firebase設定を編集

スクリプト実行中に以下の確認が出ます：

```
firebase-config.json を編集しますか? (y/n)
```

**Firebase Console から認証情報を取得した場合**: `y` を入力  
→ Notepad で編集画面が開きます

**後で手動で編集する場合**: `n` を入力  
→ 後で手動で以下ファイルを編集してください：
```
C:\Users\2carmode\Documents\Develoment\motive-iji3\public\common\firebase-config.json
```

### ステップ5: リモートURL を入力（オプション）

```
Git リモートURL を入力してください (省略可能): _
```

例:
```
https://github.com/user/motive-iji3.git
```

省略可能です。後で `git remote add origin <URL>` で追加できます。

### ステップ6: プッシュ確認

```
リモートにプッシュしますか? (y/n)
```

- `y`: リモートにプッシュ実行
- `n`: プッシュをスキップ（後で手動実行）

---

## 実行方法（個別スクリプト）

複数のプロジェクトを異なる設定で生成する場合は、各スクリプトを個別実行できます：

### 例: motive-iji3 を個別スクリプトで生成

```powershell
cd C:\Users\2carmode\Documents\Develoment\jibunfta_moti_sb\scripts\projectCopy

# ステップ3a: テンプレート複製
.\step3a-copy-templates.ps1 `
  -ProjectId "motive-iji3" `
  -OutputPath "C:\Users\2carmode\Documents\Develoment\motive-iji3"

# ステップ3b: カスタマイズ
.\step3b-customize.ps1 `
  -ProjectId "motive-iji3" `
  -RepoPath "C:\Users\2carmode\Documents\Develoment\motive-iji3"

# Firebase設定を手動で編集
notepad "C:\Users\2carmode\Documents\Develoment\motive-iji3\public\common\firebase-config.json"

# ステップ3c: Git初期化・デプロイ
.\step3c-deploy.ps1 `
  -RepoPath "C:\Users\2carmode\Documents\Develoment\motive-iji3" `
  -GitUrl "https://github.com/user/motive-iji3.git"
```

---

## Firebase設定の取得方法

firebase-config.json に必要な情報を取得するには：

### 方法1: Firebase Console Webから（推奨）

1. [Firebase Console](https://console.firebase.google.com) を開く
2. プロジェクトを選択
3. 左メニュー > Project settings（プロジェクト設定）
4. General タブを選択
5. "Your apps" セクションで Webアプリを見つける
6. 設定情報をコピー

### 方法2: Firebase CLI から

```bash
firebase login
firebase use motive-iji3
firebase apps:list --project motive-iji3
```

### 必須フィールド

| フィールド | 説明 | 取得元 |
|----------|------|--------|
| `apiKey` | Webアプリ用APIキー | Firebase Console / Project Settings |
| `projectId` | プロジェクトID | Firebase Console（手動でも設定可） |
| `authDomain` | 認証ドメイン | `{projectId}.firebaseapp.com` |
| `storageBucket` | Cloud Storage バケット | Firebase Console / Project Settings |
| `messagingSenderId` | FCMメッセージング送信者ID | Firebase Console / Project Settings |
| `appId` | Firebase アプリケーションID | Firebase Console / Project Settings |
| `measurementId` | Google Analytics ID | Firebase Console（Google Analytics 有効時） |

---

## トラブルシューティング

### エラー: PowerShell スクリプト実行が拒否される

**原因**: 実行ポリシーが制限されている

**解決方法**:
```powershell
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
```

### エラー: git コマンドが見つからない

**原因**: Git がインストールされていないか、PATH が通っていない

**解決方法**:
1. [Git for Windows](https://git-scm.com/download/win) をインストール
2. PowerShell を再起動
3. スクリプトを再実行

### エラー: すべてのファイルがコピーされない

**原因**: ソースリポジトリ `jibunfta_moti_sb` が見つからない

**確認**:
```powershell
Test-Path "C:\Users\2carmode\Documents\Develoment\jibunfta_moti_sb"
```

結果が `False` の場合は、パスを確認してください

### 警告: firebase-config.json に手動編集が必要

**手順**:
1. Firebase Console でプロジェクト設定を確認
2. ファイルをテキストエディタで開く：
   ```
   C:\Users\2carmode\Documents\Develoment\motive-iji3\public\common\firebase-config.json
   ```
3. 以下のフィールドを Firebase Console から取得した値で置換：
   - `apiKey`
   - `messagingSenderId`
   - `appId`
   - `measurementId`（オプション）

---

## 実行結果確認

### motive-iji3 が正常に生成された場合

```
✓ 出力ディレクトリを作成しました
✓ public/ をコピー
✓ functions/ をコピー
...
✓ firebase.json をカスタマイズ
✓ .firebaserc をカスタマイズ
✓ git 初期化完了
✓ 初回コミット完了
✓ プッシュ完了

========================================
デプロイ完了！
========================================
```

### ディレクトリ構造確認

```powershell
cd C:\Users\2carmode\Documents\Develoment\motive-iji3
Get-ChildItem -Recurse | Select-Object -First 20
```

結果に以下が含まれれば正常：
- `public/`
- `functions/`
- `firebase.json`
- `.firebaserc`
- `.git/`

---

## 次のステップ

### 1. npm 依存パッケージをインストール

```bash
cd C:\Users\2carmode\Documents\Develoment\motive-iji3
npm install
```

### 2. firebase-config.json を確認

```bash
cat public/common/firebase-config.json
```

必要に応じて編集

### 3. Firebase デプロイ

```bash
firebase login
firebase deploy --project motive-iji3
```

### 4. テスト実行

```bash
npm test
```

---

## スクリプト生成記録

- **生成日**: 2026-04-01
- **ソースリポジトリ**: jibunfta_moti_sb
- **対象プロジェクト**: motive-iji3, motive-iji4
- **生成スクリプト**:
  - step3-master.ps1 （マスタースクリプト）
  - step3a-copy-templates.ps1
  - step3b-customize.ps1
  - step3c-deploy.ps1

---

**推奨実行コマンド**:
```powershell
cd C:\Users\2carmode\Documents\Develoment\jibunfta_moti_sb\scripts\projectCopy
.\step3-master.ps1
```

**次アクション**: マスタースクリプトを実行して新規プロジェクト生成開始！

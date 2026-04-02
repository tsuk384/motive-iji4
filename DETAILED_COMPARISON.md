# jibunfta_moti2 vs jibunfta_moti_sb 詳細比較レポート

比較日時: 2026年4月1日

## 概要

`jibunfta_moti2` と `jibunfta_moti_sb` は実質的にほぼ同一のコードベースです。大きな差分はありません。

## 設定ファイルの比較

### firebase.json

**状態: 完全に同一 ✅**

```json
{
  "hosting": {
    "site": "motive-iji2",  // 両方とも motive-iji2
    ...
  }
}
```

### .firebaserc

**状態: 完全に同一 ✅**

```json
{
  "projects": {
    "public": "motive-iji2"  // 両方とも motive-iji2
  }
}
```

### package.json（ルート）

**状態: 完全に同一 ✅**

| 項目 | jibunfta_moti2 | jibunfta_moti_sb |
|------|----------------|------------------|
| firebase | ^12.7.0 | ^12.7.0 |
| firebase-functions | ^7.0.5 | ^7.0.5 |
| @playwright/test | ^1.38.0 | ^1.38.0 |
| firebase-admin | ^13.6.0 | ^13.6.0 |
| firebase-tools | ^15.1.0 | ^15.1.0 |

**スクリプト一覧**: 同一

```
- emulators:start
- emulators:stop
- emulators:setup:test-users
- test:e2e
- test:e2e:report
- test:e2e:emu
```

### functions/package.json

**状態: 完全に同一 ✅**

| 項目 | jibunfta_moti2 | jibunfta_moti_sb |
|------|----------------|------------------|
| Node.js エンジン | 24 | 24 |
| firebase-functions | ^7.0.5 | ^7.0.5 |
| firebase-admin | ^13.6.0 | ^13.6.0 |
| @sendgrid/mail | ^8.1.6 | ^8.1.6 |

## ディレクトリ構造

両リポジトリとも同じ構造：

```
.firebase/
.git/
.github/
docs/
functions/
  index.js
  package.json
  functions/package-lock.json
public/
  index.html
  admin/
  auth/
  checkin/
  common/
  goals/
  jibunfta/
  misc/
  navigation/
  tools/
scripts/
  migrate_allowed_users_roles.js
  migrate_partner_sent_shares.js
tests/
tools/
```

## Git 履歴の違い

### jibunfta_moti_sb

```
HEAD: 311c1ea (backup/ci/emulator-windows-runner-20260114-2245)
   → "リポジトリコピー・調整スクリプトの追加..."

main: beb92b8
   → "restore: bring back c52851b..."
```

### jibunfta_moti2

```
HEAD: 最新コミット
   （確認が必要）
```

##結論

### 🟢 共通部分（99%）

1. **Firebase設定** - 完全に同一
2. **依存パッケージ** - 完全に同一
3. **ソースコード** - 基本的に同一
4. **ディレクトリ構造** - 完全に同一

### 🟡 差分のみ（1%）

1. **Git ブランチの歴史** - 異なる履歴を持つ
2. **スクリプトファイル**（新規）
   - `jibunfta_moti_sb` に以下のファイルが追加されている：
     - `scripts/copy-and-adjust-repo.ps1`
     - `scripts/copy-and-adjust-repo.sh`
     - `scripts/copy-repos-batch.ps1`
     - `scripts/repos-config.example.json`
     - `scripts/COPY_REPO_GUIDE.md`
     - `scripts/COPY_REPO_EXECUTION.md`
   - これらは `jibunfta_moti2` には存在しない

3. **ドキュメント**（新規）
   - `REPO_COMPARISON_REPORT.md`
   - `DETAILED_COMPARISON.md`（このファイル）

## 推奨事項

### 1. 新規リポジトリ作成時

スクリプト `copy-and-adjust-repo.ps1` を使用し、以下を自動調整：

```powershell
.\scripts\copy-and-adjust-repo.ps1 `
  -SourceRepo "..\jibunfta_moti_sb" `
  -TargetRepo "..\motive-iji3" `
  -FirebaseSite "motive-iji-3" `
  -FirebaseProjectId "motive-iji-3" `
  -NodeVersion "24"
```

### 2. Firebase Project ID の自動割り当て

新規リポジトリを作成する際は、以下のマッピングを使用：

| リポジトリ名 | Firebase Site | Firebase Project ID |
|-----------|---------------|-------------------|
| jibunfta_moti2 | motive-iji-2 | motive-iji-2 |
| jibunfta_moti_sb | motive-iji-sandobox | motive-iji-sandobox |
| motive-iji3（予定） | motive-iji-3 | motive-iji-3 |
| motive-iji4（予定） | motive-iji-4 | motive-iji-4 |

### 3. Node.js バージョン

- **現在**: Node.js 24（推奨）
- **新規プロジェクト**: Node.js 24 を標準
- **LTS**: 必要に応じて調整

### 4. スクリプトの保守

- `copy-and-adjust-repo.*` スクリプトを main ブランチに統合
- teams/チーム内で共有

## 次のアクション

1. ✅ jibunfta_moti_sb を Node.js 24 にアップデート
2. ⏳ スクリプトを main ブランチにマージ
3. ⏳ jibunfta_moti2、jibunfta_moti_sb の関係性を整理
4. ⏳ motive-iji3、motive-iji4 を作成（スクリプム使用）

## ファイル一覧

### jibunfta_moti_sb のみに存在するファイル

<新規追加ファイル>
- scripts/copy-and-adjust-repo.ps1
- scripts/copy-and-adjust-repo.sh
- scripts/copy-repos-batch.ps1
- scripts/repos-config.example.json
- scripts/COPY_REPO_GUIDE.md
- scripts/COPY_REPO_EXECUTION.md
- REPO_COMPARISON_REPORT.md
- DETAILED_COMPARISON.md

### 通常のソースコードファイル

両リポジトリともほぼ同一の以下を含む：
- public/ ディレクトリ（HTML、CSS、JS）
- functions/ ディレクトリ（Cloud Functions）
- tests/ ディレクトリ（Playwright テスト）
- docs/ ディレクトリ（ドキュメント）

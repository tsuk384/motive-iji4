# Firebase環境構築手順

このドキュメントでは、本プロジェクトでFirebaseを利用するための環境構築手順を説明します。

## 📑 目次

- [前提条件](#前提条件)
- [Firebaseプロジェクトの作成](#firebaseプロジェクトの作成)
- [Firebase Authenticationの設定](#firebase-authenticationの設定)
- [Cloud Firestoreの設定](#cloud-firestoreの設定)
- [Firebase Hostingの設定（オプション）](#firebase-hostingの設定オプション)
- [ローカル環境の設定](#ローカル環境の設定)
- [セキュリティルールの設定](#セキュリティルールの設定)
- [デプロイ手順](#デプロイ手順)
- [トラブルシューティング](#トラブルシューティング)
- [開発時の注意事項](#開発時の注意事項)
- [参考リンク](#参考リンク)
- [サポート](#サポート)

---

## 前提条件

- Googleアカウント
- Node.js（v14以上推奨）
- npm または yarn
- Firebase CLI（`npm install -g firebase-tools`）

---

## Firebaseプロジェクトの作成

### 1. Firebase Consoleにアクセス

1. [Firebase Console](https://console.firebase.google.com/) にアクセス
2. Googleアカウントでログイン

### 2. 新規プロジェクトの作成

1. 「プロジェクトを追加」をクリック
2. プロジェクト名を入力（例: `checkin-app`）
3. Google アナリティクスの設定（任意）
4. 「プロジェクトを作成」をクリック

### 3. Webアプリの追加

1. プロジェクトのホーム画面で「</>」（Web）アイコンをクリック
2. アプリのニックネームを入力（例: `Checkin Web App`）
3. 「Firebase Hostingを設定」にチェック（オプション）
4. 「アプリを登録」をクリック
5. Firebase SDK設定情報をコピー（後で使用）

```javascript
// Firebase SDK設定例
const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "your-project.firebaseapp.com",
  projectId: "your-project-id",
  storageBucket: "your-project.appspot.com",
  messagingSenderId: "123456789",
  appId: "1:123456789:web:abcdef123456"
};
```

---

## Firebase Authenticationの設定

### 1. Authenticationを有効化

1. Firebase Consoleで「Authentication」を選択
2. 「始める」をクリック

### 2. ログイン方法の設定

#### メール/パスワード認証を有効化

1. 「Sign-in method」タブを選択
2. 「メール/パスワード」をクリック
3. 「有効にする」をオンに設定
4. 「保存」をクリック

#### Googleログインを有効化（オプション）

1. 「Sign-in method」タブで「Google」をクリック
2. 「有効にする」をオンに設定
3. プロジェクトのサポートメールを選択
4. 「保存」をクリック

### 3. 承認済みドメインの追加

1. 「Settings」タブを選択
2. 「承認済みドメイン」セクションで「ドメインを追加」
3. 開発用: `localhost`（デフォルトで追加済み）
4. 本番用: 実際のドメイン（例: `your-app.web.app`）

---

## Cloud Firestoreの設定

### 1. Firestoreデータベースの作成

1. Firebase Consoleで「Firestore Database」を選択
2. 「データベースの作成」をクリック
3. ロケーションを選択（例: `asia-northeast1`（東京））
4. セキュリティルールを選択:
   - 開発時: **テストモード**
   - 本番時: **本番モード**（後でルールをカスタマイズ）
5. 「有効にする」をクリック

### 2. データベース構造の準備

本プロジェクトでは以下のコレクション構造を使用します:

```
/allowed_users/{userId}
  - email: string
  - displayName: string
  - createdAt: timestamp
  
  /goals/{goalId}
    - yearlyGoalId: string
    - text: string
    - period: string (Q1, Q2, Q3, Q4)
    - status: string (planning, in-progress, completed)
    - mandalaLinks: array
    - habitLinks: array
    - createdAt: timestamp
    - updatedAt: timestamp
  
  /mChart/{itemId}
    - title: string
    - trackerFlag: boolean
    - linkedMandalaItems: array
    - logConfig: object (optional)
```

---

## Firebase Hostingの設定（オプション）

### 1. Hostingの有効化

1. Firebase Consoleで「Hosting」を選択
2. 「始める」をクリック
3. Firebase CLIのインストール指示に従う

### 2. デプロイ設定

プロジェクトルートに `firebase.json` を作成:

```json
{
  "hosting": {
    "public": "public",
    "ignore": [
      "firebase.json",
      "**/.*",
      "**/node_modules/**"
    ],
    "rewrites": [
      {
        "source": "**",
        "destination": "/index.html"
      }
    ]
  },
  "firestore": {
    "rules": "firestore.rules",
    "indexes": "firestore.indexes.json"
  }
}
```

---

## ローカル環境の設定

### 1. Firebase設定ファイルの作成

`public/common/firebase-config.json` を作成:

```json
{
  "apiKey": "YOUR_API_KEY",
  "authDomain": "your-project.firebaseapp.com",
  "projectId": "your-project-id",
  "storageBucket": "your-project.appspot.com",
  "messagingSenderId": "123456789",
  "appId": "1:123456789:web:abcdef123456"
}
```

**注意**: このファイルは `.gitignore` に追加してください。

### 2. Firebase CLIでログイン

```bash
firebase login
```

### 3. Firebaseプロジェクトを初期化

```bash
firebase init
```

選択項目:
- `Firestore`: セキュリティルールとインデックス
- `Hosting`: 静的ファイルのホスティング（オプション）

---

## セキュリティルールの設定

### Firestore セキュリティルール

`firestore.rules` を編集:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    
    // 認証済みユーザーのみアクセス可能
    match /allowed_users/{userId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
      
      // ユーザーの目標データ
      match /goals/{goalId} {
        allow read, write: if request.auth != null && request.auth.uid == userId;
      }
      
      // ユーザーのマンダラチャートデータ
      match /mChart/{chartId} {
        allow read, write: if request.auth != null && request.auth.uid == userId;
      }
    }
  }
}
```

### セキュリティルールのデプロイ

```bash
firebase deploy --only firestore:rules
```

---

## デプロイ手順

### 1. ビルド（必要に応じて）

```bash
# プロジェクトによっては不要
npm run build
```

### 2. Firebaseにデプロイ

```bash
# すべてをデプロイ
firebase deploy

# Hostingのみ
firebase deploy --only hosting

# Firestoreルールのみ
firebase deploy --only firestore:rules
```

### Firestore インデックスのデプロイ

本リポジトリでは `firestore.indexes.json` にコンポジットインデックスを設定しています。管理用ページ（`/admin/approvals.html`）では `status` フィールドで絞り込み、`createdAt` でソートするクエリを使用しているため、インデックスが必要です。

インデックスをデプロイするには以下を実行してください:

```bash
firebase deploy --only firestore:indexes
```

または、コンソールに表示されるインデックス作成リンクを直接開き、1 つのクリックでインデックスを追加できます（エラー内のURL）。


### 3. デプロイ後の確認

1. デプロイ完了後に表示されるURLにアクセス
2. 認証機能が正常に動作することを確認
3. Firestoreへのデータ読み書きが正常に動作することを確認

---

## トラブルシューティング

### 認証エラーが発生する場合

1. Firebase Consoleで「承認済みドメイン」を確認
2. `firebase-config.json` の設定値が正しいか確認
3. ブラウザのキャッシュをクリア

### Firestoreへの書き込みエラー

1. セキュリティルールが正しく設定されているか確認
2. ユーザーが認証済みか確認
3. Firebase Consoleで「ルール」タブのシミュレーターを使用してテスト

### デプロイエラー

```bash
# Firebase CLIを最新版にアップデート
npm install -g firebase-tools

# ログイン状態を確認
firebase login --reauth

# プロジェクトを再選択
firebase use --add
```

---

## 開発時の注意事項

### 環境変数の管理

- `firebase-config.json` は **Gitにコミットしない**
- `.gitignore` に以下を追加:

```
# Firebase config
public/common/firebase-config.json
.firebase/
.firebaserc
```

### セキュリティ

- API キーは公開されても問題ありませんが、Firestoreセキュリティルールで適切にアクセス制御してください
- 本番環境では必ず**本番モード**のセキュリティルールを使用
- 定期的にFirebase Consoleで不正なアクセスがないか監視

### コスト管理

- Firebase Sparkプラン（無料）の制限:
  - Firestore: 50,000回/日の読み取り
  - Authentication: 無制限
  - Hosting: 10GB/月の転送量

- 制限を超える場合はBlazeプラン（従量課金）へのアップグレードを検討

---

## 参考リンク

- [Firebase公式ドキュメント](https://firebase.google.com/docs)
- [Firestore セキュリティルールガイド](https://firebase.google.com/docs/firestore/security/get-started)
- [Firebase Hosting ガイド](https://firebase.google.com/docs/hosting)
- [Firebase CLI リファレンス](https://firebase.google.com/docs/cli)

---

## サポート

問題が発生した場合は、以下を確認してください:
1. Firebase Console でエラーログを確認
2. ブラウザのコンソールでエラーメッセージを確認
3. Firebase公式ドキュメントを参照

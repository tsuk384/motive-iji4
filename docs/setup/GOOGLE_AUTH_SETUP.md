# Google ログイン（Firebase Auth と OAuth2）セットアップガイド

このドキュメントは、リポジトリ「jibunFTA」における Google ログイン（Firebase Authentication を使った Google サインイン、及び Google API にアクセスするための OAuth2 サーバー側フロー）を手順化したものです。

このプロジェクトには既に Firebase を用いた Google サインインの実装例が含まれます（例: `public/common/firebase-config.json`, `public/common/auth-manager.js`, `public/checkin/firebase.js`）。そのため、まずは Firebase Authentication を使った手順を確認し、その後にサーバー側 OAuth2 フロー（Google Calendar 等にアクセスする場合）を説明します。

---

## 📑 目次
- [1) Firebase Authentication（推奨: ログインだけ必要な場合）](#1-firebase-authentication推奨-ログインだけ必要な場合)
- [2) 瘤の OAuth2（サーバーサイド） — Google API を操作する場合](#2-%E7%94%9F%E3%81%AE-oauth2%EF%BC%88%E3%82%B5%E3%83%BC%E3%83%90%E3%83%BC%E3%82%B5%E3%82%A4%E3%83%89%EF%BC%89-%E2%80%94-google-api-%E3%82%92%E6%93%8D%E4%BD%9C%E3%81%99%E3%82%8B%E5%A0%B4%E5%90%88)
- [3) テスト / デプロイ / よくあるトラブル](#3-%E3%83%86%E3%82%B9%E3%83%88---%E3%83%87%E3%83%97%E3%83%AD%E3%82%A4---%E3%82%88%E3%81%8F%E3%81%82%E3%82%8B%E3%83%88%E3%83%A9%E3%83%96%E3%83%AB)
- [4) セキュリティ / ベストプラクティス](#4-%E3%82%BB%E3%82%AD%E3%83%A5%E3%83%AA%E3%83%86%E3%82%A3---%E3%83%99%E3%82%B9%E3%83%88%E3%83%97%E3%83%A9%E3%82%AF%E3%83%86%E3%82%A3%E3%82%B9)

---

## 1) Firebase Authentication（推奨: ログインだけ必要な場合）

### 手順（Firebase Console）
1. Firebase Console にアクセス: https://console.firebase.google.com/
2. 対象プロジェクトを選択（例: `motive-iji`）
3. 左メニュー → `Authentication` → `Sign-in method` を開く
4. 「Google」プロバイダを有効にする
   - Project support email を選択。ログインしているアカウントのものでよい。

### 認証用ドメイン登録
1. `Authentication` → `Settings` → `Authorized domains` に localhost / ホスティングドメイン（例: `motive-iji.firebaseapp.com`、`motive-iji.web.app`）を追加する

### リポジトリ内参考実装
プロジェクトには既に Firebase 設定と Google サインインの実装が含まれています。主なファイル:

- `public/common/firebase-config.json` — Firebase SDK の設定
- `public/common/auth-manager.js` — Firebase 認証管理のラッパー
- `public/checkin/firebase.js`, `public/checkin/tracker-init.js` — GoogleAuthProvider を用いたサインイン処理

これらを参考にローカルやステージングで動作確認してください。

### クライアント実装の要点
```js
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.x/firebase-auth.js";

const auth = getAuth();
const provider = new GoogleAuthProvider();

// オプションで追加スコープ
// provider.addScope('https://www.googleapis.com/auth/calendar');

signInWithPopup(auth, provider)
  .then((result) => {
    // result.user
  })
  .catch(console.error);

onAuthStateChanged(auth, user => { /* ログイン状態管理 */ });

signOut(auth);
```

### サーバー側検証（ID トークン）
クライアントから取得した Firebase の ID トークンをサーバーで検証するには、Firebase Admin SDK を使います（Node.js Functionsの例）：

```js
const admin = require('firebase-admin');
admin.initializeApp();

async function verifyIdToken(idToken) {
  const decoded = await admin.auth().verifyIdToken(idToken);
  // decoded.uid, decoded.email などを利用
  return decoded;
}
```

---

## 2) 生の OAuth2（サーバーサイド） — Google API を操作する場合
Firebase Auth はログインには便利ですが、サーバーで長期的に Google API（Calendar, Gmail など）を使う場合は、Authorization Code フローをサーバー側で実装して refresh token を保持するのが確実です。

### 準備（Google Cloud Console）
1. Google Cloud Console を開く: https://console.cloud.google.com/
2. 対象プロジェクトを選択
3. 左メニュー → `OAuth consent screen` を設定（アプリ名・メール・スコープ）
4. `Credentials` → `Create Credentials` → `OAuth client ID` を作成
   - Application type: Web application を選び `Authorized redirect URIs` を追加（例：`https://yourdomain.com/auth/google/callback`）
5. `client_id` と `client_secret` を取得し、安全に保存（環境変数、Secret Managerなど）

> 注意: 高度なスコープを使う場合は審査が必要になる場合があります。

### Authorization Code フロー（Node.js / Express の例）

```js
const { OAuth2Client } = require('google-auth-library');
const client = new OAuth2Client(CLIENT_ID, CLIENT_SECRET, REDIRECT_URI);

app.get('/auth/google', (req, res) => {
  const url = client.generateAuthUrl({
    access_type: 'offline', // refresh token を得る場合
    scope: ['openid', 'profile', 'email', 'https://www.googleapis.com/auth/calendar'],
    prompt: 'consent', // 初回 or refresh_token を常に取りたい場合
    state: 'ランダムなCSRFトークン'
  });
  res.redirect(url);
});

app.get('/auth/google/callback', async (req, res) => {
  const { code, state } = req.query;
  // state を検証
  const { tokens } = await client.getToken(code);
  client.setCredentials(tokens);

  // tokens: { access_token, refresh_token, id_token, expires_in }
  // id_token の検証
  const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: CLIENT_ID });
  const payload = ticket.getPayload();
  // payload.email, payload.sub などが得られる
});
```

### SPA/モバイルでは PKCE を使う
- クライアントシークレットが保管できない環境（SPA やモバイル）では PKCE を用いて Code Flow を行う。

---

## 3) テスト / デプロイ / よくあるトラブル

- Authorized redirect URI mismatch → Google Console の redirect URI と完全一致しているか
- origin_mismatch → JS origin が一致しているか（Google Console に登録）
- refresh_token が返らない → `access_type=offline` と `prompt=consent` を併用する
- ID トークン検証失敗 → デバッグのため `audience`、`iss` を確認

ローカルで試す際は `localhost` を Firebase Authorized domains に追加して、`firebase-config.json` が正しく読み込まれることを確認してください。

---

## 4) セキュリティ / ベストプラクティス

- 最小権限の原則（必要な scope のみを要求）
- Secrets（client_secret, refresh_token）は環境変数、Secret Manager、または `firebase functions:config:set` のような仕組みで管理
- CSRF 対策（`state` を使って検証）
- HTTPS を必須にする（本番）
- サーバーは ID / access token の検証を必ず行う
- refresh_token を永続化する場合は安全に暗号化して保存

---

必要であれば、このドキュメントを基に以下を追加で作成できます:
- `public/common/auth-manager.js` に Google Calendar スコープを追加してクライアント側からアクセスする実装例
- Firebase Functions 側で Authorization Code フローを受けて refresh token を保存するサーバー側テンプレート

もしどちらが欲しいか教えてください — 具体的なコードと手順を追加してファイルに反映します。

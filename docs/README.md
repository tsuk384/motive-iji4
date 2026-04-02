# Documentation - JibunFTA Project

このフォルダには、JibunFTA プロジェクト（自分FTA: 自分の時間を目標達成に活用するためのアプリケーション）のドキュメントが整理されています。

## �  目次
- [1. ドキュメント構成](#1-ドキュメント構成)
  - [1.1 セットアップ・環境構築](#11-セットアップ・環境構築)
  - [1.2 機能仕様](#12-機能仕様)
  - [1.3 実装ガイド・技術仕様](#13-実装ガイド・技術仕様)
  - [1.4 運用ガイド・デプロイ](#14-運用ガイド・デプロイ)
  - [1.5 トラブルシューティング](#15-トラブルシューティング)
- [2. クイックリンク](#2-クイックリンク)
  - [2.1 初めて開発する方](#21-初めて開発する方)
  - [2.2 機能追加・修正を行う方](#22-機能追加・修正を行う方)
  - [2.3 デプロイを行う方](#23-デプロイを行う方)
  - [2.4 トラブルが発生した場合](#24-トラブルが発生した場合)
- [3. プロジェクト構造](#3-プロジェクト構造)
- [4. ドキュメント更新ガイド](#4-ドキュメント更新ガイド)
- [5. 参考リンク](#5-参考リンク)

---

## 1. ドキュメント構成
[↑ 最上部へ戻る](#documentation---jibunfta-project)

## �📋 ドキュメント構成

### 1.1 セットアップ・環境構築
[↑ 最上部へ戻る](#documentation---jibunfta-project)

プロジェクトの初期セットアップと環境構築に関するドキュメント

- **[FIREBASE_SETUP.md](setup/FIREBASE_SETUP.md)** - Firebase環境構築手順
  - Firebaseプロジェクトの作成
  - Authentication設定（メール/Google認証）
  - Cloud Firestoreの設定
  - セキュリティルールの設定
  - デプロイ手順

- **[GOOGLE_AUTH_SETUP.md](setup/GOOGLE_AUTH_SETUP.md)** - Google ログイン設定
  - Firebase Authentication によるGoogle サインイン
  - OAuth2 サーバーサイドフロー
  - テスト・トラブルシューティング
  - セキュリティベストプラクティス

### ✨ [features/](features/) - 機能仕様

プロジェクトの主要機能に関するドキュメント

- **[FEATURES_INDEX.md](features/FEATURES_INDEX.md)** - 機能一覧インデックス

### 🔧 [implementation/](implementation/) - 実装ガイド・技術仕様

実装に関する詳細なドキュメント

各実装パターンや技術仕様についてのドキュメントを格納予定

### 📖 [operations/](operations/) - 運用ガイド・デプロイ

運用とデプロイに関するドキュメント

- **[WORKFLOW_GUIDE.md](operations/WORKFLOW_GUIDE.md)** - ワークフロー機能ガイド
  - 3段階のワークフロー選択機能
  - 年間目標設定モード
  - クォーター目標設定モード
  - 運用モード
  - UI構成と実装詳細

### 🐛 [troubleshooting/](troubleshooting/) - トラブルシューティング

よくある問題の解決方法とデバッグ手順

---

## 🎯 クイックリンク

### 初めて開発する方
1. [Firebase セットアップ](setup/FIREBASE_SETUP.md) - 環境構築
2. [Google 認証設定](setup/GOOGLE_AUTH_SETUP.md) - 認証機能
3. [ワークフロー機能](operations/WORKFLOW_GUIDE.md) - アプリ仕様理解

### 機能追加・修正を行う方
1. 関連する [features/](features/) ドキュメントを確認
2. [implementation/](implementation/) で実装パターンを確認
3. コード修正後、必要に応じてドキュメントを更新

### デプロイを行う方
1. [FIREBASE_SETUP.md](setup/FIREBASE_SETUP.md#デプロイ手順) のデプロイ手順を確認
2. セキュリティルールの確認
3. 本番環境の設定確認

### トラブルが発生した場合
1. [troubleshooting/](troubleshooting/) フォルダのドキュメントを確認
2. 関連する各機能ドキュメントの「トラブルシューティング」セクションを確認

---

## 📚 プロジェクト構造

```
JibunFTA(moti)/
├── docs/                          # このドキュメントフォルダ
│   ├── setup/                     # セットアップ・環境構築
│   ├── features/                  # 機能仕様
│   ├── implementation/            # 実装ガイド
│   ├── operations/                # 運用ガイド
│   ├── troubleshooting/           # トラブルシューティング
│   └── README.md                  # このファイル
├── public/                        # フロントエンド（HTML/CSS/JS）
│   ├── index.html
│   ├── admin/                     # 管理者ページ
│   ├── auth/                      # 認証ページ
│   ├── checkin/                   # チェックイン・トラッカー
│   ├── goals/                     # 年間目標管理
│   ├── jibunfta/                  # マンダラチャート
│   ├── navigation/                # ナビゲーション
│   ├── common/                    # 共通コンポーネント
│   └── misc/                      # その他
├── functions/                     # Firebase Functions（バックエンド）
├── scripts/                       # ユーティリティスクリプト
├── firebase.json                  # Firebase設定
└── README.md                      # プロジェクトメインREADME
```

---

## 🔍 ドキュメント更新ガイド

ドキュメントを更新する際は以下のルールに従ってください：

### ファイル命名規則
- ファイル名は **大文字スネークケース** で記述
- 例: `FIREBASE_SETUP.md`, `TREE_VIEW_FEATURE.md`

### ドキュメント構成
1. **タイトル** - `#` で開始
2. **概要** - 何についてのドキュメントか簡潔に説明
3. **目次** - `## 目次` として目次を記載
4. **詳細セクション** - `##` または `###` で階層的に構成
5. **参考リンク** - 関連ドキュメントや外部リソースへのリンク

### コード例の記載
- 言語を明示：
  ```javascript
  // ✅ Good
  const config = { ... };
  ```

### 最後に
更新後は、このREADMEを確認し、新しいドキュメントが目次に追加されているか確認してください。

---

## 🔗 参考リンク

- **Firebase公式ドキュメント**: https://firebase.google.com/docs
- **Google Cloud Console**: https://console.cloud.google.com/
- **プロジェクトREADME**: [../README.md](../README.md)

---

## 💡 Tips

- ドキュメント内のリンクは相対パスを使用して記載
- 目次のリンクは `[表示テキスト](#セクションID)` 形式
- 画像やコード例は見やすく整形

---

**最終更新**: 2025年12月17日

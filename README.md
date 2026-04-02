# jibunFTA（自分FTA）

自分の時間を目標達成に活用するためのWebアプリケーション

## 📚 ドキュメント

### ✨ 📖 **[docs/ フォルダを見る](./docs/README.md)** 
詳細な設計ドキュメントやセットアップガイドはこちら：
- **セットアップ**: Firebase・Google認証の設定手順
- **機能仕様**: 各機能の詳細説明
- **運用ガイド**: デプロイと運用手順

### 🔗 **[GitHub Wiki](https://github.com/yuto894/jibunfta_moti/wiki)**
高レベルなナビゲーションとFAQはWikiで確認できます

---

## 🚀 クイックスタート

### 1. Firebase セットアップ
```bash
# 詳細: docs/setup/FIREBASE_SETUP.md
firebase login
firebase init
```

### 2. Google 認証設定
[docs/setup/GOOGLE_AUTH_SETUP.md](./docs/setup/GOOGLE_AUTH_SETUP.md) を参照

### 3. デプロイ
```bash
firebase deploy
```

詳細は [docs/](./docs/) を参照してください。

---

## 📁 プロジェクト構成

```
jibunfta_moti/
├── docs/                          # 📖 詳細ドキュメント ⭐ 先ずはここ！
│   ├── setup/                     # セットアップガイド
│   ├── features/                  # 機能仕様
│   ├── implementation/            # 実装パターン
│   ├── operations/                # 運用ガイド
│   ├── troubleshooting/           # トラブルシューティング
│   └── README.md                  # ドキュメント目次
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
├── firestore.rules               # Firestoreセキュリティルール
└── README.md                      # このファイル
```

---

## 🔧  開発環境構築

1. **Node.js のインストール**
   ```bash
   # v14以上推奨
   node --version
   ```

2. **Firebase CLI のインストール**
   ```bash
   npm install -g firebase-tools
   ```

3. **プロジェクトのセットアップ**
   - [docs/setup/FIREBASE_SETUP.md](./docs/setup/FIREBASE_SETUP.md)を参照

4. **ローカルサーバー起動**
   ```bash
   firebase serve
   # または
   python -m http.server 8000
   ```

---

## 📖 ドキュメント利用ガイド

### 📚 すぐに見たいドキュメント

| 目的 | リンク |
|------|--------|
| **初めての方** | [docs/README.md](./docs/README.md) |
| **Firebase セットアップ** | [docs/setup/FIREBASE_SETUP.md](./docs/setup/FIREBASE_SETUP.md) |
| **Google 認証設定** | [docs/setup/GOOGLE_AUTH_SETUP.md](./docs/setup/GOOGLE_AUTH_SETUP.md) |
| **全機能の説明** | [docs/features/README.md](./docs/features/README.md) |
| **デプロイ方法** | [docs/setup/FIREBASE_SETUP.md#デプロイ手順](./docs/setup/FIREBASE_SETUP.md#デプロイ手順) |
| **トラブル発生時** | [docs/troubleshooting/](./docs/troubleshooting/) |

### ✨ 主要機能ドキュメント

#### 1. 📈 習慣トラッカー（チェックイン）
**日々の習慣実行状況を記録・管理するツール**

- 📅 カレンダー表示・ヒートマップ表示
- 🎯 実行状況を「◯（達成）」「△（部分達成）」「×（未達成）」で記録
- 👥 ユーザー切り替え（Partner/Admin 権限）
- 📊 期間フィルター（今日/今週/今月）

**👉 [TRACKER_FEATURE.md を読む](./docs/features/TRACKER_FEATURE.md)**

#### 2. 📅 年間目標 & クォーター目標管理
**1年間の大目標を四半期ごとの中期目標に分解・管理するツール**

- 🎯 年間目標の作成・編集
- 📊 Q1～Q4 クォーター目標の設定
- 🧩 マンダラチャートとの相互リンク
- 🔄 3段階ワークフロー（設定 → 実装 → 運用）
- ⭐ 達成度評価と進捗追跡

**👉 [YEARLY_GOALS_FEATURE.md を読む](./docs/features/YEARLY_GOALS_FEATURE.md)**

#### 3. 🧩 マンダラチャート（自分FTA）
**目標実現のための戦略を3階層で整理・可視化するツール**

- 🎯 3層構造：中央（年間目標）→ 周辺（クォーター）→ サブ（アクション）
- ✏️ セル直接編集＋詳細編集モーダル
- 📊 複数表示モード（通常 / スマートフォン / プライベート）
- 💾 保存版機能（バージョン管理）
- 📥 CSV インポート・エクスポート（Excel 互換）
- 🔗 年間目標との相互リンク

**👉 [MANDALA_CHART_FEATURE.md を読む](./docs/features/MANDALA_CHART_FEATURE.md)**

#### 4. 🔧 管理者パネル
**ユーザー管理・承認・マッチング機能（Admin ロールのみ）**

- 👥 ユーザー管理（追加・削除・ロール変更）
- ✅ 承認管理（申請レビュー・承認・却下）
- 🤝 マッチング管理（メンター・クライアントペアリング）
- 📊 統計・ダッシュボード

**👉 [ADMIN_FEATURE.md を読む](./docs/features/ADMIN_FEATURE.md)**

#### 5. 📐 ツリービュー機能
**年間目標とクォーター目標を階層形式で表示・管理**

- 🌳 階層構造の可視化
- ➕/➖ 開閉ボタンで展開・折りたたみ
- 🆔 ID 明確表示
- 💾 開閉状態の保存

**👉 [TREE_VIEW_FEATURE.md を読む](./docs/features/TREE_VIEW_FEATURE.md)**

---

## 🐛 Issues・問題報告

問題が発生した場合：
1. [docs/troubleshooting/](./docs/troubleshooting/) を確認
2. 関連するドキュメントの「トラブルシューティング」セクションを確認
3. 解決しない場合は [GitHub Issues](https://github.com/yuto894/jibunfta_moti/issues) で報告

---

## 🔗 便利なリンク

- 📖 **ドキュメント**: [docs/](./docs/)
- 🌐 **GitHub Wiki**: [Wiki](https://github.com/yuto894/jibunfta_moti/wiki)
- 📝 **Issues**: [GitHub Issues](https://github.com/yuto894/jibunfta_moti/issues)
- 💬 **Discussions**: [GitHub Discussions](https://github.com/yuto894/jibunfta_moti/discussions)

---

## 📝 ライセンス

このプロジェクトは MIT ライセンスの下で公開されています。

---

**最終更新**: 2025年12月17日

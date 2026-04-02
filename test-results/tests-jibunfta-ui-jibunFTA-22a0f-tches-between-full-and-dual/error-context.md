# Page snapshot

```yaml
- generic [ref=e3]:
  - generic [ref=e4]:
    - heading "🔐" [level=1] [ref=e5]
    - heading "ログインが必要です" [level=1] [ref=e6]
    - paragraph [ref=e7]: ログイン方法を選択してください
  - generic [ref=e8]: このメールアドレスは登録されていません
  - generic [ref=e10]: ソーシャルアカウント
  - button "Google でログイン" [ref=e11] [cursor=pointer]:
    - img [ref=e12]
    - text: Google でログイン
  - button "Microsoft 365 でログイン" [ref=e15] [cursor=pointer]:
    - img [ref=e16]
    - text: Microsoft 365 でログイン
  - generic [ref=e22]: メール/パスワード
  - generic [ref=e23]:
    - generic [ref=e24]:
      - generic [ref=e25]: メールアドレス
      - textbox "メールアドレス" [ref=e26]:
        - /placeholder: example@example.com
        - text: authormatteryt@yahoo.co.jp
    - generic [ref=e27]:
      - generic [ref=e28]: パスワード
      - textbox "パスワード" [ref=e29]: "-aJ:d6XxLxdNVpx"
      - link "パスワードを忘れた？" [ref=e30] [cursor=pointer]:
        - /url: "#"
    - button "ログイン" [active] [ref=e31] [cursor=pointer]
  - generic [ref=e32]:
    - paragraph [ref=e33]: 📝 Checkin App
    - paragraph [ref=e34]: このアプリを使用するには許可されたアカウントが必要です
    - paragraph [ref=e35]:
      - link "アカウントを作成する（サインアップ）" [ref=e36] [cursor=pointer]:
        - /url: signup.html
```
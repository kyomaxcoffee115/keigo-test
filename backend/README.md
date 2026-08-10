# Backend

Hono、TypeScript、Node.js標準SQLiteで動作するシネ求管理システムのAPIです。

## 構成

```text
backend/
├── src/
│   ├── app.ts              # APIルートと入力検証
│   ├── app.test.ts         # APIテスト
│   ├── database.ts         # SQLite接続とマイグレーション
│   ├── errors.ts           # APIエラー
│   ├── seed.ts             # 初期データ投入
│   ├── seed.test.ts        # DB・シードテスト
│   ├── server.ts           # Node.jsサーバー起動
│   └── setupDatabase.ts    # DB初期化コマンド
├── data/                   # ローカルSQLite（Git管理外）
├── package.json
└── tsconfig.json
```

## コマンド

```bash
npm install
npm run db:setup
npm run admin:create admin "初期管理者" "12文字以上の安全なパスワード"
npm run dev
```

稼働中を想定したサンプルデータを既存データへ追加する場合:

```bash
npm run db:sample
```

このコマンドは、場所6件、品目50件、デモユーザー4件と、在庫・入出庫・棚卸・仕入先・発注・入荷・CSV取込・監査ログを追加します。再実行しても重複しません。

デモ用の有効ユーザーは`demo_admin`、`demo_operator`、`demo_viewer`、共通パスワードは`DemoPassword123!`です。`demo_pending`は承認待ち状態の表示確認用です。

品質確認:

```bash
npm run type-check
npm test
npm run build
```

利用申請は`pending`で作成されます。初期管理者でログインし、アカウント管理から`active`と権限を設定してください。バックアップは管理者APIで作成され、`data/backups/`に保存されます。

管理者のログインを復旧する場合は、バックエンド停止後に`npm run admin:reset admin "新しい12文字以上のパスワード"`を実行します。

## 設計資料

- [DB設計](../docs/schema_design.md)
- [API契約](../docs/api_contract.md)
- [OpenAPI](../docs/openapi.yaml)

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
npm run dev
```

品質確認:

```bash
npm run type-check
npm test
npm run build
```

## 設計資料

- [DB設計](../docs/schema_design.md)
- [API契約](../docs/api_contract.md)
- [OpenAPI](../docs/openapi.yaml)

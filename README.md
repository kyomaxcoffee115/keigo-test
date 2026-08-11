# CINEGU 機材個体管理システム

撮影会社CINEGUが、高価な撮影機材を一個体ずつ管理するための業務システムです。数量在庫ではなく、不変の機材ID、QR、場所、予約、返却、棚卸、発注、予算、保守履歴を扱います。

## 構成

- `viewer/`: Vue 3の業務画面
- `backend/`: Hono APIとローカルSQLite
- `docs/`: 要件、DB設計、API契約、OpenAPI

Cloudflare Workers + D1への本番移行は完了しています。現在の本番URLとバックアップ・復旧手順は[移行台帳](docs/cloudflare_d1_migration.md)を参照してください。ローカルSQLite版は開発・復旧確認用として保持します。

## 開発開始

Node.js 24.15.0、npm 12.0.1を用意し、依存関係をインストールします。

```bash
npm ci
npm run db:setup --workspace backend
npm run admin:create --workspace backend
npm run dev:backend
npm run dev:viewer
```

初期管理者のパスワードはCLIが非表示入力で求めます。詳細は[バックエンドREADME](backend/README.md)を参照してください。

# CINEGU 機材個体管理システム

撮影会社CINEGU向けの、個体IDとQRを中心にした機材管理システムです。

## 開発環境

Node.js 24.15.0、npm 12.0.1を使用します。依存関係は固定バージョンで管理しています。

```bash
npm ci
npm run db:setup --workspace backend
npm run db:seed --workspace backend
npm run dev:backend
npm run dev:viewer
```

`db:seed` は空のデータベースでだけ実行でき、ログイン用の一時パスワードを一度だけ表示します。表示されたパスワードは保存されません。

既存データを保持したまま、本部・部門・チーム、兼務ユーザー、機材セット、案件、予約、過年度比較予算を追加する場合は次を実行します。同じサンプルは重複作成されません。

```bash
npm run db:seed:enterprise --workspace backend
```

既存の管理者のパスワードを忘れた場合は、対話型ターミナルで次を実行します。新しいパスワードは画面に表示されず、既存セッションはすべて失効します。

```bash
npm run admin:reset-password --workspace backend
```

## 検証

```bash
npm run type-check
npm test
npm run lint
npm run build
```

TypeScript 7.0.2は現時点で固定規約に従っています。`typescript-eslint` はTypeScript 7をまだサポートしていないため、LintコマンドはPrettierによる整形検査として運用し、型の静的検査はTypeScriptコンパイラで実行します。

## 構成

- `viewer/`: Vue 3 + TypeScript + Vite の利用者画面
- `backend/`: Hono + TypeScript + Node.js標準SQLiteのAPI
- `backend/migrations/`: D1互換SQLに限定したマイグレーション
- `docs/`: 要件、DB設計、API契約、OpenAPI

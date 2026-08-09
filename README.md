# シネ求管理システム

Vue 3のフロントエンド、HonoのAPI、ローカルSQLiteで品目と場所を管理するアプリです。

品目一覧は検索、お気に入り・場所絞り込み、10/30件ページング、並べ替え、1件削除に対応しています。登録画面では画面遷移せず連続登録でき、アプリ一覧から場所マスターと将来アプリのモックへ移動できます。

## プロジェクト構成

```text
keigo-test/
├── frontend/   # Vue 3の画面、画面テスト、APIクライアント
├── backend/    # Hono API、SQLite、マイグレーション、APIテスト
├── docs/       # 要件、DB設計、API契約、OpenAPI、初期データ
└── README.md
```

## 必要な環境

- Node.js 24以上
- npm

WSL環境で本リポジトリに導入したNode.jsを使う場合は、作業前に次を実行します。

```bash
source scripts/use-node.sh
node --version
```

## ローカルでの起動

初回はバックエンドの依存関係をインストールし、SQLiteへ50件のサンプル品目と3件の場所を投入します。

```bash
cd backend
npm install
npm run db:setup
npm run admin:create admin "初期管理者" "12文字以上の安全なパスワード"
npm run dev
```

別のターミナルでフロントエンドを起動します。

```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

- 画面: http://localhost:5173
- API: http://localhost:3000
- SQLite: `backend/data/items.sqlite`

初回管理者を作成した後、画面から利用申請を行い、管理者ページで承認・権限設定を行ってください。

初回管理者のパスワードを忘れた場合は、バックエンドを停止してから次で再設定できます。

```bash
cd backend
npm run admin:reset admin "新しい12文字以上のパスワード"
```

`DATABASE_PATH`でSQLiteファイルの保存先、`PORT`でAPIポート、`FRONTEND_ORIGIN`でCORS許可元を変更できます。

## DBの再作成

バックエンドを停止して`backend/data/items.sqlite`、`-wal`、`-shm`ファイルを削除し、`npm run db:setup`を再実行してください。シード処理はデータが入っているDBではスキップされます。

## 品質確認

```bash
cd backend
npm run type-check
npm test
npm run build

cd ../frontend
npm run type-check
npm run lint
npm run format:check
npm test
npm run build
```

## ドキュメント

- [ドキュメント索引](docs/README.md)
- [DB schema_design](docs/schema_design.md)
- [API契約](docs/api_contract.md)
- [OpenAPI仕様](docs/openapi.yaml)
- [バックエンド構成とコマンド](backend/README.md)

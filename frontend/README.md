# シネ求管理システム フロントエンド

要件定義書に基づく、Vue 3 + TypeScript + Vite製のフロントエンドです。バックエンドはリポジトリ直下の`backend/`にあります。

## 実装範囲

- `/`・`/apps`: 各マスターと将来アプリへ移動する初期画面
- `/items`: 検索、お気に入り・場所フィルター、10/30件ページング、並べ替え、1件削除に対応した品目一覧
- `/register`: 場所選択を含む連続登録フォームとクライアントバリデーション
- `/locations`: 場所の登録・削除。削除時は未設定化または別の場所への一括移動を選択可能
- `/apps/move`・`/apps/count`・`/apps/order`: 将来機能の画面モック
- モックモード: サンプルデータと`localStorage`で一覧・登録・場所管理を動作確認
- APIモード: 品目・場所の各APIに接続
- レスポンシブ表示、キーボード操作、スクリーンリーダー向け通知

## ソース構成

```text
frontend/
├── src/
│   ├── components/   # 複数画面で使うUI部品
│   ├── composables/   # Vue共通状態
│   ├── data/          # モック初期データ
│   ├── features/      # 品目・場所ごとの純粋ロジック
│   ├── router/        # 画面ルーティング
│   ├── services/      # API・localStorage接続
│   ├── styles/        # 共通スタイルと画面テーマ
│   ├── types/         # 共有データ型
│   ├── utils/         # 表示用関数
│   └── views/         # ページコンポーネント
└── tests/             # フロントエンドテスト
```

## セットアップ

Node.js 20.19以上、または22.12以上を使用します。

```bash
npm install
cp .env.example .env.local
npm run dev
```

`.env.example`の初期設定はローカルAPIモードです。モックを使う場合は`VITE_API_MODE=mock`へ変更すると、登録データがブラウザの`localStorage`に保存されます。

## APIへの切り替え

`.env.local`を次のように変更します。

```env
VITE_API_MODE=api
VITE_API_BASE_URL=
```

ローカル開発時の`/api`リクエストはViteが`http://127.0.0.1:3000`へ転送します。

想定するレスポンスは以下です。

- `GET /api/items`: `Item[]`
- `POST /api/items`: 登録された`Item`
- `PATCH /api/items/:id`: お気に入りまたは場所を更新した`Item`
- `DELETE /api/items/:id`: 品目を1件削除
- `GET /api/locations`・`POST /api/locations`: 場所一覧・登録
- `DELETE /api/locations/:id`: 場所を削除（未設定化または一括移動の指定を含む）

登録日時は`created_at`と`createdAt`のどちらも受け付けます。品目は`is_favorite`／`location_id`（キャメルケースも可）を受け付けます。POST本文は`name`、`price`、`comment`、`locationId`です。

## 品質確認

```bash
npm run type-check
npm run lint
npm run format:check
npm run test
npm run build
```

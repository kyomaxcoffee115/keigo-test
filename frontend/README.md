# 品目マスタ管理フロントエンド

要件定義書に基づく、Vue 3 + TypeScript + Vite製のフロントエンドです。バックエンドとデータベースは含みません。

## 実装範囲

- `/`・`/items`: お気に入り、場所変更、場所フィルター、並べ替えに対応した品目一覧
- `/register`: 場所選択を含む品目登録フォームとクライアントバリデーション
- `/locations`: 場所の登録・削除。削除時は未設定化または別の場所への一括移動を選択可能
- モックモード: サンプルデータと`localStorage`で一覧・登録・場所管理を動作確認
- APIモード: 品目・場所の各APIに接続
- レスポンシブ表示、キーボード操作、スクリーンリーダー向け通知

## セットアップ

Node.js 20.19以上、または22.12以上を使用します。

```bash
npm install
cp .env.example .env.local
npm run dev
```

初期設定はモックモードです。登録データはブラウザの`localStorage`に保存されます。

## APIへの切り替え

`.env.local`を次のように変更します。

```env
VITE_API_MODE=api
VITE_API_BASE_URL=http://localhost:3000
```

想定するレスポンスは以下です。

- `GET /api/items`: `Item[]`
- `POST /api/items`: 登録された`Item`
- `PATCH /api/items/:id`: お気に入りまたは場所を更新した`Item`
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

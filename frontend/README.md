# 品目マスタ管理フロントエンド

要件定義書に基づく、Vue 3 + TypeScript + Vite製のフロントエンドです。バックエンドとデータベースは含みません。

## 実装範囲

- `/`・`/items`: 品目一覧、ローディング・空・エラー状態
- `/register`: 品目登録フォームとクライアントバリデーション
- モックモード: サンプルデータと`localStorage`で一覧・登録を動作確認
- APIモード: `GET /api/items`、`POST /api/items`に接続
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

登録日時は`created_at`と`createdAt`のどちらも受け付けます。POST本文は`name`、`price`、`comment`です。

## 品質確認

```bash
npm run type-check
npm run lint
npm run format:check
npm run test
npm run build
```

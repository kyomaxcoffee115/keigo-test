# API Contract

## 業務拡張API

全ての`/api`（`/api/auth/signup`、`/api/auth/login`を除く）はHttpOnlyセッションCookieを要求します。`admin`は全操作、`operator`は登録・更新・CSV取込、`viewer`は参照・CSV出力のみ実行できます。

| 領域 | エンドポイント |
| --- | --- |
| 認証 | `POST /api/auth/signup`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `PATCH /api/auth/me/avatar`, `POST /api/auth/change-password` |
| 管理 | `GET /api/admin/users`, `PATCH /api/admin/users/:id`, `POST /api/admin/users/:id/reset-password`, `GET /api/audit-logs` |
| 在庫 | `GET /api/dashboard`, `GET /api/inventory`, `GET|POST /api/stock-movements` |
| 棚卸 | `GET|POST /api/stocktakes`, `GET|PATCH /api/stocktakes/:id`, `POST /api/stocktakes/:id/complete` |
| 発注 | `GET|POST /api/suppliers`, `GET|POST /api/purchase-orders`, `POST /api/purchase-orders/:id/order`, `POST /api/purchase-orders/:id/receive`, `POST /api/purchase-orders/:id/cancel` |
| CSV | `GET /api/csv/templates/:type`, `GET /api/csv/exports/:type`, `POST /api/csv/imports/:type/preview`, `POST /api/csv/imports/:id/commit` |
| バックアップ | `GET|POST /api/admin/backups`, `GET /api/admin/backups/:name/download` |

品目CSVは`id,name,price,comment,is_favorite,reorder_point`、在庫CSVは`item_id,item_name,location_id,location_name,quantity`です。プレビューにエラーが1件でもあれば確定できず、確定は全行を単一トランザクションで処理します。

## 1. 契約の位置づけ

- 機械可読な正本: [`openapi.yaml`](openapi.yaml)
- 人向けの利用規約・補足: 本書
- 実装: `backend/src/app.ts`

APIを変更するときは、実装、OpenAPI、本書、関連テストを同じ変更単位で更新します。

## 2. 共通仕様

| 項目           | 契約                                  |
| -------------- | ------------------------------------- |
| ローカルURL    | `http://localhost:3000`               |
| フロント開発時 | Viteの`/api`プロキシ経由              |
| 形式           | JSON（204応答を除く）                 |
| 文字コード     | UTF-8                                 |
| 日時           | UTC、ISO 8601                         |
| レスポンス命名 | `snake_case`                          |
| エラー         | `{ "error": "利用者向けメッセージ" }` |

HttpOnlyセッションCookieで認証し、操作ごとにロールを確認します。CORS許可元は`FRONTEND_ORIGIN`で設定し、既定値は`http://localhost:5173`です。

HTTPステータス:

| ステータス | 意味                                 |
| ---------- | ------------------------------------ |
| 200        | 取得・更新・場所削除成功             |
| 201        | 登録成功                             |
| 204        | 品目削除成功                         |
| 400        | リクエスト、クエリ、ID、許可値が不正 |
| 404        | 対象の品目または場所が存在しない     |
| 500        | 想定外のサーバーエラー               |

## 3. 品目API

### GET /api/items

品目一覧を取得します。既定はID昇順です。

| クエリ       | 型・許可値                                     | 既定値 | 内容                           |
| ------------ | ---------------------------------------------- | ------ | ------------------------------ |
| `sort`       | `id`、`createdAt`、`name`、`price`、`location` | `id`   | ソート項目                     |
| `order`      | `asc`、`desc`                                  | `asc`  | ソート方向                     |
| `locationId` | 正の整数または`unset`                          | なし   | 場所絞り込み                   |
| `favorite`   | `true`のみ                                     | なし   | お気に入り限定                 |
| `search`     | 100文字以内                                    | 空     | 品目名・コメントの部分一致検索 |
| `page`       | 1以上の整数                                    | `1`    | ページ番号                     |
| `pageSize`   | `10`または`30`                                 | `10`   | 1ページの件数                  |

`page`または`pageSize`を指定した場合:

```json
{
  "items": [],
  "total": 0,
  "page": 1,
  "page_size": 10,
  "total_pages": 1
}
```

両方を省略した場合は、場所管理の件数集計との後方互換のため、全件の`Item[]`を返します。新しい一覧画面はページング形式を使用してください。

### POST /api/items

```json
{
  "name": "ノートパソコン",
  "price": 120000,
  "comment": "営業部用",
  "locationId": 1
}
```

- `name`: 必須、前後空白を除いた1〜100文字
- `price`: 必須、0以上の安全な整数
- `comment`: 省略時は空文字、500文字以内
- `locationId`: `null`または存在する場所ID

成功時は作成した`Item`を201で返します。

### PATCH /api/items/{itemId}

次の一方または両方を変更します。

```json
{
  "is_favorite": true,
  "location_id": 2
}
```

- `is_favorite`: boolean
- `location_id`: `null`または存在する場所ID

成功時は変更後の`Item`を返します。

### DELETE /api/items/{itemId}

品目を1件削除します。成功時は本文なしの204を返します。

### Itemレスポンス

```json
{
  "id": 1,
  "name": "ノートパソコン",
  "price": 120000,
  "comment": "営業部用",
  "created_at": "2026-08-09T00:00:00.000Z",
  "is_favorite": true,
  "location_id": 1
}
```

## 4. 場所API

### GET /api/locations

場所を名前昇順、同名時ID昇順で返します。

### POST /api/locations

```json
{
  "name": "東京倉庫",
  "genre": "warehouse",
  "icon": "box"
}
```

- `name`: 必須、重複不可、前後空白を除いた1〜50文字
- `genre`: 省略時`other`
- `icon`: 省略時`pin`

### PATCH /api/locations/{locationId}

場所マスターを更新します。現在の契約では3項目すべてを送信します。

```json
{
  "name": "本社オフィス",
  "genre": "office",
  "icon": "office"
}
```

ジャンル許可値は`office`、`warehouse`、`shelf`、`store`、`other`です。アイコン許可値は`office`、`box`、`shelf`、`store`、`pin`です。

### DELETE /api/locations/{locationId}

紐づく品目を未設定にして削除:

```json
{ "action": "unset" }
```

紐づく品目を別の場所へ移動して削除:

```json
{ "action": "move", "target_location_id": 2 }
```

削除する場所自身は移動先に指定できません。品目更新と場所削除は1トランザクションです。

```json
{ "affected_item_count": 3 }
```

### Locationレスポンス

```json
{
  "id": 1,
  "name": "東京倉庫",
  "genre": "warehouse",
  "icon": "box",
  "created_at": "2026-08-09T00:00:00.000Z"
}
```

## 5. 互換性方針

- 既存フィールドの意味・型を変える変更は破壊的変更として扱います。
- フィールド追加は、既存クライアントが無視できる場合に限り互換変更とします。
- 列挙値を追加するときは、フロントのフォールバック表示も同時に追加します。
- フロントはレスポンスの`snake_case`を内部の`camelCase`へ変換します。
- APIの入力は移行互換のため一部`camelCase`も受け付けますが、OpenAPIに記載した形式を優先します。

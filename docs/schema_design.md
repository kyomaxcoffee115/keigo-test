# Database Schema Design

## 1. 概要

シネ求管理システムは、1つのSQLiteファイル内で品目と場所マスターを管理します。

- 既定のDBファイル: `backend/data/items.sqlite`
- 接続実装: Node.js標準の`node:sqlite`
- 外部キー: 有効（`PRAGMA foreign_keys = ON`）
- ジャーナル: WAL（ファイルDBのみ）
- 日時: UTCのISO 8601文字列
- マイグレーション: `schema_migrations`で適用済みバージョンを管理

環境変数`DATABASE_PATH`を指定すると、DBファイルの保存先を変更できます。

## 2. ER図

```text
locations (1) ───────────< (0..N) items
    id                         location_id
```

`items.location_id`は任意です。場所が設定されていない品目は`NULL`を保持します。

## 3. テーブル

### schema_migrations

| カラム       | SQLite型 | 制約                      | 用途                         |
| ------------ | -------- | ------------------------- | ---------------------------- |
| `version`    | INTEGER  | PRIMARY KEY               | 適用済みマイグレーション番号 |
| `applied_at` | TEXT     | NOT NULL、UTC日時の既定値 | 適用日時                     |

適用済みバージョンを再実行しません。各マイグレーションは`BEGIN IMMEDIATE`から`COMMIT`までを1トランザクションとして適用します。

### locations

| カラム       | SQLite型 | 制約                                             | 用途                   |
| ------------ | -------- | ------------------------------------------------ | ---------------------- |
| `id`         | INTEGER  | PRIMARY KEY AUTOINCREMENT                        | 場所ID                 |
| `name`       | TEXT     | NOT NULL、NOCASE UNIQUE、1〜50文字、前後空白不可 | 場所名                 |
| `genre`      | TEXT     | NOT NULL、既定値`other`                          | 場所ジャンル           |
| `icon`       | TEXT     | NOT NULL、既定値`pin`                            | 画面表示用アイコンキー |
| `created_at` | TEXT     | NOT NULL、UTC日時の既定値                        | 登録日時               |

`genre`の許可値:

| 値          | 画面表示         |
| ----------- | ---------------- |
| `office`    | オフィス・執務室 |
| `warehouse` | 倉庫             |
| `shelf`     | 棚・収納         |
| `store`     | 店舗・施設       |
| `other`     | その他           |

`icon`の許可値:

| 値       | 表示 |
| -------- | ---- |
| `office` | 🏢   |
| `box`    | 📦   |
| `shelf`  | 🗄️   |
| `store`  | 🏬   |
| `pin`    | 📍   |

### items

| カラム        | SQLite型 | 制約                                | 用途       |
| ------------- | -------- | ----------------------------------- | ---------- |
| `id`          | INTEGER  | PRIMARY KEY AUTOINCREMENT           | 品目ID     |
| `name`        | TEXT     | NOT NULL、1〜100文字、前後空白不可  | 品目名     |
| `price`       | INTEGER  | NOT NULL、0以上                     | 金額（円） |
| `comment`     | TEXT     | NOT NULL、既定値空文字、500文字以内 | コメント   |
| `is_favorite` | INTEGER  | NOT NULL、`0`または`1`              | お気に入り |
| `location_id` | INTEGER  | NULL可、`locations.id`への外部キー  | 場所ID     |
| `created_at`  | TEXT     | NOT NULL、UTC日時の既定値           | 登録日時   |

外部キーは`ON DELETE SET NULL`です。場所削除APIでは、削除前に対象品目を未設定または指定場所へ更新し、更新と削除を同じトランザクションで実行します。

## 4. インデックスと取得順

| インデックス              | 対象                | 用途                   |
| ------------------------- | ------------------- | ---------------------- |
| SQLite主キーインデックス  | `items.id`          | ID検索、既定のID昇順   |
| `items_location_id_index` | `items.location_id` | 場所絞り込み、一括移動 |
| `items_created_at_index`  | `items.created_at`  | 登録日時ソート         |
| SQLite UNIQUEインデックス | `locations.name`    | 場所名重複防止         |

テーブルの物理行順には依存しません。取得順はAPIの`ORDER BY`で必ず指定し、既定は`items.id ASC`です。同値時は`items.id ASC`を第2ソート条件にします。

## 5. マイグレーション履歴

| バージョン | 内容                                                                                |
| ---------- | ----------------------------------------------------------------------------------- |
| 1          | `items`、`locations`、基本インデックスを作成                                        |
| 2          | `locations.genre`と`locations.icon`を追加し、既存の倉庫・オフィス・棚へ初期値を設定 |
| 3          | 認証、在庫、棚卸、発注、CSV、監査テーブルとアーカイブ列を追加                         |
| 4          | `users.avatar_key`を追加し、ユーザーごとの動物アイコンを保存                          |
| 5          | 動物アイコンの許可値へ`chicken`（にわとり）を追加                                    |

マイグレーションの正本は`backend/src/database.ts`です。スキーマ変更時は、既存バージョンを書き換えず、新しい連番を追加します。

## 6. 初期データとバックアップ

`npm run db:setup`は、品目と場所が両方空の場合に限り`docs/sample-data.csv`から50品目と3場所を投入します。既存データがある場合は投入をスキップします。

`npm run db:sample`は既存データを保持し、固定のサンプル識別子を使って、場所・品目・ユーザー・在庫・履歴・棚卸・仕入先・発注・入荷・CSV取込・監査ログを追加します。同じデータが存在するか確認してから追加または更新するため、再実行しても重複しません。

バックアップは、バックエンド停止後に次を一組としてコピーします。

- `items.sqlite`
- `items.sqlite-wal`（存在する場合）
- `items.sqlite-shm`（存在する場合）

DB、WAL、SHMファイルはGit管理しません。

## 7. 業務拡張（migration 3）

| 区分 | テーブル | 役割 |
| --- | --- | --- |
| 認証 | `users`, `sessions` | 利用申請、権限、状態、動物アイコン、12時間セッション |
| 監査 | `audit_logs` | 操作者・対象・操作概要を保存 |
| 在庫 | `inventory_balances`, `stock_movements` | 品目×場所の残数と不変の入出庫履歴 |
| 棚卸 | `stocktakes`, `stocktake_lines` | 帳簿数・実数・確定差異 |
| 発注 | `suppliers`, `purchase_orders`, `purchase_order_lines`, `purchase_receipts` | 仕入先、発注、部分入荷 |
| CSV | `csv_imports` | 1時間有効・一回限りの取込プレビュー |

`inventory_balances`は`(item_id, location_id)`を主キーとし、数量は0以上の整数です。残高変更と`stock_movements`の記録は同一トランザクションで行います。migration 3で設定済み品目を対応場所の数量1・`opening`履歴へ移行します。`items`と`locations`には`archived_at`を追加し、履歴が存在するデータはアーカイブします。

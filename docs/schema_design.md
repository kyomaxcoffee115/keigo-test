# CINEGU データベース設計

## 1. 方針

開発ではNode.js標準SQLite、本番ではCloudflare D1を使用する。両環境で使えるSQLite SQL、外部キー、CHECK制約、トランザクションだけを採用する。日時はUTC ISO 8601文字列、金額は円の整数、識別子は整数主キーと業務用コードを分けて保存する。

機材は数量を持たない`assets`で管理する。`asset_code`は`CG-000001`形式で、内部IDから生成する不変の一意値である。

## 2. 主要関連

```text
users ─< user_roles >─ roles
roles ─< role_permissions >─ permissions
users ─< user_departments >─ departments ─< departments
users ─< access_requests
users ─< sessions / login_attempts / audit_logs / saved_searches
categories ─< classification_rules ─< assets
locations ─< locations
assets ─< asset_relations >─ assets
assets ─< asset_movements / maintenance_records / incidents
projects ─< reservations ─< reservation_assets >─ assets
locations ─< stocktakes ─< stocktake_expected_assets / stocktake_scans
departments ─< budgets ─< budget_ledger
budgets ─< purchase_requests ─< planned_assets
purchase_requests ─< approvals / purchase_orders ─< receipts >─ assets
suppliers ─< purchase_requests / purchase_orders
```

## 3. テーブル

| 領域       | テーブル                                                                                                                                  | 役割                                                   |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| 共通       | `schema_migrations`, `idempotency_records`, `saved_searches`                                                                              | マイグレーション、状態変更の重複防止、利用者別検索条件 |
| 認証・組織 | `users`, `roles`, `user_roles`, `permissions`, `role_permissions`, `user_permissions`, `user_departments`, `access_requests`, `sessions`, `login_attempts` | 認証、権限、複数所属、変更申請、セッション、試行制限 |
| 機材       | `assets`, `asset_relations`, `categories`, `classification_rules`                                                                         | 個体、親子、分類                                       |
| 場所・履歴 | `locations`, `asset_movements`, `label_print_logs`, `audit_logs`                                                                          | 場所、変更不能な業務履歴                               |
| 貸出       | `projects`, `reservations`, `reservation_assets`, `checkout_inspections`, `return_inspections`                                            | 案件、予約、持出・返却確認                             |
| 棚卸       | `stocktakes`, `stocktake_expected_assets`, `stocktake_scans`, `discrepancies`                                                             | 場所棚卸と差異解消                                     |
| 購買       | `departments`, `budgets`, `budget_ledger`, `suppliers`, `purchase_requests`, `planned_assets`, `approvals`, `purchase_orders`, `receipts` | 予算から個体入荷まで                                   |
| 保守       | `maintenance_records`, `incidents`                                                                                                        | 点検、修理、破損、紛失                                 |
| 通知       | `notifications`, `notification_settings`                                                                                                  | アプリ内通知と重複抑止                                 |

## 4. 必須制約

- `assets.asset_code`、`locations.location_code`、`projects.project_code`は一意。
- 数量、在庫残数、入庫数、出庫数の列は作らない。
- `assets.parent`は`asset_relations`で管理し、子は同時に一親だけに所属する。循環はサービス層で拒否する。
- アーカイブは`archived_at`で表し、履歴から参照される行を削除しない。
- `version`を持つ編集対象は更新時に一致確認し、競合は409とする。
- `asset_movements`、`audit_logs`、`budget_ledger`、`checkout_inspections`、`stocktake_scans`、`return_inspections`は通常APIで更新・削除しない。
- 予約重複、移動、返却、棚卸確定、承認、入荷はトランザクションで処理する。
- `planned_assets`は導入前の個体候補であり数量を持たない。検品合格した各行だけが一つの`assets`へ対応する。
- `budget_ledger`は追記専用とし、承認で`reserve`、入荷で同額の`release`と`spend`、最終入荷で未使用予約額の`release`を記録する。
- `departments`は本部・部門・チームの階層を表し、`user_departments`で一人の複数所属と一つの主所属を管理する。
- `roles`は職責表示、`permissions`はAPIの閲覧・設定・承認・実施可否に使用する。変更希望は`access_requests`へ記録し、申請だけでは権限を変更しない。

## 5. 状態

| 対象     | 状態                                                                                |
| -------- | ----------------------------------------------------------------------------------- |
| 機材     | `available`, `checked_out`, `maintenance`, `damaged`, `lost`, `retired`, `disposed` |
| 予約     | `draft`, `reserved`, `checked_out`, `returned`, `cancelled`, `overdue`              |
| 棚卸     | `draft`, `in_progress`, `resolving`, `completed`, `cancelled`                       |
| 導入申請 | `draft`, `submitted`, `approved`, `rejected`, `cancelled`                           |
| 発注     | `draft`, `ordered`, `partially_received`, `received`, `cancelled`                   |

## 6. インデックス

機材コード、製造番号、現在地、状態、カテゴリ、予約期間、移動日時、監査日時、通知未読、予算・発注状態へインデックスを作成する。検索・一覧は必ずページングする。
# SaaSテナント分離（v1.1設計追補）

## 分離境界

`tenants`を企業の論理的な隔離単位とする。業務データを持つ全テーブルは`tenant_id`を持ち、APIはリクエスト値ではなく認証済みセッションから得た企業IDだけで検索・更新する。ロール定義、権限定義、スキーママイグレーションだけはプラットフォーム共通データである。

- `users.email`は全体で一意、利用者は1企業だけに所属する。
- `assets.qr_token`は128bit（16バイト）以上のランダム値で、QRは`tenant_code`とトークンを含む。別企業のQRは404として扱う。
- `trial`は作成から14日で失効する。`active`、`suspended`、`cancelled`への変更は運営者だけが行う。
- `platform_users`と`platform_sessions`は企業利用者のセッションと完全に分離する。

既存CINEGUデータは初期`cinegu`テナントに紐付ける。12〜19番マイグレーションで、表示コードの一意制約を企業単位へ変更し、ユーザー、機材、場所、案件、予約、棚卸、購買、保守、通知、監査、セッション、冪等レコードの`tenant_id`を必須化する。子・履歴テーブルは`(tenant_id, id)`の複合外部キーで別企業の親を参照できない。

`user_roles`は`(tenant_id,user_id)`を主キーとして1ユーザー1ロールをDBでも保証する。`users.email`のみ全企業で一意とし、機材ID、場所コード、案件コード、カテゴリ名、部門コード、仕入先名は企業内一意とする。

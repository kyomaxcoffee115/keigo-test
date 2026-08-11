# CINEGU API契約

## 共通

- ベースパスは`/api/v1`。
- JSONは`snake_case`。日時はUTC ISO 8601、金額は円整数。
- 一覧は`{ items, page, page_size, total, total_pages }`を返す。
- エラーは`{ "error": { "code": "VALIDATION_ERROR", "message": "...", "fields": {} } }`を返す。
- 認証はHttpOnly Cookie。変更APIはOrigin検証とロール認可を行う。
- `version`を受ける編集APIは不一致時に409を返す。
- 移動、返却、棚卸確定、承認、入荷、保守・事故の状態変更は`Idempotency-Key`を必須とする。

## リソース

| 領域       | API                                                                                                   |
| ---------- | ----------------------------------------------------------------------------------------------------- |
| 認証       | `/auth/login`, `/auth/logout`, `/auth/me`, `/auth/profile`, `/auth/password`, `/auth/access-requests` |
| 管理       | `/admin/users`, `/admin/sessions`, `/admin/departments`, `/admin/access-requests`                     |
| 機材       | `/assets`, `/asset-relations`, `/categories`, `/classification-rules`, `/labels`                      |
| 場所・移動 | `/locations`, `/movements`                                                                            |
| 案件・貸出 | `/projects`, `/reservations`, `/reservations/{reservationId}/assets`, `/checkouts`, `/returns`        |
| 棚卸       | `/stocktakes`                                                                                         |
| 購買       | `/departments`, `/budgets`, `/suppliers`, `/purchase-requests`, `/purchase-orders`, `/receipts`       |
| 保守・運用 | `/maintenance`, `/incidents`, `/notifications`, `/dashboard`, `/search`, `/reports`, `/audit-logs`    |

OpenAPI仕様を機械可読な正本とし、各APIの入力・成功応答・エラー応答を実装前に`openapi.yaml`へ定義する。

QRラベルは企業コードと不透明トークンを含むURLでログイン必須のViewerを開く。`GET /assets/by-qr/{tenant_code}/{token}`はログイン中企業と一致する個体だけを返し、不一致は404とする。`/labels/print`は実際に印刷ダイアログを開く直前に呼び出し、個体ごとの印刷者・印刷日時を追記する。

## SaaS公開API（v1.1）

| API | 用途 |
| --- | --- |
| `POST /public/tenants/sign-up` | 企業名・企業コード・管理者メール・パスワードで14日試用を作成する。メール認証前はログイン不可。 |
| `POST /public/email-verifications/confirm` | ハッシュ保存された24時間期限トークンでメールを認証する。 |
| `POST /platform/bootstrap` | Worker Secretによる一度限りの運営者初期化。公開運用後は使わない。 |
| `POST /platform/auth/login` | 企業利用者と分離した運営者ログイン。 |
| `GET /platform/tenants` | 運営者用の企業一覧・利用量表示。 |
| `PATCH /platform/tenants/{id}` | 運営者による`active`・`suspended`・`cancelled`への状態変更。停止時は企業セッションを失効する。 |

すべての通常APIは、Cookieセッションから導出した`tenant_id`で必ず対象を絞る。本文、URL、QRに含まれる企業IDで切り替えるAPIは設けない。

## 持出・返却の確定操作

- `GET /reservations/{reservationId}/assets`は、予約内の各個体と`checked_out_at`・`returned_at`を返す。持出・返却アプリはこれを使い、未持出・持出中・返却済みを個体単位で表示する。
- `POST /checkouts`は予約済みまたは一部持出中の予約に対し、QRで読んだ個体だけを持出確定できる。未読取の予定個体は持出候補として残る。
- `POST /returns`は読み取った個体をまとめて検品する。返却場所と状態は個体ごとに記録でき、一括設定を各個体へ適用できる。返却済みではない持出個体が0件になった予約は`returned`となり、持出中の予約一覧から除外する。

## 購買・予算の確定操作

- `POST /suppliers`は購買管理権限を持つ利用者が、仕入先名、担当者名、連絡先、住所、備考を登録する。仕入先名は大文字・小文字を区別せず一意とする。
- 導入申請の`planned_assets`は数量を持たず、導入予定の機材を一個体につき一行送る。サーバーは各行の見積額を合計して申請見積額を確定する。
- `POST /purchase-requests/{requestId}/decision`は承認時に承認額を予算台帳へ予約し、却下時は予約しない。予算残額超過は409で拒否する。
- `POST /purchase-orders`は承認済み申請だけを対象とし、承認額超過と同一申請への二重発注を409で拒否する。
- `POST /receipts`は予定個体を一個ずつ検品する。合格時だけ機材IDを発行して初期場所へ登録し、予算予約を使用実績へ振り替える。不合格時は機材を作成しない。
- 最終個体の検品時に未使用の予約額を解放する。承認と入荷は`Idempotency-Key`で再送を安全に扱う。

## 保守・事故の確定操作

- `POST /maintenance`は利用可能または破損状態の個体を修理・点検中へ変更し、搬出履歴を残す。未完了の保守記録がある個体は二重に搬出できない。
- `POST /maintenance/{maintenanceId}/complete`は処置内容、実費、返却場所を記録し、機材を利用可能状態へ戻す。
- `POST /incidents`は一般利用者も報告できる。破損は`damaged`、紛失・盗難は`lost`へ状態を更新し、発見は指定場所へ復帰して`available`へ戻す。
- `GET /maintenance/alerts`は保証・保険・点検期限の30日前まで、および破損・紛失・修理中の個体を返す。

## 運用・レポート

- `GET /assets`は`query`、`status`、`category_id`で絞り込み、`sort`（`asset_code_asc`、`asset_code_desc`、`name_asc`、`name_desc`、`category_asc`、`location_asc`、`status_asc`）で並び替えできる。`page`と`page_size`でページングする。

- `GET /dashboard`は期限超過の返却、未解消棚卸差異、保守中、破損・紛失、期限接近、未読通知と予算残額を集約する。
- `GET /notifications`はログイン中の本人の通知だけを返し、`POST /notifications/{notificationId}/read`で既読にする。
- `POST /notifications/refresh`はローカル開発・運用向けの返却期限通知生成であり、D1工程では同じサービスをCronから実行する。
- `GET /search?q=`は機材、案件、場所を横断検索する。`GET /reports/assets.csv`は権限を持つ利用者へExcelで扱えるUTF-8 BOM付きCSVを返す。
- `GET /reports/budgets`、`/reports/maintenance-costs`、`/reports/stocktakes`は業務集計を返す。各`.csv`エンドポイントは同じ集計をCSVで出力する。

## システム管理とバックアップ

- ユーザーは必ず一つのロールを持つ。新規利用者は`POST /admin/invitations`で単一の`role`とメールアドレスを指定して招待し、本人のメール認証とパスワード設定後に利用開始する。旧`POST /admin/users`は410で拒否する。ロール変更希望の承認時は既存ロールを置き換える。
- 本人は`PATCH /auth/profile`で表示名を変更し、`POST /auth/password`で現在のパスワードを確認してからパスワードを変更できる。変更時は全セッションを失効する。
- 本人は`POST /auth/access-requests`でロール・権限変更希望を理由付きで申請し、`GET /auth/access-requests`で状態を確認する。申請だけでは権限を変更しない。
- 管理者は`PATCH /admin/users/{userId}`で利用者を有効化・停止できる。停止時はその利用者の有効なセッションをすべて失効し、自分自身と最後の有効管理者は停止できない。
- 組織は本部・部門・チームの階層とし、ユーザーは複数所属と一つの主所属を持てる。部門設定は購買APIではなく`/admin/departments`で管理する。
- 管理者は`/admin/sessions`で有効セッションを確認し、個別に強制失効できる。監査閲覧者と管理者は`/reports/audit-logs`を参照でき、`actor_user_id`、`action`、`from`、`to`（UTC ISO日時）で絞り込める。
- SQLiteバックアップは`npm run db:backup --workspace backend -- --output <path>`、復元は`npm run db:restore --workspace backend -- --source <path> --confirm RESTORE`で行う。復元時は既存DBの事前バックアップを自動作成する。

## オフライン閲覧

- Service Workerは閲覧済みの`/assets/by-code/{assetCode}`と`/my-reservations`だけを端末に保持し、通信断中は保存済み情報だけを返す。
- 通信断中の更新APIは実行しない。ログアウト時には機材詳細・自分の予定の端末キャッシュを削除する。

## 保存検索

- `GET /saved-searches`、`POST /saved-searches`、`DELETE /saved-searches/{searchId}`で利用者本人の機材検索条件だけを管理する。保存対象は検索語と機材状態で、他ユーザーの条件は参照・変更できない。

# CINEGU Equipment Control

> 高価な撮影機材を「数量」ではなく「一個体」として追跡し、所在・予約・返却・棚卸・購買・予算・保守を一つの業務フローにまとめる機材管理SaaS。

[![Version](https://img.shields.io/badge/version-1.0.0-f5a43b)](#リリース状態)
[![Vue](https://img.shields.io/badge/Vue-3.5.40-42b883)](#技術スタック)
[![Hono](https://img.shields.io/badge/Hono-4.12.32-e36002)](#技術スタック)
[![Cloudflare](https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1-f38020)](#技術スタック)

## CINEGUが解決すること

撮影会社では、同じ型番のカメラやレンズを複数保有していても、購入価格、製造番号、現在地、予約、故障歴は一台ごとに異なります。表計算や数量中心の在庫ソフトでは、次のような問いに正確かつ即座に答えることが困難です。

- そのカメラは今どこにあり、誰が、どの案件で使用しているか
- 本体と一緒に返却されるべきバッテリー、ケーブル、ケースは揃っているか
- 同じ機材が同じ期間に二重予約されていないか
- 棚にあるべき機材と、実際にQRで確認した機材の差は何か
- 導入申請、承認、発注、検品、購入実績が予算残額と整合しているか
- 故障、紛失、修理、移動、編集を、いつ誰が行ったか

CINEGUはすべての機材へ不変の`CG-000001`形式のIDを発行し、機材のライフサイクル全体を個体単位で記録します。数量カラムや在庫残数に依存しないため、「同じ製品が3台ある」場合も3つの独立した履歴として扱えます。

## 対応できる運用

次のような企業・組織を主な対象にしています。

- カメラ、レンズ、照明、音響、特機、ケーブルなど高価な機材を扱う撮影会社
- 複数拠点、複数部門、複数チームを横断して機材を共用する組織
- 撮影案件ごとに予約、持出、部分返却、返却検品を行う現場
- 本体と付属品を親子関係で管理したいレンタル・制作・放送事業者
- 場所単位の棚卸をスマートフォンのQR読取で実施したい組織
- 機材導入の申請から予算予約、発注、分納、検品までを一貫管理したい企業
- 操作履歴、セッション、権限、監査レポートが必要な中規模以上の会社
- 一つのサービスを複数企業へ提供し、企業ごとにデータを分離したいSaaS運営者

一方、数量だけを高速に増減する消耗品管理、会計仕訳・請求・支払、GPS追跡、通信切断中の更新には適していません。詳しい対象範囲は[要件定義書](docs/要件定義書.md)を参照してください。

## 製品の特徴

### 1機材 = 1不変ID

- 機材ID、製造番号、メーカー、型番、取得額、保証期限、状態、現在地を個体ごとに保持
- 同一型番を複数導入しても、予定個体・検品・ラベル・履歴を一個ずつ記録
- 履歴のある機材は削除せず、利用終了・廃棄・アーカイブとして保持
- 編集は`version`による楽観ロックを使い、同時更新の上書きを防止

### 現場で完結するQR運用

- スマートフォンのブラウザカメラからQRを連続読取
- 企業コードと128bit以上の不透明トークンをQRへ格納
- 持出では読取と同時に個体を確定し、未持出の予約機材を表示
- 返却では状態と返却場所を個別または一括設定し、部分返却にも対応
- 単票・複数選択のA4ラベル印刷と印刷履歴を記録

### 所在と親子機材を同時に追跡

- 拠点、建物、部屋、棚を階層的な場所として管理
- カメラ本体、バッテリー、ケースなどを親子として可視化
- 子機材にも独立したIDを割り当て、単独移動や不足を追跡
- 恒久移動、持出、返却、修理搬出、紛失、廃棄を履歴として記録

### 現場と管理部門をつなぐ業務フロー

- 案件・予約からQR持出、部分返却、破損・欠品記録までを接続
- 場所別棚卸で確認済み、未確認、別場所、未登録、重複読取を判定
- 導入申請、承認、予算予約、発注、分納、検品、機材ID発行を接続
- 修理・点検・破損・紛失・発見と機材状態を同期

### 複数企業向けSaaS

- 共通URL、共有D1、企業単位の論理分離
- すべての業務APIをCookieセッション由来の`tenant_id`で制限
- 子・履歴テーブルも複合外部キーで企業をまたぐ参照をDBレベルで拒否
- 14日間の試用企業登録、メール認証、企業停止・再有効化
- 企業管理者と、企業横断のプラットフォーム運営者を別アカウント・別セッションで管理

## 主な機能

| 領域       | 提供する機能                                                                           |
| ---------- | -------------------------------------------------------------------------------------- |
| 機材台帳   | 個体登録・編集・検索、カード／リスト切替、並べ替え、カテゴリ絞り込み、詳細タイムライン |
| 親子機材   | 親子関係の表示、単一親・循環防止、候補選択、QRを使った対象特定                         |
| カテゴリ   | 優先順位付き分類ルール、未分類、手動分類、カテゴリ別カード背景                         |
| 場所・移動 | 階層場所、現在地、恒久移動、修理搬出、追記型移動履歴                                   |
| 案件・予約 | 案件コード生成、予約カレンダー、親子・予約・保守期間の競合防止                         |
| 持出       | 予約選択、QR即時確定、読取済み名称、未持出候補、一部持出                               |
| 返却       | 持出中予約の選択、QR検品、状態・返却場所の一括設定、部分返却、完了判定                 |
| 棚卸       | 場所別開始、予定個体固定、連続QR読取、5種判定、差異解消、確定後の変更拒否              |
| QR・ラベル | ブラウザカメラ読取、手入力、単票・一括A4印刷、印刷履歴                                 |
| 購買       | 仕入先、個体別導入申請、承認・却下、発注、分納、入荷検品                               |
| 予算       | 年度・部門・案件別予算、予約額・使用額・残額、過年度比較パラメータ                     |
| 保守・事故 | 修理、点検、実費、破損、紛失、盗難、発見、保証・保険・点検期限アラート                 |
| 運用       | 会社ダッシュボード、通知、横断検索、保存検索、CSV、集計レポート                        |
| ユーザー   | 1ユーザー1ロール、複数部門所属、表示名・パスワード変更、権限変更希望                   |
| 管理・監査 | メール招待、停止、セッション強制失効、操作・利用者・期間による監査ログ検索             |
| オフライン | 閲覧済み機材詳細と自分の予定だけを読取専用キャッシュ、ログアウト時削除                 |
| SaaS運営   | セルフ登録、メール認証、試用期限、企業一覧、利用量、停止・有効化                       |

## 主要な業務フロー

### 予約から返却まで

```mermaid
flowchart LR
  P[撮影案件] --> R[機材を個体予約]
  R --> C{競合確認}
  C -->|問題なし| O[QRで持出]
  C -->|重複・修理中| X[予約を拒否]
  O --> U[撮影・一時移動]
  U --> I[QRで返却検品]
  I --> D{不足・破損}
  D -->|あり| A[事故・未返却を記録]
  D -->|なし| B[返却場所へ移動]
  A --> B
  B --> F[全個体返却で予約完了]
```

### 導入申請から資産化まで

```mermaid
flowchart LR
  A[個体別導入申請] --> B[予算残額確認]
  B --> C[購買・承認者が承認]
  C --> D[予算を予約]
  D --> E[発注]
  E --> F[個体ごとに入荷・検品]
  F -->|合格| G[機材IDとQRを発行]
  F -->|不合格| H[機材を作成しない]
  G --> I[購入実績へ振替]
```

## システム構成

```mermaid
flowchart TB
  subgraph Client[利用端末]
    PC[PCブラウザ]
    SP[スマートフォンブラウザ<br/>QRカメラ]
    SW[Service Worker<br/>限定オフライン閲覧]
  end

  subgraph Cloudflare[本番環境]
    VIEW[Vue 3 Viewer<br/>静的アセット]
    API[Hono API<br/>Cloudflare Worker]
    D1[(Cloudflare D1<br/>共有マルチテナントDB)]
  end

  MAIL[Resend<br/>認証・招待メール]

  PC --> VIEW
  SP --> VIEW
  VIEW <--> SW
  VIEW -->|/api/v1・HttpOnly Cookie| API
  API -->|parameterized SQL| D1
  API -->|HTTPS API| MAIL
```

ローカル開発では、同じViewerとHonoのNode.jsアダプターを使い、D1の代わりにNode.js標準SQLiteを使用します。

```text
開発: ブラウザ → Vite :5173 → Hono :3000 → backend/data/cinegu.sqlite
本番: ブラウザ → Cloudflare Worker/Assets → Hono → D1
```

## データ階層

```mermaid
flowchart TD
  T[企業 Tenant]
  T --> U[ユーザー]
  T --> O[組織]
  O --> HQ[本部]
  HQ --> DP[部門]
  DP --> TM[チーム]
  U <-->|複数所属・主所属1つ| O

  T --> L[場所]
  L --> SITE[拠点]
  SITE --> BUILD[建物]
  BUILD --> ROOM[部屋]
  ROOM --> SHELF[棚]

  T --> A[機材個体]
  A --> PA[親機材]
  PA --> CA[子機材<br/>独立ID]
  A --> MV[移動・状態履歴]
  A --> RS[予約・持出・返却]
  A --> ST[棚卸]
  A --> MT[保守・事故]

  T --> BG[予算]
  BG --> PR[導入申請]
  PR --> PO[発注]
  PO --> RC[個体別入荷・検品]
  RC --> A
```

## ロールと権限

企業ユーザーは必ず一つの基本ロールを持ちます。必要な例外権限は個別付与でき、利用者自身は変更理由付きの申請だけを行います。

| ロール                 | 主な責務                                                   |
| ---------------------- | ---------------------------------------------------------- |
| 管理者                 | ユーザー、組織、権限、セッション、カテゴリ、分類、全体設定 |
| 機材管理者             | 機材、場所、移動、予約、持出・返却、棚卸、保守、ラベル     |
| 購買・承認者           | 仕入先、予算、導入申請の承認、発注、入荷、購入実績         |
| 一般利用者             | 機材閲覧、自分の予約、持出・返却、事故報告                 |
| 監査閲覧者             | 機材・予約・棚卸・購買・保守・監査レポートの参照           |
| プラットフォーム運営者 | 企業横断の契約状態、試用期限、利用量、停止・再有効化       |

## 技術スタック

| レイヤー   | 技術                          | 用途                                 |
| ---------- | ----------------------------- | ------------------------------------ |
| Viewer     | Vue 3.5.40 + TypeScript 7.0.2 | レスポンシブ業務画面                 |
| Build      | Vite 8.1.5                    | 開発サーバーと本番ビルド             |
| API        | Hono 4.12.32 + TypeScript     | Node.js／Workers共通のHTTP API       |
| Local DB   | Node.js標準SQLite             | ローカル開発、テスト、復旧確認       |
| Production | Cloudflare Workers + D1       | エッジ実行、静的配信、共有テナントDB |
| QR         | `html5-qrcode` + `qrcode`     | カメラ読取とラベル用QR生成           |
| Mail       | Resend                        | セルフ登録、メール認証、ユーザー招待 |
| Offline    | Service Worker + Cache API    | 限定的な読取専用キャッシュ           |
| Test       | Vitest + Playwright           | 単体、API、DB、主要画面フロー        |
| Contract   | OpenAPI 3.2.0                 | APIの機械可読な正本                  |

依存関係は`package-lock.json`で固定しています。Node.js `24.15.0`、npm `12.0.1`を使用してください。

## 外部システムとの連携

### Cloudflare

- WorkersがAPIとViewerを同一Originで配信
- D1が本番業務データを保持
- D1 Time Travelと論理エクスポートを復旧に利用
- Worker SecretでメールAPIキーなどの秘密値を管理

### Resend

- 企業管理者のメール認証
- 企業内ユーザーの招待
- 認証トークンは期限付きで、DBにはハッシュだけを保存

`onboarding@resend.dev`はResendアカウント所有者宛てのテスト用途に制限されます。第三者へ提供する本番SaaSでは、独自ドメインをResendで認証してください。

### ブラウザ標準機能

- MediaDevices経由のカメラ入力
- 印刷CSSとブラウザ印刷ダイアログ
- Service Worker／Cache API
- HttpOnly・Secure・SameSite Cookie

## リポジトリ構成

```text
keigo-test/
├── viewer/                         # Vue 3の利用者・運営者画面
│   ├── public/sw.js                # 読取専用オフラインキャッシュ
│   ├── e2e/                        # Playwright E2Eテスト
│   └── src/
│       ├── App.vue                 # 認証、画面切替、アプリ全体シェル
│       ├── appCatalog.ts           # サイドメニューとアプリ権限定義
│       ├── *Panel.vue              # 各業務アプリ
│       ├── QrScanner.vue           # カメラ・手入力QRスキャナー
│       ├── api.ts                  # APIクライアント
│       └── styles.css              # ダークUI、レスポンシブ、印刷
├── backend/                        # Hono API、DB、運用CLI
│   ├── migrations/001...019.sql    # SQLite/D1共通の番号付き変更履歴
│   ├── src/
│   │   ├── app.ts                  # ローカルSQLite版API
│   │   ├── worker.ts               # 本番Workerのエントリーポイント
│   │   ├── worker*.ts              # D1版の領域別API
│   │   ├── *Routes.ts              # SQLite版の領域別API
│   │   ├── database.ts             # SQLite接続とマイグレーション
│   │   ├── seed*.ts                # 基本・大企業向けサンプルデータ
│   │   └── *Database.ts            # バックアップ・復元CLI
│   ├── wrangler.toml.example       # 新環境用Cloudflare設定例
│   └── package.json                # Backendコマンド
├── docs/                           # 要件・設計・契約・運用の正本
├── DEVELOPMENT_CONVENTIONS.md      # 開発規約のルートコピー
├── package.json                    # npm workspacesと共通コマンド
├── package-lock.json               # 固定依存関係
└── README.md                       # この文書
```

### Viewerの主要部品

| ファイル                                            | 役割                                       |
| --------------------------------------------------- | ------------------------------------------ |
| `AppCatalogView.vue` / `SideMenu.vue`               | 利用可能な業務アプリ一覧と切替             |
| `AssetManagementPanel.vue` / `AssetDetailModal.vue` | 機材登録・編集、親子設定、詳細履歴         |
| `ReservationPanel.vue`                              | 案件、予約、カレンダー、競合表示           |
| `CheckoutPanel.vue` / `ReturnPanel.vue`             | QR持出、返却検品、一括設定                 |
| `WorkflowPanel.vue`                                 | 場所移動と棚卸                             |
| `LabelPrintView.vue`                                | QRラベルのプレビューとA4印刷               |
| `ProcurementPanel.vue`                              | 仕入先、導入申請、承認、発注、入荷、予算   |
| `MaintenancePanel.vue`                              | 修理、点検、破損、紛失・発見               |
| `OperationsPanel.vue` / `ReportsPanel.vue`          | ダッシュボード、通知、検索、CSV、集計      |
| `AdminPanel.vue` / `UserProfilePanel.vue`           | ユーザー・部門・監査・セッションと本人設定 |
| `PlatformConsole.vue`                               | SaaS運営者向け企業管理                     |

### Backendの主要部品

| ファイル                                      | 役割                                           |
| --------------------------------------------- | ---------------------------------------------- |
| `workerAuth.ts` / `auth.ts`                   | Cookie認証、パスワード、ログイン制限、認可     |
| `workerSaas.ts`                               | 企業登録、メール認証、招待、試用、運営者API    |
| `workerAdmin.ts`                              | ユーザー、組織、権限申請、セッション管理       |
| `workerAssets.ts`                             | 機材、親子、分類、場所、移動、QRラベル         |
| `workerReservations.ts`                       | 案件、予約、持出、返却、競合判定               |
| `workerStocktakes.ts`                         | 棚卸、QR判定、差異解消、確定                   |
| `workerProcurement.ts`                        | 仕入先、予算、申請、承認、発注、入荷           |
| `workerMaintenance.ts`                        | 修理、点検、事故、期限アラート                 |
| `workerOperations.ts`                         | ダッシュボード、通知、検索、保存検索、レポート |
| `setupDatabase.ts`                            | ローカルDB作成とマイグレーション               |
| `createAdmin.ts` / `resetAdminPassword.ts`    | ローカル管理者の安全な初期化・復旧             |
| `backupDatabase.ts` / `restoreDatabase.ts`    | SQLiteの整合バックアップと確認付き復元         |
| `exportD1Import.ts` / `prepareSaasCutover.ts` | D1移行SQLとSaaS切替SQLの生成                   |

## API

APIのベースパスは`/api/v1`です。詳細な入出力は[API契約](docs/api_contract.md)、機械可読な定義は[OpenAPI 3.2.0](docs/openapi.yaml)を正本とします。

### 共通契約

- JSONのフィールド名は`snake_case`
- 日時はUTCのISO 8601、画面表示は日本時間
- 金額は日本円の整数
- 一覧は`{ items, page, page_size, total, total_pages }`
- エラーは`{ error: { code, message, fields? } }`
- 認証はHttpOnly Cookie。企業IDはリクエストから受け取らずセッションから決定
- 更新APIは同一Originを検証し、ロール／権限と現在状態を確認
- 編集APIは`version`不一致を`409 Conflict`で返却
- 確定系APIは`Idempotency-Key`で安全な再送に対応
- SQL値はすべてプレースホルダーでバインド

### APIグループ

| パス                                                            | 用途                                                   |
| --------------------------------------------------------------- | ------------------------------------------------------ |
| `/public/*`                                                     | 企業セルフ登録、メール認証、認証メール再送             |
| `/auth/*`                                                       | 企業ユーザーのログイン、本人情報、パスワード、変更申請 |
| `/admin/*`                                                      | 招待、ユーザー、組織、セッション、権限申請             |
| `/assets`, `/categories`, `/locations`, `/movements`, `/labels` | 機材・分類・所在・QR                                   |
| `/projects`, `/reservations`, `/checkouts`, `/returns`          | 案件と貸出フロー                                       |
| `/stocktakes`                                                   | 場所別棚卸                                             |
| `/budgets`, `/suppliers`, `/purchase-*`, `/receipts`            | 購買・予算・入荷                                       |
| `/maintenance`, `/incidents`                                    | 保守・事故                                             |
| `/dashboard`, `/notifications`, `/search`, `/reports`           | 運用と集計                                             |
| `/platform/*`                                                   | 企業横断のSaaS運営者専用API                            |

例：認証済みセッションで機材を検索します。

```http
GET /api/v1/assets?query=FX6&status=available&sort=location_asc&page=1&page_size=25
Accept: application/json
Cookie: cinegu_session=<HttpOnly session>
```

```json
{
  "items": [
    {
      "asset_code": "CG-000001",
      "name": "Cinema Line FX6",
      "status": "available",
      "location_name": "東京本部 / 機材庫A"
    }
  ],
  "page": 1,
  "page_size": 25,
  "total": 1,
  "total_pages": 1
}
```

## ローカル開発

実際の画面操作は[利用者操作マニュアル](docs/USER_MANUAL.md)を参照してください。

### 前提

- Node.js `24.15.0`
- npm `12.0.1`
- カメラを使う場合はHTTPSまたは`localhost`

### セットアップ

```bash
git clone <repository-url>
cd keigo-test
npm ci
npm run db:setup --workspace backend
npm run db:seed --workspace backend
```

`db:seed`は空のDBでだけ実行でき、デモ用の一時パスワードを一度だけ表示します。パスワードはファイルやソースコードへ保存されません。サンプルを使わず初期管理者だけを作る場合は、`db:seed`の代わりに次を実行します。

```bash
npm run admin:create --workspace backend
```

管理者がすでに存在する場合、`admin:create`は安全のため追加作成しません。パスワードを忘れた場合は次の対話型CLIを使用します。

```bash
npm run admin:reset-password --workspace backend
```

### 起動

二つのターミナルで実行します。

```bash
npm run dev:backend
```

```bash
npm run dev:viewer
```

- Viewer: `http://localhost:5173`
- Backend: `http://127.0.0.1:3000`
- Health check: `http://127.0.0.1:3000/api/health`

大規模会社を想定した本部・部門・チーム、兼務ユーザー、機材セット、案件、予約、過年度予算を追加する場合は次を実行します。同じデータは重複作成されません。

```bash
npm run db:seed:enterprise --workspace backend
```

スマートフォンからの検証は[ローカルLAN・スマートフォン検証手順](docs/LAN_SMARTPHONE_TESTING.md)に従ってください。通常開発ではBackendの3000番ポートをLANへ直接公開しません。

## Cloudflareへのデプロイ

新しい環境へ導入する場合の概要です。本番切替、バックアップ、ロールバックの詳細は[Cloudflare Workers + D1移行台帳](docs/cloudflare_d1_migration.md)と[SaaS切替ランブック](docs/saas_cutover_runbook.md)を参照してください。

1. CloudflareでD1データベースを作成する
2. `backend/wrangler.toml.example`を基にWorker、D1 binding、公開URLを設定する
3. D1へ`backend/migrations/`を番号順に適用する
4. `RESEND_API_KEY`を`wrangler secret put`で登録する
5. Resendの認証済み送信元と`PUBLIC_APP_URL`を設定する
6. Viewerをビルドし、Workerと静的アセットを同一リリースで公開する
7. 一度限りの運営者初期化後、`PLATFORM_BOOTSTRAP_TOKEN`を直ちに削除する
8. ログイン、主要API、QR、Origin拒否、企業分離、バックアップを受入確認する

```bash
npm run build
cd backend
npx wrangler d1 migrations apply cinegu-production --remote
npx wrangler deploy
```

APIキー、パスワード、トークン、実データを`wrangler.toml`、`.env`、Git、Issue、ログへ保存しないでください。

## テストと品質保証

```bash
npm run type-check
npm run lint
npm test
npm run build
npm run test:e2e --workspace viewer
```

テストは認証・権限、機材ID、親子循環、予約競合、持出・部分返却、棚卸5判定、予算台帳、分納、保守、冪等性、楽観ロック、監査履歴、企業分離を対象にしています。

- [QAチェックリスト](docs/QA_CHECKLIST.md): 正常系、異常系、UI、データ観点の確認状況
- [要件・テスト対応表](docs/TEST_TRACEABILITY.md): 要件IDと自動テストの対応
- Playwrightは対応OSまたはCI上でブラウザを導入して実行
- QRカメラ、印刷、iPhone Safari、Android Chromeは実機確認も実施

## セキュリティ設計

- PBKDF2-SHA-256とユーザー別ソルトによるパスワード保存
- HttpOnly、Secure、SameSite=LaxのCookieセッション
- Origin検証、ログイン試行制限、セッション強制失効
- ロール権限と個別権限によるAPI認可
- パラメータ化SQLとAPI入力検証
- 重要な状態変更の冪等化と複数更新の一括確定
- 追記専用の移動、予算、検品、棚卸、監査履歴
- 企業IDを含む複合外部キーと企業別一意制約
- QRには内部IDや連番だけを載せず、不透明なランダムトークンを使用
- 停止・期限切れ企業のAPI利用拒否と全セッション失効
- ログアウト時のプライベート端末キャッシュ削除

共有D1は論理分離です。契約・法令上の物理分離が必要な顧客には、専用Worker・専用D1構成を採用してください。

## 保守・運用

### 日常監視

- `/api/health`の死活確認
- Workerエラー率、D1エラー、API応答時間の確認
- 返却期限超過、棚卸差異、破損・紛失、点検期限の確認
- Resendの配信失敗と送信上限の確認
- テナントの試用期限・停止状態、異常なログイン試行の確認

### 変更手順

1. 要件変更を`docs/要件定義書.md`へ反映する
2. DB変更は新しい番号のマイグレーションを追加し、適用済みSQLを書き換えない
3. API変更は`api_contract.md`と`openapi.yaml`を先に更新する
4. SQLiteと隔離D1の両方でテストする
5. 型、Lint、全テスト、ビルドを通す
6. 本番D1のブックマークと論理バックアップを取得する
7. マイグレーション、Worker、Viewerを同一リリースとして公開する
8. 本番受入後に新しい復元点を記録する

### SQLiteバックアップ

APIを停止してから実行します。

```bash
npm run db:backup --workspace backend -- --output backend/data/backups/cinegu.sqlite
```

復元は既存DBを書き換えるため、明示確認が必要です。実行前のDBは自動バックアップされます。

```bash
npm run db:restore --workspace backend -- \
  --source backend/data/backups/cinegu.sqlite \
  --confirm RESTORE
```

### D1バックアップと障害対応

- 変更前にTime Travelブックマークと`wrangler d1 export`を取得
- DB障害では書き込みを止め、対象ブックマークと影響範囲を確認してから復元
- Worker障害ではD1を変更せず、直前のWorker Versionへロールバック
- 復元後は外部キー、主要件数、ログイン、機材、予約、棚卸、購買の順に確認
- バックアップは権限600、Git管理対象外、暗号化された保管先へ世代管理

## 今後予定される機能

以下は現時点のロードマップであり、実装済み機能とは区別しています。優先順位は導入企業の要件と[QAチェックリスト](docs/QA_CHECKLIST.md)に基づいて決定します。

### 直近の品質向上

- 予約変更、場所管理、カテゴリ一括再分類、通知設定のMust要件差分解消
- OpenAPIと実装ルート・応答の自動契約検査
- 予約、持出、返却、棚卸、購買のPlaywright E2E拡充
- QRカメラモック、印刷、オフライン、Service Worker更新の自動・実機試験
- 監査ログのページング、通知の一括既読、レポートの期間・部門・案件・場所フィルター
- WCAG 2.2 AAを目標としたアクセシビリティ監査

### SaaS製品化

- 独自ドメインと企業別サブドメイン
- Resend認証済みドメインによる任意メール宛ての本番招待
- Stripe等によるプラン、請求、利用上限の自動管理
- Cloudflare Cron Triggersによる通知・試用期限処理の定期実行
- SSO/SAML、二要素認証、パスワード再設定フロー
- 複数企業所属と企業切替
- 大口顧客向け専用Worker・専用D1プラン

### 運用・分析

- 構造化ログ、エラー追跡、メトリクス、SLOアラート
- 予算予測、機材稼働率、故障率、総保有コストの分析
- ラベル用紙テンプレート、再印刷承認、プリンター連携
- CSVインポートと導入時データ検証支援
- WebhookおよびSlack、Teams、カレンダー連携

## ドキュメント

| 文書                                                  | 正本として扱う内容                                   |
| ----------------------------------------------------- | ---------------------------------------------------- |
| [要件定義書](docs/要件定義書.md)                      | 業務目的、対象範囲、要件ID、受入条件                 |
| [DB設計](docs/schema_design.md)                       | テーブル、状態、制約、テナント分離                   |
| [API契約](docs/api_contract.md)                       | 認証、形式、冪等性、各APIの業務規則                  |
| [OpenAPI](docs/openapi.yaml)                          | APIの機械可読な契約                                  |
| [開発規約](docs/coding-rule.md)                       | 技術バージョン、実装・テスト・文書規約               |
| [QAチェックリスト](docs/QA_CHECKLIST.md)              | 正常系・異常系・UI・データの検証状況                 |
| [テスト対応表](docs/TEST_TRACEABILITY.md)             | 要件と自動テストの追跡                               |
| [Cloudflare移行台帳](docs/cloudflare_d1_migration.md) | 本番構成、移行、バックアップ、復旧                   |
| [SaaS切替ランブック](docs/saas_cutover_runbook.md)    | テナント化の切替・検証・復元点                       |
| [スマートフォン検証](docs/LAN_SMARTPHONE_TESTING.md)  | LAN公開、Windows/WSL、終了後の閉塞                   |
| [利用者操作マニュアル](docs/USER_MANUAL.md)           | ログインから各業務、管理、トラブル対応までの画面操作 |

## リリース状態

- アプリケーションバージョン: `1.0.0`
- 本番基盤: Cloudflare Workers + D1
- ローカル開発・復旧確認: Node.js + SQLite
- SaaSテナント化マイグレーション: `001`〜`019`
- APIバージョン: `/api/v1`
- 開発規約・依存バージョン: 固定

本リポジトリにはライセンスファイルが含まれていません。利用、再配布、商用提供、派生開発の条件はリポジトリ所有者との契約で定めてください。

---

CINEGUは、機材が「何個あるか」だけでなく、**その一個がどこにあり、なぜそこにあり、誰が扱い、どの予算で導入され、どのような履歴を持つか**を説明できる状態を作ります。

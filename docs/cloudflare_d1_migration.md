# Cloudflare Workers + D1 移行台帳

## 決定事項

- 本番はVueの静的アセットとHono APIを一つのWorkerで配信する。同一オリジンの`/api/v1`を使い、別オリジンCORSは使わない。
- 移行期間中はD1をステージングと本番に分離した。v1.0公開後、ステージング環境は最終バックアップを取得して削除した。
- 既存SQLiteの業務データは移行対象とする。
- 既存のscryptパスワードハッシュはWorkersのWeb Crypto方式へ変換できないため、全利用者へ初回パスワード再設定を要求する。
- ローカルSQLiteは本番切替の完了確認後も、暗号化したバックアップとして保持する。

## 実装順

1. Worker/D1の設定、生成Bindings型、D1ローカルマイグレーション検証を追加する。
2. パスワード方式をPBKDF2-SHA-256へ移行し、`password_algorithm`と再設定必須状態を追加する。
3. 認証、セッション、監査ログをD1の非同期クエリへ移植する。
4. 機材、場所、予約、持出・返却、棚卸、購買、保守、レポートをD1へ移植する。
5. 既存SQLiteから、スキーマを除いたデータ投入SQLを生成する専用CLIを作る。
6. ステージングD1へ移行リハーサル、データ照合、受入試験を行う。
7. 本番D1への移行、初回パスワード再設定、独自ドメイン切替を行う。
8. 公開後の受入確認、復元ポイント取得、論理バックアップ、運用引継ぎを行う。

## 現在の移植状況

- 完了: Node/SQLite版の`/api/v1`公開ルートをWorker/D1へ移植し、認証、機材、場所、予約、QR持出・返却、棚卸、購買・予算、保守、ユーザー・組織、通知、ダッシュボード、検索、CSV・監査レポートを同一Workerで提供する。
- ステージング（削除済み）: `cinegu-staging`（APAC）へ全マイグレーションと147件の業務データを投入し、公開Workerでログインと主要11 APIが成功した。削除前の最終バックアップとTime Travelブックマークを保存済みである。
- 本番公開: `cinegu-production`（APAC）へ全マイグレーションと最終バックアップ由来の147件を投入し、`cinegu-equipment` Workerを公開した。
- 復元演習: ステージングD1へ一時マーカーを追加後、Time Travelブックマークへ復元し、マーカー消去・主要件数維持・外部キー違反0を確認した。
- 公開後確認: 本番URLで画面、ヘルスチェック、ログイン、主要11 API、未認証拒否、Origin拒否、Cookie属性、ログアウトを確認した。本番D1の主要件数一致・外部キー違反0も再確認した。
- 運用準備: 本番D1の公開直後ブックマークと論理バックアップを取得した。
- 利用開始準備: 本番の全11ユーザーを管理者指定パスワードへ変更し、全員の再ログイン、初回変更フラグ解除、検証セッション失効を確認した。共通パスワード自体はリポジトリと文書へ保存しない。

## 環境台帳

- 削除済みステージングWorker: `cinegu-equipment-staging`（URLは失効）
- 削除済みステージングD1: `cinegu-staging` / `1f03a995-0d12-4ae8-b5fe-e139cc6f2f08`
- 削除前ステージングD1ブックマーク: `0000000d-00000000-000050c4-ec14def53b8a4f706137bc33c8fa853b`
- 本番Worker: `https://cinegu-equipment.y-murakami-969.workers.dev`
- 本番Worker Version: `5d05c96f-7bcb-4217-aa65-e041cfcbe8a5`
- 本番D1: `cinegu-production` / `524f4ebd-e40e-48bd-893b-b63b8a64c6bf`
- 公開直後の本番D1ブックマーク: `00000006-00000000-000050c4-aae5f0be76cc2daa94f50737837e0ac5`
- パスワード変更後の本番D1ブックマーク: `0000000e-00000000-000050c4-0a08c07dac2332c4b3537a7780974643`
- 独自ドメインは未指定のため、現在は上記Workers.dev URLを本番URLとする。

本番切替用ファイルは`backend/data/`に権限600で保存し、Git管理対象外とする。一時パスワードファイルと認証更新SQLは、全ユーザーの変更確認後に削除済みである。

## D1移植の規則

- Workerコードでは`node:sqlite`、`node:fs`、`node:readline`を使用しない。
- SQLは`env.DB.prepare(sql).bind(...values)`を使い、値をSQL文字列へ連結しない。
- 読み取りは`await statement.first()`または`await statement.all()`を使う。
- 更新は`await statement.run()`を使う。
- 現在の`BEGIN IMMEDIATE`、`COMMIT`、`ROLLBACK`は使用せず、同時に確定する書き込みを`await env.DB.batch(statements)`へ置き換える。
- 既存の冪等レコード、楽観ロック、監査ログは同一のD1バッチで確定する。
- 本番Cookieは`HttpOnly; Secure; SameSite=Lax; Path=/`とし、更新リクエストのOriginは要求URLと一致する場合だけ受け付ける。

## 既存データ移行

1. APIを停止してSQLiteのWALをチェックポイントする。
2. `npm run db:backup --workspace backend`で一貫性のあるSQLiteバックアップを作る。
3. D1へは先に全マイグレーションを適用する。
4. SQLiteバックアップから、D1投入SQLを作る。`db:export-d1`はDDL・`schema_migrations`・セッション・ログイン試行・冪等キーと、マイグレーションで初期化済みのロール／権限定義を除外し、ユーザーの既存パスワードをPBKDF2の一時パスワードへ置き換える。
5. ステージングD1へ投入し、件数・外部キー・主要業務フローを照合する。
6. 本番への投入直前に再度バックアップを作り、同じ手順を実行する。

生のSQLiteファイルはD1へ直接アップロードしない。SQLとして変換・検証して投入する。
生成SQLには`BEGIN`、`COMMIT`、`SAVEPOINT`を含めない。リモートD1のファイル実行が提供する自動ロールバックを使用する。

### データ投入SQLの作成

移行元のSQLiteを直接指定せず、停止・チェックポイント済みのバックアップを指定する。一時パスワードは標準出力に一度だけ出るため、端末の履歴・画面共有・CIログへ残さない。

```bash
npm run db:backup --workspace backend -- --output backend/data/cinegu-before-d1.sqlite
npm run db:export-d1 --workspace backend -- \
  --source backend/data/cinegu-before-d1.sqlite \
  --output backend/data/cinegu.d1-import.sql \
  --credentials-output backend/data/cinegu.d1-temporary-passwords.txt \
  --credentials-sql-output backend/data/cinegu.d1-credentials.sql
```

先に対象D1へ全マイグレーションを適用し、次に生成したSQLを投入する。`cinegu.d1-import.sql`にはPBKDF2ハッシュだけが入り、一時パスワードの平文は入らない。

## パスワード移行

- D1移行後の認証はPBKDF2-SHA-256を使用する。
- 反復回数はCloudflare Workers Web Cryptoの上限に合わせて100,000回とし、ソルトは利用者ごとに16バイト生成する。
- 移行済みユーザーは`password_reset_required = 1`として作成する。
- 初回ログインには管理者が発行した一時パスワードを使い、ログイン直後に新パスワード設定画面へ誘導する。
- 一時パスワード、セッション値、Cloudflare APIトークンをリポジトリ・SQL・監査ログへ保存しない。
- ローカルSQLiteの既存パスワードハッシュは、本番D1へコピーしない。

## ステップ1〜6の完了確認

- v1.0完了記録: D1ローカル・ステージング・本番へ当時の11本のマイグレーションを適用した。
- SaaS化完了: 12〜19番を本番D1へ適用し、CINEGUを最初のテナントとして切り替えた。
- 完了: Workerの型検査、Node/SQLiteの自動テスト、Viewerの自動テスト、Lint、プロダクションビルドを通した。
- 完了: ステージングWorkerでログインと主要APIの受入確認を行った。
- 完了: SQLite、ステージングD1、本番D1の主要件数を照合し、外部キー違反0を確認した。
- 完了: ステージングD1でTime Travelによる復元演習を行った。
- 完了: Workers.dev本番URLでCookie、Origin、認証、主要ロール権限を確認した。
- 完了: 本番公開直前のデータ移行、公開後の本番D1復元ポイント取得、論理バックアップを実施した。
- 独自ドメインを追加する場合: ドメイン切替後にCookie、Origin、認証、ログイン試行制限を新URLで再確認する。

## SaaS化12〜19番の本番前リハーサル（2026-08-12）

- 空の隔離D1へ1〜19番を連続適用し、全マイグレーション成功と外部キー違反0を確認した。
- 2企業に同じ`CG-000001`、場所コード`HQ`、カテゴリ名`カメラ`を作成できた。
- 企業横断の親子機材参照は複合外部キーにより`SQLITE_CONSTRAINT_FOREIGNKEY`で拒否された。
- 一時Workerで機材一覧、QR、検索、監査ログ、機材CSVが企業ごとに分離され、別企業QRは404になった。
- 運営者APIで企業一覧、停止、再有効化を確認した。停止中は403 `TENANT_INACTIVE`、再有効化後も停止前セッションは401となった。
- 本番論理バックアップを別の隔離D1へ復元して12〜19番を適用した。移行前後で利用者11、機材18、親子6、予約4、予算台帳1、監査38が一致し、18機材すべてへQRトークンが発行された。
- CINEGU管理者1名を仮メール認証済み、他10名を履歴ID保持の招待待ちへ変更する切替SQLを隔離D1で実行し、外部キー違反0を確認した。
- 本番Worker・本番D1へのSaaS化変更は2026-08-12に適用済み。実施結果と復元点は`docs/saas_cutover_runbook.md`を正本とする。

## 公開後のバックアップと復旧

- 公開直後の論理バックアップは`backend/data/cinegu-production-2026-08-11.d1-backup.sql`へ保存する。機密情報を含むため権限600・Git管理対象外とする。
- 全ユーザーのパスワード変更後の論理バックアップは`backend/data/cinegu-production-2026-08-12-post-password.d1-backup.sql`へ保存する。復旧にはこちらを優先する。
- 削除前ステージングD1の最終バックアップは`backend/data/cinegu-staging-final-2026-08-12.d1-backup.sql`へ保存する。検証環境を再作成する場合だけ使用する。
- 障害時は最初に書き込み利用を停止し、対象時刻のブックマークを`wrangler d1 time-travel info`で取得する。
- 復元対象と影響範囲を確認後、`wrangler d1 time-travel restore`を実行する。公開直後ブックマークは初期状態の基準であり、運用開始後の障害では必ず障害直前の新しいブックマークを選ぶ。
- 復元後は主要テーブル件数、`PRAGMA foreign_key_check`、ログイン、機材、予約、棚卸、購買の順で確認する。
- Workerコードの障害はD1を変更せず、Cloudflareの直前Worker Versionへロールバックする。
- `cinegu.d1-temporary-passwords.txt`と`cinegu.d1-credentials.sql`は全ユーザーの変更確認後に削除済みであり、復元しない。
- 管理者指定の共通パスワードは運用開始用の暫定値とし、実運用では利用者ごとに異なるパスワードへ変更する。
- SaaS切替後の論理バックアップは`backend/data/cinegu-production-2026-08-12-post-saas-cutover.sql`へ保存する。切替後ブックマークは`docs/saas_cutover_runbook.md`を参照する。

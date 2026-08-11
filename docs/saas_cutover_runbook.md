# SaaS本番切替ランブック

## 現在地

SaaS化12〜19番、Worker API、Viewer、2企業隔離試験、本番バックアップからの移行リハーサル、本番切替まで完了している。CINEGUは`cinegu`テナントとして稼働中である。

## 本番作業前に必要な値

- CINEGU管理者`admin.cinegu`の実在メールアドレス
- Resendで認証済みの送信元ドメインと送信元メールアドレス
- `RESEND_API_KEY`
- 初期プラットフォーム運営者の実在メールアドレスと12文字以上の個別パスワード
- 一度限りの十分に長い`PLATFORM_BOOTSTRAP_TOKEN`

値が揃うまでは本番切替を行わない。秘密値や生成SQLはGitへ追加しない。

## 切替SQLの作成

```bash
npm run saas:prepare-cutover --workspace backend -- \
  --admin-email admin@example.com \
  --admin-user-id admin.cinegu \
  --output backend/data/cinegu-saas-cutover.sql \
  --confirm CINEGU-SAAS-CUTOVER
```

このSQLは管理者1名をメール認証済みで維持し、他10名を履歴上の同じユーザーIDのまま停止・招待待ちにし、既存セッションを失効する。企業管理者はシステム管理画面の「既存IDを引き継ぐ」から実メールへ再招待する。

## 本番切替の順序

1. 書き込みを停止し、本番D1のTime Travelブックマークと論理バックアップを取得する。
2. 12〜19番の適用予定を`wrangler d1 migrations list`で確認する。
3. 本番D1へマイグレーションを適用する。
4. 上記の切替SQLを本番D1へ適用する。
5. Worker SecretへResend、送信元、公開URL、プラットフォーム初期化トークンを設定する。
6. WorkerとViewerを同一リリースでデプロイする。
7. 初期運営者を`POST /api/v1/platform/bootstrap`で一度だけ作成し、直後に初期化Secretを削除する。
8. CINEGU管理者、自己登録した検証企業、停止企業で受入試験を行う。
9. 件数照合、`PRAGMA foreign_key_check`、QR、CSV、監査ログの企業分離を再確認する。

失敗時は書き込みを再開せず、Workerを直前Versionへ戻し、D1を作業前ブックマークへ復元する。

## 本番切替記録（2026-08-12）

- 切替前D1ブックマーク: `0000001a-00000000-000050c4-3d702f1d4ca55acd1daa317cf88dbb8d`
- SaaS化マイグレーション: 12〜19番を本番D1へ適用済み
- データ照合: 利用者11、機材18、親子6、予約4、予算台帳1、監査38を維持
- テナント状態: CINEGUは`active`。管理者1名をメール認証済みで有効化し、他10名は招待待ちとして停止
- 整合性: テナント未設定機材0、QR未発行機材0、外部キー違反0
- 本番Worker Version: `8d911cee-29bf-435a-a558-93dd21324e7c`
- 切替後D1ブックマーク: `0000001b-00000021-000050c4-d4c710a7c847dfe414f6f8a2d40e1f92`
- 切替後論理バックアップ: `backend/data/cinegu-production-2026-08-12-post-saas-cutover.sql`（権限600、Git管理対象外）
- 本番受入: 管理者・運営者ログイン、機材、ダッシュボード、レポート、企業一覧、QR参照が成功。旧IDログインと不正Originは拒否
- メール: Resend疎通確認済み。`onboarding@resend.dev`利用中はResend登録メール宛てだけ送信可能
- 初期化保護: 運営者作成後に`PLATFORM_BOOTSTRAP_TOKEN`を削除済み

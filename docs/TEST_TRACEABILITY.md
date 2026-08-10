# 要件・テスト対応表

| 要件ID            | 確認内容                         | 自動テスト                                    | 状態                     |
| ----------------- | -------------------------------- | --------------------------------------------- | ------------------------ |
| AUTH-001          | 未認証利用の拒否、ログイン       | `app.test.ts`、`e2e/login-and-assets.spec.ts` | API確認済み、E2E設定済み |
| AUTH-007          | ユーザー停止時のセッション失効   | `app.test.ts`                                 | 確認済み                 |
| BP-001 / BP-003   | 個体ID発行、数量を持たない登録   | `app.test.ts`                                 | 確認済み                 |
| AST-005           | 楽観ロックと編集理由             | `app.test.ts`                                 | 確認済み                 |
| AST-008 / AST-010 | 機材検索・保存検索               | `app.test.ts`、`e2e/login-and-assets.spec.ts` | API確認済み、E2E設定済み |
| RSV-004           | 親子機材を含む予約競合           | `app.test.ts`                                 | 確認済み                 |
| RET-001 / RET-006 | 持出・一部返却・冪等性           | `workflowRoutes.test.ts`                      | 確認済み                 |
| STK-004 / STK-009 | 棚卸5判定、確定後の変更拒否      | `workflowRoutes.test.ts`                      | 確認済み                 |
| PUR-001〜PUR-006  | 申請、承認、発注、分納、予算台帳 | `procurementRoutes.test.ts`                   | 確認済み                 |
| MNT-001〜MNT-004  | 修理搬出・完了・紛失・発見       | `maintenanceRoutes.test.ts`                   | 確認済み                 |
| OPS-001〜OPS-004  | ダッシュボード、通知、検索、CSV  | `operationsRoutes.test.ts`                    | 確認済み                 |

## E2E実行

```bash
npm run test:e2e --workspace viewer
```

Playwrightのブラウザ導入に対応するOSまたはCIで実行する。現開発環境のUbuntu 26.04ではPlaywright配布版Chromiumが未対応のため、`--list`によるテスト検出までを確認済みとする。

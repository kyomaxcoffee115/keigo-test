# ドキュメント一覧

| ファイル                               | 内容                                         | 更新タイミング               |
| -------------------------------------- | -------------------------------------------- | ---------------------------- |
| [`要件定義書.md`](要件定義書.md)       | システムの目的、機能要件、非機能要件         | 画面・機能要件を変更したとき |
| [`schema_design.md`](schema_design.md) | SQLiteテーブル、制約、関連、マイグレーション | DB構造を変更したとき         |
| [`api_contract.md`](api_contract.md)   | APIの利用規則、入出力、互換性方針            | API契約を変更したとき        |
| [`openapi.yaml`](openapi.yaml)         | 機械可読なAPI仕様の正本                      | APIを変更したとき            |
| [`coding-rule.md`](coding-rule.md)     | 開発・コーディング規約                       | 開発方針を変更したとき       |
| [`sample-data.csv`](sample-data.csv)   | ローカルDBの初期品目データ                   | 初期データを変更したとき     |

## 正本の扱い

- DB実装の正本は`backend/src/database.ts`、設計説明は`schema_design.md`です。
- API形式の正本は`openapi.yaml`、運用と互換性の説明は`api_contract.md`です。
- 実装と文書が食い違う場合は、同じ変更内で両方を修正します。

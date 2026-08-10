# CINEGU Backend

HonoとNode.js標準SQLiteで動くローカル開発用APIです。

```bash
npm run db:setup
npm run admin:create
npm run db:seed
npm run db:seed:enterprise
npm run dev
```

`admin:create`はユーザーID、表示名、パスワードを対話形式で受け取り、初期管理者が存在する場合は終了します。`db:seed`は空DBへ業務用サンプルを投入します。`db:seed:enterprise`は既存データを保持して大企業向けサンプルの不足分だけを追加します。

## SQLiteバックアップと復元

バックアップはSQLiteの`VACUUM INTO`で一つの整合したDBファイルを作成します。起動中のAPIを停止してから実行してください。

```bash
npm run db:backup -- --output ./backups/cinegu.sqlite
```

復元は既存DBを上書きするため、`--confirm RESTORE`が必須です。復元前のDBは同じ場所に自動バックアップされます。

```bash
npm run db:restore -- --source ./backups/cinegu.sqlite --confirm RESTORE
```

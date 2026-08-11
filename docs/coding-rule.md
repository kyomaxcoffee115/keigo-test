# ウェブアプリケーション開発規約

この文書は、非エンジニアの初心者が小さなウェブアプリケーションを作りながら学ぶための開発規約です。迷ったときは、複雑な作り方よりも、読んで理解しやすい小さな作り方を選びます。

**最終更新**: 2026-08-09

---

## 目次

1. [技術選定](#技術選定)
2. [共通技術バージョン](#共通技術バージョン)
3. [プロジェクト構成](#プロジェクト構成)
4. [基本方針](#基本方針)
5. [コーディング規約](#コーディング規約)
6. [テスト規約](#テスト規約)
7. [Cloudflare Workers と D1](#cloudflare-workers-と-d1)
8. [ドキュメント規約](#ドキュメント規約)
9. [セキュリティとパフォーマンス](#セキュリティとパフォーマンス)
10. [チェックリスト](#チェックリスト)

---

## 技術選定

| 領域                | 技術                      | 役割                                 |
| ------------------- | ------------------------- | ------------------------------------ |
| Viewer              | Vue 3 + TypeScript + Vite | 画面の表示とユーザー操作             |
| Backend             | Hono + TypeScript         | API とアプリケーションの処理         |
| Platform / Database | Cloudflare Workers + D1   | バックエンドの実行環境とデータベース |

新しい技術を追加する前に、まずこの組み合わせだけで目的を達成できないか考えます。

---

## 共通技術バージョン

各SUBAPPは、次のバージョンを完全一致で使います。`^` や `~` によるバージョン範囲指定は使いません。

| 対象                                    | 固定バージョン |
| --------------------------------------- | -------------- |
| Node.js LTS                             | 24.15.0        |
| npm                                     | 12.0.1         |
| Vue                                     | 3.5.40         |
| Vite                                    | 8.1.5          |
| `@vitejs/plugin-vue`                    | 6.0.8          |
| Hono                                    | 4.12.32        |
| TypeScript                              | 7.0.2          |
| Wrangler                                | 4.120.1        |
| OpenAPI                                 | 3.2.0          |
| Cloudflare Workers `compatibility_date` | 2026-08-09     |

### package.json

`package.json` には、実行環境と主要な依存関係を次のように記載します。各SUBAPPで不要な依存関係は追加しません。

```json
{
  "engines": {
    "node": "24.15.0",
    "npm": "12.0.1"
  },
  "packageManager": "npm@12.0.1",
  "dependencies": {
    "hono": "4.12.32",
    "vue": "3.5.40"
  },
  "devDependencies": {
    "@vitejs/plugin-vue": "6.0.8",
    "typescript": "7.0.2",
    "vite": "8.1.5",
    "wrangler": "4.120.1"
  }
}
```

- `package-lock.json` は必ずコミットします。
- 依存関係を再現するときは `npm ci` を使います。
- WorkersのBindings型は、`@cloudflare/workers-types` を直接追加せず、`npx wrangler types` で生成します。

### Cloudflare Workers

すべてのWorkers設定で、同じ `compatibility_date` を使います。

```jsonc
{
  "compatibility_date": "2026-08-09",
}
```

### OpenAPI

すべてのSUBAPPは `docs/openapi.yaml` を作成し、先頭でOpenAPI 3.2.0を指定します。APPと接続するAPIは、実装する前にこの仕様へ定義します。

```yaml
openapi: 3.2.0
info:
  title: SUBAPP API
  version: 0.1.0
paths: {}
```

### 規約の反映

この文書は共通規約の正本です。各SUBAPPリポジトリのルートには、同じ内容を `DEVELOPMENT_CONVENTIONS.md` として置きます。

正本のバージョン表を更新した場合は、各SUBAPPの規約コピー、`package.json`、`package-lock.json`、Workers設定、`docs/openapi.yaml` を同じ更新単位で反映します。

---

## プロジェクト構成

### ディレクトリ構成

```text
project-root/
├── viewer/       # Vue 3 + TypeScript + Vite の画面コード
├── backend/      # Hono + TypeScript の API コード
├── docs/         # 説明・設計メモ
│   └── openapi.yaml # Backend API 仕様（必須）
├── package.json
├── tsconfig.json
└── README.md
```

- `viewer/` には、画面に表示する部品、画面用の型、画面から API を呼ぶ処理を置きます。
- `backend/` には、Hono の API、データの取得・更新、D1 を使う処理を置きます。
- `docs/` には、要件、設計上の決定など、コードだけでは伝わりにくい情報を置きます。`docs/openapi.yaml` は Backend API の仕様として必ず作成します。
- 最初から細かな分類を作りません。ファイルが増えて、探しにくくなったときだけ分けます。
- テストは対象コードの近くに `*.test.ts` として置きます。

### ファイル命名規則

| 対象                 | 規則                | 例                          |
| -------------------- | ------------------- | --------------------------- |
| Vue コンポーネント   | PascalCase          | `SchoolMap.vue`             |
| TypeScript ファイル  | camelCase           | `schoolData.ts`             |
| 型・インターフェース | PascalCase          | `School`, `SearchCondition` |
| 定数                 | UPPER_SNAKE_CASE    | `MAX_RESULTS`               |
| テスト               | 対象名 + `.test.ts` | `schoolData.test.ts`        |
| API 仕様             | `openapi.yaml`      | `docs/openapi.yaml`         |

---

## 基本方針

1. **小さく作る**: まず動く最小の機能を作り、必要になってから広げます。
2. **役割を分ける**: Viewer は表示と操作、Backend は API とデータ処理を担当します。
3. **型を使う**: `any` を避け、データの形を TypeScript で表します。
4. **分かりやすい名前を付ける**: 略語よりも、何を表すか伝わる名前を選びます。
5. **一度に多くを変えない**: 変更は小さく区切り、動作を確認してから次へ進みます。

### データの流れ

```text
Viewer → Backend API → D1
```

Viewer から D1 を直接操作しません。データベースに関する処理は Backend にまとめます。

---

## コーディング規約

### TypeScript

- 公開する関数、API の入出力、コンポーネントで使うデータには型を付けます。
- 外部から受け取る値は `unknown` として扱い、確認してから使います。
- 数字や文字列を直接繰り返さず、意味が伝わる定数にします。
- 失敗する可能性がある処理では、利用者に分かるエラーメッセージを返します。

```typescript
interface School {
  id: number;
  name: string;
}

const MAX_RESULTS = 100;

export function limitSchools(schools: School[]): School[] {
  return schools.slice(0, MAX_RESULTS);
}
```

### Vue 3

- コンポーネントは一つの画面部品に集中させます。
- `script setup` と TypeScript を使います。
- 親から受け取る値は `defineProps`、親へ伝える操作は `defineEmits` で明示します。
- API 呼び出しや複数の部品で使う処理は、必要になった時点で関数へ切り出します。

```vue
<script setup lang="ts">
interface Props {
  title: string;
}

defineProps<Props>();
</script>

<template>
  <h1>{{ title }}</h1>
</template>
```

### Hono

- API の入口では、リクエスト内容を確認します。
- API は JSON を返し、成功と失敗で分かりやすい HTTP ステータスを使います。
- D1 を使う処理は Backend 内に置き、SQL の値はプレースホルダーで渡します。
- API を実装する前に、`docs/openapi.yaml` にエンドポイント、入力、成功時の応答、エラー時の応答を書きます。API を変更するときも、実装と同じ変更で更新します。

```typescript
import { Hono } from "hono";

type Bindings = {
  DB: D1Database;
};

const app = new Hono<{ Bindings: Bindings }>();

app.get("/api/schools/:id", async (context) => {
  const id = Number(context.req.param("id"));
  if (!Number.isInteger(id)) {
    return context.json({ error: "学校IDが正しくありません。" }, 400);
  }

  const school = await context.env.DB.prepare(
    "SELECT id, name FROM schools WHERE id = ?",
  )
    .bind(id)
    .first();

  if (!school) {
    return context.json({ error: "学校が見つかりません。" }, 404);
  }

  return context.json(school);
});
```

---

## テスト規約

- バグを直すときは、可能ならそのバグを再現するテストを追加します。
- 計算、データ変換、入力確認など、画面を開かずに確かめられる処理からテストします。
- テスト名には、何を確認するかを日本語または分かりやすい英語で書きます。
- 画面で確認した内容も、変更内容と一緒にメモします。

```typescript
import { describe, expect, it } from "vitest";

describe("limitSchools", () => {
  it("最大件数までに絞り込む", () => {
    const schools = [{ id: 1, name: "サンプル高校" }];

    expect(limitSchools(schools)).toEqual(schools);
  });
});
```

---

## Cloudflare Workers と D1

- Backend は Cloudflare Workers 上で動かします。
- データを保存・検索する必要がある場合は D1 を使います。
- データベース名、識別子、API キーなどの環境ごとに異なる値は、コードに直接書きません。
- 本番のデータを操作する前に、対象の環境と内容を必ず確認します。

---

## ドキュメント規約

### README.md

README には、初めて開く人が次の作業をできるだけの情報を書きます。

```markdown
# プロジェクト名

プロジェクトが何をするものかを一文で説明します。

## 使っている技術

- Vue 3 + TypeScript + Vite
- Hono + TypeScript
- Cloudflare Workers + D1

## 始め方

必要な環境と、ローカルで起動するまでの手順を書きます。

## 構成

- `viewer/`: 画面
- `backend/`: API とデータ処理
- `docs/`: 補足資料と `openapi.yaml`
```

### docs/

- 要件や画面の意図は `docs/` に短い Markdown で残します。
- `docs/openapi.yaml` は必須です。先頭に `openapi: 3.2.0` を書き、Backend API を作る前に作成します。
- API を追加・変更したときは、実装と同じ変更で `docs/openapi.yaml` を更新します。
- 複雑な判断をしたときだけ、「なぜその方法を選んだか」を記録します。

---

## セキュリティとパフォーマンス

### セキュリティ

- パスワード、API キー、トークンをコードやドキュメントに書きません。
- ユーザー入力をそのまま SQL や HTML に入れません。
- API では、必要な入力確認を行います。
- エラー時に秘密情報や詳細な内部情報を返しません。

### パフォーマンス

- まず正しく動かし、遅さが確認できてから改善します。
- 一度に大量のデータを画面へ表示しないようにします。
- 使っていないデータの取得や、同じ API の重複呼び出しを避けます。

---

## チェックリスト

### コード

- [ ] Viewer と Backend の役割を混ぜていない
- [ ] `any` を使わず、必要な型を付けた
- [ ] 入力値を確認した
- [ ] エラー時に利用者が理解できる内容を返す
- [ ] 秘密情報をコードに書いていない
- [ ] 指定された依存関係とWorkers設定のバージョンを使っている

### 確認

- [ ] 変更した機能を画面または API で確認した
- [ ] 必要なテストを追加または更新した
- [ ] テストが成功した
- [ ] README または `docs/` を更新した
- [ ] Backend API を追加・変更した場合、`docs/openapi.yaml` を作成または更新した
- [ ] `package-lock.json` をコミットし、`npm ci` で依存関係を再現できる

---

## 参考資料

- [Vue 3 ドキュメント](https://vuejs.org/)
- [Vite ドキュメント](https://vite.dev/)
- [Hono ドキュメント](https://hono.dev/)
- [Cloudflare Workers ドキュメント](https://developers.cloudflare.com/workers/)
- [Cloudflare D1 ドキュメント](https://developers.cloudflare.com/d1/)
- [TypeScript ハンドブック](https://www.typescriptlang.org/docs/)
- [Vitest ドキュメント](https://vitest.dev/)

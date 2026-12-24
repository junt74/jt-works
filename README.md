# JT WORKS

GitHub Pages で公開している複数の作品を自動収集し、ひとつのポータルから辿れるようにするサイトです。

公開 URL: https://junt74.github.io/jt-works/

各作品リポジトリのデプロイフローは変更しません。収集・一覧生成・公開はすべて本リポジトリ側で完結します。

## ディレクトリ構成

```text
.
├── .github/workflows/deploy.yml  # 収集 → ビルド → Pages デプロイ
├── index.html                    # ポータル HTML
├── public/data/works.json        # 収集結果（ビルド時に dist へコピー）
├── scripts/collect.ts            # 収集エントリポイント
├── src/
│   ├── collectors/               # 収集ロジック（ソースごとに分離）
│   ├── config/                   # アカウント・カテゴリ対応表
│   ├── styles/main.css           # 見た目（カスタムプロパティで差し替え容易）
│   └── ui/                       # 一覧描画（Vanilla TypeScript）
├── tests/                        # bun:test
├── package.json
├── tsconfig.json
└── vite.config.ts
```

## ローカルでの実行方法

前提: [Bun](https://bun.sh/) がインストールされていること。

```bash
bun install
bun run collect   # GitHub API で作品情報を収集 → public/data/works.json
bun test
bun run build     # dist/ を生成
bun run dev       # 開発サーバ
```

任意で `GITHUB_TOKEN`（または `GH_TOKEN`）を渡すと、Pages API から実際の公開 URL を取得できます。未設定でも公開リポジトリの一覧と URL 推定・HTTP 検証は動作します。

```bash
GITHUB_TOKEN=ghp_xxx bun run collect
```

## 作品情報の収集方法

1. `src/config/accounts.ts` のアカウント（`junt74`, `junt74-itch`）を対象にする
2. GitHub REST API で公開リポジトリをページネーション付きで列挙
   - User / Organization の両エンドポイントに対応（`/users` → 404 なら `/orgs`）
3. 次の条件をすべて満たすものだけ残す
   - 公開リポジトリ
   - `has_pages === true`
   - アーカイブされていない
   - `junt74/jt-works` 自身ではない
   - 公開先 URL に HTTP で到達できる（2xx）
4. Topics からカテゴリを決定し、JSON カタログを書き出す

説明文は **リポジトリの Description のみ** を使います。空欄はそのまま空欄です。README からの補完や自動生成は行いません。

## 掲載条件

| 条件 | 内容 |
| --- | --- |
| 公開 | `private === false` |
| Pages | `has_pages === true` かつ公開 URL が到達可能 |
| 非アーカイブ | `archived === false` |
| 除外 | `junt74/jt-works` |

カテゴリは当面 `Games` / `Tools` / `Experiments` / `Others` です。Topics との対応は `src/config/categories.ts` で変更できます。

## Description の変更方法と反映タイミング

1. 各作品リポジトリの GitHub 設定で Description / Topics を編集する
2. 本リポジトリの GitHub Actions が走るタイミングで再収集される
   - `main` への push
   - 1 日 1 回の定期実行
   - Actions タブからの手動実行（`workflow_dispatch`）

ポータル側に説明文を個別管理する仕組みはありません。

## GitHub Actions の動作

ワークフロー: `.github/workflows/deploy.yml`

1. 依存関係インストール
2. テスト
3. `bun run collect`（`GITHUB_TOKEN`、必要なら `GH_COLLECT_TOKEN`）
4. カタログ妥当性チェック（プレースホルダの空一覧はデプロイ拒否）
5. `bun run build`
6. GitHub Pages へデプロイ

収集が致命的に失敗した場合は、ローカルの前回 JSON または公開中の `https://junt74.github.io/jt-works/data/works.json` へフォールバックします。フォールバックもできない場合はジョブを失敗させ、空の一覧で本番を上書きしません。

### トークンについて

通常は Actions の `GITHUB_TOKEN` で公開リポジトリの読み取りとデプロイが可能です。他アカウントの公開リポジトリ一覧も認証なし／標準トークンで取得できます。

Pages API の詳細取得やレート制限緩和が必要な場合は、リポジトリ Secret `GH_COLLECT_TOKEN`（公開リポジトリ読み取り可能な PAT）を設定してください。ブラウザにはトークンを埋め込みません。

## 将来的な拡張方針

- itch.io / さくらのレンタルサーバーなど、GitHub Pages 以外の収集ソースを `WorksCollector` 実装として追加
- データ構造（`Work` / `WorksCatalog`）と UI 描画はソース非依存のまま維持
- カテゴリ対応表は設定ファイル差し替えで変更

## ライセンス

リポジトリに明示がない場合は、各作品リポジトリのライセンスに従ってください。

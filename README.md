# JT WORKS

GitHub Pages で公開している複数の作品を自動収集し、ひとつのポータルから辿れるようにするサイトです。

公開 URL: https://junt74.github.io/jt-works/

各作品リポジトリのデプロイフローは変更しません。収集・一覧生成・公開はすべて本リポジトリ側で完結します。

## ディレクトリ構成

```text
.
├── .github/workflows/deploy.yml  # 収集 → ビルド → Pages デプロイ
├── .github/workflows/ci.yml      # PR / main のテスト・ビルド
├── index.html                    # ポータル HTML
├── public/data/works.json        # 収集結果（ビルド時に dist へコピー）
├── scripts/collect.ts            # 収集エントリポイント
├── src/
│   ├── collectors/               # 収集ロジック（ソースごとに分離）
│   ├── config/                   # アカウント・カテゴリ・トークン解決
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

トークンなしでも公開リポジトリの収集は動作します。非公開リポジトリの Pages も拾う場合は後述の収集用トークンを渡します。

```bash
GH_COLLECT_TOKEN_JUNT74_ITCH=github_pat_xxx bun run collect
```

## 作品情報の収集方法

1. `src/config/accounts.ts` のアカウント（`junt74`, `junt74-itch`）を対象にする
2. GitHub REST API でリポジトリをページネーション付きで列挙
   - 収集トークンあり: Organization は `/orgs/{org}/repos?type=all`、User は `/user/repos?affiliation=owner`
   - トークンなし／失敗時: `/users` または `/orgs` の公開リポジトリのみへフォールバック（ワークフローは失敗させない）
3. 次の条件をすべて満たすものだけ残す
   - `has_pages === true`
   - アーカイブされていない
   - `junt74/jt-works` 自身ではない
   - 公開先 URL に HTTP で到達できる（2xx）
   - **非公開リポジトリでも、Pages 公開 URL に到達できれば掲載する**
4. Topics からカテゴリを決定し、JSON カタログを書き出す
   - `sourcePublic: false` の作品は `sourceUrl` を JSON に含めない
   - ポータル UI でもソースリンクを表示しない

説明文は **リポジトリの Description のみ** を使います。空欄はそのまま空欄です。README からの補完や自動生成は行いません。

## 掲載条件

| 条件 | 内容 |
| --- | --- |
| リポジトリ公開／非公開 | どちらでも可（Pages URL が到達可能なこと） |
| Pages | `has_pages === true` かつ公開 URL が到達可能 |
| 非アーカイブ | `archived === false` |
| 除外 | `junt74/jt-works` |
| ソースリンク | 公開リポジトリのみ表示（非公開は JSON にも URL を載せない） |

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
3. `bun run collect`（下記トークン）
4. カタログ妥当性チェック（空一覧はデプロイ拒否）
5. `bun run build`
6. GitHub Pages へデプロイ

収集が致命的に失敗した場合、または結果が 0 件の場合は、ローカルの前回 JSON または公開中の `https://junt74.github.io/jt-works/data/works.json` へフォールバックします。フォールバックもできない場合はジョブを失敗させ、空の一覧で本番を上書きしません。

トークン未設定やトークンエラー時は、公開リポジトリのみの収集にフォールバックしてデプロイを続行します。

## 収集用トークン（非公開リポジトリの Pages を含める場合）

Actions の `GITHUB_TOKEN` では **他アカウント／Organization の非公開リポジトリを列挙できません**。非公開リポジトリの Pages 作品も掲載するには、読み取り専用の fine-grained PAT をリポジトリ Secret に登録してください。トークンはブラウザには埋め込みません。

### 登録する Secret 名

リポジトリ: https://github.com/junt74/jt-works/settings/secrets/actions

| Secret 名 | 用途 |
| --- | --- |
| `GH_COLLECT_TOKEN_JUNT74` | `junt74` オーナー用（任意） |
| `GH_COLLECT_TOKEN_JUNT74_ITCH` | `junt74-itch` オーナー用（非公開ゲーム多数がある場合に推奨） |
| `GH_COLLECT_TOKEN` | 全アカウント共通のフォールバック（任意） |

優先順位は **オーナー専用 → `GH_COLLECT_TOKEN`** です。fine-grained PAT はリソースオーナーを1つしか選べないため、`junt74` と `junt74-itch` の両方をカバーするにはオーナーごとの Secret が必要です。

### fine-grained PAT の作り方

作成画面: https://github.com/settings/personal-access-tokens/new

1. **Token name**: 例 `jt-works-collect-junt74-itch`
2. **Expiration**: 運用に合わせて設定（期限切れ後は再発行が必要）
3. **Resource owner**:
   - `junt74` 用 → ユーザー `junt74`
   - `junt74-itch` 用 → Organization `junt74-itch`
4. **Repository access**: **All repositories**（今後作る非公開 Pages 作品も拾うため）
   - 特定リポジトリのみに絞る場合は「Only select repositories」でも可
5. **Permissions → Repository permissions**:
   - **Metadata**: **Read-only**（必須。リポジトリ一覧に必要）
   - **Pages**: **Read-only**（推奨。Pages API から正式な公開 URL を取得）
   - それ以外は不要（Contents なども付与しない）
6. Generate token で発行し、表示された値をコピー

#### Organization での承認について

リソースオーナーに Organization（`junt74-itch`）を選んだ場合、組織の設定によっては fine-grained PAT の **承認が必要**です。未承認のままだと非公開リポジトリが見えず、公開リポジトリのみの収集にフォールバックします。

- 組織の Personal access tokens 設定: `https://github.com/organizations/junt74-itch/settings/personal-access-tokens`
- 承認待ちがあれば Approve する

### Secret の登録手順

1. https://github.com/junt74/jt-works/settings/secrets/actions を開く
2. **New repository secret**
3. Name に `GH_COLLECT_TOKEN_JUNT74_ITCH`（または上表の名前）
4. Secret に PAT の値を貼り付けて保存
5. 必要なら `junt74` 用も同様に登録

### 登録後の反映方法

1. https://github.com/junt74/jt-works/actions/workflows/deploy.yml を開く
2. **Run workflow** → `main` を選んで実行
3. 成功後、https://junt74.github.io/jt-works/ で件数が増えていることを確認

ローカル確認例:

```bash
GH_COLLECT_TOKEN_JUNT74_ITCH=github_pat_xxx bun run collect
```

## 将来的な拡張方針

- itch.io / さくらのレンタルサーバーなど、GitHub Pages 以外の収集ソースを `WorksCollector` 実装として追加
- データ構造（`Work` / `WorksCatalog`）と UI 描画はソース非依存のまま維持
- カテゴリ対応表は設定ファイル差し替えで変更

## ライセンス

リポジトリに明示がない場合は、各作品リポジトリのライセンスに従ってください。

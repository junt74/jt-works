# JT WORKS

Google スプレッドシートで管理している作品一覧を、ポータルサイトとして公開するプロジェクトです。

公開 URL: https://junt74.github.io/jt-works/

掲載データの情報源はスプレッドシートです。シートの行順・追加・削除・概要・タグがそのままサイトに反映されます。

## ディレクトリ構成

```text
.
├── .github/workflows/deploy.yml  # 収集 →（変化時）ビルド → Pages デプロイ
├── .github/workflows/ci.yml      # PR / main のテスト・ビルド
├── index.html
├── public/data/works.json        # 収集結果
├── scripts/collect.ts            # 収集エントリ（既定: Google Sheets）
├── src/
│   ├── collectors/               # sheets / github（将来用）/ catalog / csv
│   ├── config/                   # スプレッドシート・カテゴリ設定
│   ├── styles/main.css
│   └── ui/
├── tests/
└── package.json
```

## ローカルでの実行方法

前提: [Bun](https://bun.sh/)

```bash
bun install
bun run collect   # スプレッドシート CSV を取得 → public/data/works.json
bun test
bun run build
bun run dev
```

スプレッドシート ID / gid は環境変数で上書きできます。

```bash
JT_WORKS_SPREADSHEET_ID=1junnM0Z9l1sBu72rWg-ksmKNTEWvdAzgcnB6ObaVvtQ \
JT_WORKS_SPREADSHEET_GID=0 \
bun run collect
```

GitHub Actions では Repository variables（任意）としても設定できます。

- `JT_WORKS_SPREADSHEET_ID`
- `JT_WORKS_SPREADSHEET_GID`

未設定時はコード内の既定 ID を使います。シートはリンク共有で公開されている前提で、認証なし CSV export を使います。**収集用の GitHub PAT / Secret は不要です。**

## 作品情報の収集方法

1. スプレッドシートを CSV export で取得
2. 列名を正規化して照合（絵文字・空白を除く）
   - タイトル / emoji / リンクURL / タグ / アイキャッチ画像URL / 概要
3. タイトルまたは URL が空の行、http(s) 以外の URL はスキップ（警告ログ）
4. emoji からカテゴリを決定（`src/config/categories.ts` で変更可）
5. シートの行順のまま JSON カタログを生成

説明文は **概要列のみ** です。空欄はそのまま空欄で、補完しません。

GitHub REST API による自動収集コード（`src/collectors/github.ts`）は将来用に残していますが、既定の収集では使いません。

## 掲載条件（スプレッドシート）

| 条件 | 内容 |
| --- | --- |
| 必須列 | タイトル・リンク URL（http/https） |
| 並び順 | シートの行順 |
| カテゴリ | emoji（🎮→Games、🔧→Tools、🧪→Experiments、他→Others） |
| タグ | 「製作中」などをバッジ表示 |
| 画像 | アイキャッチ画像 URL がある場合のみ表示 |
| リンク | シートのリンク URL 1 本のみ（ソースリンクは出さない） |

## シート更新の反映タイミング

- **定期実行**: 1 時間ごと（GitHub Actions schedule）
- シート内容が公開中データと **同じ** ならビルド・デプロイをスキップ（最終更新日時だけのために再デプロイしない）
- **main への push** / **手動実行（workflow_dispatch）**: サイト本体の更新も含めデプロイ
- **すぐ反映したいとき**: 下記の手動実行、または任意で `repository_dispatch`

### 手動実行の手順

1. https://github.com/junt74/jt-works/actions/workflows/deploy.yml を開く
2. **Run workflow** → Branch `main` → **Run workflow**
3. 成功後、https://junt74.github.io/jt-works/ を確認

### 任意: Google Apps Script からすぐ反映する

シート編集後にすぐデプロイしたい場合、Apps Script から GitHub の `repository_dispatch` を呼べます（設定は任意・本リポジトリでは行いません）。

1. GitHub で fine-grained PAT または classic PAT を発行
   - 必要な権限の目安: リポジトリ `junt74/jt-works` への **Contents: Read** と **Metadata: Read**、および Actions を起動できる権限（classic なら `repo` スコープなど）
2. スプレッドシートの Apps Script で例:

```javascript
function triggerJtWorksRefresh() {
  const token = PropertiesService.getScriptProperties().getProperty("GH_TOKEN");
  const url = "https://api.github.com/repos/junt74/jt-works/dispatches";
  UrlFetchApp.fetch(url, {
    method: "post",
    contentType: "application/json",
    headers: {
      Authorization: "Bearer " + token,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    payload: JSON.stringify({ event_type: "refresh-works" }),
  });
}
```

3. シートの「編集時」トリガーやメニューから `triggerJtWorksRefresh` を実行

`event_type` は `refresh-works` である必要があります（`.github/workflows/deploy.yml` と一致）。

## GitHub Actions の動作

ワークフロー: `.github/workflows/deploy.yml`

トリガー:

- `push` to `main`
- 1 時間ごとの `schedule`
- `workflow_dispatch`
- `repository_dispatch` (`refresh-works`)

流れ:

1. テスト
2. スプレッドシート収集
3. schedule / repository_dispatch では内容差分が無いときデプロイ省略
4. 変化あり（または push / 手動）ならビルドして Pages へデプロイ

取得失敗や有効行 0 件のときは、公開中／ローカルの前回カタログへフォールバックし、空一覧では上書きしません。

## Description / 概要の変更方法

1. スプレッドシートの該当セルを編集する  
   https://docs.google.com/spreadsheets/d/1junnM0Z9l1sBu72rWg-ksmKNTEWvdAzgcnB6ObaVvtQ/edit
2. 最大約 1 時間以内に定期実行で反映、または Actions を手動実行

## 将来的な拡張方針

- GitHub Pages / itch.io など他ソースのコレクターを再び合成する
- データ構造（`Work` / `WorksCatalog`）と UI はソース非依存のまま維持
- emoji → カテゴリ対応は設定ファイルで変更

## ライセンス

リポジトリに明示がない場合は、各作品の規約に従ってください。

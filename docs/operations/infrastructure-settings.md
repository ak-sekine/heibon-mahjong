# GitHub・Cloudflare 設定索引

更新日: 2026-12-03（JST、所有者提供画面の確認日）

このページは、所有者が公開・復旧・監査の前に設定を再確認するための人間向けの索引です。CI用の設定台帳や、画面に表示されない個別設定の証明ではありません。秘密値、アカウント識別情報、トークン値は記録しません。

## 読み方と運用

各項目は「現行実測」「過去確認」「ソース上の期待」「未確認」を分けて記録します。確認日・確認方法・確度・根拠を併記します。記録があり、変更の根拠がなければその記録を利用します。変更予定、対象SHA、実公開の可否に直結する差分だけは、切替または公開の直前に再確認します。

本番の公開は `main` pushだけでは起動しません。現行手順は対象環境・対象SHA・起動経路を明示した手動実行です。本番Pagesは `github-pages` / main / `production-pages` / `production_validation=full`、開発Pagesは `pages-development` / issue/* / `development-pages`、Workerは `worker-production` または `worker-development` の単独指定を使います。旧 `auto|pages|both`・旧Pages resume・production reuseは通常手順に含めません。既存の復旧手順や保留指示を、このページだけで実行済み・公開許可済みと扱いません。

## GitHub の確認項目

| 項目 | 確認結果 | 確認日・方法 | 確度と根拠 |
| --- | --- | --- | --- |
| `worker-development` の許可ref | `issue/*` | 2026-11-23、GitHub API確認 | 過去確認。[#64記録](../verification/issue64-github-flow-migration.md#2026-11-23-停止後の運用と全件分類) |
| `github-pages` の許可ref | `main` | 2026-12-05 JST、GitHub管理者UIのSelected branches and tagsを読み取り確認 | 現行実測。main 1件、タグ0件。過去の `main` と `issue/*` は旧設定値。[#64記録](../verification/issue64-github-flow-migration.md#2026-11-23-停止後の運用と全件分類) |
| `worker-production` の許可ref | `main` | 2026-11-23、GitHub API確認 | 過去確認。同上 |
| Rulesets / classic Branch protection | 設定なし | 2026-12-03 JST、所有者提供画面 | 現行実測。ただし画面確認の範囲のみ。 |
| Environment の個別環境名・Required reviewers | 画面では表示されず | 2026-12-03 JST、所有者提供の2画面 | 未確認。許可refの表示（`main`、`issue/*`）が#64と整合したことから、個別設定・現行承認者までは断定しない。画像はリポジトリに掲載しない。 |

設定名の公開ソース上の用途は次のとおりです。`PRODUCTION_WORKER_URL` と `DEVELOPMENT_WORKER_URL` はビルド、検証、公開先の照合先、`CLOUDFLARE_ACCOUNT_ID` はWrangler/API対象のアカウント識別子、`DUAL_PAGES_ENABLED` は独立公開経路の切替です。参照箇所は [environments workflow](../../.github/workflows/environments.yml)、[publish workflow](../../.github/workflows/publish-environments.yml)、[設定検証](../../.github/scripts/validate-publication-settings.mjs) です。

公開ソースに現れるSecret名は、`CLOUDFLARE_PRODUCTION_API_TOKEN`（本番Worker公開）、`CLOUDFLARE_DEVELOPMENT_API_TOKEN`（開発Worker公開）、`CLOUDFLARE_DEVELOPMENT_PAGES_API_TOKEN`（開発Pages公開）です。開発Pages tokenの想定Environmentは`pages-development`で、所有者による登録と [Actions run 47279986595](https://github.com/ak-sekine/heibon-mahjong/actions/runs/47279986595) の公開成功を確認しています。正確な権限範囲は独立には未確認で、token値は記録しません。Worker tokenのEnvironment想定はそれぞれ `worker-production` / `worker-development`であり、値・正確な権限範囲・実登録は未確認です。

## Actions・Pages 運用

- 通常の候補CIは `issue/**` push を受け、docs-only では `docs-check` と軽量な監査に留まり、重い検証・公開ジョブを起動しない設計です。[`environments.yml`](../../.github/workflows/environments.yml) と [#64のCI照合記録](../verification/issue64-github-flow-migration.md#ciの照合方法) を参照してください。
- 現行の通常公開・独立公開と歴史専用の復旧記録は分けます。PagesのArtifact、公開deployment、WorkerのDeployment記録、実配信確認を混同しません。[現行環境運用](environments.md)を現行手順、[#47 Pages復旧](issue-47-pages-recovery.md)と[#69の記録](../verification/issue69-pages-resume.md)を歴史記録として扱います。
- 主要な成果物の保持期間は workflow 上の `retention-days: 90` です。これは短期の中間成果物（例: 復旧用の `1` 日、E2Eの `30` 日）やリポジトリ／GitHub既定値とは区別します。現行値は各workflowの `upload-artifact` を再確認してください。
- GitHub PagesのSource、deployment権限、Environment承認、現在のArtifact/deployment状態は、この文書の過去確認だけでは現行実測になりません。
- `github-pages` のEnvironment設定は上表のmain-only確認日・方法に限って現行実測です。保護ルール、承認者、Secrets、他Environmentの設定は変更・再確認していません。設定画面は [github-pages Environment](https://github.com/ak-sekine/heibon-mahjong/settings/environments/24050118750/edit) です。

## Cloudflare の構成索引

| 対象 | 公開ソース上の期待 | 確認状態 |
| --- | --- | --- |
| 本番Worker | `heibon-mahjong-online`、`wrangler.jsonc`、`RoomDurableObject` / `RateLimitDurableObject` | ソース上の期待。現行稼働version、traffic、アカウント、token範囲は未確認 |
| 開発Worker | `heibon-mahjong-online-dev`、`wrangler.development.jsonc`、本番と別のDO binding/保存領域 | ソース上の期待。現行稼働version、traffic、アカウント、token範囲は未確認 |
| Durable Objects | 両Workerに `ROOMS` と `RATE_LIMITER`、migration `v1`/`v2` | ソース上の期待。実namespace IDは秘密・識別情報として記録しない |
| Cloudflare Pages | `heibon-mahjong-dev.pages.dev` の開発Cloudflare Pages | 所有者登録と [Actions run 47279986595](https://github.com/ak-sekine/heibon-mahjong/actions/runs/47279986595) の開発Pages公開・固定URL監査を確認。Cloudflare API project metadata/アカウント権限は未確認 |
| 権限・監査 | GitHub ActionsのEnvironmentとSecret、Cloudflare API、GitHub Deployment記録、Worker observability | 所在はソース上で確認。Cloudflare側の実権限、監査保持・縮小状況は未確認 |
| 復旧 | Pages専用resume/reconcile、Workerは独立DeploymentとCloudflare versionを照合 | 手順・設計は記録済み。実障害からの復旧可否は未確認 |

Cloudflareの管理画面上の新しい開発Pages、トークンの正確な範囲、監査保持の縮小は未決です。これらを既成事実や承認済み変更として扱いません。Cloudflareの本番/開発Worker、DO、Pages、権限、復旧・監査の詳細は [Issue #47の復旧計画](issue-47-pages-recovery.md)、[#47切替手順](issue-47-cutover.md)、[Wrangler本番設定](../../wrangler.jsonc)、[Wrangler開発設定](../../wrangler.development.jsonc) を参照してください。

## 現行のGitHub Pages

現行のPagesは本番GitHub Pages `https://ak-sekine.github.io/heibon-mahjong/`（`github-pages` / `main`）と、開発Cloudflare Pages `https://heibon-mahjong-dev.pages.dev/`（`pages-development` / `issue/*`）に分離しています。Workerも`worker-production` / `worker-development`に分離します。Artifact、deployment、同一SHA検証は [現行環境運用](environments.md) と `environments.yml` に従います。旧一体型`deploy.yml`は現行mainから退役済みで、過去run・過去refの証跡参照用に履歴を保持します。URL、ホスト、現行Sourceの実測は必要な公開前に再確認します。

## 公開前の短い確認

1. 対象環境、固定SHA、起動経路、承認範囲を明記する。
2. 上表の記録以後に設定・Worker version・Pages deployment・pending・競合が変わった根拠がある場合だけ、該当項目を再確認する。
3. Secret値を出力せず、Token範囲、Environmentの承認、Pages Source、Cloudflare version/trafficを必要な範囲で照合する。
4. 結果不明、権限不足、固定SHA不一致は公開せず停止する。

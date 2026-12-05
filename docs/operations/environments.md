# 本番・開発の独立公開運用

設定の再確認用の索引は[GitHub・Cloudflare設定索引](infrastructure-settings.md)です。設定値の現行実測・過去確認・ソース上の期待・未確認を区別し、公開直前に必要な差分だけ再確認します。

本手順は現行の独立公開方式を説明する。候補コードの存在だけで公開済みと扱わず、対象SHA・同一run成果物・必須CI・Environment承認を確認する。従来の一体公開と移行の履歴は[Issue #47の切替手順](issue-47-cutover.md)および[検証記録](../verification/issue-47-environments.md)に残す。

| 対象 | 本番 | 開発 |
| --- | --- | --- |
| Pages | https://ak-sekine.github.io/heibon-mahjong/ | https://heibon-mahjong-dev.pages.dev/ |
| Worker | heibon-mahjong-online | heibon-mahjong-online-dev |
| Environment | worker-production、github-pages | worker-development、pages-development |

開発URLは公開URLでありアクセス制御ではない。本番と開発はWorker・DO・保存キー・PWAを分離するが、同一Originであることをセキュリティ境界とみなさない。DO namespace、データ、Secretsを維持し、削除や変更は個別承認を要する。

## 承認・対象・通常公開

対象SHAの必須CI、通信契約、Chromium/WebKit、環境分離、local-online、PWA、成果物検証を維持する。本番は最新main refのみ、開発は明示的に承認されたIssue候補refとSHAのみ。main統合と開発公開は別に扱い、明示された公開保留を優先する。Environmentの承認・ブランチ制限、Secrets、権限、共有排他、対象のWorker名・URL・Cloudflare accountを確認する。各公開直前にSHAと基準、競合を再確認する。未解決の結果不明、必要証跡・権限不足、品質ゲート失敗時は該当操作を停止する。

現行の通常公開は、対象refの `Verify isolated environments` を手動実行し、`publish=true` と明示的な単独 `publication_target` を指定する。本番Pagesはmain・対象SHA・`production_validation=full` を標準とし、完全な候補proofがある場合だけ狭い `candidate` 例外を明示利用できる。開発Pagesは承認済みIssue ref・対象SHA、Workerは本番または開発Environmentの単独指定とする。4経路はそれぞれ独立して扱う。`publish=false` は実公開しない。旧共有Pagesを選ぶ `pages`・`both`・`auto` と旧Pages resumeは通常callerで明示拒否され、Workerだけへ黙って変換されない。PagesとWorkerの両方が必要な変更は、互換性と順序を個別判断して別々の明示操作に分ける。

2026-12-05 JST、GitHubの `github-pages` Environment（[設定画面](https://github.com/ak-sekine/heibon-mahjong/settings/environments/24050118750/edit)）を管理者UIで読み取り確認した結果、Selected branches and tags は `main` 1件、タグ0件で、他の保護設定は変更していない。`publish-environments.yml` の旧Pages処理は現行ファイルから削除済みで、旧コミットの履歴だけを参照する。旧 `deploy.yml` は現行mainから退役し、`pages-reconcile.yml` は通常公開に混ぜない履歴専用の経路として保持する。過去refの実行停止やGitHub設定変更はこの候補では行っていない。旧 `pages-verified` の pending は `null` と読み取ったが、現在本番の証拠には使用しない。

| target | 動作 |
| --- | --- |
| production-pages | 本番Pagesのみ。main・対象SHA・full検証・同一run成果物を固定 |
| development-pages | 開発Pagesのみ。承認済みIssue ref・対象SHA・専用Environmentを固定 |
| worker | Workerのみ。Pages予約・公開・確定を行わない |
| pages / both / auto | 旧共有Pages経路。通常callerでは拒否し、Workerのみへ変換しない |
| none | 明示的に公開しない。autoの差分なしと区別する |

祖先関係を必要とせず累積差分で判定する。未知ファイル・比較失敗・必要な基準不明は公開不要としない。明示指定では他方の未公開差分を公開済みにせず、その基準を更新しない。autoやCloudflare稼働versionを通常公開の判定に使わない。通常の互換変更ではPagesとWorkerのSHA一致や恒常的なWorker先行は要求しない。通信・保存形式の非互換変更と切り戻しは[通信契約](online-compatibility.md)に従い個別に移行順序を判断する。

## Workerの記録と初回公開

各環境の `heibon-independent-worker-production` / `heibon-independent-worker-development` Deploymentは開始記録、`deployed:<version>`、オンライン検証後の `verified:<version>` を区別する。最新の関連記録と単一・traffic 100%のCloudflare稼働versionが一致して初めて基準SHAにする。古い成功記録へ自動的に戻らない。開始記録保存に失敗したらdeployしない。公開要求後の失敗・キャンセル・記録失敗は結果不明として停止する。`deployed` のオンライン失敗は公開済みであり再公開の根拠としない。

独立記録が存在しない環境の初回のみ、`publication_target=worker`、`worker_first_publication=true`、`expected_current_worker_version=<直前に確認し承認されたUUID>` を明示する。現在versionとtraffic、記録不存在、account・対象・SHA・CI・Environmentを公開前に再照合する。既存記録やAPIエラーは拒否する。過去SHAを推測しない。開始記録後は失敗しても削除して初回を繰り返さず、GitHub Deployment、run/attempt、WranglerとCloudflareの証跡、オンライン結果を確認する。安全な旧Workerに限って切り戻しを個別判断し、不明なら前進修正を検討する。

## Pagesの公開・復旧と履歴参照

本番Pagesは`github-pages` Environmentでmain限定、対象SHA・標準の`production_validation=full`・同一runの検証済みArtifactを固定して公開する。candidateを使う場合も、同一SHAの正規issue/*候補の最新成功attemptと全必須ゲート、proof/Artifact ID・digest、本番レイアウトの照合成功を満たさない限り公開しない。開発Pagesは`pages-development` Environmentでissue/*限定、対象SHAと同一run Artifactを固定する。Workerの成功記録はPagesの失敗で取り消さない。

公開前失敗が肯定的証跡で確定した場合の旧Pages専用再開手順は、[Pages専用再開手順](../verification/issue69-pages-resume.md)に従い元run、CI、Artifact、stage、親、現配信を照合するための履歴・復旧記録として保持する。現行通常callerから `pages_resume=true` と `publication_target=pages` を指定して旧共有Pagesを再公開することはできない。旧stageは履歴を残して解除し、要求後の不明状態は再公開せず停止する。公開成功後の確定失敗は `pages-reconcile.yml` で元のdeployment ID、stage、親と実配信を確認し、公開せず記録だけ確定する。競合や古いstage、証跡不足では停止する。旧pendingは新形式と混同せず、旧履歴・旧専用復旧手順を参照して個別に判断する。

開発Pagesは同一run成果物の各配信ファイルをcmpする。本番Pagesは同一run成果物の内容・digest・layout/PWA、最新main、deploy-pages成功を確認し、公開後は代表public URLと主要ファイルを確認する。全本番配信バイトを照合済みとは扱わない。公開後はPagesの独立auditとWorkerのオンライン検証・記録を対象別に確認する。失敗したauditだけを理由に再公開しない。

## 本番公開時の同一run検証

候補段階では、手動 `production-pages` の `production_validation=candidate` に限り、明示した候補run/attempt・Artifact ID・digestをGitHub APIで読み取り検証する。proofは候補runの `pages-source-evidence-<run>-<attempt>` と本番Pages成果物を同一run・同一SHA・同一リポジトリに固定し、検証済みのZIPだけを `candidate-pages-source-<run>-<attempt>` として公開jobへ渡す。proof失敗、期限切れ、別run・別リポジトリ・開発成果物・不一致は公開に到達しない。`full` は従来の同一run全ゲートを使い、Worker・開発Pagesの経路は変わらない。今回のcandidate proof実公開はrun `47526765995`で実施済みで、candidate proof・audit・deployが成功した。候補CI `47522838701`とmain CI `47523994406`を含む3runで確認し、重い検証は候補/mainの2回、candidate公開runはproofを再照合して公開した。

main pushの候補再利用は、現時点では `src/style.css` の単一・純粋UI差分だけを許可する狭い候補実装であり、通常のアプリ変更全体が1回の検証で済むことを意味しない。候補run一覧にmain実行や別issue refが混在しても、正規repoのissue/*候補だけを一意に選び、最新attemptの完全な成功証跡がなければfull検証へ戻る。

本番Pagesは標準では`production_validation=full`を要求し、対象main SHAの同一runで作成されたArtifact ID・digest・期限・展開後ツリーを照合する。candidate例外も、同一SHAに固定された正規候補の最新成功attemptと証跡が同じ条件を満たす場合だけ許可する。ここで「別runの成果物で置換しない」とは、公開jobがproofで検証した当該runのArtifactを引き継ぎ、別runの再ビルドや任意探索で差し替えないという意味である。失効・欠損・証跡不足なら停止する。Worker専用経路はPages成果物を取得せず、必要な全CIとオンライン検証を維持する。itch.ioは検証済みZIPの独立手動配布として扱う。

## 保留・履歴参照

保留中は公開dispatchを行わない。再開は承認済みの最新ref/SHAで現行targetの新規runを起動する。結果不明時は履歴と実配信を照合し、自動再公開や自動切り戻しは行わない。旧refが技術的に全停止済みとは断定せず、過去runの状態を個別に確認する。

旧 `deploy.yml` および旧一体型の本番監査・#47/#67復旧workflowは、退役時点の固定コミット `7329dcc6d0705c5dede5882ea802b4c688fc219a` を含む履歴・証拠の参照に限る。`pages-reconcile.yml` は旧Pages snapshotの記録確定を検証する歴史専用経路であり、通常の新方式の復旧手順には混ぜない。新方式はPages専用auditとWorker独立Deployment・オンライン検証を用いる。

## PWA・保存状態とiPhone Safari実機確認

ブラウザは最長一致のService Worker scopeを優先する。本番と開発Pagesは別Originのため、親Originの本番SWが開発URLへ付く前提は置かない。既存本番SW・cache・保存データを削除して移行を済ませたとは扱わず、環境別の保護を確認する。

本番キーは旧値を維持しコピー/削除しない。devは専用キー。manifest id/start_url/scope、script URL、precache、cache名を分離する。本番SWはdev fetchと更新時のclient数判定からdevを除く。本番SWはclients.claimを使わず、初回訪問は有効化後に再読み込みしてからオフラインを確認する。開発Pagesは別Originであり、本番SWの影響を受けない。

PWA更新は対局の区切りで行う。同環境の複数タブは更新をブロックし、他環境タブではブロックしない。全サイトデータ削除を通常の更新手順にしない。本番データを失うため、問題時も環境別キー/cache/registrationだけを確認する。

ユーザーが次を両環境で確認し、日付・iOS/Safari版・起動方法・OK/NGを記録する。manifestだけでホーム画面追加が完全に分離されるとは扱わない。

1. 既存本番PWAを残した状態で更新し、旧ルールと再接続情報が保持されること。
2. Safariで両URLを開き、CPU対局・打牌と各アイコン/表示を確認。
3. 各URLからホーム画面へ追加し、別アイコンとして起動でき、それぞれのURLに留まること。
4. 両版を一度オンラインで起動→完全終了→機内モードでホーム画面から起動しCPU対局。新規インストール直後の本番は再読み込み後にも確認する。
5. 開発のみ更新/本番のみ更新し、反対側の更新通知・cache・オフライン起動・保存設定が変わらないこと。
6. 同環境2タブで更新ブロック、反対環境タブだけなら更新可能なこと。
7. 新規テストルームのみ使用し、各Workerで作成→参加→対局→再接続。他環境のtokenで復帰できないこと、作成したルームが反対環境に現れないこと。6文字コードが偶然一致してもWorkerごとに独立した別ルームであり、コードだけでは環境を識別できない。公開済みの他人のルームを変更しない。

未確認が残る間はIssue #47をCloseしない。

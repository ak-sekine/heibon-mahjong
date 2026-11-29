# Issue #50 多言語化基盤：調査・途中記録

2026-11-29、基準 `d5291a9f0bbdf8d66628101f1974ea5833094253`。**途中段階であり、受入未達・main統合・公開不可。**

## 棚卸しと境界

`rg -n '[ぁ-んァ-ヶ一-龯]' src/{ui,online,rendering,pwa} index.html` は変更前613行、変更後559行。これは日本語を含む行数であり、コメント、対象外文字列、1行内の複数文字列を含み、翻訳対象箇所数や達成率を表さない。ほかに `src/model`、`src/game`、`src/verification`、manifestにも日本語がある。

- 静的対象：メニュー、HTML、ルール、操作ボタン、PWA更新文、aria属性、title・description・manifest。
- 動的対象：参加者、局、点数、役・符、残り秒数、通信エラー、結果。HTMLへのユーザー入力の安全な出力を維持する。
- 言語非依存：通信v1のエラーコード、操作種別、役ID、牌ID、保存情報、revision、requestId。ゲーム計算・Workerを変更しない。
- 原則対象外：入力名、ルームコード、URL、製品名、機械向け診断・保存キー・画像ファイル名。診断画面の利用者向け説明は対象。
- 未解決：HTML初期表示と実行時辞書・manifestの重複を防ぐ方法、結果・符・日付、診断、未管理文字列の狭い例外付き検出。`src/ui/action-panel.ts` の `callTypeForLabel` とlocal/onlineの `callCount` は日本語ラベルで鳴き種別を判定。`waiting-room.ts` の `updateFormAvailability` も表示テキストから制限メッセージを識別する。これらを翻訳する前に既存操作・安全性を維持した識別子設計と回帰試験が必要。

## 途中の変更

`src/i18n/ja.ts` に役ID表示・HTTPエラー9件・WebSocketエラー32件・接続表示13件などを集約。両エラーの同名コードは文脈別に保持。`src/i18n/index.ts` は型付きキー・名前付きパラメーター・欠落の日本語フォールバックの試作。`yaku-names.ts`、待機室、和了概要の点数に接続し、待機室の `message === '接続中'` を明示的状態に変更。Worker・プロトコル・永続データ・得点計算は未変更。外部依存の追加なし。

この試作は全UIの大半の移行を達成していない。役名を別言語で切替可能にする設計、重複・日本語辞書の完全性・未管理表示検出、翻訳対象外の追跡可能な例外、日付・数値の全書式、HTML・manifestとの整合、未翻訳の状態判定の除去は未実装。現時点で英語辞書を追加するだけで全UIを切り替えられるとは言えない。言語切替、英語辞書、永続化、言語自動選択は未実装。

## 検証と停止理由

- `npm run typecheck` 成功。
- `npm run test:file -- tests/i18n-foundation.test.ts tests/table.test.ts tests/online-game.test.ts` 成功。固定日本語期待値を含むが網羅ではない。
- `npm test` は106ファイル中102成功・4失敗。`tests/pages-upload-check.test.mjs` は `spawnSync tar EPERM`、`tests/publication-plan.test.mjs` は `spawnSync git EPERM` と個別診断。他2ファイル `pages-independent.test.mjs`、`reuse-production-ci.test.mjs` は失敗のままで個別原因は未確認。環境制限の可能性を超えて推測しない。
- build、worker型検査、browser、PWA・itchパッケージ、候補CI、公開・実機は未実施。今回の変更で意図しないUI変更がないとはまだ確認できない。
- 全体テスト失敗に加え、翻訳漏れ検出と翻訳文字列に依存する状態判定が重大な未解決事項のため、Issueの停止条件に従いmain統合・公開を保留。

## 受入条件5件

1. 日本語UI・操作・オンライン・PWA不変：未確認（限定試験のみ、全体試験失敗）。
2. UI文字列の大半が基盤経由：未達（大半が未移行）。
3. ゲームロジック・得点・通信契約の意味不変：一部達成（該当コード・Worker無変更、全体検証未完了）。
4. キー重複・不足の自動検出：未達（限定的な実行時検査のみ）。
5. 英語追加の設計・未対応箇所の記録：一部達成（上記棚卸しあり、完全な追加手順・方式未確定）。

続行時は残る表示と識別子を用途単位で棚卸しし、表示名と操作種別を分離、HTML/PWAの単一管理方式を決め、狭い例外を追跡する検出器と固定値回帰を整備する。安全な環境で必須テスト・CIを実行し、対象SHAの品質ゲートに通過するまでmain統合・公開しない。

## 2026-11-29 継続作業の途中記録

開始時の候補は `c6ea92d569b46361273bebea05c57d6a0572dc37`、最新 `origin/main` は `d5291a9f0bbdf8d66628101f1974ea5833094253`。前回候補の [CI 46216722100](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46216722100) は同候補SHAで成功している。この記録は後続の変更についての成功証跡ではない。

鳴き・カン候補には操作識別子を必須とし、表示ラベルではなく識別子で分類・重複排除する。操作進行中、待機室の制限理由も表示テキストと分離した。日本語以外のラベルを使う限定テストを追加した。役名、符内訳、数値・日付書式の選択を共通ロケール基盤に接続し、テスト専用ロケールで確認した。メニュー、操作、待機室、局結果、ドラ、副露、診断などの表示を段階的に移行中。HTMLのメニュー・metadataとmanifestの一部はビルド時に日本語リソースから反映し、初期HTMLを維持する。

TypeScript ASTを使う検査は、定義前の重複キー、役IDの網羅、対象ファイルの表示先・属性・表示文字列比較の一部を確認する。正例・負例を設けたが、全表示経路や全HTMLを検出できるものではなく、翻訳漏れ検出は未完成。HTMLの多く、ルール説明等には直接記述が残る。コード中の日本語行数は実際の翻訳対象数・移行率の代用にはならない。ロケール切替UI・英語辞書・永続化・自動選択は未実装。追加依存なし。

前回のローカル失敗4件のうち、前記2件に加え、`pages-independent.test.mjs` は `spawnSync git EPERM`、`reuse-production-ci.test.mjs` は `spawnSync python3 EPERM` を限定診断で確認した。前回CI成功とは区別し、変更後の候補SHAでの必須CIは別途必要。今回の限定検証では型検査、操作パネル、ルール、オンライン、結果、牌、ドラ、診断、翻訳基盤・静的検査の関連テストが成功した。途中段階であり、全体回帰・ブラウザー・PWA・配布候補・同一SHA CIと最終auditは未完了。main統合・公開およびIssue Closeの根拠にはならない。

## 2026-11-29 継続作業：候補の実装・ローカル検証

上記は作業途中の記録。以後、通常画面のルール説明、局結果、牌の読み上げ、ドラ、副露、診断、開発用シナリオ表示を移行した。`index.html` は初期HTMLを維持しつつ、表示文62箇所・属性41箇所・混在テキスト先頭1箇所を辞書注釈でビルド時に反映する。共通テンプレートの注釈は他の3つの検証用HTMLにも揃えた。2026-11-29の集計では日本語メッセージ703キーと役名43 ID。これは辞書エントリー数・HTML注釈数であり、独立した翻訳対象全体の数や達成率ではない。

TypeScriptの表示先と比較の検査に加え、翻訳辞書以外のソースの日本語文字列リテラルをASTで検査し、牌のSVG字形、機械向け診断出力、内部不変条件エラーだけを具体的な文字列と理由で除外する。HTML注釈の欠落と辞書との不一致、役ID全件、Workerの直接送信エラーとクライアント辞書の対応を検査する。これらは動的生成や非日本語の表示漏れ、開発用HTMLの全記述まで完全に検出するものではない。開発用HTMLの固定表示と従来の端末ロケール依存日時の扱いは[設計記録](../development/i18n-foundation.md)を参照。

- 変更後のローカル検証：前述の起動 `EPERM` 4ファイルを除いた103ファイルは103成功。全 `npm test` の成功を意味せず、4ファイルを含む同一候補SHAのCIが必要。
- 型検査・Worker型検査、本番Pages／開発Pages／itchのビルド、`git diff --check` は成功。ビルドに使ったURLは検証用であり配信先ではない。ローカルitch ZIPは配布候補ではない。
- 初回のローカル検査では、通常HTMLへの注釈と検証用HTMLの共通テンプレート不一致が検出された。注釈を共通テンプレートへ揃えて該当テストと103ファイルの検証を再実施し成功した。
- Chromium／WebKit、実ZIP smoke、実際のオンライン検証、同一SHAの必須CI・audit、main統合・公開、実機はこの時点では未確認。前回の成功CIを今回の候補の成功として扱わない。

### 候補CIの失敗診断と修正中の変更

候補 `63680aec186ae9e112d4627297f52cf11c0353aa` の [Actions run 46221142733](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46221142733) は失敗した。Hosted runnerの `npm test` は1671件中1670件成功。失敗は `tests/publication-plan.test.mjs` で、`src/model/rules.ts` から `src/i18n/index.ts` を参照した結果、Worker依存モジュールがPages専用と分類された。auditは必須verify失敗を受けて失敗し、後続の公開・ブラウザー・オンライン検証はskipされた。この候補は検証不合格でmain統合・公開不可。

修正として共有の `src/model/rules.ts` を候補ベースの状態へ戻し、表示変換をUI層の `describeLocalizedRules` に移した。ルールロジック・通信・保存、Worker import graphを変更しない。日本語のモデル互換表示とUIの翻訳表示が、条件付きルールを含めて一致するテストを追加した。CSSに残っていた裏ドラ装飾も翻訳リソース由来の属性から描画し、既存表示を固定検証する。2026-11-29時点では、この修正後候補の再CIは未実施のためCI成功・main統合・公開可能とは判定しない。

修正後の追加検査ではWorkerの既知HTTPエラー応答もすべて `errors.http.<code>` に対応し、HTTP表示マップを通ることを確認する。WebSocketエラーは `errors.socket.<code>` と別文脈の表示マップで検査する。待機室の日時は共通 `formatDate` を使う。直近の限定ローカル検証ではi18n、ルール、オンライン契約・画面、操作パネル、牌・ドラ、テーブル、PWA、itchパッケージの13テストファイルが成功し、TypeScript・Worker型検査と3配布モードのビルドも成功した。これは全体npm test・Chromium/WebKit・候補CIの結果を代替しない。

その後の [Actions run 46222372498](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46222372498) も同じ共有依存分類テストで失敗した。最初の修正で `src/model/rules.ts` の実行時i18n依存はなくなったが、未使用の旧 `src/model/match.ts` 表示名関数にもi18n importが残っていた。これを取り除き、旧ヘルパーは互換用の日本語出力として保持した。UIの表示は翻訳キーを直接選ぶ。共有モデル・ゲーム・分析ディレクトリにi18n importがないことを再確認し、修正後の候補SHAで全体CIを再確認する。

## 2026-11-29 Phase 2–5 継続記録

候補 `51d10ce11558d1d33baf7269b4df41f16cfb0409` の [Actions run 46222597848](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46222597848) は `npm test` の `tests/publication-plan.test.mjs` で失敗した。Hosted runnerがWorker import graph上に `src/i18n/index.ts` を発見し、Pages専用依存がWorkerへ混入したと判定した。経路をたどるとWorkerが共有 `src/game/calls.ts` から `src/online/diagnostics.ts` を経由して翻訳関数を取り込んでいた。

修正では記録・保存・エラー整形を `src/online/diagnostics-core.ts` に分離し、UIの診断表示を含む `src/online/diagnostics.ts` は同コアを参照する形にした。`src/game/calls.ts` と `src/game/automatic-turns.ts` はコアだけを参照する。Worker import graphを再走査し、44ファイル中、翻訳モジュールと診断UIモジュールが含まれず、共有診断コアが含まれることを確認した。公開計画の分類は、WorkerとPagesがともに使うコアを `both`、UI表示だけの診断モジュールを `pages` にした。将来の公開範囲判定を維持するための限定的な分類更新であり、通信契約や公開設定は変更していない。

修正後の限定テスト11ファイル（i18n基盤・AST検査、診断・Origin診断、CPU自動進行・診断、鳴き操作、操作パネル、オンライン対局）は11/11成功。`npm run typecheck`、`npm run typecheck:worker`、本番Pagesビルド、開発Pagesビルド、itchパッケージビルドも成功した。開発PagesにはCIと同じ検証用Worker URL、ローカルitchには `https://online-mock.invalid` を指定した。itch ZIPは4ファイル・展開後504,029 bytes・ZIP 110,041 bytesで、mock接続先を含むローカル検証用であるため、配布候補や本番Worker接続検証には数えない。

修正後のローカル `npm test` は107ファイル中103成功、4失敗。失敗は既知のローカル実行環境による子プロセス `EPERM` で、`pages-independent.test.mjs`、`pages-upload-check.test.mjs`、`publication-plan.test.mjs`、`reuse-production-ci.test.mjs`。同じEPERMの再試行やテスト緩和はしていない。限定テストではWorker分類テストの新しい依存経路は修正済みだが、候補の全体CI・Chromium／WebKit・オンライン・配布artifact検証は未完了のため、main統合と公開はまだ保留。

今回の辞書実体は715メッセージと43役ID。既述の703は前段候補の当時の値であり、その後のHTTPエラー表示キー追加を含まない。どちらも辞書件数で、翻訳対象箇所や達成率ではない。英語辞書、言語切替UI、保存、自動選択は引き続き未実装。

## 2026-11-29 候補SHAの必須CI完了

修正候補 `1d5c0109e9ae7569a9f16187919f425e0a2e11b2` の [Actions run 46223508731](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46223508731) は全体成功し、最終auditも成功した。`verify` は全1,674テスト成功、TypeScriptとWorker型検査、本番Pages・開発Pages・itchの各ビルドに成功。local-online、Chromium/WebKit両方のWorker分離検証、Browser UI 4ジョブ（Chromium/WebKit各group 1・2）も成功した。group 2の両ブラウザーで実配布用itch ZIPの独立スモークも成功し、候補runの `publish` はskip（候補ブランチでは公開していない）。

itch artifactはID `15295255729`、外側Actions artifactは110,470 bytes、digest `sha256:b4c32d710d3b50d1b86fcaf95cea199495b086e9effb22efb27f68d2b842e382`。取得後に内側ZIPを独立展開して、110,060 bytes・SHA-256 `a98a688d0ee25e83de1f60e3e8bf4c71d836ea5279e0f3fc271319c4d0027c07` と照合した。内側は直下 `index.html`、CSS、JavaScript、`THIRD-PARTY-NOTICES.txt` の4ファイルで、ZIP整合性、Production Worker URL `https://heibon-mahjong-online.ak-sekine.workers.dev`、Chromium/WebKitでの実ZIP起動・CPU対局smokeを確認。外側artifact digestと内側ZIP digestは別の値である。

この成功は候補SHAの証跡であり、mainの検証・公開を意味しない。mainは作業開始時と同じ `d5291a9f0bbdf8d66628101f1974ea5833094253`。mainへfast-forward後の同一SHA CI・auditを確認し、承認済みの通常本番公開へ進む。iPhone Safari/PWAの実機確認は公開後にユーザーが行い、自動ブラウザー検証の代わりとは扱わない。

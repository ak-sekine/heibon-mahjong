# Issue #51 英語UI：検証記録と実機チェックリスト

2026-11-29。作業開始時の `origin/main` は `f6342df53d284a262e0b96e9569b5d9f47961759`、作業ブランチは `issue/51-english-ui`。Issue #51はOpen、本文・チェックボックス・状態は変更しない。[Issue #50](issue50-i18n-foundation.md)の最終評価は5条件すべて達成、iPhone XSの本人報告11件OK、本番公開source SHAは `547022c3419a6b8217f73f0f356c9c906d04c882`。今回の版の実機結果へ流用しない。

2026-12-02追記: 本Issueの最終実機結果と受入評価は末尾の「2026-12-02 最終実機確認・受入評価」を現行判断とする。以下の各時点の結果・未確認・旧版NGは履歴として保持し、最終結果で上書きしない。Issue #51はOpenのまま維持する。

## 検証記録の記入原則

候補SHA、main統合SHA、Pages/Worker公開SHAを別々に記す。ローカル単体試験、ActionsのChromium/WebKit、本番公開後audit、本人のiPhone Safari/PWA/PC/itch.io確認を混同しない。未実施・結果が取得できない項目は「未確認」とする。英語の日本語残存検査では、牌字形、利用者入力名、ルームコード、内部診断コードなどの狭い例外だけを認める。受入条件は本記録末尾の6件を個別に判定する。

開発用の `kan-test.html`、`call-test.html`、`test.html` は `noindex` の固定局面検証ページで、製品UIの日本語残存検査から区別する。固定したシナリオ名・検証手順・専用title/descriptionはテストfixtureと人間の検証手順に結び付く日本語である。共通の対局操作・結果・ARIAは製品と同じ辞書キーを実行時に適用する。固定文言を製品の例外へ広げない。

## 自動検証・統合・公開の記録欄

最終候補SHA `e85eaf13832965570aba9dc90980c091447f9c96` は必須CI・最終auditに成功し、同一SHAをmainへ通常fast-forwardした後の必須CI・最終auditも成功した。追加したitch iframe内のストレージ拒否・言語切替検査もChromium/WebKitで成功した。2026-11-29時点では本番公開と公開後auditは未実施、本人の実機確認は未確認だった。

2026-11-30追記: main SHA `66fb976070d237d75f13b97e9592f2c990246ef5` を本番Pagesへ公開した。指定した `production_validation=full` の [Verify isolated environments run 46392963267](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46392963267) は必須CI、Chromium/WebKit全4群、環境分離検証、事前audit、本番Pagesデプロイ、配信byte検証に成功した。Pages対象のみを公開し、Worker・開発環境は更新していない。実機確認は未確認のままである。

| 段階 | 状態 | 証跡 |
| --- | --- | --- |
| 日英辞書・言語選択の限定検証 | 成功 | `node tests/i18n-static-analysis.test.mjs` 14/14、`python3 tests/test_browser_regressions_selection.py` 20/20、`git diff --check` 成功。辞書は各724メッセージキー・43役ID。 |
| 関連UI・オンライン・PWA・itch検証 | 成功 | 候補Actions run [46273542948](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46273542948) の `verify` で `npm test` 1684/1684（失敗0）。Chromium/WebKit全4群、日英混在オンライン、PWAオフライン、Pages/itch成果物、itch ZIPスモーク検査が成功。 |
| build・型検査・itch候補 | 成功 | 同runで `npm run build`、`npm run typecheck`、`npm run typecheck:worker`、本番API endpoint指定の`npm run build:itch`と単一HTML packageが成功。配布候補Artifact欄にID・digestを記録。 |
| 候補SHAの必須CI・最終audit | 成功 | SHA `e85eaf13832965570aba9dc90980c091447f9c96`、[run 46273542948](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46273542948)。`verify`、`docs-check`、`local-online`、Chromium/WebKitのBrowser UI全4群、isolation browser両engine、`audit`が成功。両engineのitch iframe検査でストレージ拒否時の英語起動、日英切替、CPU対局、中断せず対局中に言語を切り替える操作が成功。`publish`はpush eventなのでskip。 |
| main統合・同一SHA CI・最終audit | 成功 | mainを `70f6f9621767d146ba8cffa129cc600cd148d176` から候補SHAへfast-forward。統合SHA `e85eaf13832965570aba9dc90980c091447f9c96`、[run 46274680075](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46274680075)の必須CI・Browser UI全4群・最終`audit`が成功。`publish`はpush eventなのでskip。 |
| main SHA `66fb976070d237d75f13b97e9592f2c990246ef5` の本番用必須CI・audit | 成功 | [run 46392963267](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46392963267) は `workflow_dispatch`、`production_validation=full`。`verify`、`docs-check`、`local-online`、環境分離Chromium/WebKit、Browser UI Chromium/WebKit全4群、`audit` が成功。 |
| 本番Pages公開・公開後audit | 成功 | 公開直前の正常本番Pages SHAは `547022c3419a6b8217f73f0f356c9c906d04c882`。累積差分116ファイルの分類はPages 37、Worker 0、その他79。run `46392963267` は `publication_target=pages` で `publish / pages-only` のみ成功し、Workerの既存オンライン確認、検証済みPages成果物、デプロイ後の配信byte・snapshot確認と台帳確定が成功。Worker credential/jobと開発公開はskip。公開後の `pages-verified/state.json` はproduction SHA `66fb976070d237d75f13b97e9592f2c990246ef5`、development SHA `da1962ce27c500d9e01b998df2f0828794a7c1cd`、`pending=null`。 |
| itch.io配布候補 | 生成済み・未公開 | 本番Pages公開と同じrun `46392963267` の単一HTML・ZIP artifactを下記に記録。itch.ioへのアップロード・公開設定変更はしていない。 |
| 本人のiPhone Safari/PWA/PC/itch.io確認 | 未確認 | 下記18項目はすべて未確認。自動検証の結果を本人の実機確認へ流用せず、本人の結果を受けて項目別に更新する。 |

### 初回候補のActions配布物（2026-11-29、履歴）

候補SHA `e85eaf13832965570aba9dc90980c091447f9c96` のartifact。リンク先runのArtifactsタブから取得でき、期限は2027-02-27。

| 配布物 | Artifact ID・名前 | サイズ | SHA-256 |
| --- | --- | ---: | --- |
| Pages候補 | `15315252365` `pages-dist-e85eaf13832965570aba9dc90980c091447f9c96-1` | 678,020 bytes | `2dd7fc9b05cb24aa6eaccf7a25114863979ae6d8a4609ca86f774480b3cf1b94` |
| itch.io単一HTML | `15315506373` `itch-html5-e85eaf13832965570aba9dc90980c091447f9c96-1` | 124,088 bytes | `08afc36804d51b15f05395bae3a64057bfef015a42de3b147916240f0eb36ec9` |
| itch.io ZIP | `15315511286` `itch-dist-e85eaf13832965570aba9dc90980c091447f9c96-1` | 657,579 bytes | `853538a3ed55d045c42e1965576d553a94edc3b6084c0a542655445fb0c916e4` |

### 2026-11-30 本番Pages公開時の成果物

main SHA `66fb976070d237d75f13b97e9592f2c990246ef5`、[run 46392963267](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46392963267) の検証済みartifact。期限は2027-02-28 09:41:45 UTC。

| 配布物 | Artifact ID・名前 | サイズ | SHA-256 |
| --- | --- | ---: | --- |
| Pages公開元 | `15363813102` `pages-dist-66fb976070d237d75f13b97e9592f2c990246ef5-1` | 678,022 bytes | `f18542936c028735e1dbf844dccefdea1be0b89126f1ea1095e6f5dfd24c6195` |
| itch.io ZIP候補 | [`15364272313` をダウンロード](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46392963267/artifacts/15364272313) `itch-dist-66fb976070d237d75f13b97e9592f2c990246ef5-1` | 657,579 bytes | `bdd778c42bc77ef5a795430b7cc57dfb4765aaaab58a18d0226280620615bb3f` |

ZIPのsource SHAは `66fb976070d237d75f13b97e9592f2c990246ef5`。GitHub ActionsのArtifactsから取得する。itch.ioへのアップロードや公開設定変更は実施していない。

### 検証中に見つかった失敗と修正

| run | 結果と対応 |
| --- | --- |
| `46265453986` | 最初のChromium/WebKit画面検証がテスト初期化・レイアウトで失敗。起動fixtureを修正し、`46266143333` で再検証した。 |
| `46266143333` | 短い高さの横向き画面で新しい言語選択が既存のメニュー領域を押し広げる回帰を検出。メニュー内の短い画面向けCSSを調整し、`46266599841` とmain run `46267634905` が成功した。 |
| `46269256310` / `46269962875` | 既存の卓の変形牌が卓の内側境界へ達するため、`scrollWidth` が境界幅分だけ`clientWidth`を超えることを検出。390pxで2px、1280pxで左右の境界合計4pxだった。最終テストはその卓要素に限りCSS境界幅までを許容し、卓外枠、document幅、ボタン全件のviewport内判定は引き続き厳密に確認する。 |
| `46270330820` / `46271629812` | 候補・mainのChromium/WebKit全群と最終auditが成功。後続レビューで、itch smokeがゲームのiframe動作は確認しても、iframe内の言語変更・ストレージ拒否を確認していないと分かったため、`tests/browser-itch-package.py` に追加検査を入れ、次の候補SHAで再実行する。 |
| `46273170996` | 追加したiframeシナリオが両engineで実行され、製品側のメニュー表示は辞書どおり `New offline match` だったが、テストが `New Game` を期待して失敗。期待値だけを製品辞書に合わせた候補 `e85eaf1` ではrun `46273542948` が成功し、検査範囲・閾値は維持された。 |
| `46273542948` / `46274680075` | 候補と同一SHA mainの必須CI・auditが成功。Chromium/WebKit全4群とitch iframeケースを両runで確認した。 |

通常sandbox内の `npm test` は子プロセス起動権限の `EPERM` により一部失敗したため、テスト条件は変えずに許可された実行環境で再実行し1684/1684成功を確認した。ChromiumをこのCodex Cloud内で直接起動する再試行は行わず、AGENTS.mdに従ってActionsのChromium/WebKitを使った。

## ユーザーによる実機確認

Pages対象URL: <https://ak-sekine.github.io/heibon-mahjong/>（本番公開SHA `66fb976070d237d75f13b97e9592f2c990246ef5`）。オンラインAPI: <https://heibon-mahjong-online.ak-sekine.workers.dev>。itch.io候補は[run 46392963267のZIP artifact 15364272313](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46392963267/artifacts/15364272313)、SHA-256 `bdd778c42bc77ef5a795430b7cc57dfb4765aaaab58a18d0226280620615bb3f`、期限2027-02-28 09:41:45 UTC。Draft内の非公開HTML5ゲームで確認する。itch.ioへのアップロードや公開設定変更は今回の作業に含まれない。Pagesとitch.ioは別Originであり、言語設定の自動共有は期待しない。

各項目は現時点で `未確認` とする。実機確認後は `OK / NG / 未確認` から一つ選び、NGなら画面、操作、時刻、端末・OS・ブラウザー版を添える。初回起動の確認では、そのOriginの既存の言語保存値を削除するか新しいプライベートウィンドウを使う。ホーム画面PWAはインストール済みデータの保持も確認するため、全項目をリセットして試す必要はない。

1. **初回起動の言語選択** — 対象: iPhone Safari縦画面、PCブラウザー、itch.io候補。操作: 各Originの保存済み言語がない状態で、日本語優先と英語優先のブラウザー設定またはプロファイルから起動。期待: 最初の対応言語が選ばれ、非対応言語だけなら日本語。結果: □ OK □ NG ☑ 未確認
2. **日本語→英語** — 対象: iPhone Safari縦画面、PC、itch.io候補。操作: メニュー内の「English」を押し、開いたメニューと卓を確認。期待: 再読み込みなしで英語表示になり、現在言語が明確。進行中の対局・ルームは維持。結果: □ OK □ NG ☑ 未確認
3. **英語→日本語** — 対象: iPhone Safari縦画面、PC、itch.io候補。操作: 英語メニューから「日本語」を押す。期待: 再読み込みなしで日本語表示に戻り、操作と状態が維持。結果: □ OK □ NG ☑ 未確認
4. **再起動後の保持** — 対象: iPhone Safari、ホーム画面PWA、PC、itch.io候補。操作: 英語を選んで閉じ、同じOriginで再起動。次に日本語でも繰り返す。期待: 保存可能な環境では両方の選択を復元。ストレージ不可のiframeでも起動・現在セッションの切り替えが可能。結果: □ OK □ NG ☑ 未確認
5. **英語メニュー・ダイアログ** — 対象: iPhone Safari縦画面、PC。操作: 英語でメニュー、対局開始、ルーム作成・参加、診断を順に開閉。期待: 利用者向け文言・ARIAが英語で、ボタンの重なりや見切れがなく、キーボード操作とフォーカス表示が維持。結果: □ OK □ NG ☑ 未確認
6. **英語ルール設定・確認** — 対象: iPhone Safari縦画面、PC。操作: CPU対局またはルーム作成時にルールをスクロールして選択、対局後に確認を開く。期待: 名称・説明・値が英語で、スクロールと固定フッターが使え、値は言語変更で変わらない。結果: □ OK □ NG ☑ 未確認
7. **CPU対局・打牌** — 対象: iPhone Safari縦画面、PC、ホーム画面PWA、itch.io候補。操作: 英語でCPU対局を始め、牌を選んで打牌し数巡進める。期待: 英語の局・席・点数・操作表示、合法操作可能、点数や手番は日本語版と同じ規則。結果: □ OK □ NG ☑ 未確認
8. **鳴き・ロン・ツモ操作** — 対象: iPhone Safari縦画面、PC、itch.io候補。操作: 可能な局面でChi/Pon/Kan、候補選択、見送り、Ron/Tsumoを試す。期待: 種別を区別でき、選択・見送り・和了が表示言語に依存せず動く。再現できない種別は個別に未確認と記録。結果: □ OK □ NG ☑ 未確認
9. **役名・得点・符内訳** — 対象: iPhone Safari縦画面、PC。操作: 和了結果の概要と詳細を開く。期待: 役名、Han/Fu、Mangan以上の区分、数値・内訳が英語で読め、計算結果は同じ。結果: □ OK □ NG ☑ 未確認
10. **局結果・最終順位** — 対象: iPhone Safari縦画面、PC。操作: 局結果と最終局後の対局結果を開閉。期待: 局、本場、供託、順位、得点差、次局/再戦操作が英語で表示・操作可能。最終局に達していなければ未確認。結果: 旧版 `66fb976` は2026-11-30にiPhone縦画面でNG。2026-12-01、ユーザーは前回修正版 `c7b380a` について関連する6確認がすべてOKと報告（詳細は後段）。
11. **オンライン作成・参加・待機** — 対象: PCの別プロファイル2つ、またはPCとiPhone Safari。操作: 1台で作成、別端末でコード参加、準備、座席確定、開始。期待: 参加者名・ルームコードを維持し、各端末で待機室と操作が正しく表示される。結果: 2026-12-01、iPhone Safari縦画面の割当後待機室で方角/名前重なりNG。その他のオンライン操作は未確認。
12. **日英混在オンライン対局** — 対象: PC＋iPhone Safari、またはPCの別プロファイル2つ。操作: 同じルームで片方を日本語、片方を英語にして数巡進め、局結果を開く。期待: 各端末は自身の言語を保ち、ホスト言語に強制されず、共有局面・得点は一致。結果: □ OK □ NG ☑ 未確認
13. **オンライン再接続** — 対象: PC＋iPhone Safari。操作: 英語参加端末で一時的に回線を切る/ページを再読み込みして復帰。期待: 同じ席・ルーム・対局状態を復元し、言語も英語のまま。日本語端末の言語は変わらない。結果: □ OK □ NG ☑ 未確認
14. **狭い画面での表示・操作** — 対象: iPhone Safari縦画面。操作: メニュー、ルール、待機室、卓下操作、鳴き候補、局結果、診断、PWA更新通知を英語で開く。期待: 文字欠け、重なり、画面外はみ出し、押せないボタンがなく、卓の操作領域とダイアログのスクロールを保つ。結果: 旧版 `66fb976` の最終順位は2026-11-30にNG、修正版 `c7b380a` の最終順位関連6確認は2026-12-01にOK。今回報告のオンライン待機室は同日にNG。その他の画面・環境は未確認。
15. **PWAオフライン英語起動・CPU対局** — 対象: iPhoneホーム画面PWA。操作: オンラインで最新アプリを一度読み込み、英語を選び、機内モードでPWAを終了・再起動してCPU対局。期待: 起動時から英語表示で、外部辞書通信なしにCPU対局と打牌ができる。結果: □ OK □ NG ☑ 未確認
16. **PWAオフライン言語変更** — 対象: iPhoneホーム画面PWA。操作: 機内モードのまま日本語→英語→日本語を切り替え、対局中の画面も見る。期待: 即時更新し、対局と保存済みルールを保持。結果: □ OK □ NG ☑ 未確認
17. **PWA更新後の保持** — 対象: iPhoneホーム画面PWA。操作: 英語を選択した後、新版の更新通知から更新して再起動。期待: 更新通知の英語表示、更新後も英語が保存され、CPU対局が続けられる。結果: □ OK □ NG ☑ 未確認
18. **Pages・itch.io相互対戦** — 対象: PCのPages版とitch.io候補Draft。操作: 一方でルーム作成し他方で参加、両方向で座席確定・打牌・再接続を試す。期待: 同じ本番Workerに接続して状態同期でき、各Originの言語設定が独立。公開済みitch.io版と混同しない。結果: □ OK □ NG ☑ 未確認

## Issue本文の受入条件6件

| # | 条件 | 判定 | 根拠・残件 |
| --- | --- | --- | --- |
| 1 | 初回選択、手動変更、再起動保持、日本語復帰 | 一部達成 | Chromium/WebKitで保存値・地域コード・優先言語・非対応言語・storage例外・相互切替・再読み込みを検証済み。公開版での実機結果は未確認。 |
| 2 | 英語で作成から最終結果まで操作でき、日本語残存なし | 一部達成 | Chromium/WebKitの混在オンラインfixtureでルーム作成、参加、準備、再接続、対局、最終結果まで実行し、画面DOMを検査済み。実Workerを使う公開対局は未確認。 |
| 3 | 日英端末のオンラインUI言語独立 | 一部達成 | `browser-online-waiting-room.py` が同一mockルームで言語非共有、再接続、各端末の切替、最終結果まで検証。公開Workerでの混在対局は未確認。 |
| 4 | 日本語機能、結果、得点、通信契約の回帰なし | 達成 | main SHA `66fb976070d237d75f13b97e9592f2c990246ef5` のrun `46392963267` で `npm test`、Worker型検査、日英Browser UI全4群、オンライン・環境分離検証が成功。Worker・通信v1・ルール判定の変更なし。Pages公開後の配信byte/snapshot auditも成功。 |
| 5 | iPhone Safari・PC代表幅で英語の欠け・重なりなし | 一部達成 | Chromium/WebKitで320/390/1280px、ダイアログ、卓、ボタンを検査。iPhone Safari実機は未確認。 |
| 6 | オフラインPWAの英語利用、実機未確認の明示 | 一部達成 | ChromiumのオフラインCPU対局、英語復元・切替、更新後保持が成功。iPhoneホーム画面PWAは未確認と明示し、下記に残す。 |

自動検証が達成した範囲と本人の実機確認は別に扱う。Issue #51はOpenのまま維持し、本文・チェックボックス・状態を変更しない。

## 2026-11-30 iPhone縦画面の順位重なり修正

### 報告と原因

ユーザーのiPhone Safari縦画面スクリーンショットでは、本番Pages SHA `66fb976070d237d75f13b97e9592f2c990246ef5` の「Match results」で `Rank 1`～`Rank 4` がCPU名・Youと重なっていた。実機確認項目10・14は旧版でNG、受入条件5は修正版公開後もiPhoneで再確認するまで未完了として扱う。

旧CSSの順位列は `2.25em`（実測36px）で固定され、順位ラベルには `white-space:nowrap` が指定されていた。320px表示のRange計測では英語 `Rank 1` の実幅が61.86px、名前列の開始位置が64.59px、順位文字の右端が82.45pxとなり、隣の列へ約17.86pxはみ出していた。既存検査は順位・名前・点数の要素矩形だけを比較していたため、固定幅の順位要素から文字が描画領域外へ出る状態を検出できなかった。

共通3列レイアウトの順位列と点数列を内容幅にするため、`.match-result-standings li` を `max-content minmax(0,1fr) max-content` に変更した。順位ラベルを短縮せず、フォントや点数を縮小せず、文字を切り捨てていない。名前列は既存どおり折り返す。ゲーム・順位計算・通信・保存データ・Workerは変更していない。

### 回帰テストと文字領域計測

`tests/browser_match_result_geometry.py` は各順位・名前・点数の `Range.getClientRects()` を取得し、順位が自身の列に収まること、文字領域同士に交差がないこと、すべての文字が行内に収まること、行・ダイアログ・文書に横はみ出しがないことを機械判定する。4行、長い英語名・日本語名、負点を含み、オフライン最終順位は `browser-round-end-ui.py`、オンライン混在は `browser-online-waiting-room.py` でChromium/WebKitを実行した。

修正前のテスト追加候補 [run 46407286047](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46407286047) は、Chromium/WebKit双方の320px英語オンライン順位で実際の重なりを検出して失敗した。修正後の最終候補 [run 46417785594](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46417785594) は必須CI全件に成功。mainの同一SHA [run 46419999451](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46419999451) も `npm test`、build、型検査、local-online、isolation両engine、Browser UI Chromium/WebKit全4群と最終auditに成功した。

| 画面幅 | 英語の順位/名前/点数列(px) | 日本語の順位/名前/点数列(px) | 長い名前の折り返し（英語/日本語） | 描画領域検査 |
| ---: | --- | --- | --- | --- |
| 320 | 61.86 / 66.72 / 110.22 | 27.14 / 139.67 / 71.98 | 14 / 3行 | Chromium・WebKit成功 |
| 375 | 61.86 / 118.42 / 110.22 | 27.14 / 191.38 / 71.98 | 8 / 2行 | Chromium・WebKit成功 |
| 390 | 61.86 / 132.52 / 110.22 | 27.14 / 205.47 / 71.98 | 7 / 2行 | Chromium・WebKit成功 |
| 1280 | 61.86 / 365.92 / 110.22 | 27.14 / 438.88 / 71.98 | 2 / 1行 | Chromium・WebKit成功 |

長い名前は画面幅に応じて折り返し、順位・名前・点数の全Range矩形が各セルと行内に収まり、セル間の重なり・文書横はみ出しがないことを全幅で確認した。WebKitではiPhone縦画面相当の320×480、375×547も追加実行した。ブラウザー検証のスクリーンショット一式は[Chromium Browser UI group 2 artifact 15378373329](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46419999451/artifacts/15378373329)と[WebKit Browser UI group 2 artifact 15379037226](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46419999451/artifacts/15379037226)に保存されている。これらは自動検証用であり、iPhone Safari実機結果ではない。

途中のBrowser UI失敗はテストfixtureの不備だった。`46414803351` ではアプリの通常renderを通さずダイアログへ直接結果を渡したため、結果形式表示の検査が不安定になった。`46416785182` では英語切替後に人間席名が `You` へ更新される既存仕様をfixtureが上書きしていなかった。最終候補ではアプリの通常renderを使い、英語選択後にテスト名を設定し、元の局結果表示を復元する際はテストfixtureのキャッシュを初期化した。最終候補・main SHAの全Browser UI検証は成功しており、許容条件を緩和していない。

### main統合、本番公開、成果物

候補・統合後main・公開SHAはいずれも `c7b380a21b8c3680797fd28f78457e125bf9b679`。candidateのpush CIは `46417785594`、mainの同一SHA CIは `46419999451`、本番公開は[run 46422117820](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46422117820)で、`production_validation=reuse` の検証、本番Pages deployment、served-byte/snapshot確認、公開後のPages専用auditが成功した。Pagesのみを公開し、Worker公開jobと開発環境公開はskipされた。公開台帳 `pages-verified` はproduction SHA `c7b380a21b8c3680797fd28f78457e125bf9b679`、development SHA `da1962ce27c500d9e01b998df2f0828794a7c1cd`、`pending=null`。

dispatch前の `gh auth status` は環境の `GH_TOKEN` を無効と報告し、`GH_TOKEN` を外した確認でも保存済みCLIログインはなかった。追加権限なしの最初のdispatch試行はGitHub APIへ到達する前にsandbox proxy接続制限で失敗した。認証情報を変更せず、許可されたネットワーク権限で同じdispatchを一度だけ実行し、run `46422117820` が作成されたことを確認した。重複dispatchはない。

Pagesの検証済み公開元はmain run `46419999451` のArtifact `15377819811` `pages-dist-c7b380a21b8c3680797fd28f78457e125bf9b679-1`、digest `sha256:acad5820b6b7d29229c4e47a347b57eb368bc41e45cb7aef7c6d966c47395fd3`、有効期限2027-02-28 12:34:52 UTC。本番Pages URLは <https://ak-sekine.github.io/heibon-mahjong/>。

itch.io配布候補はmain CI run `46419999451` の[Artifact `15378189201`](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46419999451/artifacts/15378189201)、`itch-dist-c7b380a21b8c3680797fd28f78457e125bf9b679-1`、657,575 bytes、digest `sha256:ecb0d5a0cec2339e83b20024ebfbf35cf5f9fcfd9d8c9e838a8c80ee441bc4dc`、有効期限2027-02-28 12:34:52 UTC。配布物はCIの単一HTML・iframe smoke検証を通過。itch.ioへのアップロード・公開設定変更はしていない。

### 修正版の実機再確認と受入条件

対象URL: <https://ak-sekine.github.io/heibon-mahjong/>。iPhone Safari縦画面で言語をEnglishにし、半荘戦の最終結果を開いて次を確認する。

1. **実機確認10・最終順位** — `Rank 1 / CPU1`、`Rank 2 / CPU2`、`Rank 3 / You`、`Rank 4 / CPU3`、各点数が重ならず判読できる。ダイアログをスクロールし、閉じる・次の対局・再戦とフォーカス復帰も確認する。日本語の「1位」～「4位」も確認する。
2. **実機確認14・狭い画面** — 同じiPhone縦画面で、メニューから英語を選んだ後に対局結果を再度開く。欠け・重なり・横スクロールがなく、順位・名前・点数と固定フッターの操作ができることを確認する。対局中の日本語/英語切替後も確認する。

両方とも旧公開版ではNGという報告を保持し、修正版の実機結果は本人の再確認まで未確認とする。他の実機項目1～9、11～13、15～18も成功扱いせず、従来どおり未確認。Issue #51はOpenのまま、Issue本文・受入チェックボックス・状態は変更していない。

| 受入条件 | 修正版公開後の評価 | 根拠・未確認事項 |
| --- | --- | --- |
| 1. 起動時の言語選択・手動変更・保存・日本語復帰 | 一部達成 | 既存Chromium/WebKit自動検証は成功。公開版での利用者実機確認は未確認。 |
| 2. 英語のルーム作成から最終結果、日本語残存なし | 一部達成 | main runのChromium/WebKit Browser UIで英語画面・オンライン結果を確認。実機の一連操作は未確認。 |
| 3. 日英混在オンラインの端末別表示 | 一部達成 | main runで混在オンライン・再接続・各端末の言語独立を自動検証。実機混在対局は未確認。 |
| 4. 日本語回帰・得点・通信仕様 | 一部達成 | `npm test` 1685/1685成功、今回の製品差分はCSSのみでゲームロジック・得点計算・通信v1・Workerに変更なし。今回候補の必須CIと日本語待機室描画は未確認。 |
| 5. iPhone Safari/PCの英語レイアウト | 未達 | 最終順位の前回修正版についてユーザーから6項目OKを受領したが、2026-12-01の最新報告でオンライン待機室の方角/名前重なりNG。今回修正候補は未公開・ブラウザー未検証。 |
| 6. オフラインPWA英語と未確認実機の明示 | 一部達成 | 既存PWA自動検証は成功。iPhoneホーム画面PWAと他の実機確認は未確認。 |

## オンライン待機室の座席表示・英語UIレイアウト横断調査

### 実機報告と確認履歴

ユーザーからの前回修正版（Pages SHA `c7b380a21b8c3680797fd28f78457e125bf9b679`）の本人確認は、次の6件がすべてOK、NG 0件、報告範囲内の未確認0件、備考なしと報告された。端末・OS・ブラウザー・配布先の詳細は報告されていないため補完しない。

1. 英語のRank 1～4と名前が重ならない。
2. 順位・名前・点数が欠けずに読める。
3. 日本語の最終順位表示に問題がない。
4. 日英切り替え後も正常に表示される。
5. ダイアログのスクロール・閉じる操作。
6. 次の対局・再戦操作。

この6件は前回の最終順位修正に対する実機OKであり、今回の待機室修正の確認結果ではない。旧版の最終順位NG記録も上記の履歴から削除していない。

今回のユーザー報告記載日は2026-12-01。iPhone Safari縦画面のオンライン待機室で座席確定後に `South / CPU2`、`West / CPU1`、`North / English` が重なるとの報告を受けた。Eastを含む4座席を調査対象とする。実機確認項目11（オンライン作成・参加・待機）と14（狭い画面での表示・操作）はNG、Issue受入条件5は未達。その他の実機項目は成功扱いしない。

### 原因、修正、文字領域計測の状態

作業開始時の `origin/main` と候補の起点は `6d3de55439f56742b8a3d56af5c795cf30326d36`。既存の割当済み座席レイアウトは各 `li` に独立した `2rem` の第1 Grid trackを指定していた。標準ルートサイズ16pxならtrackは32pxで、East/South/West/Northを折り返さない `.online-seat-wind` のテキスト列に固定される。報告された英語ラベルは、画面幅に応じて名前・状態欄が縮んでもその列幅に応じて短くならないため、方角文字が自身の列の外へ描画され得る構造だった。

CSSを `#online-seats[data-assigned="true"]` の共有Grid列 `max-content minmax(0,1fr)` とし、各座席行を両列にまたがる `subgrid` にした。これにより4行の方角列は最長方角名に合わせた同一幅になり、プレイヤー名の開始位置もそろう。座席確定前は親Gridを使わず、方角を隠す従来仕様を維持する。既存の名前省略、CPU/人間/空席、接続・準備状態、操作・スクロール構造を変更していない。英語だけの固定幅追加、フォント縮小、文字短縮・隠蔽はしていない。

**数値によるブラウザー文字領域計測は未実施。** Codex Cloud内の既知のChromium起動制限に従いブラウザーを起動しておらず、GitHub Actionsを実行できていないため、今回報告画面のRange幅、32px trackからの実測はまだ取得できていない。追加したブラウザーテストはRangeの `getClientRects()` を採取し、旧2remルールを一時注入したprobeで方角文字がtrackを越えることを検出し、修正後の共有track、座席名・役割・状態の交差、行境界、横overflowを検査する。旧ルールprobeを含むChromium/WebKitの前後測定値・スクリーンショットは、CI実行後に追記する。したがって、CSS上の根本原因は特定したが、実ブラウザー計測による確認は保留中である。

### 英語UIの横断レイアウト棚卸し

ソース/CSSの静的棚卸しは12画面群を対象にした。今回ユーザー報告以外に新たに実表示の不具合を確認できた箇所はない（追加発見0件、今回修正1件）。以下の「修正不要」はCSS/DOM構造の静的確認であり、今回の候補に対するChromium/WebKitの描画検証済みという意味ではない。

| 画面群 | 調査要素・根拠 | 静的調査結果・今回の扱い |
| --- | --- | --- |
| メインメニュー | 可変幅メニュー、通常の改行可能な項目、英語時の幅上限 | 固定高の文字枠を確認せず。既存のメニュー幅制御を維持。描画未確認。 |
| オフライン新規対局 | ルール選択、説明、スクロール本文、固定フッター | `minmax(0,1fr)` と独立スクロール領域、固定操作部を確認。新たな欠けは未確認。描画未確認。 |
| オンライン作成・参加 | 入力欄、形式選択、エラー、操作ボタン | `min-width:0`、改行可能メッセージ、スクロールと固定操作部を確認。描画未確認。 |
| ルール確認 | 項目名・説明・値、長い説明文 | 2列の可変Grid、`overflow-wrap:anywhere`、スクロールを確認。描画未確認。 |
| オンライン待機室 | 割当前後、4方角、名前、You/Host、CPU/空席、Connected/Ready | **確認された不具合**: 割当後の独立2rem方角列。共有max-content列/subgridへ修正し、文字領域回帰検査を追加。実ブラウザー計測は未確認。 |
| 卓上の座席・点数・局情報 | 風/座席名/点数、局、本場、供託、残り枚数 | 名前は `minmax(0,1fr)` と既定省略、点数はnowrap、中央情報はanywhere折返し。今回は具体的な重なりを確認せず、変更なし。画面検証未確認。 |
| 打牌・操作ボタン | Riichi/Tsumo/Ron/Pass等、処理状態、狭い画面 | 操作領域はwrap、英語時はボタン文言を折返し可能、最小押下高44px。具体的不具合未確認、変更なし。描画未確認。 |
| 鳴き判断・候補選択 | Chi/Pon/Kan、候補一覧、戻る、状態表示 | auto-fit Grid、折返し一覧、縦スクロールを確認。今回の文字重なりは未確認、変更なし。描画未確認。 |
| 局結果・役・符内訳 | 役名、翻/符、支払い、ドラ、説明 | 結果領域は折返し可能で内容部をスクロール。今回の新規欠けは未確認、変更なし。描画未確認。 |
| 最終順位・再戦 | Rank、名前、点数、結果操作 | 前回修正で順位・点数をmax-content、名前を可変折返しにしRangeテスト済み。ユーザーは前回修正版を実機6項目OKと報告。今回の候補では再検証待ち。 |
| 診断画面 | ヘッダー、コード、ログ、コピー/消去、固定フッター | 可変幅ダイアログ、コード折返し、ログpre-wrapと独立スクロールを確認。具体的不具合未確認、変更なし。描画未確認。 |
| エラー・再接続・PWA更新通知 | 可変エラー文、オンライン状態、更新通知とARIA | エラー/noticeは折返し可能。PWA通知の視覚文字は既存仕様で隠し、44px更新ボタンを表示。具体的不具合未確認、変更なし。描画未確認。 |

**前回停止時点の横断調査数:** 静的ソース/CSS確認12画面群、報告された不具合1件、今回の修正1件、新規に確認した別不具合0件。前回停止時点ではブラウザー描画による横断確認は0画面群完了／12画面群未確認だった。再開後の結果は末尾の最新追記に記録する。

### 回帰テストとローカル検証（前回停止時点）

`tests/browser-online-dialog-layout.py` を既存 Browser UI verification manifestのままChromium/WebKit双方で実行するテストとして拡張した。320×568、375×667、390×844、1280×800を含む既存viewport群、短い画面高、割当済み/未割当、日英、報告名・長い日英名・CPU・空席・Host・Connected/Readyを検査する。方角/名前/役割/状態のRange描画矩形、方角自身のGrid track内包含、行内包含、相互交差、名前列の位置揃え、dialog/document/行の横overflowを判定する。長い名前は既存のellipsisを確認し、短い高さでは最後の行へのスクロールと操作部の固定を確認する。旧2rem CSS probeが失敗を検知することを同じ自動シナリオで検証し、修正後の状態を続けて判定する。

今回候補に対して実行したローカル検証:

| 検証 | 結果 |
| --- | --- |
| `python -m py_compile tests/browser-online-dialog-layout.py` | 成功 |
| `python -m unittest tests.test_browser_regressions_selection` | 成功、20/20。既存manifest選択で同じBrowser UI scriptがChromium/WebKit両方の必須群に残ることを確認。 |
| `npm test` | 成功、1685/1685、失敗0。 |
| `npm run build` | 成功。TypeScript compile、Vite、PWA shell buildを含む。 |
| `npm run typecheck:worker` | 成功。Workerソースは変更なし。 |
| `VITE_ONLINE_API_URL=https://heibon-mahjong-online.ak-sekine.workers.dev npm run build:itch` | 成功。単一HTML構成のZIPをローカル生成。GitHub Actions検証済みArtifactではない。 |
| `git diff --check` | 成功。 |
| Browser UI Chromium/WebKit | **未実施**。Codex Cloudの既知のChromium起動制限に従いローカル起動せず。GitHub Actionsへ到達できず実行結果なし。 |

初回の待機室修正commitでは `src/style.css` と `tests/browser-online-dialog-layout.py` の2ファイルを変更した。ゲームロジック、得点、通信、Worker、Issue本文/状態、workflow、公開台帳は変更していない。今回のユーザー報告を受けた修正箇所の実機結果はユーザー再確認まで未確認とする。

### 前回停止時点の候補・統合・公開・配布候補（履歴）

| 項目 | 状態 |
| --- | --- |
| 開始時main | `6d3de55439f56742b8a3d56af5c795cf30326d36`。作業開始時のHEAD/origin/mainは一致、作業ツリーはclean。 |
| 候補ブランチ | `issue/51-online-waiting-room-layout`。実装・テスト候補SHA `e37bde9aed322cbb2400475973b00df59401ca88` はローカルcommit済み、未push・未CI検証。検証記録は追記中。 |
| 候補CI・Chromium/WebKit | 未実施。run URLなし。 |
| main統合・同一SHA CI・最終audit | 未実施。mainは変更していない。 |
| 本番Pages | 今回は未公開。過去に確認した公開SHA `c7b380a21b8c3680797fd28f78457e125bf9b679` が今回修正の公開済みSHAであるかのように扱わない。 |
| Worker/開発環境 | 変更・公開なし。Workerと通信契約に差分なし。 |
| itch.io | 候補SHA `e37bde9aed322cbb2400475973b00df59401ca88` からローカルZIPを生成: `artifacts/itch/heibon-mahjong.zip`、123,680 bytes、SHA-256 `0b1a2e530c9859111a55dd1d3f0d766d709e88ab424f0d4f51020a2475ad9a9b`。GitHub Actions Artifact ID/有効期限なし（CI未実施）。アップロード・公開設定変更なし。 |
| Issue #51 | GitHub読み取りでOpenを確認。本文・受入条件・状態を変更していない。 |

この段落は前回停止時点の記録である。その後、許可されたGitHub通信で認証が有効なことを確認し、候補push、CI、main統合、本番Pages公開が完了した。認証情報の変更は行っていない。

### 前回停止時点のIssue #51受入評価（履歴）

| # | 条件 | 前回停止時点の評価 | 根拠・未確認 |
| ---: | --- | --- | --- |
| 1 | 英語待機室の4方角と名前が重ならない | 一部達成 | 内容依存の共有列を実装。Chromium/WebKitのRange測定未実施。 |
| 2 | 座席・名前・役割・接続/準備状態が判読可能 | 一部達成 | 各領域と交差を検査するfixtureを実装。表示結果未取得。 |
| 3 | 4座席が整列し日本語に退行なし | 一部達成 | 日英共通の同一Grid trackを実装。両engine測定未実施。 |
| 4 | 320px以上で横はみ出し/意図しない欠けなし | 一部達成 | 対象幅とoverflow判定を追加。Browser UI結果未実施。 |
| 5 | 割当、準備、開始、再接続に退行なし | 未確認 | ロジック変更なし。今回候補のオンラインBrowser UIは未実施。 |
| 6 | 英語UI横断調査と確認された不具合の修正 | 一部達成 | 12群の静的棚卸し、報告済み1件を修正。12群の視覚回帰検証は未確認。 |
| 7 | 前回の最終順位修正に退行なし | 一部達成 | 前回修正版の本人6項目OKを保持。今回候補でのブラウザー再実行は未確認。 |
| 8 | 回帰テストがChromium/WebKit双方で成功 | 未確認 | 両engine用の必須テストを追加したが、Actions未実行。 |
| 9 | ロジック・得点・通信・操作性に退行なし | 一部達成 | 差分はCSSとブラウザー検査のみ。`npm test` 1685/1685、buildとWorker typecheck成功。オンライン視覚/操作回帰は未確認。 |
| 10 | Pages公開後、ユーザーが実機再確認可能 | 未達 | 認証失敗でcandidate push、統合、公開に未到達。 |

前回最終順位不具合の修正済み実機報告6件はOKとして維持する。今回の待機室修正の実機結果は未確認。Issue #51全体はOpenのままとし、実機確認10・11・14の今回候補での結果を成功扱いしない。

### 前回停止時点の実機再確認項目（公開前の履歴）

対象URLは修正版がPagesへ公開されるまで前回版のため、今回の確認開始には使わない。公開後に本番URL <https://ak-sekine.github.io/heibon-mahjong/> で英語を選び、オンラインルームを作成・参加し、座席確定後に4座席を確認する。以下の今回対象結果はすべて公開後に再報告を受けるまで `未確認` とする。

| 対象環境 | 操作 | 期待結果 | 結果 |
| --- | --- | --- | --- |
| iPhone Safari縦画面 | 英語でオンラインルームを作成し、参加者を入れて準備・座席確定 | East/South/West/Northと各名前・You/Host・接続/準備状態が重ならず、4名の開始位置がそろう。 | 未確認 |
| iPhone Safari縦画面 | 各座席を確認し、CPU/空席/人間席を含む待機、対局開始、再接続を試す | 4座席の名前/役割/状態が読め、座席確定前は方角なし。スクロールと固定操作ボタンが使える。 | 未確認 |
| iPhone Safari縦画面 | 日本語へ切替えて同じ待機室を確認し、英語へ戻す | 日本語の東/南/西/北も揃い、日英切替でルーム・準備・対局状態が変わらない。 | 未確認 |
| PCブラウザー | 320px/375px相当幅のDevToolsと1280pxで割当済み待機室を確認 | 4座席の全文字が読め、横スクロールや意図しない欠けがない。 | 未確認 |
| iPhone Safari縦画面・PC | 前回の最終順位を開き、ダイアログを閉じる/次対局/再戦 | 前回修正のユーザー報告6項目OKが引き続き再現し、今回CSSで退行しない。 | 未確認 |

実機結果を受領した後も環境情報は報告どおりに記録し、提供されていない端末/OS/配布先を推測しない。

## 2026-12-01 再開後の横断検証・main統合・本番公開

この節が現在のCI・公開状態を示す。上記の「前回停止時点」と記した表は当時の記録として残し、旧版のNGと前回修正版の実機OKを上書きしない。

### 開始時の状態と候補CIの失敗対応

| 項目 | 確認結果 |
| --- | --- |
| 作業開始時main | `6d3de55439f56742b8a3d56af5c795cf30326d36`。fetch後も同SHA。 |
| 候補ブランチ | `issue/51-online-waiting-room-layout`。リモート・ローカル候補は `8c2f4416336c17d358f2e42a379113ebcdccaace`。開始時作業ツリーはclean、mainからbehind 0 / ahead 14。14 commitは本Issueの待機室修正・検証調整・記録だけで、無関係な変更はなかった。 |
| GitHub接続 | `gh auth status` とGitHub API読み取りが成功。候補push・main push・workflow起動も通常の許可済み経路で成功。認証情報の変更は行っていない。 |
| 作業差分 | mainとの差は検証記録、ロケール変更時の宣言表示更新、待機室CSS、および既存Browser UI検査の11ファイル。Worker、通信契約、workflow、公開台帳、Issue本文は変更していない。 |
| 前回候補CI `46535189871` attempt 1 | WebKitのService Worker更新検査が15秒内にactivateを確認できず失敗。テストログと更新処理を切り分け、検査をskipしたり根拠なくtimeoutを延長したりしていない。 |
| 同 run attempt 2 | 失敗jobだけの再実行で `pages-dist-<SHA>-2` がなくArtifact取得に失敗。Artifact名が `github.run_attempt` を含むため、失敗jobのみの再実行は繰り返さず、新しいpushによる全CIを使った。 |
| 後続候補run `46551505849` / `46553492111` | 320pxへviewport変更した直後、Riichi宣言bubbleの既存resize処理が終わる前の文字矩形を検査していた。診断ログで原因を限定し、現在のresize処理後に再計測する待機を追加した。製品のサイズ制限は変更していない。 |
| 後続候補run `46555597655` | Playwright `wait_for_function` の引数を位置引数で渡す検査コードの誤り。keyword-onlyの `arg=` を使うよう修正した。 |
| 後続候補run `46557160989` | Rangeの文字矩形が子要素spanの境界を1px越える場合があったが、座席行内には収まっていた。検査をセル幅と行の表示範囲で判定するよう正し、文字領域同士の重なり判定は維持した。 |
| 最終候補CI | [run `46558736433`](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46558736433)、attempt 1、候補SHA `8c2f4416336c17d358f2e42a379113ebcdccaace`、必須job全件成功。 |

### 12画面群の代表Browser UI検証

静的棚卸し済みの12画面群に対し、既存Browser UI manifestの全シナリオをChromiumとWebKitの各2 shardで実行した。各shardが成功し、必要な英語文言・状態を実画面に出す検査を含む。全UI状態を機械的に複製したものではなく、長い英語文言や狭い画面で影響が出る代表ケースを検査した。

| 画面群 | 実行した代表シナリオ | 結果 |
| --- | --- | --- |
| メインメニュー | `browser-i18n.py` で英語起動、current language、切替、320/390/1280pxの表示幅を確認。 | Chromium・WebKit成功 |
| オフライン新規対局 | 英語の新規対局ダイアログ、ルール選択、CPU卓・操作領域とルール表示を確認。 | Chromium・WebKit成功 |
| オンライン作成・参加 | 英語の作成・参加・診断ダイアログを320/1280pxで開き、文字残存と表示幅を確認。 | Chromium・WebKit成功 |
| ルール確認 | オンライン待機室のルール表示とオフライン対局中のルール確認を実行。 | Chromium・WebKit成功 |
| オンライン待機室 | 20 dialogs、32 seat cases。割当前後、日英、CPU/人間/空席、長い名前、Host/You/Connected/Ready、短い高さを確認。 | Chromium・WebKit成功 |
| 卓の座席・点数・局情報 | 英語の4座席名、`East 1`、`Wall: 86`、DiscardボタンをRange矩形で検査。 | Chromium・WebKit成功 |
| 打牌・操作領域 | 打牌選択、Riichi、局面操作、押下可能な操作の表示を確認。 | Chromium・WebKit成功 |
| 鳴き・ロン判断・候補 | Pon/Chi/Pass、候補一覧、戻る、Ron/Pass RonとARIA名、描画文字の交差を検査。 | Chromium・WebKit成功 |
| 局結果・役・翻符内訳 | 英語の結果、役・牌姿・ドラ行、点数内訳を検査。 | Chromium・WebKit成功 |
| 最終順位・再戦 | 日本語・英語で4順位、長い名前、負点、次局・再戦の回帰を検査。 | Chromium・WebKit成功 |
| 診断画面 | `browser-i18n.py` から英語診断を開いて表示幅を確認し、診断の既存Browser UI検査も実行。 | Chromium・WebKit成功 |
| エラー・再接続・PWA更新 | 英語の待機室エラー、混在言語での参加・準備・再接続・対局、PWA更新通知を確認。 | Chromium・WebKit成功 |

今回の検査で確認した問題は2件で、修正も2件。報告された座席方角の重なり1件は `max-content` と `subgrid` を用いた共有列で修正した。横断検査中に、表示中のRiichi/Ron宣言bubbleが言語切替後も以前の文言のまま残る問題を1件確認し、宣言種別を保持して日英のラベルを再描画するよう修正した。その他の文字重なり・欠けの新規検出は0件。ゲーム状態、得点、通信契約は変更していない。

#### 文字領域と代表画面幅

`browser-online-dialog-layout.py` は各座席の方角・名前・役割・状態に `Range.getClientRects()` を使い、行/track内への包含、相互交差、名前列開始位置、dialogとdocumentの横overflowを判定する。旧 `2rem` CSSを注入するprobeはChromium/WebKitとも4/4代表幅でoverflowを検出し、修正後の共有 `subgrid` は全座席名の開始位置一致と0件の文字交差を確認した。実行幅は320、375、390、1280px。短い画面高、割当済み/未割当、日英、長い名前を含む。

オンライン卓の英語Range検査は320×568、375×567、390×844、1280×900で成功。4座席の名前開始位置はモバイルで `[7,7,7,7]`、1280pxで `[333,333,333,333]`、表示文字の交差0件、席文字の行内包含true、文書幅はviewportと一致した。`East 1`、`Wall: 86`、44px高以上のDiscard操作ボタンも収まった。

鳴き・ロン画面は320×568、375×567、390×844、1280×720で `Pon / Chi / Pass`、候補のARIA名、`Ron / Pass Ron` を確認し、文字交差はいずれも0件。PWA更新通知の `Update available` は320×568、375×635、390×844、1280×800でボタン幅124.30px・高44px、Range文字はボタン内に収まり、document横overflowはなかった。最終順位は320/375/390/1280px、日英で全順位の `rankFitsColumn`、3列の `textFitsCells`、行内包含、非交差を確認した。英語320pxの列幅はRank 61.86px / name 66.72px / score 110.22px。

Browser UI screenshot・計測artifactは候補CI run `46558736433` のChromium group 1 [`15444927662`](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46558736433/artifacts/15444927662)、Chromium group 2 [`15444992448`](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46558736433/artifacts/15444992448)、WebKit group 1 [`15444997191`](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46558736433/artifacts/15444997191)、WebKit group 2 [`15444318765`](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46558736433/artifacts/15444318765) に保存されている。Artifactファイル内部のスクリーンショットをこの環境へダウンロードできなかったため、画像そのものを別途目視したとは記録しない。上記の文字領域値はCIのテスト出力と自動assert結果に基づく。

#### 横断検証の集計と限界

| 対象 | 件数・状態 |
| --- | --- |
| 静的調査した製品UI画面群 | 12/12 |
| Chromium/WebKitのBrowser UI manifest | 4/4 shard成功（両engine） |
| 今回のIssueで報告された重なり | 1件、修正1件 |
| 横断中に追加発見した表示不具合 | 1件（宣言bubbleの言語更新）、修正1件 |
| その他の重なり・欠けの新規発見 | 0件 |
| 既存manifestで未実行の画面群 | 0件。個別全状態の網羅を意味しない。 |
| 未確認 | iPhone Safari実機での今回変更の再確認、Artifacts内画像の独立目視、Artifact内のitch ZIPのSHA256。 |

### 候補CI、main統合、Pages公開

| 段階 | SHA・run | 結果 |
| --- | --- | --- |
| 候補 | `8c2f4416336c17d358f2e42a379113ebcdccaace`、[run `46558736433`](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46558736433) | 全必須CIとChromium/WebKit Browser UI成功。 |
| main fast-forward | 開始main `6d3de55439f56742b8a3d56af5c795cf30326d36` から候補SHAへ通常push。 | `origin/main` は候補SHAと一致。fast-forward以外の統合なし。 |
| main必須CI | `8c2f4416336c17d358f2e42a379113ebcdccaace`、attempt 1、[run `46561182413`](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46561182413) | `npm test`、型検査、build、Chromium/WebKit isolation、local-online、Browser UI 4/4 shard、最終auditすべて成功。 |
| 本番Pages公開 | `8c2f4416336c17d358f2e42a379113ebcdccaace`、[run `46562888756`](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46562888756) | `production_validation=reuse`。same-run verified Pages artifactを再ビルドせず利用し、Pages-only deployment成功。 |
| 公開後audit | run `46562888756` の `publish / pages-only-audit` | 成功。served bytes、production snapshot、保持中development snapshotを検証。 |
| 公開台帳 | `pages-verified` commit `bb4f440cd781d840149f0fc28c8e203f9a012a41` | production SHA `8c2f441...`、`pending=null`。development SHA `da1962ce27c500d9e01b998df2f0828794a7c1cd` は維持。 |

公開対象はPagesだけ。Workerのコードと通信契約は変更せず、`publish / worker-credentials` と `publish / worker-only` はskip。既存production Workerのonline確認は成功したが再公開していない。development Worker/Pagesも変更していない。通常URL <https://ak-sekine.github.io/heibon-mahjong/> のHTTP応答と `release.json` を確認し、配信SHAは `8c2f4416336c17d358f2e42a379113ebcdccaace` だった。Issue #51はOpenのまま。

### 検証済みArtifact

| 用途 | Artifact | ID / digest / size | 有効期限 |
| --- | --- | --- | --- |
| 本番Pages元成果物 | [`pages-dist-8c2f4416336c17d358f2e42a379113ebcdccaace-1`](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46561182413/artifacts/15445513864) | ID `15445513864`; `sha256:b1bd5407a3ea273e30a3ac1a3384a7df1522fdd861be41f1a1c558315acbfcf4` | 2027-03-01 02:27:20 UTC |
| itch.io用production endpoint ZIPを含むArtifact | [`itch-html5-8c2f4416336c17d358f2e42a379113ebcdccaace-1`](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46561182413/artifacts/15445513882) | ID `15445513882`; `sha256:3a2a3cbfb3d3c4d8ceb8d7210b564724800d82bd2bad1d85da80f9896c3c965a`; 124,122 bytes | 2027-03-01 02:27:20 UTC |
| Browser UIで検証した単一HTML build | [`itch-dist-8c2f4416336c17d358f2e42a379113ebcdccaace-1`](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46561182413/artifacts/15445993150) | ID `15445993150`; `sha256:5905679fde9181aae287752ce6414e691566ce366a5b6a311c0d521b04f6d93d`; 657,611 bytes | 2027-03-01 02:27:20 UTC |

主配布候補は `itch-html5` Artifact。CIではproduction endpoint ZIPのsmoke検査が成功した。外側のGitHub Artifact digestは上表の値で、内部 `heibon-mahjong.zip` のSHA256とは別である。Artifact取得を試みたところ、GitHub Artifact storageがHTTP 403を返したため、ZIP内部のSHA256や内部画像値は未確認。これを理由に認証変更・迂回・再試行はしていない。itch.ioへのアップロードや公開設定変更も行っていない。

### ユーザーによる実機再確認

対象URLは <https://ak-sekine.github.io/heibon-mahjong/>。今回修正の実機結果は、ユーザー本人の再確認まで未確認のままとする。前回の最終順位修正版に対する本人報告6項目OKは別の既存記録として保持し、今回の確認結果へ流用しない。

| 対象環境 | 操作 | 期待結果 | 結果 |
| --- | --- | --- | --- |
| iPhone Safari縦画面 | 英語でオンライン部屋を作成・参加し、座席確定後に全4席を表示 | East/South/West/North、名前、You/Host、Connected/Readyが重ならず、4座席の名前開始位置が揃う。 | 未確認 |
| iPhone Safari縦画面 | 未確定状態、人間/CPU/空席、準備・開始・再接続を確認 | 未確定時は方角なし。状態文字が読め、スクロールと操作ボタンを使える。 | 未確認 |
| iPhone Safari縦画面 | 同じ待機室のままEnglish→日本語→Englishへ切替 | 各言語で方角と状態が読め、言語切替で参加者・準備・接続状態が変わらない。 | 未確認 |
| PCブラウザー | 320/375/390/1280px相当幅で割当済み待機室とオンライン卓を確認 | 文字欠け、重なり、意図しない横スクロールがない。 | 未確認 |
| iPhone Safari縦画面・PC | 最終順位、ダイアログのスクロール/閉じる/再戦を再確認 | Rank、名前、点数が読め、前回報告の操作が引き続き行える。 | 未確認 |

### 再開後の受入評価

| 条件 | 評価 | 根拠・残り |
| --- | --- | --- |
| 待機室4座席の方角と名前が重ならない | 自動検証は達成、実機確認は未確認 | Chromium/WebKit、旧2rem probe 4/4、修正後Range検査成功。Safari実機の本人確認待ち。 |
| 最終順位修正に退行がない | 自動検証は達成 | Chromium/WebKitで日英320/375/390/1280pxが成功。前回の実機6項目OKは保持。今回の実機再確認は未確認。 |
| 12画面群の代表描画確認 | 自動検証は達成 | Browser UI全4 shardが両engineで成功。Rangeによる重点検査は待機室、卓、判断、順位、PWA通知を含む。画像artifactの別途目視と実機は未確認。 |
| 候補・mainの必須CI | 達成 | candidate `46558736433`、main同一SHA attempt 1 `46561182413` が成功。 |
| 本番Pages公開と公開後audit | 達成 | run `46562888756`、Pages-only、served bytes/audit成功、台帳pending null。 |
| ユーザーが再確認できる状態 | 達成 | 修正版は本番URLで配信中。上記チェックリストの実施結果は未確認。 |

Issue #51はOpenのままとする。実機再確認前の項目を成功扱いせず、他の端末やOSを推定しない。

## 2026-12-02 最終実機確認・受入評価

本節は最終公開版に対するユーザー本人の実機報告と、Issue本文の受入条件6件に対する現行評価を記録する。以下の件数は本人からの報告であり、Codexの自動検証件数ではない。既存の旧版NG記録と前回修正版のOK記録は履歴として残す。

この最終記録を更新し始めた時点のmain SHAは `4beae7ffb55f08132f8013c9e84490cde9fb3606`。製品公開SHA、既存のCI・公開run、公開台帳の詳細は上記の「候補CI、main統合、Pages公開」を参照する。

| 確認内容 | OK | NG |
| --- | ---: | ---: |
| 最終順位修正版 | 6 | 0 |
| 待機室修正版（iPhone Safari） | 8 | 0 |
| 英語UI・PWA（iPhone Safari） | 12 | 0 |
| itch.io・Pages相互対戦（iPhone Safari） | 2 | 0 |
| PC（Windows 11 / Edge） | 5 | 0 |
| **合計** | **33** | **0** |

33件は同じ確認内容を含む延べOK報告件数であり、異なる確認項目33件を意味しない。iPhoneの端末型番・OS/ブラウザー詳細バージョン、PC実機の具体的viewport寸法・Edge詳細バージョンは本人報告に含まれていないため補完しない。PC環境名は報告どおりWindows 11 / Edge、iPhone環境名はiPhone Safariと記録する。旧版で発生した最終順位および待機室のNGは上記の修正版結果で消さず、各履歴節に保持する。

### Issue本文の受入条件6件：最終評価

自動検証の根拠は、製品SHA `8c2f4416336c17d358f2e42a379113ebcdccaace` の候補run [46558736433](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46558736433) とmain必須CI・最終audit run [46561182413](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46561182413)。本人実機の件数は直上の2026-12-02報告に限って引用する。

| 受入条件 | 達成状況 | 自動検証の根拠 | 実機確認の根拠 | 未確認事項 |
| --- | --- | --- | --- | --- |
| 初回言語選択、手動変更、再起動後の保持、日本語への復帰 | 達成 | 言語選択・保存・復元の単体検証とChromium/WebKit Browser UIが成功。main必須CIの `verify` と最終audit成功。 | iPhone Safariの英語UI・PWA 12 OK。PC（Windows 11 / Edge）5 OK。報告は集計で、各操作別の件数は未提示。 | 実機報告の各手順別内訳は未提示。挙動自体は自動検証で確認済み。 |
| 英語でルーム作成から最終結果まで操作でき、意図しない日本語残存なし | 達成 | 12画面群の横断Browser UI検証をChromium/WebKitで実行し、4 shardすべて成功。英語ダイアログ、卓、局結果、最終順位、再接続等の代表ケースを確認。 | 英語UI・PWA 12 OK、待機室修正版8 OK、最終順位修正版6 OK、itch.io・Pages相互対戦2 OK、PC5 OK。 | 宣言吹き出し表示中の言語切替を個別実機で行った報告はない。表示更新は自動回帰検証済み。Artifact画像の独立目視も未実施。 |
| 日本語端末と英語端末が同じオンライン対局に参加してもUI言語が独立 | 達成 | Chromium/WebKitの混在言語、再接続、参加者別表示検証、オンライン・環境分離検証が成功。Worker状態とwire protocolは言語非依存。 | iPhone Safariのitch.io・Pages相互対戦2 OK。 | 相互対戦の各操作・端末ごとの詳細内訳は未提示。個別の表示切替・再接続は自動検証済み。 |
| 日本語モードの既存機能・対局結果・得点計算・通信仕様に回帰なし | 達成 | `npm test`、build、TypeScript・Worker型検査、Chromium/WebKit、local-online、環境分離がmain必須CIで成功。今回の修正でゲームロジック・得点計算・通信契約を変更していない。 | 最終順位修正版6 OK、待機室修正版8 OK、相互対戦2 OK、PC5 OK。 | 実機報告は集計で、日本語モード各操作の個別内訳は未提示。自動回帰検証と差分確認は完了。 |
| iPhone SafariとPCの代表画面幅で英語の欠け・重なり・画面外はみ出しなし | 達成 | Chromium/WebKitで320、375、390、1280pxを検査。待機室・卓・操作・局結果・最終順位等の文字領域、交差、横overflow検査が成功。 | iPhone Safariの待機室8 OK、英語UI・PWA12 OK、相互対戦2 OK。PC（Windows 11 / Edge）5 OK。 | PC実機の具体的viewport寸法は未提示。代表幅は自動検証で確認済み。端末・OS・ブラウザーの詳細版も未提示。 |
| オフラインPWAで英語を表示でき、未確認の実機項目を明示 | 達成 | オフライン状態の英語起動・辞書利用・言語保持/切替・更新後動作を含むPWA検証が成功。辞書はアプリに同梱。 | iPhone Safariの英語UI・PWA12 OK。 | 本人の集計にオフライン操作ごとの内訳はない。個別端末の宣言中切替、PC viewport、端末/ブラウザー詳細、itch.ioへアップロードされたZIP本体の厳密なSHA-256照合、Artifact画像の独立目視は未確認として明示する。 |

**最終評価: 6/6達成。Issue #51は受入条件上Close可能。** 上表の未確認事項は実機報告の粒度または追加の証跡精度に関するもので、Issue本文の6受入条件を未達にするものではない。旧版の最終順位・待機室NG記録は修正前の履歴として維持する。ユーザー指示に従いIssue本文・チェックボックス・状態には変更を加えず、Issue #51はOpenのままにする。

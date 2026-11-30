# Issue #51 英語UI：検証記録と実機チェックリスト

2026-11-29。作業開始時の `origin/main` は `f6342df53d284a262e0b96e9569b5d9f47961759`、作業ブランチは `issue/51-english-ui`。Issue #51はOpen、本文・チェックボックス・状態は変更しない。[Issue #50](issue50-i18n-foundation.md)の最終評価は5条件すべて達成、iPhone XSの本人報告11件OK、本番公開source SHAは `547022c3419a6b8217f73f0f356c9c906d04c882`。今回の版の実機結果へ流用しない。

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

**横断調査数:** 静的ソース/CSS確認12画面群、報告された不具合1件、今回の修正1件、新規に確認した別不具合0件。ブラウザー描画による横断確認は0画面群完了／12画面群未確認。既存の過去runは過去SHAの根拠としてのみ参照し、今回候補の結果に流用しない。

### 回帰テストとローカル検証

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

実装差分は `src/style.css` と `tests/browser-online-dialog-layout.py` の2ファイル。ゲームロジック、得点、通信、Worker、Issue本文/状態、workflow、公開台帳の変更はない。今回のユーザー報告を受けた修正箇所の実機結果はユーザー再確認まで未確認とする。

### 候補・統合・公開・配布候補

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

GitHub CLI状態は `gh auth status --hostname github.com` が `GH_TOKEN` をinvalidと報告した。保存済みCLIログインへの切替やtoken変更は行っていない。したがって候補push、Actions必須CI、main統合、本番Pages公開、GitHub配布Artifactの作成を行っていない。これはHTTP応答を伴うworkflow失敗ではなく、ローカルCLI認証状態の失敗であり、Actions run URLはない。公開処理を再開するには、ユーザー側でCodex Cloudへ供給されているGitHub CLI認証を有効化したうえで再実行が必要。認証情報自体を会話へ貼り付けないこと。

### 今回の修正に関するIssue #51受入条件

| # | 条件 | 現時点の評価 | 根拠・未確認 |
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

### ユーザーによる今回の実機再確認

対象URLは修正版がPagesへ公開されるまで前回版のため、今回の確認開始には使わない。公開後に本番URL <https://ak-sekine.github.io/heibon-mahjong/> で英語を選び、オンラインルームを作成・参加し、座席確定後に4座席を確認する。以下の今回対象結果はすべて公開後に再報告を受けるまで `未確認` とする。

| 対象環境 | 操作 | 期待結果 | 結果 |
| --- | --- | --- | --- |
| iPhone Safari縦画面 | 英語でオンラインルームを作成し、参加者を入れて準備・座席確定 | East/South/West/Northと各名前・You/Host・接続/準備状態が重ならず、4名の開始位置がそろう。 | 未確認 |
| iPhone Safari縦画面 | 各座席を確認し、CPU/空席/人間席を含む待機、対局開始、再接続を試す | 4座席の名前/役割/状態が読め、座席確定前は方角なし。スクロールと固定操作ボタンが使える。 | 未確認 |
| iPhone Safari縦画面 | 日本語へ切替えて同じ待機室を確認し、英語へ戻す | 日本語の東/南/西/北も揃い、日英切替でルーム・準備・対局状態が変わらない。 | 未確認 |
| PCブラウザー | 320px/375px相当幅のDevToolsと1280pxで割当済み待機室を確認 | 4座席の全文字が読め、横スクロールや意図しない欠けがない。 | 未確認 |
| iPhone Safari縦画面・PC | 前回の最終順位を開き、ダイアログを閉じる/次対局/再戦 | 前回修正のユーザー報告6項目OKが引き続き再現し、今回CSSで退行しない。 | 未確認 |

実機結果を受領した後も環境情報は報告どおりに記録し、提供されていない端末/OS/配布先を推測しない。

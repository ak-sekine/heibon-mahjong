# itch.io 公開準備・更新手順（Issue #46）

更新日 2026-11-29。現行候補と残作業は直下の「現行候補・確認」を参照。以下の旧候補・ライセンス不足の記述は当時の履歴であり、現行候補の状態ではない。この文書は準備資料であり、管理画面の設定済みや公開許可を意味しない。最新の[環境運用](environments.md)と[v1通信互換性](online-compatibility.md)を優先する。

## 現行候補・確認（2026-11-29 UTC）

- 基準main `24c9fbd05a78510d028c7f04747a285c21734def` と配布元 `32c3dd7a48369e4dbf155550d35575d69a0646e2` の差分は検証・運用文書3件のみ。新ZIP生成・再アップロードは不要。[artifact 15252075166](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46115547301/artifacts/15252075166) の内側ZIPはCIログで100,030 bytes、SHA-256 `62228077b80acfdcf4761721903d5bf5259ffe61e6981fd2cc9159ecdfa783a4`。外側artifactのdigestは `c4dbf216113ac319d9f84243cddb3be05b393ea540e9df2a2b70120b5797d3be` で別物。
- 本人は最新ZIPのDraftアップロード後、オンライン9/9、オフラインCPU 5/5をOKと報告。オンラインにはiPhone Safariを使用。当時の報告にないCPU側端末、対戦方向、再接続等は推測しない。Draftのファイルdigestは独立照合していない。
- [CI 46115547301](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46115547301) のverify・Chromium/WebKit実ZIP smoke・auditは成功。実機ではない。ZIPはVite 7.3.7原文 `THIRD-PARTY-NOTICES.txt` を同梱しPWAアイコンを含まない。Pagesの通知とアイコン権利は #72 に別途残る。
- 2026-11-29に本人が現行DraftとPages版でCPU操作・両方向参加・同期・再接続・Pages PWAの機内モードCPU操作を12/12 OKと報告。PCはWindows 11/Edge、iPhoneはiPhone XS iOS 18.7.12/Safari。個々の端末別操作内訳は報告されていない。詳細と再接続の原文は[検証記録](../verification/issue46-itch-html5-2026-11-05.md#2026-11-29-ユーザー実機確認と受入再評価)を参照。確認済み実機試験の再実施は不要。
- 2026-11-29の本人報告で画像5枚の採用・管理画面の設定保存・Draft維持を確認。詳細は[最終評価](../verification/issue46-itch-html5-2026-11-05.md#2026-11-29-公開準備最終確認と最終受入評価)。一般公開は所有者の判断。#72・#73・#74は解決済みとはしない。

**2026-11-29 権利に関する本人回答**: 本体コード・名称・説明文を公開する権限、牌の絵柄・文字・配色を公開する権限、許諾が必要な未確認の外部素材・共同著作者が存在しないこと、ゲーム画面をスクリーンショットとして公開する権限、PWAアイコンの出典・利用許諾を確認できることについて、本人はいずれも「はい」と回答した。補足原文は「codexで作成しました。」。これは本人申告であり、独立した権利調査ではない。アイコンの具体的な作成履歴・利用条件はこの回答以上には特定しない。アイコンはitch ZIPに含まれず、公開画像にも使用しない。Viteの第三者ライセンス原文は現行ZIPに同梱済み。本体の新しいライセンスは設定しない。

**管理画面（本人報告）**: 2026-11-29、本人はHTML Game・現行ZIP・ブラウザー実行、Desktop・Mobile friendly、無料・任意支援、タイトル・紹介文・詳細説明、日本語・ジャンル・タグ、カバー・スクリーンショット4枚、Viteクレジット、Draft維持・設定保存を各OKと報告。Codexは管理画面を直接確認しておらず、個別の設定値は推測しない。Publicへの切り替えは所有者の判断・操作。

**公開画像候補（2026-11-29確認）**: ユーザー提供の4画像を元に作成。PC元画像は各978×1013、iPhone元画像は1125×2436。以下の5枚を本人が最終採用した。スクリーンショットは以下の順を推奨する。

1. [PC CPU対局](../screenshots/itch-release/01-pc-cpu.png) — 970×929、217,302 bytes
2. [iPhone CPU対局](../screenshots/itch-release/02-iphone-cpu.png) — 1080×2160、802,033 bytes
3. [PCオンライン対局](../screenshots/itch-release/03-online.png) — 970×929、208,427 bytes
4. [和了・局結果](../screenshots/itch-release/04-round-result.png) — 970×929、92,372 bytes

**iPhone画像のサイズ修正（2026-11-29）**: itch.io管理画面で `Image is greater than the maximum dimensions of 3840x2160 (you selected a 1125x2250 image)` と拒否されたとの本人報告を受け、1125×2250から1080×2160へ縦横とも96%に等比縮小した。PNGを維持し、追加の切り抜きや描画変更はしていない。5枚とも幅3840px・高さ2160px以下を確認。修正版のアップロード成功は2026-11-29に本人がOKと報告した。Codexは管理画面を直接確認していない。

[カバー](../screenshots/itch-release/cover.png) — 630×500、107,564 bytes。PC CPU卓の実画像を等比縮小し、深緑背景・淡金タイトル・細い金枠を合成。文字描画には実行環境のDejaVu Sans Boldを使用し、そのBitstream Veraライセンスを確認。フォントファイル自体は追加していない。

PCはブラウザー枠を、iPhoneはステータスバーとホームインジケータを切り抜いた。PCスクリーンショットは伸縮なし、iPhoneは下記のとおり等比縮小し、PNGで保存。元画像を上書きしていない。元画像・加工後画像を実見し、主要な卓・ボタン・結果表示、現行UIとの整合を確認。個人情報、ルームコード、認証情報、他者の非公開牌、開発・診断表示は見当たらなかった。オンライン画面の「ユーザー1／2」は表示名であり、実際の人物やiPhone画像の配布元は推測しない。局結果ダイアログが背後のタイトルに重なるのは元画像の表示どおり。視覚確認は秘密情報不在の完全な証明ではない。

画像は `docs/screenshots/itch-release/` に保管。Viteの入力・publicコピーとitchパッケージのallowlist、PWAのdist配下のprecache対象を確認し、これらのdocs画像がゲームZIP・PWAキャッシュに入る経路はない。ゲーム画面や配布物は変更していない。

## 掲載用の文章

**タイトル**: HEIBON MAHJONG

**短い紹介文**: CPUとの対局や、ルームコードを使ったオンライン対局を楽しめる四人打ち麻雀。

**詳細説明**:

> HEIBON MAHJONGは、ブラウザーで遊べる四人打ちリーチ麻雀です。CPU3人との対局を始めたり、ルームコードを共有して友人とオンラインで対局したりできます。東風戦・半荘戦やCPUの難易度などを選べます。
>
> 牌をクリックまたはタップして選び、画面に表示されるボタンで打牌・リーチ・鳴き・和了などを操作します。PCではTabで項目を移動し、EnterまたはSpaceでも選択・確定できます。対局に応じた操作が表示されます。
>
> オンライン対局では、卓を作成してルームコードを共有するか、コードを入力して参加します。GitHub Pages版とitch.io版のプレイヤーも同じ卓に参加できます。ルームの作成・参加と対局中の同期にはインターネット接続が必要です。
>
> ホーム画面からの起動や、オフラインでCPUと対局したい場合は、[GitHub Pages版](https://ak-sekine.github.io/heibon-mahjong/)をご利用ください。Pages版は初回のオンライン起動と端末への保存が必要です。itch.io版のオフライン起動やホーム画面へのインストールは保証していません。
>
> iPhoneやPCのブラウザーで遊べます。端末・ブラウザーや画面の大きさによって表示や操作が異なる場合があります。Android、Firefoxなど、実機未確認の環境があります。
>
> 不具合の報告は[GitHub Issues](https://github.com/ak-sekine/heibon-mahjong/issues)へお願いします。端末・ブラウザーと操作手順をお知らせください。ルームコード、認証情報や他の参加者の個人情報は投稿しないでください。

推奨タグ: Mahjong、Strategy、Singleplayer、Multiplayer、Browser（管理画面に存在する正確な候補から実態に合うものを選ぶ）。言語は日本語。料金は無料を基本とし、任意支援は所有者が選択する。本人の権利回答、画像の採用、管理画面の確認と保存を記録済み。一般公開は残存リスクを確認して所有者が判断する。Viteの通知は現行ZIPに同梱済み。

## 過去の配布候補と自動検証の範囲（履歴）

CI成功済み製品ツリー `77c6c35cc381ffe6987f4ace8bca8cff0fe1653f` と基準mainとの差は `docs/verification/issue69-pages-phase2b2.md` のみ。対象CI [46045430838](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46045430838) のverify・Chromium/WebKit・local-online・auditは成功。[artifact 15222436013](https://github.com/ak-sekine/heibon-mahjong/actions/runs/46045430838/artifacts/15222436013) は本番Worker接続先を用いた `itch-html5-77c6c35cc381ffe6987f4ace8bca8cff0fe1653f-1`、2027-02-25まで有効。外側artifactのSHA-256は `30fe2513c921f983b1f10c3bbc9a7f29ae01bb138d68d15da7d0a629308e65aa`。内側には `heibon-mahjong.zip`、`SHA256SUMS`、`source-sha.txt` を保存する設定。外側digestは内側ZIPのdigestではない。

正式GitHub連携でartifactのファイル参照取得に成功したが、この実行環境は参照先取得でHTTP 403となり、内側の内容やdigestを直接確認できなかった。ユーザーがGitHub上のartifactを取得できる場合、外側を展開し `SHA256SUMS` と内側ZIPを照合する。内側ZIPをさらに展開してアップロードしない。CIのBrowser UIは同じ製品ツリーの `https://online-mock.invalid` を指定した別ビルド `dist-itch` をChromium/WebKitで検証する。本番接続ZIPそのもののバイト列のブラウザー実行を証明しない。

代替ZIP: `artifacts/itch/heibon-mahjong.zip`（ローカル生成、2026-11-28、ソース `c2ffd745a53eb5273155c8f71761a7eefd877381`、92,120 bytes、SHA-256 `294a8f0ea85c79655f0cffb069b474f0a66a2f944c03987efb3548b99ff289ed`）。`index.html`、`assets/main-B-E01t_8.js`、`assets/main-XaFuRHRL.css` の3ファイル、展開後352,940 bytes。`build:itch`・CRC・既存パッケージテスト成功。HTMLのCSS/JS参照は `./assets/`、PWA manifest・SW・アイコン・検証ページは含まれない。本番API `https://heibon-mahjong-online.ak-sekine.workers.dev` がバンドルに存在し、開発WorkerやmockのURLは検出されなかった。`localhost` / `127.0.0.1` 文字列はURL安全判定の許容条件として残り、接続先として設定されたことを意味しない。代表的な秘密鍵・GitHub token・AWS access key形式は検出されなかったが、網羅的な秘密情報不在の証明ではない。ローカルZIP自体のChromium/WebKit実行は未実施。Viteのライセンス表示の不足を確認するまで、このZIPを一般公開用として確定しない。

現在DraftのSHA・digest・配布日は不明。ユーザー実機による現行Draftの確認と新ZIPの検証を混同しない。新候補に更新する場合は、権利・配布条件を整理したZIPについて、元SHA・ZIP digest・日付・確認結果を記録し、以下を実施する。SHA一致はPages・Worker・itch間の通信互換性の前提ではない。

## 過去の権利・クレジット調査（履歴：現行状態は以下の追加対応を参照）

| 対象 | 根拠と現状 | 公開前の処理 |
| --- | --- | --- |
| 本体コード・ゲーム名・説明文 | repositoryにLICENSEは見つからず、`package.json`はprivate。これだけでは著作権者や公開物への許諾条件を確定できない | 権利者が公開権限・名称・文言を確認。新しい本体ライセンスは独断で設定しない |
| Vite補助コード | ZIPのJS先頭は `node_modules/vite/dist/node/chunks/config.js` のmodulepreload polyfillと対応。Vite 7.3.7の `node_modules/vite/LICENSE.md` はMIT、Copyright (c) 2019-present, VoidZero Inc. and Vite contributors。原文は同ファイルおよび [Vite LICENSE](https://github.com/vitejs/vite/blob/v7.3.7/packages/vite/LICENSE.md) | MITの著作権・許諾原文をコピーに含める条件を確認。現行ZIPにはライセンスファイルがない。ページだけで十分と仮定せず、配布方法の修正・表示を別途判断 |
| 直接開発依存 | `package-lock.json` とインストール済みmetadata: TypeScript 5.9.3 Apache-2.0、Vite 7.3.7 MIT、Wrangler 4.151.2 MIT OR Apache-2.0、ws 8.22.0 MIT | build/test用。Vite生成polyfillは上記のとおり配布JSへ入る。各原文は各packageのLICENSEを参照 |
| 間接開発依存 | lockfileの各package metadataにMIT、Apache-2.0、LGPL-3.0-or-later、ISC、BSD-3-Clause、CC0-1.0、0BSD等の宣言あり。プラットフォーム別任意依存を含む | 開発時の利用とブラウザー配布を混同しない。Vite以外の生成コードの完全な来歴は未確定。必要なNOTICEと同梱対象を確定する |
| 麻雀牌 | `src/rendering/tile-svg.ts` にSVG描画を実装。別画像はZIPにない | ソース内の絵柄・文字の権利と出典を権利者が確認。自作であることをファイル名のみから断定しない |
| PWAアイコン | `public/icons/` に提供されたPNG。履歴 `83804ced632424cfd3a77059589f36e47a21ab09` は “provided design”。`build-pwa.mjs` は既存ファイルを保持し、欠落時のみ代替を生成 | 出典・著作者・公開利用条件が不明。coverに利用しない。旧#46記録の「生成されたオリジナル」は現行素材に関して誤り |
| フォント | `src/style.css` と牌SVGはsystem-ui等の端末フォントを指定。ZIPにフォントファイルなし | スクリーンショットに写るフォントは利用環境依存。画像化して配布する条件を確認 |
| 背景・音声 | ZIPはHTML/CSS/JSの3ファイル。外部画像・音声ファイルは含まない。CSS・SVG内の描画とコードの出典は別途確認 | 素材を外部提供していないことを確認。見落としの可能性は残す |
| 公開画像 | 現行UIの公開用画像はまだ選定・権利確認できていない | 他人の手牌・room code・token・個人情報・検証表示を含まない画像を確認。出典と撮影日も記録 |

MITの必要表示を含む原文（配布実装へ反映するかは別途判断）:

```text
MIT License

Copyright (c) 2019-present, VoidZero Inc. and Vite contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## 管理画面・更新

2026-11-29の本人確認・保存結果は冒頭を参照。以下は将来の更新時に再利用する手順であり、今回の設定未確認を意味しない。

実画面は未確認。表示名はitch.ioの変更により異なることがある。[HTML5公式](https://itch.io/docs/creators/html5)、[ページ作成](https://itch.io/docs/creators/getting-started)、[料金](https://itch.io/docs/creators/pricing)を2026-11-28に確認。

1. 権利・配布条件を解消後、対象ZIPのsource SHA、digest、サイズを確認し、Dashboardの既存DraftのKind of projectがHTML Gameであることを確認する。Uploadsで内側ZIPを選び、ブラウザーで実行するファイルとして指定する。外側artifactをそのまま指定しない。
2. DesktopはClick to launch in fullscreenを推奨。固定埋め込みを選ぶ場合は実測viewportを確認し、必要に応じてfullscreen buttonを設定する。iPhoneでのタッチと画面サイズを確認後、Mobile friendly設定を判断する。公式上モバイルではクリックで全画面起動する。設定の名称や実際の画面は未確認。
3. 無料を基本とし、任意支援の有無はユーザーが選択する。説明文・日本語・関連タグ・coverと3〜5枚の画像を設定する。cover推奨630×500、比315:250、最低315×250。画像枚数・推奨寸法はZIPの必須条件ではない。
4. VisibilityはDraftのまま保存。ZIPの取得元、ソースSHA、内側digest、アップロード日時、確認者・端末・結果を記録する。以下の手順で新ZIPを確認する。旧Draftの報告とは分ける。
5. 公開不適合や不具合があればPublicにせず調査する。公開後に問題が見つかった場合は、所有者が公開停止・旧版への戻しを判断する。旧版のSHA・digestとWorker契約、保存データの互換性を証拠で確認できない場合は切り戻さず調査する。新規Public化・設定変更はユーザーが行う。

## 過去の実機チェックリスト（履歴：現行の最小確認は冒頭を参照）

旧Draftについては#69の11項目中、双方の作成・参加、操作・状態同期、切断後の再接続が本人報告OK。ただし端末内訳・各操作・復元状態は未列挙。#46では2026-11-05にiPhone SafariのDraft起動OK・CPU「問題なさそう」。#31では2026-11-03にiPhone SafariでPagesをホーム追加・起動し、機内モードでCPU新規対局開始・操作がOK。#69では2026-11-28の本番PWA更新・再起動、CPU基本操作がOK。これらの対象日・配布物は異なるため、新ZIPでの確認に移記しない。

共通判定: **OK** は指定操作を実行し期待結果を確認、**NG** は実行して不一致・エラーを確認、**未確認** は未実施・局面未発生・操作や結果を特定できない場合。確認日、PCのOS・ブラウザー、iPhone機種・iOS、使用ZIP digest、Pages側の利用版を記録する。対局中のスクリーンショット・報告にルームコードや認証情報を残さない。

| 対象・端末 | 手順 | 期待結果・必要な理由 |
| --- | --- | --- |
| 新Draft・PC | Draftを開きCPU新規対局を開始、牌選択と打牌を行う | 表示され操作可能。旧DraftではPCの対象が特定されていない |
| 新Draft・iPhone Safari | Draftを開きCPU新規対局を開始、牌とボタンをタップして打牌 | 起動・タッチ操作が正常。旧DraftのiPhone報告を新ZIPへ転用しない |
| 新Draftと本番Pages・PC＋iPhone | Pagesで卓作成→itchから参加、続いて逆方向も実施。準備・座席確定・開始後、打牌し双方を比較 | 両方向で参加し、各操作・状態が双方で一致。旧Draftの両方向参加は報告済みだが新ZIPと個別操作は未確認 |
| 同じ対局 | 実際に可能な局面で鳴きを実施し、続けて和了まで進め、双方の公開面子・結果を比較 | 鳴きと和了結果が一致。局面が発生しなければ未確認。報告されていない個別操作を推測しない |
| 同じ対局 | 一方の接続を切り、復帰して再接続。相手側の状態と自分の画面を照合 | 対局状態が復元し操作を継続可能。旧Draftは再接続OKだが新ZIPと復元状態は未確認 |
| Pages PWA・iPhone Safari | 既存インストールと#69更新・再起動の報告を維持。直近公開版での回帰を追加確認する場合、一度オンライン起動後、機内モードでホーム画面から起動しCPU新規対局・打牌。未導入の場合のみ共有からホーム画面へ追加 | 起動・操作可能。#31の旧版では実機OK、現行版での機内モードCPUは明示されていない。新Draftの更新とは独立 |

WebSocket Handshake Originの実測は診断情報であり、#46の受入条件に追加しない。実行Originと過去のWorker受信HTTP Originは `https://html-classic.itch.zone`、Handshakeヘッダーは未確認。異常時にNetworkまたはWorkerログから別々に観測する。

## ライセンス同梱の追加対応（2026-11-28）

以降の候補では、`scripts/package-itch.mjs` がロックファイルとインストール済みViteのversion `7.3.7`、MIT表記、`LICENSE.md` のSHA-256 `a77a1c089806b39ad339535bdf3677f636c91d96693e8ad7b11fe733f650ea64` を照合し、原文全体を変更せずZIP直下の `THIRD-PARTY-NOTICES.txt` に入れる。これはVite coreのMIT原文に加えてVite配布物に同梱された依存ライセンス一覧も含む。ZIPは厳格なallowlistのままであり、任意のtextやdirectoryを許可しない。原文が欠落・変更・version不一致の場合は生成を中止する。Vite更新時は実際の生成コードと原文を再確認し、versionとdigestを更新する必要がある。

対象バンドルのsource importsはアプリ内の相対moduleで、Viteのmodulepreload polyfillが出力JSに含まれる。Viteの他の生成補助コードも同じ配布原文の対象とし、他のnpm packageがクライアントに直接importされている証拠は確認していない。完全なコード来歴を保証するものではない。TypeScript・Wrangler・ws等は開発・ビルド・テストの依存であり、すべてがブラウザーへ配布されたという意味ではない。

利用者向けページのクレジット欄には次を掲載する。ZIPにはVite原文全文がある。リンク先はブラウザーでも閲覧できる原文である。

> This game includes code generated by Vite. Vite is licensed under the MIT License. Copyright (c) 2019-present, VoidZero Inc. and Vite contributors. [Vite license and third-party notices](https://github.com/vitejs/vite/blob/v7.3.7/packages/vite/LICENSE.md).

Pages影響: ローカルの本番・開発Pagesビルドでもmodulepreload polyfillを確認した。両buildには今回の通知ファイルは含まれず、公開済みPagesの内容を今回直接再取得したものでもない。Pages向け表示・同梱方法および既存PWAキャッシュの扱いは別途対応する。今回Pages・Workerへの修正や再公開はしない。

画像: 本番接続先ZIPを使うCIのCPU smokeが成功した場合、Chromium/WebKitの390×844画像をCI artifact `itch-release-cpu-<browser>-<SHA>-<attempt>` に保存する。CPU相手のテスト画像だが、実画像・権利・表示内容を人が確認するまでは公開保留。cover、PC、オンライン、局結果の公開画像は未用意。現行DraftでCPU対局、PCブラウザーで卓全体、オンラインで公開情報のみの卓、局結果をそれぞれ撮影し、room code・ユーザー名・非公開牌・通知・ログを含まないことを実際に確認する。coverは許諾済みの現行卓を用い、タイトルを入れた630×500素材を別途準備する。出典未確認のPWAアイコンは使用しない。

所有者への具体的な確認: (1) 本体コードとゲーム名の権利者・itch.ioでの公開権限、(2) `src/rendering/tile-svg.ts` の牌模様・文字や配色の出典と再配布権限、(3) `public/icons/` の「provided design」の提供者・利用許諾（itch ZIPには含まれないがPagesとcover候補に影響）、(4) 公開画像に写るゲーム画面・端末フォントの画像利用権限、(5) 他の著作者・外部素材の有無。名称・ルールの文章や素材について権利不明なものを使用可能とは断定しない。

Issue #71の選択フィードバック追加に伴い、旧配布候補 artifact 15245282604 は当時の証跡として保持する。新しい公開用候補は変更後の必須CI・実ZIP検証から確定する。

新候補と実機報告は [Issue #46検証記録の末尾](../verification/issue46-itch-html5-2026-11-05.md)を参照。#71の本人報告14項目は再試験を求めない。

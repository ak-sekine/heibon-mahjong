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

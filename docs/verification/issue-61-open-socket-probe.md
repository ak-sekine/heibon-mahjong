# Issue 61: OPEN WebSocket probe candidate

実施日: 2026-12-10 UTC（Issue comment の隔離診断は 2026-12-11 JST）

## 対象

- 基準 `origin/main`: `a141af2933d393d838cc251aa36526b920d98e40`
- 候補ブランチ: `issue/61-online-probe-timeout`
- 実装コミット: `b58c3e15bf58dc3943d7b8b2484781686ee1929b`

## 対策

前面表示中のオンライン対局で、既存の操作確認・状態同期がない場合だけ、10秒間隔で読み取り専用の `request-game-state` を同じ WebSocket に送る。5秒以内に有効な `game-state` が返らなければ、既存のソケット close → 再接続 → 参加者・座席・ルーム・局面復元経路へ移る。プローブではゲーム操作を再送せず、`ready=false` の接続状態通知も発行しない。非表示、終了局面、退出・切替、通常操作または既存同期の待機中は監視しない。

## 実行結果

- `npm run typecheck`: 成功
- 専用 `tests/online-conflict-ux.test.mjs`: 4件成功
- `npm test`: 1,695件成功、失敗 0
- `npm run build`: 成功
- `git diff --check`: 成功

## 未確認

新しい隔離 Chromium/WebKit fixture による「同じ OPEN socket の応答停止 → 期限後の旧 socket 切断 → 新 socket 接続 → 同じ局面復帰 → 余計な打牌なし」は、このローカル環境では未実行。必須 Chromium/WebKit CI の追加 run も未確認。GitHub Actions の既存 Browser UI verification は候補 push 後に確認する。実公開 Worker、実ユーザー接続、iPhone Safari 実機、Worker/通信契約変更は実施していない。

平常時の問い合わせ頻度は10秒ごと、検出期限は5秒（したがって応答停止から最大約15秒で検知）である。

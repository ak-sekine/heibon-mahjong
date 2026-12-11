# Issue 61: OPEN WebSocket probe candidate

実施日: 2026-12-11 UTC

## 対象

- 基準 `origin/main`: `a141af2933d393d838cc251aa36526b920d98e40`
- 候補ブランチ: `issue/61-online-probe-timeout`
- 実装コミット: `2e1493cf5f499e77969e88057f29c16f9ad26eb8`
- docs-only 更新コミット: `39f5351fd8626df2d4322ec1e8e7cb6386f47bbe`

## 対策

前面表示中のオンライン対局で、既存の操作確認・状態同期がない場合だけ、10秒間隔で読み取り専用の `request-state` を同じ WebSocket に送る。現セッションとして検証済みの `room-state` が5秒以内に返れば生存確認成功とし、`game-state` や操作完了をプローブ応答として推測しない。応答がなければ、既存のソケット close → 再接続 → 参加者・座席・ルーム・局面復元経路へ移る。プローブではゲーム操作を再送せず、`ready=false` の接続状態通知も発行しない。非表示、終了局面、退出・切替、通常操作または既存同期の待機中は監視しない。

## 実行結果

- `npm run typecheck`: 成功
- 専用 `tests/online-conflict-ux.test.mjs`: 4件成功
- `npm test`: 1,696件成功、失敗 0
- `npm run build`: 成功
- `git diff --check`: 成功
- Verify isolated environments: [run 48680839204](https://github.com/ak-sekine/heibon-mahjong/actions/runs/48680839204) 成功（実装SHA `2e1493cf5f499e77969e88057f29c16f9ad26eb8`）
- docs-only 後の同一候補確認: [run 48682234918](https://github.com/ak-sekine/heibon-mahjong/actions/runs/48682234918) 成功（候補SHA `39f5351fd8626df2d4322ec1e8e7cb6386f47bbe`）

Browser UI の必須 manifest に Chromium/WebKit の `OPEN_SOCKET_PROBE_ONLY` を追加した。fixture は正常 probe の ready 維持、前面復帰後の再開、明示的エラー、4秒遅延（5秒期限内）の socket 維持、同じ OPEN socket の無応答、期限後の旧 socket close・新 socket 接続、同一 gameRevision の復元、操作中の遅延応答、操作後の監視再開、discard 送信数が1件だけであることを検証する。

## 未確認

実公開 Worker、実ユーザー接続、iPhone Safari 実機、Worker/通信契約変更は実施していない。Chromium/WebKit の隔離 fixture と必須CIでの確認結果は上記の成功runに記録済みである。

平常時の問い合わせ頻度は10秒ごと、検出期限は5秒（したがって応答停止から最大約15秒で検知）である。

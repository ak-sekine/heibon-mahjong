# Issue #75 最終受入記録（2026-12-05）

## 対象と公開証跡

- main / 対象SHA: `45c173f8ee560715c3938f383d3672855bf5edad`
- 候補CI: [47522838701](https://github.com/ak-sekine/heibon-mahjong/actions/runs/47522838701)：必須CI・audit成功、公開skip
- main CI: [47523994406](https://github.com/ak-sekine/heibon-mahjong/actions/runs/47523994406)：必須CI・audit成功、公開skip
- candidate本番Pages: [47526765995](https://github.com/ak-sekine/heibon-mahjong/actions/runs/47526765995)：candidate proof・audit・production-pages-publish成功、Worker・開発Pages・旧publishはskip
- 公開Artifact: `15933648780`、digest `sha256:798ab4ec2b11ba012e7d8241ffa0368755280fff3dfb4bda076698b8e8720774`
- proof Artifact: `15934410949`
- 公開runは最初のログ13:45:59Z、deploy成功13:47:15Z（約1分16秒）。main CI開始から公開成功までは約31分55秒で、明示起動までの待ちを含むため、暫定基準16分15秒は未達。

公開runでは、候補ArtifactのZIP SHA-256と本番URLの17/17配信ファイルがバイト一致したことを独立確認済み。これはActionsと公開URLの検証であり、iPhone実機確認や開発Pagesの以前の確認を今回の実績とは扱わない。

## 運用上の区別

`full` が標準で、同一runの全必須ゲート・Artifact・本番レイアウトを検証する。`candidate` は同一SHAの正規issue/*候補の最新成功attempt、proof、Artifact ID/digest、レイアウトが一致した場合だけ明示利用する。今回candidate公開は実施済みだが、main push再利用の自動軽量経路は `src/style.css` 単一差分だけの狭い実装であり、今回その実運用ケースは確認していない。通常のアプリ変更全体が1回で済むとは扱わない。

候補CI・main CI・candidate公開の3runを維持した。重い検証は候補/mainの2回で、公開runはproofを再照合する。文書後続pushの許可、コード後続pushの拒否は契約テストで確認したが、実際の事故・切戻しは実施していない。

## 最終集計（同一ルールの暫定測定）

既存Issue comment [7436694774](https://github.com/ak-sekine/heibon-mahjong/issues/75#issuecomment-7436694774)の比較方針に合わせ、現行mainで機械的に再計測した。`if` はworkflow YAMLの行頭 `if:` の件数、コード行は`wc -l`、対象フォルダは重複を避けて `.github/scripts`、`scripts/environments`、直下の `scripts`（`scripts/environments`を除外）とした。

| 指標 | 現行値 | 注記 |
| --- | ---: | --- |
| workflow YAML | 7 | 退役済み旧経路は現行ツリー外。履歴は保持 |
| YAML行頭 `if:` | 60 | 条件式内部の`if`は含めない |
| `.github/scripts` | 27 files / 1,682 lines / 235 `if` | `.mjs/.js/.ts` |
| `scripts/environments` | 5 files / 1,499 lines / 208 `if` | `.mjs/.js/.ts` |
| 直下 `scripts` | 3 files / 459 lines / 53 `if` | nested environmentsを二重計上しない |

workflow数や条件数を合わせるため、独立Pages経路、Worker復旧保護、証跡検証、docs差分の機能は削除していない。

## 残る確認範囲

- 実機iPhone Safari、開発Pagesの以前の実機確認、実事故・切戻しは今回未実施。
- candidate公開の実配信・17/17バイト一致は確認済みだが、Workerの再公開や設定変更はしていない。
- 本質的な受入ブロッカーは、実機確認または意図的な障害・切戻しを受入条件に含める場合のみ。実施には別途実機所有者の操作または障害対応承認が必要で、今回のコード/公開完了を阻む未解決CI条件はない。

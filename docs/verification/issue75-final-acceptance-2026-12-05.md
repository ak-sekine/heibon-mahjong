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

既存Issue comment [7436694774](https://github.com/ak-sekine/heibon-mahjong/issues/75#issuecomment-7436694774)の比較方針に合わせ、比較基準 `18beeccbf23be76357b24abfdf67cfaef55771b1` と公開SHA `45c173f8ee560715c3938f383d3672855bf5edad` を同じ規則で再計測した。対象は `.github/scripts`、`.github/actions`、`scripts/environments` の3フォルダ。コードファイルは拡張子 `.mjs`、`.cjs`、`.py` のみとし、空行を含むコード行は`wc -l`、非空行は`awk 'NF'`、コード中の`if (`相当は正規表現 `if\s*\(` の出現数、YAMLは全workflowの行頭正規表現 `^\s*if:` の件数とした。`.github/actions`の`action.yml`・JSONはコード行集計から除外した。

| 指標 | 現行値 | 注記 |
| --- | ---: | --- |
| workflow YAML | 7 | 退役済み旧経路は現行ツリー外。履歴は保持 |
| YAML行頭 `if:` | 60 | 条件式内部の`if`は含めない |
| 3フォルダのコードファイル | 36 → 36 | `.mjs/.cjs/.py`。先行記録の旧値36は再現 |
| 3フォルダの全行 | 3,412 → 3,390 | 空行を含む`wc -l`。先行記録の基準3,412は再現 |
| 3フォルダの非空行 | 3,228 → 3,197 | `awk 'NF'` |
| コード中の `if (` 相当 | 425 → 453 | `if\s*\(`。先行記録の基準425は再現したが、公開SHAの旧値419は再現不能 |
| `.github/scripts` | 30 → 30 | `.mjs/.cjs/.py` |
| `.github/actions` | 1 → 1 | `index.cjs`のみ。action.yml/JSONは除外 |
| `scripts/environments` | 5 → 5 | `.mjs/.cjs/.py` |

workflow数や条件数を合わせるため、独立Pages経路、Worker復旧保護、証跡検証、docs差分の機能は削除していない。先行記録の「36→34」「419」「3,219」「3,038」は、今回明記した3フォルダ・拡張子・空行規則では再現できないため採用せず、両端の再計測値を記録した。

## 残る確認範囲

- 実機iPhone Safariと開発Pagesの以前の確認は、今回実施したものではない。以前の所有者確認（開発URLの部屋作成・CPU対局・Safari再読み込み後の復帰、ホーム画面起動後の機内モードCPU対局）は別証跡であり、本記録の公開runとは区別する。今回の受入条件では、意図的な本番障害・rollbackを起こさないこととしており、実事故・切戻しは実施していない。
- candidate公開の実配信・17/17バイト一致は確認済みだが、Workerの再公開や設定変更はしていない。
- 本質的な受入ブロッカーは、実機確認または意図的な障害・切戻しを受入条件に含める場合のみ。実施には別途実機所有者の操作または障害対応承認が必要で、今回のコード/公開完了を阻む未解決CI条件はない。

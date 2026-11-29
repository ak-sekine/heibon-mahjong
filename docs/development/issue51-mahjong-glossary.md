# 日英麻雀用語集（Issue #51）

英語UIは日本式リーチ麻雀の英語圏で一般的な用語を優先し、操作名・役名・説明文を別に管理する。ゲーム内判定は役ID、操作ID、内部ルール値で行い、表示名称を条件にしない。英語名称は `src/i18n/en.ts` の役辞書とメッセージ辞書が正本。

## 操作・基本用語

| 日本語 | English | 表示上の使い分け |
| --- | --- | --- |
| 立直 | Riichi | 宣言操作、役名ともに Riichi。 |
| ツモ | Tsumo | 自摸和了の操作・方法。牌を引く動作は draw と説明する。 |
| ロン | Ron | 他家の捨て牌による和了。Tsumoと区別する。 |
| ポン | Pon | 同種牌3枚の副露操作。 |
| チー | Chi | 順子の副露操作。 |
| カン | Kan | 操作グループ名。詳細は Open Kan / Concealed Kan / Added Kan を使う。 |
| 大明カン | Open Kan | 捨て牌を含む明槓。ボタンは短い Open Kan。 |
| 暗カン | Concealed Kan | 手牌だけで作る暗槓。 |
| 加カン | Added Kan | 既存のPonへ1枚加える槓。Open Kan / Concealed Kanと混同しない。 |
| 見逃す・見送る | Pass | Ronと鳴きの判断UIで共通の短い操作語。画面説明では何をPassするか補足する。 |
| 翻 | Han | 得点の翻数。複数形もHanを維持し、翻と役の名称を混同しない。 |
| 符 | Fu | 符計算の単位・内訳。 |
| ドラ | Dora | 得点ボーナス牌・役表示で Dora。裏ドラは Ura Dora、赤ドラは Red Dora。 |
| 本場 | Honba | 連荘・流局に伴う本場数。局ラベルでは `Honba 1` のように表示。 |
| 供託 | Riichi deposit(s) | 供託棒の点数・本数を説明するときに使う。 |
| テンパイ | Tenpai | 聴牌状態。Notenと対になる。 |
| ノーテン | Noten | 流局時の不聴。Noten penaltyはノーテン罰符。 |
| 親 / 子 | Dealer / Nondealer | 席・支払説明で使用。一般的な `Child` は避ける。 |
| 場風 / 自風 | Round Wind / Seat Wind | 翻・役牌・符の説明で区別する。 |
| 東場 / 南場 | East round / South round | 局表示は `East 1`、`South 1` の形式。 |
| 半荘 / 東風戦 | Hanchan / East-only | 半荘はHanchan、東風戦はEast-only。 |

## 得点区分

| 日本語 | English |
| --- | --- |
| 満貫 | Mangan |
| 跳満 | Haneman |
| 倍満 | Baiman |
| 三倍満 | Sanbaiman |
| 役満 | Yakuman |
| 数え役満 | Counted Yakuman |
| ダブル役満 | Double Yakuman |
| トリプル役満 | Triple Yakuman |
| N倍役満 | N× Yakuman |

いずれも日本式リーチ麻雀の得点区分としてローマ字表記を採用する。英語化のために得点条件や点数計算は変更しない。

## 役名（43 ID）

| Yaku ID | English display name | 採用理由・注意 |
| --- | --- | --- |
| `riichi` | Riichi | 標準的なローマ字表記。 |
| `double-riichi` | Double Riichi | Riichiと区別できる名称。 |
| `ippatsu` | Ippatsu | 英語圏でも一般的なローマ字用語。 |
| `menzen-tsumo` | Menzen Tsumo | 門前清自摸和の慣用名。操作Tsumoと役を文脈で区別。 |
| `tanyao` | All Simples | 么九牌を含まない役の説明的な英語名。 |
| `yakuhai-white` | White Dragon | 白の三元牌役。牌名と役名が一致する。 |
| `yakuhai-green` | Green Dragon | 發の三元牌役。 |
| `yakuhai-red` | Red Dragon | 中の三元牌役。 |
| `yakuhai-seat-wind` | Seat Wind | 自風牌の役。Round Windと区別。 |
| `yakuhai-round-wind` | Round Wind | 場風牌の役。Seat Windと区別。 |
| `pinfu` | Pinfu | 英語圏でも定着したローマ字表記。 |
| `iipeikou` | Pure Double Sequence | 同一順子2組。一般的な訳を採用。 |
| `ryanpeikou` | Twice Pure Double Sequence | 一盃口2組と意味を分けるため名称にTwiceを含める。 |
| `chiitoitsu` | Seven Pairs | 形が直ちに分かる標準的な訳。 |
| `toitoi` | All Triplets | 全刻子の役。 |
| `sanankou` | Three Concealed Triplets | 三暗刻。 |
| `sankantsu` | Three Kans | 三槓子。Kanを操作と役の両方で使うが、画面上の文脈で区別。 |
| `suukantsu` | Four Kans | 四槓子。Three Kansと明確に区別。 |
| `shousangen` | Little Three Dragons | 三元牌2刻子＋1雀頭の役。 |
| `daisangen` | Big Three Dragons | 三元牌3刻子の役。Little Three Dragonsと区別。 |
| `honroutou` | All Terminals and Honors | 老頭牌・字牌のみの役。 |
| `chanta` | Mixed Outside Hand | 字牌を含む全面子・雀頭の么九牌関連役。 |
| `junchan` | Pure Outside Hand | 字牌を含まない混全帯么九。ChantaとPureで区別。 |
| `sanshoku-doukou` | Triple Triplets | 同じ数字の刻子を三色で揃える役。 |
| `sanshoku-doujun` | Mixed Triple Sequence | 同じ数字範囲の順子を三色で揃える役。Triple Tripletsと区別。 |
| `ittsu` | Pure Straight | 一色の123・456・789。 |
| `honitsu` | Half Flush | 字牌を含む一色手。 |
| `chinitsu` | Full Flush | 字牌を含まない一色手。 |
| `kokushi-musou` | Thirteen Orphans | 英語圏で広く使われる役名。 |
| `suuankou` | Four Concealed Triplets | 四暗刻。 |
| `tsuuiisou` | All Honors | 字牌のみ。 |
| `ryuuiisou` | All Green | 緑一色。 |
| `chinroutou` | All Terminals | 老頭牌のみ。All Terminals and Honorsと混同しない。 |
| `shousuushii` | Little Four Winds | 小四喜。 |
| `daisuushii` | Big Four Winds | 大四喜。 |
| `chuuren-poutou` | Nine Gates | 純正九蓮宝燈を含む役の一般的な英語名。 |
| `tenhou` | Blessing of Heaven | 天和の説明的な訳。 |
| `chiihou` | Blessing of Earth | 地和の説明的な訳。 |
| `renhou` | Renhou | 地域・ルール差が大きく、確立した単一英訳がないためローマ字名を使用。説明文でこの実装の条件（固定Mangan）を示す。 |
| `rinshan` | Rinshan Kaihou | 嶺上開花の慣用ローマ字表記。 |
| `chankan` | Chankan | 槍槓の慣用ローマ字表記。 |
| `haitei` | Haitei Raoyue | 海底摸月の慣用ローマ字表記。 |
| `houtei` | Houtei Raoyui | 河底撈魚の慣用ローマ字表記。 |

`Renhou`の成立条件・固定Mangan、特殊形ダブル役満の対象などは既存ルール説明に従い、表記選定に伴うルール変更はしない。

## 牌・座席・表示

| 日本語 | English |
| --- | --- |
| 萬子 / 筒子 / 索子 | Characters / Dots / Bamboo |
| 東 / 南 / 西 / 北 | East / South / West / North |
| 白 / 發 / 中 | White / Green / Red Dragon |
| 東家 / 南家 / 西家 / 北家 | East / South / West / North seat |
| 東1局 / 南1局 | East 1 / South 1 |
| 局結果 | Hand result |
| 対局結果・最終順位 | Match result / Final standings |
| 和了手牌 | Winning hand |
| 副露 | Open meld(s) |
| 打牌 | Discard |
| 流局 | Draw |
| 途中流局 | Abortive draw |
| 放銃 | Deal-in / discarded tile |

牌SVG上の漢字・牌画像の字形は牌そのもののデザインとして日本語のまま残す。牌のARIA名・動的な牌説明は選択言語で表示する。`Ron`と`Tsumo`、`Pon`と`Chi`、各Kan詳細は異なる操作・成立内容を指すため、相互に置き換えない。

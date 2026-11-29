import { formatNumber, t } from '../i18n/index.ts';
import type { YakuId } from '../analysis/yaku.ts';
import type { ScoreTier } from '../analysis/score.ts';
import { yakuDisplayName } from './yaku-names.ts';
import { scoreTierDisplayName, yakumanMultiplierName } from './yakuman-display-name.ts';

export type RoundWinSummary = Readonly<{
  winnerName: string;
  method: 'ron' | 'tsumo';
  han: number;
  fu: number | null;
  scoreTier: ScoreTier;
  yakumanCount: number;
  points: number;
  yaku: readonly (YakuId | Readonly<{ id: YakuId; yakuman: number }>)[];
  doraCounts: Readonly<{ normal: number; ura: number; red: number }>;
}>;

function text(tag: string, content: string, className?: string): HTMLElement {
  const node = document.createElement(tag);
  node.textContent = content;
  if (className) node.className = className;
  return node;
}

/** Render the compact, shared local and online winning-result summary. */
export function renderRoundWinSummary(container: HTMLElement, winners: readonly RoundWinSummary[]): void {
  for (const winner of winners) {
    const section = document.createElement('section');
    section.className = 'round-win-summary';

    const tierName = scoreTierDisplayName(winner.scoreTier, winner.yakumanCount);
    const isRenhou = winner.yaku.some(entry => typeof entry !== 'string' && entry.id === 'renhou');
    const scoreLabel = isRenhou ? t('score.mangan') : winner.yakumanCount > 0 || winner.scoreTier === 'kazoe-yakuman'
      ? tierName
      : winner.scoreTier === 'normal'
        ? winner.fu === null ? t('result.summary.score.han', { han: winner.han }) : t('result.summary.score.hanFu', { han: winner.han, fu: winner.fu })
        : t('result.summary.score.tier', { han: winner.han, tier: tierName });
    const resultLine = text('p', '', 'round-summary-winner');
    resultLine.append(
      text('span', t('result.summary.winner', { name: winner.winnerName, method: winner.method === 'tsumo' ? t('result.summary.method.tsumo') : t('result.summary.method.ron') })),
      text('span', scoreLabel, 'round-summary-value'),
      text('span', t('result.summary.separator')),
      text('span', t('result.score.points', { points: formatNumber(winner.points) }), 'round-summary-points'),
    );
    section.append(resultLine);
    const yaku = winner.yaku.map(entry => {
      if (typeof entry === 'string') return yakuDisplayName(entry);
      const name = yakuDisplayName(entry.id);
      return entry.yakuman > 0 ? t('result.summary.yakuYakuman', { name, multiplier: yakumanMultiplierName(entry.yakuman) }) : name;
    }).join(t('result.summary.separator'));
    const doraCount = isRenhou ? 0 : winner.doraCounts.normal + winner.doraCounts.ura + winner.doraCounts.red;
    const yakuAndDora = doraCount > 0 ? yaku ? t('result.summary.doraWithYaku', { yaku, count: doraCount }) : t('result.summary.doraOnly', { count: doraCount }) : yaku;
    section.append(text('p', yakuAndDora, 'round-summary-yaku'));
    container.append(section);
  }
}

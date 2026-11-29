import { t } from '../i18n/index.ts';
import type { ScoreTier } from '../analysis/score.ts';

/** Return the user-facing label for a yakuman multiplier. */
export function yakumanMultiplierName(multiplier: number): string {
  switch (multiplier) {
    case 1: return t('score.yakuman');
    case 2: return t('score.yakuman.double');
    case 3: return t('score.yakuman.triple');
    case 4: return t('score.yakuman.multiple', { count: 4 });
    default: return t('score.yakuman.multiple', { count: multiplier });
  }
}

/** Return the user-facing name for a calculated score tier. */
export function scoreTierDisplayName(scoreTier: ScoreTier, yakumanCount: number): string {
  if (yakumanCount > 0) return yakumanMultiplierName(yakumanCount);
  switch (scoreTier) {
    case 'normal': return '';
    case 'mangan': return t('score.mangan');
    case 'haneman': return t('score.haneman');
    case 'baiman': return t('score.baiman');
    case 'sanbaiman': return t('score.sanbaiman');
    case 'kazoe-yakuman': return t('score.kazoe-yakuman');
    case 'yakuman': return t('score.yakuman');
  }
}

/** Return the final total line shared by offline, CPU, and online result details. */
export function winTotalLabel(yakumanCount: number, totalHanIncludingDora: number, fixedMangan = false): string {
  return fixedMangan ? t('score.total.fixed') : yakumanCount > 0
    ? t('score.total.yakuman', { score: yakumanMultiplierName(yakumanCount) })
    : t('score.total.han', { han: totalHanIncludingDora });
}

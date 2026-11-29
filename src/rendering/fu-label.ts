import type { FuEntry } from '../analysis/fu.ts';
import { t } from '../i18n/index.ts';
import { ordinaryTile } from '../model/tile.ts';
import { tileLabel } from './tile-svg.ts';

/** The internal fu type selects the label, while the locale determines presentation. */
export function fuEntryLabel(entry: FuEntry): string {
  switch (entry.type) {
    case 'open-ron-minimum': return t('fu.open-ron-minimum');
    case 'base': return t('fu.base');
    case 'menzen-ron': return t('fu.menzen-ron');
    case 'tsumo': return t('fu.tsumo');
    case 'pinfu-tsumo': return t('fu.pinfu-tsumo');
    case 'seven-pairs': return t('fu.seven-pairs');
    case 'kan': return t('fu.format.kan', { kind: entry.concealed ? t('fu.kan.concealed') : t('fu.kan.open'), tile: tileLabel(ordinaryTile(entry.tile)) });
    case 'triplet': return t('fu.format.triplet', { kind: entry.concealed ? t('fu.triplet.concealed') : t('fu.triplet.open'), tile: tileLabel(ordinaryTile(entry.tile)), tileClass: entry.terminalOrHonor ? t('fu.tile.terminal') : t('fu.tile.simple') });
    case 'pair': return t('fu.format.pair', { tile: tileLabel(ordinaryTile(entry.tile)), qualifiers: [entry.dragon && t('fu.pair.dragon'), entry.seatWind && t('fu.pair.seat'), entry.roundWind && t('fu.pair.round')].filter((name): name is string => Boolean(name)).map(name => t('fu.format.qualifier', { name })).join('') });
    case 'wait': return t('fu.format.wait', { wait: t(`fu.wait.${entry.wait}`) });
    default: { const unhandled: never = entry; throw new Error(`Unknown fu entry: ${String(unhandled)}`); }
  }
}

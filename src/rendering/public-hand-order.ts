import { HONORS, SUITS, type Tile } from '../model/tile.ts';

type DisplayTile = Readonly<{ tile: Tile; id: string }>;

function tileOrder(tile: Tile): number {
  return tile.category === 'suited'
    ? SUITS.indexOf(tile.suit) * 9 + tile.rank - 1
    : 27 + HONORS.indexOf(tile.honor);
}

/** Return a non-mutating display copy, optionally reversed for the opposite seat. */
export function sortPublicHandForDisplay<T extends DisplayTile>(
  tiles: readonly T[], options: { redTieBreak?: boolean; reverse?: boolean } = {},
): T[] {
  const redTieBreak = options.redTieBreak ?? true;
  const sorted = [...tiles].sort((a, b) =>
    tileOrder(a.tile) - tileOrder(b.tile) ||
    (redTieBreak ? Number(a.tile.isRed) - Number(b.tile.isRed) : 0) || a.id.localeCompare(b.id));
  return options.reverse ? sorted.reverse() : sorted;
}

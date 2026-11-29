import type { YakuId } from '../analysis/yaku.ts';
import { translateYaku } from '../i18n/index.ts';

export function yakuDisplayName(id: YakuId): string {
  return translateYaku(id);
}

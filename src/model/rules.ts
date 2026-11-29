import { t } from '../i18n/index.ts';
import { environmentStorageKey } from '../environment.ts';
import type { MatchFormat, MatchState } from './match.ts';

/** Immutable local rules selected for one match. */
export type GameRules = Readonly<{
  schemaVersion: 6;
  cpuDifficulty: CpuDifficulty;
  matchFormat: MatchFormat;
  redDora: boolean;
  kuitan: boolean;
  uraDora: boolean;
  ippatsu: boolean;
  kanDora: boolean;
  dealerTenpaiRenchan: boolean;
  kyuushuKyuuhai: boolean;
  fourWinds: boolean;
  fourRiichi: boolean;
  fourKans: boolean;
  agariYame: boolean;
  tenpaiYame: boolean;
  /** Fixed mangan for an eligible child ron when enabled. */
  renhou: 'off' | 'mangan';
  /** Reserved for Issue #39. */
  pao: boolean;
  /** Applies the four special double-yakuman forms implemented in Issue #37. */
  doubleYakuman: boolean;
  /** Reserved for Issue #40. */
  multipleRon: boolean;
  /** Reserved for Issue #40. */
  tripleRonAbortiveDraw: boolean;
}>;

export type CpuDifficulty = 'beginner' | 'standard' | 'advanced';

export const DEFAULT_GAME_RULES: GameRules = Object.freeze({
  schemaVersion: 6, cpuDifficulty: 'standard', matchFormat: 'tonpu', redDora: true, kuitan: true, uraDora: true, ippatsu: true, kanDora: true,
  dealerTenpaiRenchan: true, kyuushuKyuuhai: true, fourWinds: true, fourRiichi: true, fourKans: true,
  agariYame: false, tenpaiYame: false, renhou: 'off', pao: false, doubleYakuman: false,
  multipleRon: true, tripleRonAbortiveDraw: false,
});
export const GAME_RULES_STORAGE_KEY = environmentStorageKey('heibon-mahjong-last-rules');
const STORAGE_VERSION = 6;

export function rulesForFormat(format: MatchFormat): GameRules {
  return Object.freeze({ ...DEFAULT_GAME_RULES, matchFormat: format });
}

/** Game-level snapshots are only needed when behavior differs from the legacy defaults. */
export function hasNonDefaultGameRules(rules: GameRules): boolean {
  return rules.cpuDifficulty !== 'standard' || !rules.redDora || !rules.kuitan || !rules.uraDora || !rules.ippatsu || !rules.kanDora ||
    !rules.dealerTenpaiRenchan || !rules.kyuushuKyuuhai || !rules.fourWinds || !rules.fourRiichi || !rules.fourKans ||
    rules.agariYame || rules.tenpaiYame || rules.renhou !== 'off' || rules.pao || rules.doubleYakuman ||
    !rules.multipleRon || rules.tripleRonAbortiveDraw;
}

/** Legacy format-only rules receive the established fixed-rule defaults. */
export function normalizeGameRules(value: unknown): GameRules {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return DEFAULT_GAME_RULES;
  const candidate = value as Record<string, unknown>;
  if (![1, 2, 3, 4, 5, 6].includes(candidate.schemaVersion as number) ||
      (candidate.matchFormat !== 'tonpu' && candidate.matchFormat !== 'tonnan')) return DEFAULT_GAME_RULES;
  const version = candidate.schemaVersion as 1 | 2 | 3 | 4 | 5 | 6;
  const legacy = version === 1;
  const allowed = new Set(version === 1 ? ['schemaVersion', 'matchFormat'] : version === 2 ?
    ['schemaVersion', 'matchFormat', 'redDora', 'uraDora', 'ippatsu', 'kanDora'] :
    version === 3 ? ['schemaVersion', 'matchFormat', 'redDora', 'kuitan', 'uraDora', 'ippatsu', 'kanDora'] :
    ['schemaVersion', 'matchFormat', 'redDora', 'kuitan', 'uraDora', 'ippatsu', 'kanDora', 'dealerTenpaiRenchan', 'kyuushuKyuuhai', 'fourWinds', 'fourRiichi', 'fourKans', 'agariYame', 'tenpaiYame',
      ...(version >= 5 ? ['renhou', 'pao', 'doubleYakuman', 'multipleRon', 'tripleRonAbortiveDraw'] : []),
      ...(version === 6 ? ['cpuDifficulty'] : [])]);
  if (Object.keys(candidate).some(key => !allowed.has(key))) return DEFAULT_GAME_RULES;
  const keys = version >= 3 ? ['redDora', 'kuitan', 'uraDora', 'ippatsu', 'kanDora'] as const :
    ['redDora', 'uraDora', 'ippatsu', 'kanDora'] as const;
  const added = ['dealerTenpaiRenchan', 'kyuushuKyuuhai', 'fourWinds', 'fourRiichi', 'fourKans', 'agariYame', 'tenpaiYame'] as const;
  if (!legacy && keys.some(key => typeof candidate[key] !== 'boolean')) return DEFAULT_GAME_RULES;
  if (version >= 4 && added.some(key => typeof candidate[key] !== 'boolean')) return DEFAULT_GAME_RULES;
  const newKeys = ['pao', 'doubleYakuman', 'multipleRon', 'tripleRonAbortiveDraw'] as const;
  if (version >= 5 && (newKeys.some(key => typeof candidate[key] !== 'boolean') ||
      !['off', 'mangan'].includes(candidate.renhou as string))) return DEFAULT_GAME_RULES;
  if (version === 6 && !['beginner', 'standard', 'advanced'].includes(candidate.cpuDifficulty as string)) return DEFAULT_GAME_RULES;
  return Object.freeze({ schemaVersion: 6, cpuDifficulty: version === 6 ? candidate.cpuDifficulty as CpuDifficulty : 'standard', matchFormat: candidate.matchFormat,
    redDora: legacy ? true : candidate.redDora as boolean,
    kuitan: version < 3 ? true : candidate.kuitan as boolean,
    uraDora: legacy ? true : candidate.uraDora as boolean,
    ippatsu: legacy ? true : candidate.ippatsu as boolean,
    kanDora: legacy ? true : candidate.kanDora as boolean,
    dealerTenpaiRenchan: version < 4 ? true : candidate.dealerTenpaiRenchan as boolean,
    kyuushuKyuuhai: version < 4 ? true : candidate.kyuushuKyuuhai as boolean,
    fourWinds: version < 4 ? true : candidate.fourWinds as boolean,
    fourRiichi: version < 4 ? true : candidate.fourRiichi as boolean,
    fourKans: version < 4 ? true : candidate.fourKans as boolean,
    agariYame: version < 4 ? false : candidate.agariYame as boolean,
    tenpaiYame: version < 4 ? false : candidate.tenpaiYame as boolean,
    renhou: version < 5 ? 'off' : candidate.renhou as 'off' | 'mangan',
    pao: version < 5 ? false : candidate.pao as boolean,
    doubleYakuman: version < 5 ? false : candidate.doubleYakuman as boolean,
    multipleRon: version < 5 ? true : candidate.multipleRon as boolean,
    tripleRonAbortiveDraw: version < 5 ? false : candidate.tripleRonAbortiveDraw as boolean });
}

/** Strict boundary check for untrusted room-creation requests. */
export function isValidGameRules(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  if (candidate.schemaVersion === 1 || candidate.schemaVersion === 2) return normalizeGameRules(candidate).matchFormat === candidate.matchFormat &&
    (candidate.matchFormat === 'tonpu' || candidate.matchFormat === 'tonnan') &&
    Object.keys(candidate).every(key => candidate.schemaVersion === 1 ? key === 'schemaVersion' || key === 'matchFormat' :
      ['schemaVersion', 'matchFormat', 'redDora', 'uraDora', 'ippatsu', 'kanDora'].includes(key)) &&
    (candidate.schemaVersion === 1 || ['redDora', 'uraDora', 'ippatsu', 'kanDora'].every(key => typeof candidate[key] === 'boolean'));
  if (![3, 4, 5, 6].includes(candidate.schemaVersion as number) ||
      (candidate.matchFormat !== 'tonpu' && candidate.matchFormat !== 'tonnan')) return false;
  const schemaVersion = candidate.schemaVersion as 3 | 4 | 5 | 6;
  const oldKeys = ['redDora', 'kuitan', 'uraDora', 'ippatsu', 'kanDora'];
  const added = ['dealerTenpaiRenchan', 'kyuushuKyuuhai', 'fourWinds', 'fourRiichi', 'fourKans', 'agariYame', 'tenpaiYame'];
  const v5 = ['renhou', 'pao', 'doubleYakuman', 'multipleRon', 'tripleRonAbortiveDraw'];
  const versionKeys = [...oldKeys, ...(schemaVersion >= 4 ? added : []), ...(schemaVersion >= 5 ? v5 : []), ...(schemaVersion === 6 ? ['cpuDifficulty'] : [])];
  const expected = ['schemaVersion', 'matchFormat', ...versionKeys];
  return oldKeys.every(key => typeof candidate[key] === 'boolean') &&
    (schemaVersion < 4 || added.every(key => typeof candidate[key] === 'boolean')) &&
    (schemaVersion < 5 || (candidate.pao !== undefined && typeof candidate.pao === 'boolean' &&
      candidate.doubleYakuman !== undefined && typeof candidate.doubleYakuman === 'boolean' &&
      candidate.multipleRon !== undefined && typeof candidate.multipleRon === 'boolean' &&
      candidate.tripleRonAbortiveDraw !== undefined && typeof candidate.tripleRonAbortiveDraw === 'boolean' &&
      (candidate.renhou === 'off' || candidate.renhou === 'mangan'))) &&
    (schemaVersion < 6 || ['beginner', 'standard', 'advanced'].includes(candidate.cpuDifficulty as string)) &&
    Object.keys(candidate).every(key => expected.includes(key));
}

/** The active match is authoritative. Legacy matches retain their original format. */
export function rulesForMatch(match: Pick<MatchState, 'rules' | 'format'>): GameRules {
  return match.rules === undefined
    ? normalizeGameRules({ schemaVersion: 1, matchFormat: match.format ?? 'tonpu' })
    : normalizeGameRules(match.rules);
}

/** Omitted snapshots are legacy states and retain the historical fixed rules. */
export function rulesForGame(game: { readonly rules?: unknown }): GameRules {
  return game.rules === undefined ? DEFAULT_GAME_RULES : normalizeGameRules(game.rules);
}

export interface RulesStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function browserStorage(): RulesStorage | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage; }
  catch { return null; }
}

export function loadLastGameRules(storage: RulesStorage | null = browserStorage()): GameRules {
  try {
    const raw = storage?.getItem(GAME_RULES_STORAGE_KEY);
    if (!raw) return DEFAULT_GAME_RULES;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return DEFAULT_GAME_RULES;
    const record = parsed as Record<string, unknown>;
    if (![1, 2, 3, 4, 5, STORAGE_VERSION].includes(record.version as number)) return DEFAULT_GAME_RULES;
    return normalizeGameRules(record.rules);
  } catch { return DEFAULT_GAME_RULES; }
}

/** Storage is best effort; inability to persist preferences must not stop a match. */
export function saveLastGameRules(value: unknown, storage: RulesStorage | null = browserStorage()): boolean {
  try {
    if (!storage) return false;
    const rules = normalizeGameRules(value);
    storage.setItem(GAME_RULES_STORAGE_KEY, JSON.stringify({ version: STORAGE_VERSION, rules }));
    return true;
  } catch { return false; }
}

/** Rules confirmed for the active match and shown in read-only rule summaries. */
export function describeConfirmedRules(rulesValue: unknown): readonly Readonly<{ id: string; label: string; value: string }>[] {
  const rules = normalizeGameRules(rulesValue);
  return [
    { id: 'matchFormat', label: t('rules.confirmed.matchFormat.label'), value: rules.matchFormat === 'tonnan' ? t('rules.confirmed.matchFormat.value1') : t('rules.confirmed.matchFormat.value2') },
    { id: 'cpuDifficulty', label: t('rules.confirmed.cpuDifficulty.label'), value: rules.cpuDifficulty === 'beginner' ? t('rules.confirmed.cpuDifficulty.value1') : rules.cpuDifficulty === 'advanced' ? t('rules.confirmed.cpuDifficulty.value2') : t('rules.confirmed.cpuDifficulty.value3') },
    { id: 'redDora', label: t('rules.confirmed.redDora.label'), value: rules.redDora ? t('rules.confirmed.redDora.value1') : t('rules.confirmed.redDora.value2') },
    { id: 'kuitan', label: t('rules.confirmed.kuitan.label'), value: rules.kuitan ? t('rules.confirmed.kuitan.value1') : t('rules.confirmed.kuitan.value2') },
    { id: 'winCondition', label: t('rules.confirmed.winCondition.label'), value: rules.renhou === 'mangan' ? t('rules.confirmed.winCondition.value1') : t('rules.confirmed.winCondition.value2') },
    { id: 'atozuke', label: t('rules.confirmed.atozuke.label'), value: t('rules.confirmed.atozuke.value1') },
    { id: 'riichi', label: t('rules.confirmed.riichi.label'), value: t('rules.confirmed.riichi.value1') },
    { id: 'ippatsu', label: t('rules.confirmed.ippatsu.label'), value: rules.ippatsu ? t('rules.confirmed.ippatsu.value1') : t('rules.confirmed.ippatsu.value2') },
    { id: 'uraDora', label: t('rules.confirmed.uraDora.label'), value: rules.uraDora ? t('rules.confirmed.uraDora.value1') : t('rules.confirmed.uraDora.value2') },
    { id: 'kanDora', label: t('rules.confirmed.kanDora.label'), value: rules.kanDora ? t('rules.confirmed.kanDora.value1') : t('rules.confirmed.kanDora.value2') },
    { id: 'normalDraw', label: t('rules.confirmed.normalDraw.label'), value: t('rules.confirmed.normalDraw.value1') },
    { id: 'dealerTenpaiRenchan', label: t('rules.confirmed.dealerTenpaiRenchan.label'), value: rules.dealerTenpaiRenchan ? t('rules.confirmed.dealerTenpaiRenchan.value1') : t('rules.confirmed.dealerTenpaiRenchan.value2') },
    { id: 'kyuushuKyuuhai', label: t('rules.confirmed.kyuushuKyuuhai.label'), value: rules.kyuushuKyuuhai ? t('rules.confirmed.kyuushuKyuuhai.value1') : t('rules.confirmed.kyuushuKyuuhai.value2') },
    { id: 'fourWinds', label: t('rules.confirmed.fourWinds.label'), value: rules.fourWinds ? t('rules.confirmed.fourWinds.value1') : t('rules.confirmed.fourWinds.value2') },
    { id: 'fourRiichi', label: t('rules.confirmed.fourRiichi.label'), value: rules.fourRiichi ? t('rules.confirmed.fourRiichi.value1') : t('rules.confirmed.fourRiichi.value2') },
    { id: 'fourKans', label: t('rules.confirmed.fourKans.label'), value: rules.fourKans ? t('rules.confirmed.fourKans.value1') : t('rules.confirmed.fourKans.value2') },
    { id: 'agariYame', label: t('rules.confirmed.agariYame.label'), value: rules.agariYame ? t('rules.confirmed.agariYame.value1') : t('rules.confirmed.agariYame.value2') },
    { id: 'tenpaiYame', label: t('rules.confirmed.tenpaiYame.label'), value: rules.tenpaiYame ? t('rules.confirmed.tenpaiYame.value1') : t('rules.confirmed.tenpaiYame.value2') },
    { id: 'doubleYakuman', label: t('rules.confirmed.doubleYakuman.label'), value: rules.doubleYakuman ? t('rules.confirmed.doubleYakuman.value1') : t('rules.confirmed.doubleYakuman.value2') },
    { id: 'renhou', label: t('rules.confirmed.renhou.label'), value: rules.renhou === 'mangan' ? t('rules.confirmed.renhou.value1') : t('rules.confirmed.renhou.value2') },
    { id: 'pao', label: t('rules.confirmed.pao.label'), value: rules.pao ? t('rules.confirmed.pao.value1') : t('rules.confirmed.pao.value2') },
    { id: 'multipleRon', label: t('rules.confirmed.multipleRon.label'), value: rules.multipleRon ? t('rules.confirmed.multipleRon.value1') : t('rules.confirmed.multipleRon.value2') },
    { id: 'tripleRonAbortiveDraw', label: t('rules.confirmed.tripleRonAbortiveDraw.label'), value: rules.tripleRonAbortiveDraw ? t('rules.confirmed.tripleRonAbortiveDraw.value1') : t('rules.confirmed.tripleRonAbortiveDraw.value2') },
    { id: 'matchEnd', label: t('rules.confirmed.matchEnd.label'), value: rules.matchFormat === 'tonnan' ? t('rules.confirmed.matchEnd.value1') : t('rules.confirmed.matchEnd.value2') },
  ];
}

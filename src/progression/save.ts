import {
  BASE_UPGRADES,
  MAX_UPGRADE_LEVEL,
  UPGRADE_IDS,
  type UpgradeId,
  type UpgradeLevels,
} from '../cart/stats';
import { clamp } from '../core/math';
import { DEFAULT_ENVIRONMENT, isEnvironmentId, type EnvironmentId } from '../environments';
import { runReward, upgradeCost, type RunReward } from './economy';

export const SAVE_VERSION = 1;
export const LANGUAGES = ['cs', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];
export const DEFAULT_SKIN = 'classic';

export interface SaveData {
  readonly version: typeof SAVE_VERSION;
  readonly coins: number;
  readonly upgrades: UpgradeLevels;
  readonly records: Readonly<Partial<Record<EnvironmentId, number>>>;
  readonly environment: EnvironmentId;
  readonly skin: string;
  readonly ownedSkins: readonly string[];
  readonly stats: { readonly runs: number; readonly totalDistance: number };
  readonly settings: { readonly sound: boolean; readonly language: Language | undefined };
}

export interface RunResult {
  readonly environment: EnvironmentId;
  readonly distance: number;
  readonly pickedCoins: number;
}

export interface RunOutcome {
  readonly save: SaveData;
  readonly reward: RunReward;
  readonly previousRecord: number;
  readonly isRecord: boolean;
}

export type PurchaseResult =
  | { readonly status: 'bought'; readonly save: SaveData; readonly cost: number }
  | { readonly status: 'too-expensive'; readonly missing: number }
  | { readonly status: 'maxed' };

export function defaultSave(): SaveData {
  return {
    version: SAVE_VERSION,
    coins: 0,
    upgrades: BASE_UPGRADES,
    records: {},
    environment: DEFAULT_ENVIRONMENT,
    skin: DEFAULT_SKIN,
    ownedSkins: [DEFAULT_SKIN],
    stats: { runs: 0, totalDistance: 0 },
    settings: { sound: true, language: undefined },
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const wholeNumber = (value: unknown, max = Number.MAX_SAFE_INTEGER): number =>
  typeof value === 'number' && Number.isFinite(value) ? clamp(Math.floor(value), 0, max) : 0;

const amount = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : 0;

export function sanitizeSave(raw: unknown): SaveData {
  const base = defaultSave();
  if (!isRecord(raw) || raw.version !== SAVE_VERSION) return base;

  const upgrades = isRecord(raw.upgrades) ? raw.upgrades : {};
  const records = isRecord(raw.records) ? raw.records : {};
  const stats = isRecord(raw.stats) ? raw.stats : {};
  const settings = isRecord(raw.settings) ? raw.settings : {};
  const ownedSkins = Array.isArray(raw.ownedSkins)
    ? raw.ownedSkins.filter((skin): skin is string => typeof skin === 'string')
    : [];
  const skins = [...new Set([DEFAULT_SKIN, ...ownedSkins])];
  const language = LANGUAGES.find((candidate) => candidate === settings.language);

  return {
    version: SAVE_VERSION,
    coins: wholeNumber(raw.coins),
    upgrades: Object.fromEntries(
      UPGRADE_IDS.map((id) => [id, wholeNumber(upgrades[id], MAX_UPGRADE_LEVEL)]),
    ) as Record<UpgradeId, number>,
    records: Object.fromEntries(
      Object.entries(records)
        .filter(([id]) => isEnvironmentId(id))
        .map(([id, distance]) => [id, amount(distance)]),
    ),
    environment: isEnvironmentId(raw.environment) ? raw.environment : base.environment,
    skin: typeof raw.skin === 'string' && skins.includes(raw.skin) ? raw.skin : DEFAULT_SKIN,
    ownedSkins: skins,
    stats: { runs: wholeNumber(stats.runs), totalDistance: amount(stats.totalDistance) },
    settings: {
      sound: typeof settings.sound === 'boolean' ? settings.sound : true,
      language,
    },
  };
}

export function applyRun(save: SaveData, result: RunResult): RunOutcome {
  const distance = Math.max(0, result.distance);
  const reward = runReward(distance, result.pickedCoins);
  const previousRecord = save.records[result.environment] ?? 0;
  const isNewRecord = distance > previousRecord;
  return {
    reward,
    previousRecord,
    isRecord: isNewRecord,
    save: {
      ...save,
      coins: save.coins + reward.total,
      records: isNewRecord ? { ...save.records, [result.environment]: distance } : save.records,
      stats: {
        runs: save.stats.runs + 1,
        totalDistance: save.stats.totalDistance + distance,
      },
    },
  };
}

export function purchaseUpgrade(save: SaveData, id: UpgradeId): PurchaseResult {
  const level = save.upgrades[id];
  const cost = upgradeCost(id, level);
  if (cost === undefined) return { status: 'maxed' };
  if (cost > save.coins) return { status: 'too-expensive', missing: cost - save.coins };
  return {
    status: 'bought',
    cost,
    save: {
      ...save,
      coins: save.coins - cost,
      upgrades: { ...save.upgrades, [id]: level + 1 },
    },
  };
}

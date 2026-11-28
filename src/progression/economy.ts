import { MAX_UPGRADE_LEVEL, type UpgradeId } from '../cart/stats';

const METERS_PER_COIN = 4;
const COST_GROWTH = 1.55;
const BASE_COST: Record<UpgradeId, number> = {
  bearings: 60,
  brakes: 50,
  suspension: 70,
  ballast: 80,
};

export interface RunReward {
  readonly distanceCoins: number;
  readonly pickedCoins: number;
  readonly total: number;
}

export function runReward(distance: number, pickedCoins: number): RunReward {
  const distanceCoins = Math.floor(Math.max(0, distance) / METERS_PER_COIN);
  return { distanceCoins, pickedCoins, total: distanceCoins + pickedCoins };
}

export function upgradeCost(id: UpgradeId, currentLevel: number): number | undefined {
  if (currentLevel >= MAX_UPGRADE_LEVEL) return undefined;
  return Math.round((BASE_COST[id] * COST_GROWTH ** currentLevel) / 5) * 5;
}

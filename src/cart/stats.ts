import { clamp, lerp } from '../core/math';

export const UPGRADE_IDS = ['bearings', 'brakes', 'suspension', 'ballast'] as const;
export type UpgradeId = (typeof UPGRADE_IDS)[number];
export type UpgradeLevels = Readonly<Record<UpgradeId, number>>;

export const MAX_UPGRADE_LEVEL = 8;

export const BASE_UPGRADES: UpgradeLevels = { bearings: 0, brakes: 0, suspension: 0, ballast: 0 };

export const CART_GEOMETRY = {
  wheelRadius: 0.27,
  wheelOffsetX: 0.56,
  wheelOffsetY: -0.62,
  tubBottomHalfWidth: 0.62,
  tubTopHalfWidth: 0.9,
  tubBottom: -0.4,
  tubTop: 0.42,
  torsoCenter: { x: -0.12, y: 0.66 },
  torsoSize: { x: 0.44, y: 0.5 },
  headCenter: { x: -0.06, y: 1.12 },
  headRadius: 0.21,
  gyrationRadiusSquared: 0.3,
} as const;

export interface CartStats {
  readonly chassisMass: number;
  readonly wheelMass: number;
  readonly centerOfMassY: number;
  readonly rollingResistance: number;
  readonly brakeTorque: number;
  readonly wheelGrip: number;
  readonly springFrequency: number;
  readonly springDamping: number;
  readonly impactTolerance: number;
}

export function cartStats(levels: UpgradeLevels): CartStats {
  const amount = (id: UpgradeId): number => clamp(levels[id] / MAX_UPGRADE_LEVEL);
  const bearings = amount('bearings');
  const brakes = amount('brakes');
  const suspension = amount('suspension');
  const ballast = amount('ballast');

  return {
    chassisMass: lerp(230, 390, ballast),
    wheelMass: lerp(20, 30, ballast),
    centerOfMassY: lerp(-0.04, -0.3, ballast),
    rollingResistance: lerp(0.02, 0.005, bearings),
    brakeTorque: lerp(140, 280, brakes),
    wheelGrip: lerp(0.55, 0.95, brakes),
    springFrequency: lerp(5.5, 3.8, suspension),
    springDamping: lerp(0.55, 0.85, suspension),
    impactTolerance: lerp(5.5, 11.5, suspension),
  };
}

export const totalMass = (stats: CartStats): number => stats.chassisMass + 2 * stats.wheelMass;

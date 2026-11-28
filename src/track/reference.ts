import { cartStats, MAX_UPGRADE_LEVEL, totalMass } from '../cart/stats';
import { clamp } from '../core/math';
import type { Environment } from '../environments/types';
import type { ReferenceCart } from './types';

const BRAKING_ALLOWANCE = 1.25;

export function referenceCart(environment: Environment, distance: number): ReferenceCart {
  const level = clamp(distance / environment.referenceUpgradeDistance) * MAX_UPGRADE_LEVEL;
  const stats = cartStats({ bearings: level, brakes: 0, suspension: level, ballast: level });
  return {
    rollingResistance: stats.rollingResistance,
    dragPerMass: (environment.drag * BRAKING_ALLOWANCE) / totalMass(stats),
    impactTolerance: stats.impactTolerance,
  };
}

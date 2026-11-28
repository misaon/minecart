import type { Point } from '../core/math';

export const FEATURE_KINDS = [
  'start',
  'roll',
  'hill',
  'bumps',
  'kicker',
  'landing',
  'drop',
  'plateau',
] as const;
export type FeatureKind = (typeof FEATURE_KINDS)[number];

export const PROP_KINDS = ['tree', 'bush', 'rock', 'flowers', 'sign', 'limit'] as const;
export type PropKind = (typeof PROP_KINDS)[number];

export interface TrackProp {
  readonly kind: PropKind;
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly variant: number;
  readonly value?: number;
}

export interface SpeedLimit {
  readonly x: number;
  readonly speed: number;
}

export type Hazard =
  | { readonly kind: 'bumps'; readonly amplitude: number; readonly wavelength: number }
  | {
      readonly kind: 'jump';
      readonly angle: number;
      readonly drop: number;
      readonly gap: number;
      readonly flat: boolean;
    };

export interface TrackFeature {
  readonly index: number;
  readonly kind: FeatureKind;
  readonly gapBefore: boolean;
  readonly gapAfter: boolean;
  readonly points: readonly Point[];
  readonly coins: readonly Point[];
  readonly props: readonly TrackProp[];
  readonly referenceSpeed: number;
  readonly hazard: Hazard | undefined;
  readonly speedLimit: SpeedLimit | undefined;
}

export interface ReferenceCart {
  readonly rollingResistance: number;
  readonly dragPerMass: number;
  readonly impactTolerance: number;
}

type Ramp = readonly [atStart: number, atFullDifficulty: number];

export interface TrackTuning {
  readonly sampleStep: number;
  readonly difficultyDistance: number;
  readonly descentLimits: readonly [min: number, max: number];
  readonly speedRelaxDistance: number;
  readonly speedLow: Ramp;
  readonly speedHigh: Ramp;
  readonly hillFractionMin: Ramp;
  readonly hillFractionMax: Ramp;
  readonly hillMaxHeight: Ramp;
  readonly bumpAmplitude: Ramp;
  readonly kickerAngleMin: Ramp;
  readonly kickerAngleMax: Ramp;
  readonly gapMax: Ramp;
  readonly gapClearFactor: number;
  readonly dropMaxHeight: Ramp;
  readonly coinChance: number;
  readonly propSpacing: readonly [number, number];
}

export interface GeneratorOptions {
  readonly seed: number;
  readonly gravity: number;
  readonly tuning: TrackTuning;
  readonly referenceCart: (distance: number) => ReferenceCart;
}

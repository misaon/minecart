import type { TrackTuning } from '../track/types';

export interface EnvironmentPalette {
  readonly skyTop: string;
  readonly skyBottom: string;
  readonly sun: string;
  readonly cloud: string;
  readonly hills: readonly [far: string, middle: string, near: string];
  readonly farTrees: string;
  readonly grass: string;
  readonly grassLight: string;
  readonly soil: readonly [top: string, middle: string, deep: string];
  readonly ballast: string;
  readonly sleeper: string;
  readonly rail: string;
  readonly railShine: string;
}

export interface Environment {
  readonly id: string;
  readonly gravity: number;
  readonly drag: number;
  readonly referenceUpgradeDistance: number;
  readonly fixedSeed: number | undefined;
  readonly palette: EnvironmentPalette;
  readonly tuning: TrackTuning;
}

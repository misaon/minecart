import { meadow } from './meadow';
import type { Environment } from './types';

export type { Environment, EnvironmentPalette } from './types';

export const ENVIRONMENTS = { meadow } as const satisfies Record<string, Environment>;
export type EnvironmentId = keyof typeof ENVIRONMENTS;
export const DEFAULT_ENVIRONMENT: EnvironmentId = 'meadow';

export const isEnvironmentId = (value: unknown): value is EnvironmentId =>
  typeof value === 'string' && Object.hasOwn(ENVIRONMENTS, value);

export const getEnvironment = (id: EnvironmentId): Environment => ENVIRONMENTS[id];

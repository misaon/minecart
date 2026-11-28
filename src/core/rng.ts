export interface Rng {
  next(): number;
  range(min: number, max: number): number;
  int(min: number, maxInclusive: number): number;
  chance(probability: number): boolean;
  weighted<T>(entries: readonly (readonly [T, number])[]): T;
}

export function createRng(seed: number): Rng {
  let state = seed >>> 0 || 0x9e3779b9;

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };

  return {
    next,
    range: (min, max) => min + (max - min) * next(),
    int: (min, maxInclusive) => min + Math.floor(next() * (maxInclusive - min + 1)),
    chance: (probability) => next() < probability,
    weighted<T>(entries: readonly (readonly [T, number])[]): T {
      const usable = entries.filter(([, weight]) => weight > 0);
      const first = usable[0];
      if (!first) throw new Error('weighted pick needs at least one positive weight');
      let roll = next() * usable.reduce((sum, [, weight]) => sum + weight, 0);
      for (const [item, weight] of usable) {
        roll -= weight;
        if (roll < 0) return item;
      }
      return first[0];
    },
  };
}

export const randomSeed = (): number => (Math.random() * 0xffffffff) >>> 0 || 1;

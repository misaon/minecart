import { describe, expect, it } from 'vitest';
import { meadow } from '../environments/meadow';
import { TrackGenerator } from './generator';
import { referenceCart } from './reference';
import type { TrackFeature } from './types';

const SEEDS = [1, 7, 42, 2024, 987654321];
const DISTANCE = 6000;

function generate(seed: number, distance = DISTANCE): TrackFeature[] {
  const generator = new TrackGenerator({
    seed,
    gravity: meadow.gravity,
    tuning: meadow.tuning,
    referenceCart: (x) => referenceCart(meadow, x),
  });
  const features: TrackFeature[] = [];
  while (generator.generatedTo < distance) features.push(generator.next());
  return features;
}

describe('TrackGenerator', () => {
  it('produces the same track for the same seed', () => {
    expect(generate(42, 800)).toEqual(generate(42, 800));
    expect(generate(42, 800)).not.toEqual(generate(43, 800));
  });

  it.each(SEEDS)('keeps seed %i continuous, rideable and passable', (seed) => {
    const features = generate(seed);
    let previous: TrackFeature | undefined;

    for (const feature of features) {
      const first = feature.points[0];
      const last = feature.points.at(-1);
      if (!first || !last) throw new Error(`feature ${feature.index} has no points`);

      if (previous) {
        const previousEnd = previous.points.at(-1);
        if (!previousEnd) throw new Error('previous feature has no points');
        expect(feature.gapBefore).toBe(previous.gapAfter);
        if (feature.gapBefore) {
          const gap = first.x - previousEnd.x;
          expect(gap).toBeGreaterThan(2);
          expect(gap).toBeLessThanOrEqual(meadow.tuning.gapMax[1]);
          expect(first.y).toBeLessThan(previousEnd.y);
        } else {
          expect(first).toEqual(previousEnd);
        }
      }

      for (let i = 1; i < feature.points.length; i++) {
        const a = feature.points[i - 1];
        const b = feature.points[i];
        if (!a || !b) continue;
        const dx = b.x - a.x;
        expect(dx).toBeGreaterThan(0);
        expect(dx).toBeLessThanOrEqual(meadow.tuning.sampleStep + 1e-9);
        expect(Math.abs((b.y - a.y) / dx)).toBeLessThan(1.1);
      }

      expect(feature.referenceSpeed).toBeGreaterThan(4);
      expect(feature.referenceSpeed).toBeLessThan(32);
      if (feature.speedLimit) {
        expect(feature.speedLimit.speed).toBeGreaterThan(4.5);
        expect(feature.speedLimit.x).toBeGreaterThanOrEqual(first.x);
        expect(feature.speedLimit.x).toBeLessThanOrEqual(last.x);
      }
      previous = feature;
    }
  });
});

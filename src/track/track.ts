import { Box2dStaticObject, vec2 } from 'littlejsengine';
import { heightAt, type Point } from '../core/math';
import type { Environment } from '../environments';
import { TrackGenerator } from './generator';
import { referenceCart } from './reference';
import type { SpeedLimit, TrackFeature } from './types';

export const COLLISION = { track: 1, cart: 2, rider: 4 } as const;
export const CHASM_DEPTH = 45;
export const BUFFER_STOP = { x: -3.4, width: 0.5, height: 1.3 } as const;

const TRACK_FRICTION = 1;
const GENERATE_AHEAD = 150;
const KEEP_BEHIND = 70;
const COIN_RADIUS = 0.42;

export class TrackBody extends Box2dStaticObject {
  override render(): void {
    return;
  }
}

export interface LiveCoin extends Point {
  taken: boolean;
}

export interface LiveFeature {
  readonly feature: TrackFeature;
  readonly body: TrackBody;
  readonly coins: LiveCoin[];
  readonly startX: number;
  readonly endX: number;
}

export class Track {
  readonly features: LiveFeature[] = [];
  private readonly generator: TrackGenerator;
  private readonly bufferStop: TrackBody;

  constructor(environment: Environment, seed: number) {
    this.generator = new TrackGenerator({
      seed,
      gravity: environment.gravity,
      tuning: environment.tuning,
      referenceCart: (distance) => referenceCart(environment, distance),
    });
    this.bufferStop = new TrackBody(vec2(BUFFER_STOP.x, BUFFER_STOP.height / 2));
    this.bufferStop.addBox(vec2(BUFFER_STOP.width, BUFFER_STOP.height), vec2(), 0, 0, 0.6, 0.2);
    this.update(0);
  }

  update(focusX: number): void {
    while (this.generator.generatedTo < focusX + GENERATE_AHEAD) {
      this.features.push(this.materialize(this.generator.next()));
    }
    while ((this.features[0]?.endX ?? Infinity) < focusX - KEEP_BEHIND) {
      this.features.shift()?.body.destroy();
    }
  }

  heightAt(x: number): number | undefined {
    for (const live of this.features) {
      if (x >= live.startX && x <= live.endX) return heightAt(live.feature.points, x);
    }
    return undefined;
  }

  groundLevel(x: number): number {
    const exact = this.heightAt(x);
    if (exact !== undefined) return exact;
    let nearest = 0;
    let nearestDistance = Infinity;
    for (const live of this.features) {
      for (const point of [live.feature.points[0], live.feature.points.at(-1)]) {
        if (!point) continue;
        const distance = Math.abs(point.x - x);
        if (distance < nearestDistance) {
          nearestDistance = distance;
          nearest = point.y;
        }
      }
    }
    return nearest;
  }

  upcomingLimit(x: number, within: number): SpeedLimit | undefined {
    for (const live of this.features) {
      const limit = live.feature.speedLimit;
      if (limit && limit.x > x - 1 && limit.x < x + within) return limit;
    }
    return undefined;
  }

  collectCoins(center: Point, reach: number): Point[] {
    const collected: Point[] = [];
    const limit = (reach + COIN_RADIUS) ** 2;
    for (const live of this.features) {
      if (center.x < live.startX - 12 || center.x > live.endX + 12) continue;
      for (const coin of live.coins) {
        if (coin.taken) continue;
        if ((coin.x - center.x) ** 2 + (coin.y - center.y) ** 2 > limit) continue;
        coin.taken = true;
        collected.push(coin);
      }
    }
    return collected;
  }

  private materialize(feature: TrackFeature): LiveFeature {
    const first = feature.points[0];
    const last = feature.points.at(-1);
    if (!first || !last) throw new Error(`track feature ${feature.index} has no points`);

    const outline = feature.points.map((point) => vec2(point.x, point.y));
    if (feature.gapBefore) outline.unshift(vec2(first.x, first.y - CHASM_DEPTH));
    if (feature.gapAfter) outline.push(vec2(last.x, last.y - CHASM_DEPTH));

    const body = new TrackBody(vec2());
    body.addEdgeList(outline, 0, TRACK_FRICTION, 0);
    return {
      feature,
      body,
      coins: feature.coins.map((coin) => ({ ...coin, taken: false })),
      startX: first.x,
      endX: last.x,
    };
  }
}

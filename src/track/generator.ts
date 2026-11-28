import { clamp, heightAt, lerpRange, slopeAt, type Point } from '../core/math';
import { createRng, type Rng } from '../core/rng';
import type {
  FeatureKind,
  GeneratorOptions,
  Hazard,
  PropKind,
  ReferenceCart,
  SpeedLimit,
  TrackFeature,
  TrackProp,
} from './types';

interface Knot {
  readonly x: number;
  readonly y: number;
  readonly slope: number;
}

type PlanKind = 'roll' | 'steep' | 'hill' | 'bumps' | 'jump' | 'drop' | 'plateau';

interface EmitOptions {
  readonly gapBefore?: boolean;
  readonly gapAfter?: boolean;
  readonly coins?: readonly Point[];
  readonly props?: readonly TrackProp[];
  readonly scatterProps?: boolean;
  readonly hazard?: Hazard;
  readonly cap?: SpeedLimit;
}

export const TRACK_START_X = -70;
export const SPAWN_X = 2;
export const SPAWN_PUSH_SPEED = 3;

const SPEED_FLOOR_SQUARED = 1;
const MIN_CREST_SPEED_SQUARED = 5 ** 2;
const COIN_HEIGHT = 1.35;
const COIN_SPACING = 1.6;
const BUMPS_FROM = 80;
const JUMPS_FROM = 150;
const BUMP_ENERGY_KEPT = 0.9;
const CREST_HOP = 1.2;
const CREST_PROBE = 1.5;
const MIN_CREST_RADIUS = 2.6;
const JUMP_SPEED_PER_TOLERANCE = 1.6;
const BUMP_IMPACT_FACTOR = 9.5;
const BUMP_MARGIN = 0.75;
const POSTED_BELOW = 1.5;

function sampleSpline(knots: readonly Knot[], step: number): Point[] {
  const [first, ...rest] = knots;
  if (!first) return [];
  const points: Point[] = [{ x: first.x, y: first.y }];
  let from = first;
  for (const to of rest) {
    const span = to.x - from.x;
    const count = Math.max(1, Math.ceil(span / step));
    for (let i = 1; i <= count; i++) {
      const t = i / count;
      const t2 = t * t;
      const t3 = t2 * t;
      points.push({
        x: from.x + span * t,
        y:
          (2 * t3 - 3 * t2 + 1) * from.y +
          (t3 - 2 * t2 + t) * span * from.slope +
          (-2 * t3 + 3 * t2) * to.y +
          (t3 - t2) * span * to.slope,
      });
    }
    from = to;
  }
  return points;
}

function advanceSpeedSquared(
  speedSquared: number,
  from: Point,
  to: Point,
  cart: ReferenceCart,
  gravity: number,
): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const next =
    speedSquared -
    2 * gravity * dy -
    2 * gravity * cart.rollingResistance * dx -
    2 * cart.dragPerMass * speedSquared * Math.hypot(dx, dy);
  return Math.max(SPEED_FLOOR_SQUARED, next);
}

export const postedKmh = (speed: number): number => Math.max(5, Math.floor((speed * 3.6) / 5) * 5);

function crestRadius(points: readonly Point[], x: number): number {
  const before = heightAt(points, x - CREST_PROBE);
  const at = heightAt(points, x);
  const after = heightAt(points, x + CREST_PROBE);
  if (before === undefined || at === undefined || after === undefined) return Infinity;
  const curvature = (before - 2 * at + after) / CREST_PROBE ** 2;
  return curvature < -1e-4 ? -1 / curvature : Infinity;
}

export class TrackGenerator {
  private readonly options: GeneratorOptions;
  private readonly rng: Rng;
  private readonly queue: TrackFeature[] = [];
  private cursor: Knot = { x: TRACK_START_X, y: 0, slope: 0 };
  private speedSquared = SPAWN_PUSH_SPEED ** 2;
  private index = 0;
  private previousPlan: PlanKind | undefined;

  constructor(options: GeneratorOptions) {
    this.options = options;
    this.rng = createRng(options.seed);
  }

  get generatedTo(): number {
    return this.cursor.x;
  }

  next(): TrackFeature {
    while (this.queue.length === 0) this.plan();
    const feature = this.queue.shift();
    if (!feature) throw new Error('track generator produced no feature');
    return feature;
  }

  private get difficulty(): number {
    return clamp(this.cursor.x / this.options.tuning.difficultyDistance);
  }

  private get descentRate(): number {
    const { tuning, gravity } = this.options;
    const difficulty = this.difficulty;
    const target =
      (lerpRange(tuning.speedLow, difficulty) + lerpRange(tuning.speedHigh, difficulty)) / 2;
    const cart = this.options.referenceCart(this.cursor.x);
    const holding = cart.rollingResistance + (cart.dragPerMass * target ** 2) / gravity;
    const correction =
      (target ** 2 - this.speedSquared) / (2 * gravity * tuning.speedRelaxDistance);
    return clamp(holding + correction, tuning.descentLimits[0], tuning.descentLimits[1]);
  }

  private plan(): void {
    if (this.index === 0) {
      this.buildStart();
      return;
    }
    const kind = this.choosePlan();
    this.previousPlan = kind;
    switch (kind) {
      case 'roll':
        this.buildRoll(1);
        break;
      case 'steep':
        this.buildRoll(2.6);
        break;
      case 'hill':
        this.buildHill();
        break;
      case 'bumps':
        this.buildBumps();
        break;
      case 'jump':
        this.buildJump();
        break;
      case 'drop':
        this.buildDrop();
        break;
      case 'plateau':
        this.buildPlateau();
        break;
    }
  }

  private choosePlan(): PlanKind {
    if (this.index === 1) return 'roll';
    if (this.index === 2) return 'hill';

    const { tuning } = this.options;
    const difficulty = this.difficulty;
    const speed = Math.sqrt(this.speedSquared);
    const x = this.cursor.x;
    const bumps = x > BUMPS_FROM ? 2 : 0;
    const jump = x > JUMPS_FROM ? 3 : 0;

    const low = lerpRange(tuning.speedLow, difficulty);
    const high = lerpRange(tuning.speedHigh, difficulty);

    let weights: (readonly [PlanKind, number])[];
    if (speed < low) {
      weights = [
        ['drop', 3],
        ['steep', 2],
      ];
    } else if (speed > high) {
      weights = [
        ['hill', 5],
        ['roll', 2],
        ['plateau', 1],
        ['bumps', bumps],
      ];
    } else {
      weights = [
        ['roll', 2],
        ['hill', 3],
        ['bumps', bumps],
        ['jump', jump],
        ['drop', speed < (low + high) / 2 ? 1 : 0],
      ];
    }

    const fresh = weights.filter(([kind]) => kind !== this.previousPlan);
    return this.rng.weighted(fresh.some(([, weight]) => weight > 0) ? fresh : weights);
  }

  private buildStart(): void {
    const knots: Knot[] = [
      this.cursor,
      { x: 6, y: 0, slope: 0 },
      { x: 21, y: -4.4, slope: -0.5 },
      { x: 37, y: -9.2, slope: -0.1 },
    ];
    this.emit('start', knots, { scatterProps: false });
  }

  private buildRoll(steepness: number): void {
    const { rng, cursor } = this;
    const slope = steepness > 1 ? -Math.max(this.descentRate, 0.05) * steepness : -this.descentRate;
    const length = rng.range(16, 30);
    const middle: Knot = {
      x: cursor.x + length * 0.5,
      y: cursor.y + slope * length * 0.5 + rng.range(-0.4, 0.4),
      slope: slope * rng.range(0.4, 1.6),
    };
    const end: Knot = {
      x: cursor.x + length,
      y: cursor.y + slope * length,
      slope: slope * rng.range(0.7, 1.3),
    };
    const knots = [cursor, middle, end];
    this.emit('roll', knots, { coins: this.coinLine(knots, cursor.x + 3, end.x - 3) });
  }

  private buildHill(): void {
    const { rng, cursor } = this;
    const { tuning, gravity } = this.options;
    const difficulty = this.difficulty;
    const dipLength = rng.range(9, 15);
    const dipDepth = rng.range(0.8, 2.2);
    const upSlope = rng.range(0.26, 0.4);
    const maxHeight = lerpRange(tuning.hillMaxHeight, difficulty);
    const descentRate = this.descentRate;
    let fraction = rng.range(
      lerpRange(tuning.hillFractionMin, difficulty),
      lerpRange(tuning.hillFractionMax, difficulty),
    );

    let knots: Knot[] = [];
    let cap: SpeedLimit | undefined;
    for (let attempt = 0; attempt < 8; attempt++) {
      const head = this.speedSquared / (2 * gravity) + dipDepth;
      const height = clamp(head * fraction, 0.4, maxHeight);
      const smooth = Math.sqrt(6 * MIN_CREST_RADIUS * height);
      const riseLength = Math.max(8, height / upSlope, smooth);
      const fallLength = Math.max(9, height / 0.34, smooth);
      const valley: Knot = { x: cursor.x + dipLength, y: cursor.y - dipDepth, slope: 0 };
      const crest: Knot = { x: valley.x + riseLength, y: valley.y + height, slope: 0 };
      const endX = crest.x + fallLength;
      const end: Knot = {
        x: endX,
        y: Math.min(cursor.y - (endX - cursor.x) * descentRate, crest.y - height * 0.45),
        slope: -0.14,
      };
      knots = [cursor, valley, crest, end];
      const points = sampleSpline(knots, tuning.sampleStep);
      cap = {
        x: crest.x,
        speed: CREST_HOP * Math.sqrt(gravity * crestRadius(points, crest.x)),
      };
      if (this.trace(points, cap).min >= MIN_CREST_SPEED_SQUARED) break;
      fraction *= 0.78;
    }

    const crestX = knots[2]?.x ?? cursor.x;
    this.emit('hill', knots, {
      coins: this.coinLine(knots, crestX - 3.2, crestX + 3.2),
      ...(cap && { cap }),
    });
  }

  private buildBumps(): void {
    const { rng, cursor } = this;
    const { tuning } = this.options;
    const count = rng.int(3, 5);
    const wavelength = rng.range(7, 10);
    const amplitude = lerpRange(tuning.bumpAmplitude, this.difficulty) * rng.range(0.8, 1.2);
    const slope = -this.descentRate;
    const base = (x: number): number => cursor.y + slope * (x - cursor.x);

    const knots: Knot[] = [cursor];
    let x = cursor.x + 4;
    knots.push({ x, y: base(x), slope });
    for (let i = 0; i < count * 2; i++) {
      x += wavelength / 2;
      knots.push({ x, y: base(x) + (i % 2 === 0 ? amplitude : -amplitude), slope });
    }
    x += wavelength / 2 + 2;
    knots.push({ x, y: base(x), slope });

    const tolerance = this.options.referenceCart(cursor.x).impactTolerance;
    const steepness = (amplitude / wavelength) ** 0.6;
    this.emit('bumps', knots, {
      coins: this.coinLine(knots, cursor.x + 5, x - 4, COIN_HEIGHT + amplitude),
      hazard: { kind: 'bumps', amplitude, wavelength },
      cap: {
        x: cursor.x + 4,
        speed: ((BUMP_MARGIN * tolerance) / (BUMP_IMPACT_FACTOR * steepness)) ** 2,
      },
    });
    this.speedSquared *= BUMP_ENERGY_KEPT ** count;
  }

  private buildJump(): void {
    const { rng, cursor } = this;
    const { tuning, gravity } = this.options;
    const difficulty = this.difficulty;

    const approach = rng.range(7, 11);
    const angle = rng.range(
      lerpRange(tuning.kickerAngleMin, difficulty),
      lerpRange(tuning.kickerAngleMax, difficulty),
    );
    const takeoffSlope = Math.tan(angle);
    const limit = JUMP_SPEED_PER_TOLERANCE * this.options.referenceCart(cursor.x).impactTolerance;
    const radius = clamp(Math.min(this.speedSquared, limit ** 2) / (1.15 * gravity), 9, 34);
    const kickLength = Math.max(5, radius * angle * 1.15);
    const low: Knot = { x: cursor.x + approach, y: cursor.y - approach * 0.1, slope: -0.03 };
    const lip: Knot = {
      x: low.x + kickLength,
      y: low.y + kickLength * takeoffSlope * 0.5,
      slope: takeoffSlope,
    };
    const sign: TrackProp = { kind: 'sign', x: low.x - 3, y: 0, scale: 1, variant: 0 };
    const kickerIndex = this.queue.length;
    this.emit('kicker', [cursor, low, lip], {
      gapAfter: true,
      props: [sign],
      cap: { x: low.x, speed: limit },
    });

    const lipSpeedSquared = this.speedSquared;
    const cosSquared = Math.cos(angle) ** 2;
    const reach = (speedSquared: number, below: number): number => {
      const a = gravity / (2 * speedSquared * cosSquared);
      return (takeoffSlope + Math.sqrt(takeoffSlope ** 2 + 4 * a * Math.max(0, below))) / (2 * a);
    };
    const pathSlope = (speedSquared: number, x: number): number =>
      takeoffSlope - (gravity * x) / (speedSquared * cosSquared);

    const drop = rng.range(0.7, lerpRange([1.3, 2.6], difficulty));
    const gap = clamp(
      reach(lipSpeedSquared * tuning.gapClearFactor ** 2, drop - 0.5),
      2.2,
      lerpRange(tuning.gapMax, difficulty),
    );
    const touchdown = reach(lipSpeedSquared, drop + 0.6);
    const rampSlope = clamp(pathSlope(lipSpeedSquared, touchdown) * 0.85, -0.6, -0.2);
    const rampLength = clamp(reach(lipSpeedSquared * 1.2 ** 2, drop + 2) - gap + 3, 8, 22);

    const start: Knot = { x: lip.x + gap, y: lip.y - drop, slope: rampSlope };
    const rampEnd: Knot = {
      x: start.x + rampLength,
      y: start.y + rampSlope * rampLength,
      slope: rampSlope,
    };
    const outrun = 9;
    const end: Knot = {
      x: rampEnd.x + outrun,
      y: rampEnd.y + ((rampSlope - 0.06) / 2) * outrun,
      slope: -0.06,
    };

    const coins: Point[] = [];
    const coinSpeedSquared = lipSpeedSquared * 0.85 ** 2;
    const arcEnd = reach(coinSpeedSquared, drop);
    for (let offset = 1.2; offset < arcEnd; offset += COIN_SPACING) {
      const a = gravity / (2 * coinSpeedSquared * cosSquared);
      coins.push({
        x: lip.x + offset,
        y: lip.y + offset * takeoffSlope - a * offset * offset + COIN_HEIGHT - 0.3,
      });
    }

    this.cursor = start;
    this.speedSquared = lipSpeedSquared * 0.9;
    const hazard: Hazard = { kind: 'jump', angle, drop, gap, flat: false };
    const kicker = this.queue[kickerIndex];
    if (kicker) this.queue[kickerIndex] = { ...kicker, hazard };
    this.emit('landing', [start, rampEnd, end], { gapBefore: true, coins, hazard });
  }

  private buildDrop(): void {
    const { rng, cursor } = this;
    const height = rng.range(3, lerpRange(this.options.tuning.dropMaxHeight, this.difficulty));
    const lead = rng.range(4, 7);
    const steepness = rng.range(0.45, 0.68);
    const top: Knot = { x: cursor.x + lead, y: cursor.y - lead * 0.02, slope: -0.02 };
    const bottom: Knot = {
      x: top.x + height / (steepness * 0.75),
      y: top.y - height,
      slope: -0.1,
    };
    const knots = [cursor, top, bottom];
    const edge = top.x + CREST_PROBE;
    const radius = crestRadius(sampleSpline(knots, this.options.tuning.sampleStep), edge);
    this.emit('drop', knots, {
      cap: { x: top.x, speed: CREST_HOP * Math.sqrt(this.options.gravity * radius) },
    });
  }

  private buildPlateau(): void {
    const { rng, cursor } = this;
    const length = rng.range(8, 14);
    const end: Knot = { x: cursor.x + length, y: cursor.y - length * 0.02, slope: -0.02 };
    const knots = [cursor, end];
    this.emit('plateau', knots, { coins: this.coinLine(knots, cursor.x + 2, end.x - 2) });
  }

  private coinLine(
    knots: readonly Knot[],
    fromX: number,
    toX: number,
    height = COIN_HEIGHT,
  ): Point[] {
    const { rng } = this;
    if (!rng.chance(this.options.tuning.coinChance)) return [];
    const points = sampleSpline(knots, this.options.tuning.sampleStep);
    const count = Math.min(7, Math.floor((toX - fromX) / COIN_SPACING));
    if (count < 3) return [];
    const start = rng.range(fromX, toX - count * COIN_SPACING);
    const coins: Point[] = [];
    for (let i = 0; i < count; i++) {
      const x = start + i * COIN_SPACING;
      const y = heightAt(points, x);
      if (y !== undefined) coins.push({ x, y: y + height });
    }
    return coins;
  }

  private trace(
    points: readonly Point[],
    cap?: SpeedLimit,
  ): { end: number; min: number; posted: boolean } {
    const [first, ...rest] = points;
    let speedSquared = this.speedSquared;
    let min = speedSquared;
    let posted = false;
    if (!first) return { end: speedSquared, min, posted };
    const cart = this.options.referenceCart(first.x);
    let from = first;
    for (const to of rest) {
      speedSquared = advanceSpeedSquared(speedSquared, from, to, cart, this.options.gravity);
      if (cap && from.x < cap.x && to.x >= cap.x) {
        posted =
          cap.speed < POSTED_BELOW * lerpRange(this.options.tuning.speedHigh, this.difficulty);
        speedSquared = Math.min(speedSquared, cap.speed ** 2);
      }
      min = Math.min(min, speedSquared);
      from = to;
    }
    return { end: speedSquared, min, posted };
  }

  private scatterProps(
    points: readonly Point[],
    gapBefore: boolean,
    gapAfter: boolean,
  ): TrackProp[] {
    const { rng } = this;
    const [minSpacing, maxSpacing] = this.options.tuning.propSpacing;
    const first = points[0];
    const last = points.at(-1);
    if (!first || !last) return [];
    const from = first.x + (gapBefore ? 2.5 : 0);
    const to = last.x - (gapAfter ? 2.5 : 0);
    const props: TrackProp[] = [];
    for (let x = from + rng.range(0, maxSpacing); x < to; x += rng.range(minSpacing, maxSpacing)) {
      const y = heightAt(points, x);
      if (y === undefined) continue;
      const steep = Math.abs(slopeAt(points, x)) > 0.45;
      const kind = rng.weighted<PropKind>([
        ['tree', steep ? 0 : 3],
        ['bush', 3],
        ['rock', 1.5],
        ['flowers', 4],
      ]);
      props.push({ kind, x, y, scale: rng.range(0.8, 1.25), variant: rng.int(0, 3) });
    }
    return props;
  }

  private emit(kind: FeatureKind, knots: readonly Knot[], options: EmitOptions = {}): void {
    const { gapBefore = false, gapAfter = false, coins = [], scatterProps = true, cap } = options;
    const points = sampleSpline(knots, this.options.tuning.sampleStep);
    const traced = this.trace(points, cap);
    this.speedSquared = traced.end;
    const speedLimit = cap && traced.posted ? cap : undefined;

    const fixed: TrackProp[] = [...(options.props ?? [])];
    const start = points[0];
    if (speedLimit && start) {
      fixed.push({
        kind: 'limit',
        x: Math.min(start.x + 1.5, speedLimit.x - 1),
        y: 0,
        scale: 1,
        variant: 0,
        value: postedKmh(speedLimit.speed),
      });
    }
    const placed = fixed.map((prop) => ({ ...prop, y: heightAt(points, prop.x) ?? prop.y }));
    const scattered = scatterProps ? this.scatterProps(points, gapBefore, gapAfter) : [];
    const clear = scattered.filter((prop) => placed.every((sign) => Math.abs(sign.x - prop.x) > 2));

    this.queue.push({
      index: this.index++,
      kind,
      gapBefore,
      gapAfter,
      points,
      coins,
      props: [...clear, ...placed],
      referenceSpeed: Math.sqrt(this.speedSquared),
      hazard: options.hazard,
      speedLimit,
    });
    const end = knots.at(-1);
    if (end) this.cursor = end;
  }
}

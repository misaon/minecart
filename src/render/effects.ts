import { ParticleEmitter, PI, rgb, vec2, type Color, type Vector2 } from 'littlejsengine';
import type { Cart } from '../cart/cart';
import { CART_GEOMETRY } from '../cart/stats';
import { clamp } from '../core/math';

const FRAMES_PER_SECOND = 60;
const PARTICLE_GRAVITY = 1 / FRAMES_PER_SECOND ** 2;
const EFFECTS_ORDER = 30;
const DUST_ORDER = 15;
const perFrame = (unitsPerSecond: number): number => unitsPerSecond / FRAMES_PER_SECOND;

interface BurstOptions {
  readonly count: number;
  readonly spread: number;
  readonly colors: readonly [Color, Color, Color, Color];
  readonly life: number;
  readonly size: readonly [number, number];
  readonly speed: number;
  readonly spin?: number;
  readonly gravity?: number;
  readonly additive?: boolean;
  readonly order?: number;
  readonly angle?: number;
  readonly cone?: number;
}

function burst(position: Vector2, options: BurstOptions): void {
  const duration = 0.08;
  new ParticleEmitter(
    position,
    options.angle ?? 0,
    options.spread,
    duration,
    options.count / duration,
    options.cone ?? PI,
    undefined,
    ...options.colors,
    options.life,
    options.size[0],
    options.size[1],
    perFrame(options.speed),
    options.spin ?? 0,
    0.94,
    0.96,
    (options.gravity ?? 0) * PARTICLE_GRAVITY,
    PI,
    0.3,
    0.5,
    false,
    options.additive ?? false,
    true,
    options.order ?? EFFECTS_ORDER,
  );
}

export function dustPuff(position: Vector2, strength: number): void {
  burst(position, {
    count: Math.round(6 + strength * 16),
    spread: 0.8,
    colors: [
      rgb(0.86, 0.78, 0.62, 0.7),
      rgb(0.74, 0.64, 0.48, 0.6),
      rgb(0.86, 0.78, 0.62, 0),
      rgb(0.74, 0.64, 0.48, 0),
    ],
    life: 0.6,
    size: [0.22, 0.7],
    speed: 1.2 + strength * 2.5,
    gravity: -0.15,
    order: DUST_ORDER,
    angle: 0,
    cone: 1.3,
  });
}

export function coinSparkle(position: Vector2): void {
  burst(position, {
    count: 9,
    spread: 0.3,
    colors: [rgb(1, 0.95, 0.5), rgb(1, 0.8, 0.2), rgb(1, 0.9, 0.3, 0), rgb(1, 0.7, 0.1, 0)],
    life: 0.35,
    size: [0.16, 0.02],
    speed: 3.5,
    additive: true,
  });
}

export function crashDebris(position: Vector2): void {
  burst(position, {
    count: 26,
    spread: 1.2,
    colors: [
      rgb(0.72, 0.45, 0.23),
      rgb(0.5, 0.3, 0.14),
      rgb(0.72, 0.45, 0.23, 0),
      rgb(0.4, 0.42, 0.45, 0),
    ],
    life: 1.1,
    size: [0.2, 0.12],
    speed: 6,
    spin: 0.25,
    gravity: 1,
  });
  dustPuff(position, 1);
}

export function celebrate(position: Vector2): void {
  burst(position, {
    count: 40,
    spread: 2,
    colors: [rgb(1, 0.3, 0.3), rgb(0.3, 0.6, 1), rgb(1, 0.9, 0.2, 0), rgb(0.3, 1, 0.5, 0)],
    life: 1.4,
    size: [0.22, 0.14],
    speed: 7,
    spin: 0.3,
    gravity: 0.5,
    angle: 0,
    cone: 1.1,
  });
}

export class BrakeSparks {
  private readonly cart: Cart;
  private readonly emitters: readonly [ParticleEmitter, ParticleEmitter];

  constructor(cart: Cart) {
    this.cart = cart;
    const make = (): ParticleEmitter => {
      const emitter = new ParticleEmitter(
        cart.position,
        0,
        0.08,
        0,
        0,
        0.45,
        undefined,
        rgb(1, 0.97, 0.7),
        rgb(1, 0.75, 0.25),
        rgb(1, 0.35, 0.05, 0),
        rgb(0.9, 0.15, 0, 0),
        0.32,
        0.1,
        0.03,
        perFrame(7),
        0,
        0.96,
        1,
        0.9 * PARTICLE_GRAVITY,
        PI,
        0.4,
        0.45,
        false,
        true,
        true,
        EFFECTS_ORDER,
      );
      emitter.trailScale = 2.5;
      return emitter;
    };
    this.emitters = [make(), make()];
  }

  update(): void {
    const { cart } = this;
    const velocity = cart.velocity;
    const speed = velocity.length();
    this.emitters.forEach((emitter, index) => {
      const side = index === 0 ? 0 : 1;
      const wheel = cart.wheels[side];
      const slip = Math.abs(speed - Math.abs(cart.wheelSpin(side)) * CART_GEOMETRY.wheelRadius);
      const grinding =
        !cart.crashed && cart.wheelGrounded(side) && speed > 1.2
          ? cart.brake * clamp(speed / 10, 0.15, 1) + clamp(slip / 6) * 0.6
          : 0;
      emitter.emitRate = grinding > 0.08 ? 25 + grinding * 150 : 0;
      emitter.pos = wheel.pos.add(vec2(0, -CART_GEOMETRY.wheelRadius * 0.9));
      emitter.angle = velocity.scale(-1).angle() + (velocity.x >= 0 ? 0.4 : -0.4);
      emitter.speed = perFrame(4 + speed * 0.45);
    });
  }
}

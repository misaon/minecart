import { cameraShake, FollowCamera, mainCanvasSize, timeDelta, vec2 } from 'littlejsengine';
import { playSfx, RideAudio } from '../audio/sfx';
import { Cart } from '../cart/cart';
import { CartRenderer } from '../cart/cartRenderer';
import { CART_GEOMETRY, cartStats, type UpgradeLevels } from '../cart/stats';
import { clamp, lerp } from '../core/math';
import type { Environment } from '../environments';
import { BrakeSparks, coinSparkle, crashDebris, dustPuff } from '../render/effects';
import { SPAWN_PUSH_SPEED, SPAWN_X } from '../track/generator';
import { Track } from '../track/track';

export const END_REASONS = ['stalled', 'rolledBack', 'rider', 'impact', 'fell'] as const;
export type EndReason = (typeof END_REASONS)[number];

const RESULTS_DELAY: Record<EndReason, number> = {
  stalled: 0.7,
  rolledBack: 0.7,
  rider: 2.4,
  impact: 2.4,
  fell: 1,
};

const STALL_SPEED = 0.35;
const STALL_TIME = 1.1;
const STALL_GRACE = 1.5;
const ROLLBACK_TIME = 2.2;
const ROLLBACK_DISTANCE = 14;
const FALL_DEPTH = 16;
const COIN_REACH = 0.95;
const VIEW_HEIGHT = 11;
const VIEW_WIDTH_NARROW = 16;
const VIEW_WIDTH_WIDE = 26;

export class Session {
  readonly environment: Environment;
  readonly seed: number;
  readonly track: Track;
  readonly cart: Cart;
  distance = 0;
  pickedCoins = 0;
  started = false;
  ended: EndReason | undefined;
  finished = false;

  private readonly camera: FollowCamera;
  private readonly sparks: BrakeSparks;
  private audio: RideAudio | undefined;
  private elapsed = 0;
  private stillTime = 0;
  private backTime = 0;
  private endTime = 0;
  private framing = 0;

  constructor(environment: Environment, upgrades: UpgradeLevels, seed: number) {
    this.environment = environment;
    this.seed = seed;
    this.track = new Track(environment, seed);
    const rideHeight = CART_GEOMETRY.wheelRadius - CART_GEOMETRY.wheelOffsetY + 0.02;
    this.cart = new Cart({ x: SPAWN_X, y: rideHeight }, cartStats(upgrades), environment);
    new CartRenderer(this.cart);
    this.sparks = new BrakeSparks(this.cart);
    this.camera = new FollowCamera(this.cart.chassis, 0.1);
    this.frameCamera(true);
  }

  get speed(): number {
    return this.cart.velocity.length();
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    this.cart.push(vec2(SPAWN_PUSH_SPEED, 0));
    this.audio = new RideAudio();
  }

  update(braking: boolean): void {
    this.cart.update(this.started ? braking : true);
  }

  postUpdate(): void {
    const { cart, track } = this;
    const position = cart.position;
    track.update(position.x);
    this.sparks.update();

    if (this.started && !this.ended) this.ride();
    if (this.ended) {
      this.endTime += timeDelta;
      this.finished ||= this.endTime > RESULTS_DELAY[this.ended];
    }
    this.frameCamera(false);
  }

  dispose(): void {
    this.audio?.stop();
    this.audio = undefined;
  }

  private ride(): void {
    const { cart, track } = this;
    const position = cart.position;
    const velocity = cart.velocity;
    const speed = velocity.length();
    this.elapsed += timeDelta;
    this.distance = Math.max(this.distance, position.x - SPAWN_X);

    for (const coin of track.collectCoins(position, COIN_REACH)) {
      this.pickedCoins++;
      coinSparkle(vec2(coin.x, coin.y));
      playSfx('coin', 0.8, 1 + (this.pickedCoins % 5) * 0.04);
    }

    const impact = cart.takeImpact();
    if (impact > 2.5) {
      const strength = clamp(impact / cart.stats.impactTolerance);
      dustPuff(position.add(vec2(0, CART_GEOMETRY.wheelOffsetY - 0.2)), strength);
      playSfx('land', 0.3 + strength * 0.7, 1.2 - strength * 0.4);
      cameraShake(strength * 0.35, vec2(0.3, 1));
    }
    this.audio?.update(this.distance, speed, cart.grounded, cart.brake);

    if (cart.crashed) {
      this.end(cart.crashed);
      return;
    }
    if (position.y < track.groundLevel(position.x) - FALL_DEPTH) {
      this.end('fell');
      return;
    }

    this.stillTime = speed < STALL_SPEED ? this.stillTime + timeDelta : 0;
    this.backTime =
      velocity.x < -0.3 ? this.backTime + timeDelta : Math.max(0, this.backTime - 2 * timeDelta);
    if (this.elapsed > STALL_GRACE && this.stillTime > STALL_TIME) this.end('stalled');
    else if (
      this.backTime > ROLLBACK_TIME ||
      position.x - SPAWN_X < this.distance - ROLLBACK_DISTANCE
    )
      this.end('rolledBack');
  }

  private end(reason: EndReason): void {
    this.ended = reason;
    this.audio?.stop();
    this.audio = undefined;
    if (reason === 'rider' || reason === 'impact') {
      crashDebris(this.cart.position);
      playSfx('crash');
      cameraShake(0.9);
      this.camera.target = this.cart.focus;
    } else {
      playSfx('stall');
    }
  }

  private frameCamera(snap: boolean): void {
    const { x: width, y: height } = mainCanvasSize;
    if (width < 1 || height < 1) return;
    const aspect = width / height;
    const viewWidth = lerp(VIEW_WIDTH_NARROW, VIEW_WIDTH_WIDE, clamp((aspect - 0.5) / 1.6));
    const zoomOut = lerp(1, 0.8, clamp(this.speed / 26));
    const scale = Math.min(width / viewWidth, height / VIEW_HEIGHT) * zoomOut;

    const target = this.started ? 1 : 0;
    this.framing = snap ? target : lerp(this.framing, target, 0.06);
    const worldWidth = width / scale;
    const worldHeight = height / scale;
    const portrait = aspect < 1;
    const idleX = portrait ? 0 : 0.27;
    const idleY = portrait ? 0.28 : 0.2;
    this.camera.scale = scale;
    this.camera.offset = vec2(
      worldWidth * lerp(idleX, portrait ? 0.24 : 0.2, this.framing),
      worldHeight * lerp(idleY, 0.08, this.framing),
    );
    if (snap) this.camera.snap();
  }
}

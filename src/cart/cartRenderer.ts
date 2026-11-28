import { EngineObject, time, timeDelta, vec2, type Box2dObject } from 'littlejsengine';
import { clamp, lerp } from '../core/math';
import { atPose, circle, INK, roundedRect, worldSpace, type Ctx } from '../render/canvas';
import type { Cart } from './cart';
import { RAGDOLL_SHAPE } from './ragdoll';
import { CART_GEOMETRY as G } from './stats';

const WOOD = '#b9743c';
const WOOD_DARK = '#8c5326';
const IRON = '#5b636e';
const IRON_LIGHT = '#8d97a3';
const IRON_DARK = '#30353c';
const SKIN = '#f3c9a0';
const OVERALLS = '#2f6fd1';
const OVERALLS_DARK = '#1f4f9c';
const HELMET = '#ffc531';
const HELMET_DARK = '#c98d0a';
const LEVER_KNOB = '#e23b2e';
const OUTLINE = 0.045;

const LEVER_PIVOT = { x: 0.62, y: 0.3 };
const LEVER_LENGTH = 0.62;
const SHOULDER = { x: G.torsoCenter.x + 0.08, y: G.torsoCenter.y + 0.16 };
const RIM_GRIP = { x: 0.42, y: G.tubTop + 0.05 };
const HIP = { x: G.torsoCenter.x, y: G.tubTop - 0.1 };
const AIRBORNE_AFTER = 0.25;

function stroked(ctx: Ctx, fill: string, width = OUTLINE): void {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = width;
  ctx.strokeStyle = INK;
  ctx.stroke();
}

function drawWheel(ctx: Ctx, heat: number): void {
  const radius = G.wheelRadius;
  circle(ctx, 0, 0, radius);
  stroked(ctx, IRON);
  circle(ctx, 0, 0, radius * 0.72);
  ctx.fillStyle = IRON_DARK;
  ctx.fill();

  ctx.strokeStyle = IRON_LIGHT;
  ctx.lineWidth = 0.05;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let spoke = 0; spoke < 5; spoke++) {
    const angle = (spoke / 5) * Math.PI * 2;
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(angle) * radius * 0.68, Math.sin(angle) * radius * 0.68);
  }
  ctx.stroke();

  if (heat > 0.02) {
    circle(ctx, 0, 0, radius * 0.86);
    ctx.lineWidth = radius * 0.24;
    ctx.strokeStyle = `rgba(255, ${Math.round(lerp(90, 200, heat))}, 40, ${heat * 0.85})`;
    ctx.stroke();
  }

  circle(ctx, 0, 0, radius * 0.27);
  stroked(ctx, IRON_LIGHT, 0.035);
}

function drawTub(ctx: Ctx): void {
  ctx.lineJoin = 'round';
  roundedRect(ctx, -0.8, -0.6, 1.6, 0.2, 0.05);
  stroked(ctx, IRON_DARK);

  ctx.beginPath();
  ctx.moveTo(-G.tubBottomHalfWidth, G.tubBottom);
  ctx.lineTo(G.tubBottomHalfWidth, G.tubBottom);
  ctx.lineTo(G.tubTopHalfWidth, G.tubTop);
  ctx.lineTo(-G.tubTopHalfWidth, G.tubTop);
  ctx.closePath();
  stroked(ctx, WOOD);

  ctx.save();
  ctx.clip();
  ctx.strokeStyle = WOOD_DARK;
  ctx.lineWidth = 0.035;
  ctx.beginPath();
  for (const y of [-0.14, 0.14]) {
    ctx.moveTo(-1, y);
    ctx.lineTo(1, y);
  }
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = IRON;
  ctx.lineWidth = 0.09;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  for (const side of [-1, 1]) {
    ctx.moveTo(side * 0.34, G.tubBottom + 0.02);
    ctx.lineTo(side * 0.46, G.tubTop);
  }
  ctx.stroke();
  ctx.fillStyle = IRON_LIGHT;
  for (const side of [-1, 1]) {
    for (const height of [0.2, 0.5, 0.8]) {
      circle(ctx, side * lerp(0.34, 0.46, height), lerp(G.tubBottom, G.tubTop, height), 0.022);
      ctx.fill();
    }
  }

  roundedRect(
    ctx,
    -G.tubTopHalfWidth - 0.05,
    G.tubTop - 0.06,
    G.tubTopHalfWidth * 2 + 0.1,
    0.13,
    0.05,
  );
  stroked(ctx, IRON);
}

function drawHead(ctx: Ctx, surprised: boolean): void {
  const radius = G.headRadius;
  circle(ctx, 0, 0, radius);
  stroked(ctx, SKIN);

  ctx.beginPath();
  ctx.arc(0, 0.02, radius * 1.08, 0, Math.PI);
  ctx.closePath();
  stroked(ctx, HELMET);
  roundedRect(ctx, -radius * 1.15, 0, radius * 2.75, 0.06, 0.03);
  stroked(ctx, HELMET_DARK, 0.03);
  circle(ctx, radius * 0.95, 0.12, 0.055);
  stroked(ctx, '#fffbe0', 0.025);

  circle(ctx, radius * 0.45, -0.045, surprised ? 0.055 : 0.032);
  ctx.fillStyle = surprised ? '#ffffff' : INK;
  ctx.fill();
  if (surprised) {
    ctx.lineWidth = 0.02;
    ctx.strokeStyle = INK;
    ctx.stroke();
    circle(ctx, radius * 0.5, -0.045, 0.022);
    ctx.fillStyle = INK;
    ctx.fill();
  }

  ctx.beginPath();
  ctx.ellipse(radius * 0.62, -0.12, 0.1, 0.035, -0.25, 0, Math.PI * 2);
  ctx.fillStyle = '#6b3d1c';
  ctx.fill();
}

function drawTorso(ctx: Ctx): void {
  const { x, y } = RAGDOLL_SHAPE.torso;
  roundedRect(ctx, -x / 2, -y / 2, x, y, 0.12);
  stroked(ctx, OVERALLS);
  roundedRect(ctx, -x / 2 + 0.07, y / 2 - 0.2, x - 0.14, 0.2, 0.05);
  ctx.fillStyle = '#e9e2d0';
  ctx.fill();
}

function drawLimb(ctx: Ctx, size: { x: number; y: number }, fill: string, tip: string): void {
  roundedRect(ctx, -size.x / 2, -size.y / 2, size.x, size.y, size.x / 2);
  stroked(ctx, fill);
  circle(ctx, 0, -size.y / 2 + size.x * 0.3, size.x * 0.52);
  stroked(ctx, tip, 0.035);
}

function drawArm(ctx: Ctx, from: { x: number; y: number }, to: { x: number; y: number }): void {
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.lineWidth = 0.15 + OUTLINE * 2;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.lineWidth = 0.15;
  ctx.strokeStyle = OVERALLS_DARK;
  ctx.stroke();
  circle(ctx, to.x, to.y, 0.075);
  stroked(ctx, SKIN, 0.035);
}

export class CartRenderer extends EngineObject {
  private readonly cart: Cart;
  private heat = 0;
  private lean = 0;
  private lastSpeed = 0;

  constructor(cart: Cart) {
    super(vec2(), vec2());
    this.cart = cart;
    this.renderOrder = 20;
    this.mass = 0;
  }

  override update(): void {
    const { cart } = this;
    const speed = cart.velocity.x;
    const acceleration = (speed - this.lastSpeed) / timeDelta;
    this.lastSpeed = speed;
    this.lean = lerp(this.lean, clamp(acceleration * 0.012, -0.3, 0.2), 0.12);

    const sliding = cart.grounded ? Math.abs(speed) : 0;
    const heating = cart.brake * clamp(sliding / 14) * 1.6;
    this.heat = clamp(this.heat + (heating - 0.5) * timeDelta * (heating > 0.5 ? 1.4 : 0.9));
    this.pos = cart.position;
  }

  override render(): void {
    const { cart } = this;
    worldSpace((ctx) => {
      ctx.lineJoin = 'round';
      const { chassis, rider } = cart;

      atPose(ctx, chassis.pos.x, chassis.pos.y, chassis.angle, () => {
        if (!rider) this.drawSeatedBody(ctx);
        drawTub(ctx);
        this.drawLever(ctx);
      });
      for (const wheel of cart.wheels) {
        atPose(ctx, wheel.pos.x, wheel.pos.y, wheel.angle, () => drawWheel(ctx, this.heat));
      }
      if (rider) {
        const pose = (limb: Box2dObject, draw: () => void): void =>
          atPose(ctx, limb.pos.x, limb.pos.y, limb.angle, draw);
        pose(rider.leg, () => drawLimb(ctx, RAGDOLL_SHAPE.leg, OVERALLS_DARK, '#4a2f1c'));
        pose(rider.torso, () => drawTorso(ctx));
        pose(rider.head, () => drawHead(ctx, true));
        pose(rider.arm, () => drawLimb(ctx, RAGDOLL_SHAPE.arm, OVERALLS_DARK, SKIN));
      } else {
        atPose(ctx, chassis.pos.x, chassis.pos.y, chassis.angle, () => this.drawSeatedArm(ctx));
      }
    });
  }

  private leverTip(): { x: number; y: number } {
    const angle = lerp(0.5, -0.35, this.cart.brake);
    return {
      x: LEVER_PIVOT.x + Math.sin(angle) * LEVER_LENGTH,
      y: LEVER_PIVOT.y + Math.cos(angle) * LEVER_LENGTH,
    };
  }

  private drawLever(ctx: Ctx): void {
    const tip = this.leverTip();
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(LEVER_PIVOT.x, LEVER_PIVOT.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.lineWidth = 0.075 + OUTLINE * 1.6;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.lineWidth = 0.075;
    ctx.strokeStyle = IRON_LIGHT;
    ctx.stroke();
    circle(ctx, tip.x, tip.y, 0.085);
    stroked(ctx, LEVER_KNOB, 0.035);
  }

  private drawSeatedBody(ctx: Ctx): void {
    const { cart } = this;
    const bob = Math.sin(time * 9) * 0.008 * clamp(Math.abs(cart.velocity.x) / 8);
    ctx.save();
    ctx.translate(HIP.x, HIP.y + bob);
    ctx.rotate(this.lean);
    ctx.translate(G.torsoCenter.x - HIP.x, G.torsoCenter.y - 0.05 - HIP.y);
    drawTorso(ctx);
    ctx.translate(G.headCenter.x - G.torsoCenter.x, G.headCenter.y - G.torsoCenter.y + 0.05);
    drawHead(ctx, cart.airTime > AIRBORNE_AFTER);
    ctx.restore();
  }

  private drawSeatedArm(ctx: Ctx): void {
    const { cart } = this;
    const dx = SHOULDER.x - HIP.x;
    const dy = SHOULDER.y - HIP.y;
    const shoulder = {
      x: HIP.x + Math.cos(this.lean) * dx - Math.sin(this.lean) * dy,
      y: HIP.y + Math.sin(this.lean) * dx + Math.cos(this.lean) * dy,
    };
    const hand =
      cart.brake > 0.05
        ? this.leverTip()
        : cart.airTime > AIRBORNE_AFTER
          ? { x: shoulder.x + 0.3, y: shoulder.y + 0.5 }
          : RIM_GRIP;
    drawArm(ctx, shoulder, hand);
  }
}

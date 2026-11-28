import { Box2dObject, Box2dRevoluteJoint, rand, vec2, type Vector2 } from 'littlejsengine';
import { COLLISION } from '../track/track';
import { CART_GEOMETRY } from './stats';

class Limb extends Box2dObject {
  override render(): void {
    return;
  }
}

export const RAGDOLL_SHAPE = {
  torso: { x: 0.44, y: 0.6 },
  headRadius: CART_GEOMETRY.headRadius,
  arm: { x: 0.13, y: 0.5 },
  leg: { x: 0.17, y: 0.62 },
} as const;

const FRICTION = 0.5;
const BOUNCE = 0.15;

export class Ragdoll {
  readonly torso: Box2dObject;
  readonly head: Box2dObject;
  readonly arm: Box2dObject;
  readonly leg: Box2dObject;

  constructor(chassis: Box2dObject) {
    const { torsoCenter, headCenter } = CART_GEOMETRY;
    const shape = RAGDOLL_SHAPE;
    const place = (x: number, y: number): Vector2 => chassis.localToWorld(vec2(x, y));
    const spawn = (x: number, y: number): Limb =>
      new Limb(place(x, y), vec2(), undefined, chassis.angle);

    this.torso = spawn(torsoCenter.x, torsoCenter.y - 0.05);
    this.torso.addBox(vec2(shape.torso.x, shape.torso.y), vec2(), 0, 150, FRICTION, BOUNCE);

    this.head = spawn(headCenter.x, headCenter.y);
    this.head.addCircle(shape.headRadius * 2, vec2(), 45, FRICTION, BOUNCE + 0.15);

    this.arm = spawn(torsoCenter.x + 0.05, torsoCenter.y - 0.06);
    this.arm.addBox(vec2(shape.arm.x, shape.arm.y), vec2(), 0, 90, FRICTION, BOUNCE);

    this.leg = spawn(torsoCenter.x + 0.02, torsoCenter.y - 0.6);
    this.leg.addBox(vec2(shape.leg.x, shape.leg.y), vec2(), 0, 110, FRICTION, BOUNCE);

    const hinge = (limb: Box2dObject, x: number, y: number, swing: number): void => {
      const joint = new Box2dRevoluteJoint(this.torso, limb, place(x, y));
      joint.setLimits(-swing, swing);
      joint.enableLimit();
    };
    hinge(this.head, headCenter.x - 0.02, headCenter.y - shape.headRadius, 0.6);
    hinge(this.arm, torsoCenter.x + 0.05, torsoCenter.y + 0.2, 2.6);
    hinge(this.leg, torsoCenter.x + 0.02, torsoCenter.y - 0.3, 1.3);

    const spin = chassis.getAngularVelocity() + rand(-5, 5);
    for (const limb of this.limbs) {
      limb.setFilterData(COLLISION.rider, COLLISION.cart | COLLISION.rider);
      limb.setLinearDamping(0.15);
      limb.setAngularDamping(0.6);
      limb.setLinearVelocity(
        chassis.getVelocityAtPoint(limb.pos).add(chassis.localToWorldVector(vec2(0, rand(3, 5)))),
      );
      limb.setAngularVelocity(spin);
    }
  }

  get limbs(): readonly Box2dObject[] {
    return [this.torso, this.head, this.arm, this.leg];
  }
}

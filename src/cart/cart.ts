import {
  Box2dObject,
  Box2dStaticObject,
  Box2dWheelJoint,
  timeDelta,
  vec2,
  type Vector2,
} from 'littlejsengine';
import { approach, type Point } from '../core/math';
import type { Environment } from '../environments';
import { COLLISION } from '../track/track';
import { fixturePointer, setFixtureSensor } from './fixtures';
import { Ragdoll } from './ragdoll';
import { CART_GEOMETRY, totalMass, type CartStats } from './stats';

export const CRASH_CAUSES = ['rider', 'impact'] as const;
export type CrashCause = (typeof CRASH_CAUSES)[number];

type ContactHandler = (fixture: unknown, impactSpeed: number) => void;

const BRAKE_ENGAGE_RATE = 7;
const BRAKE_RELEASE_RATE = 12;
const TUB_FRICTION = 0.2;
const TUB_IMPACT_FACTOR = 0.9;

class CartPart extends Box2dObject {
  groundContacts = 0;
  onGroundContact: ContactHandler | undefined;

  override render(): void {
    return;
  }

  override beginContact(other: Box2dObject, fixture?: unknown, _other?: unknown, speed = 0): void {
    if (!(other instanceof Box2dStaticObject)) return;
    this.groundContacts++;
    this.onGroundContact?.(fixture, speed);
  }

  override endContact(other: Box2dObject): void {
    if (other instanceof Box2dStaticObject)
      this.groundContacts = Math.max(0, this.groundContacts - 1);
  }
}

export class Cart {
  readonly stats: CartStats;
  readonly chassis: Box2dObject;
  readonly wheels: readonly [rear: Box2dObject, front: Box2dObject];
  brake = 0;
  airTime = 0;
  crashed: CrashCause | undefined;
  rider: Ragdoll | undefined;

  private readonly parts: readonly [chassis: CartPart, rear: CartPart, front: CartPart];
  private readonly wheelParts: readonly [rear: CartPart, front: CartPart];
  private readonly joints: Box2dWheelJoint[];
  private readonly riderFixtures = new Set<number>();
  private readonly rollingTorque: number;
  private readonly drag: number;
  private pendingCrash: CrashCause | undefined;
  private strongestImpact = 0;

  constructor(position: Point, stats: CartStats, environment: Environment) {
    const geometry = CART_GEOMETRY;
    this.stats = stats;
    this.drag = environment.drag;
    this.rollingTorque =
      (stats.rollingResistance * totalMass(stats) * environment.gravity * geometry.wheelRadius) / 2;

    const origin = vec2(position.x, position.y);
    const chassis = new CartPart(origin);
    chassis.addPoly(
      [
        vec2(-geometry.tubBottomHalfWidth, geometry.tubBottom),
        vec2(geometry.tubBottomHalfWidth, geometry.tubBottom),
        vec2(geometry.tubTopHalfWidth, geometry.tubTop),
        vec2(-geometry.tubTopHalfWidth, geometry.tubTop),
      ],
      1,
      TUB_FRICTION,
      0.1,
    );
    const torso: unknown = chassis.addBox(
      vec2(geometry.torsoSize.x, geometry.torsoSize.y),
      vec2(geometry.torsoCenter.x, geometry.torsoCenter.y),
      0,
      1,
      TUB_FRICTION,
      0.1,
    );
    const head: unknown = chassis.addCircle(
      geometry.headRadius * 2,
      vec2(geometry.headCenter.x, geometry.headCenter.y),
      1,
      TUB_FRICTION,
      0.2,
    );
    for (const fixture of [torso, head]) this.riderFixtures.add(fixturePointer(fixture));
    chassis.setMassData(
      vec2(0, stats.centerOfMassY),
      stats.chassisMass,
      stats.chassisMass * geometry.gyrationRadiusSquared,
    );
    chassis.onGroundContact = (fixture, speed) => {
      this.strongestImpact = Math.max(this.strongestImpact, speed);
      if (this.riderFixtures.has(fixturePointer(fixture))) this.pendingCrash ??= 'rider';
      else if (speed > stats.impactTolerance * TUB_IMPACT_FACTOR) this.pendingCrash ??= 'impact';
    };

    const wheelArea = Math.PI * geometry.wheelRadius ** 2;
    const makeWheel = (side: -1 | 1): CartPart => {
      const wheel = new CartPart(
        origin.add(vec2(side * geometry.wheelOffsetX, geometry.wheelOffsetY)),
      );
      wheel.addCircle(
        geometry.wheelRadius * 2,
        vec2(),
        stats.wheelMass / wheelArea,
        stats.wheelGrip ** 2,
        0.02,
      );
      wheel.onGroundContact = (_fixture, speed) => {
        this.strongestImpact = Math.max(this.strongestImpact, speed);
        if (speed > stats.impactTolerance) this.pendingCrash ??= 'impact';
      };
      return wheel;
    };
    const rear = makeWheel(-1);
    const front = makeWheel(1);

    this.parts = [chassis, rear, front];
    this.wheelParts = [rear, front];
    this.chassis = chassis;
    this.wheels = [rear, front];
    for (const part of this.parts) {
      part.setFilterData(COLLISION.cart, COLLISION.cart | COLLISION.rider);
    }
    chassis.setBullet(true);

    this.joints = [rear, front].map((wheel) => {
      const joint = new Box2dWheelJoint(chassis, wheel, wheel.pos, vec2(0, 1));
      joint.setSpringFrequencyHz(stats.springFrequency);
      joint.setSpringDampingRatio(stats.springDamping);
      joint.setMotorSpeed(0);
      joint.setMaxMotorTorque(this.rollingTorque);
      joint.enableMotor();
      return joint;
    });
  }

  get position(): Vector2 {
    return this.chassis.pos;
  }

  get velocity(): Vector2 {
    return this.chassis.getLinearVelocity();
  }

  get grounded(): boolean {
    return this.wheelGrounded(0) || this.wheelGrounded(1);
  }

  get focus(): Box2dObject {
    return this.rider?.torso ?? this.chassis;
  }

  wheelGrounded(index: 0 | 1): boolean {
    return this.wheelParts[index].groundContacts > 0;
  }

  wheelSpin(index: 0 | 1): number {
    return this.wheels[index].getAngularVelocity();
  }

  push(velocity: Vector2): void {
    for (const part of this.parts) part.setLinearVelocity(velocity);
    const spin = velocity.x / CART_GEOMETRY.wheelRadius;
    for (const wheel of this.wheels) wheel.setAngularVelocity(spin);
  }

  update(braking: boolean): void {
    if (this.pendingCrash && !this.crashed) this.crash(this.pendingCrash);

    const wantsBrake = this.crashed === 'rider' || (braking && !this.crashed);
    const rate = wantsBrake ? BRAKE_ENGAGE_RATE : BRAKE_RELEASE_RATE;
    this.brake = approach(this.brake, wantsBrake ? 1 : 0, rate * timeDelta);
    const torque = this.rollingTorque + this.brake * this.stats.brakeTorque;
    for (const joint of this.joints) joint.setMaxMotorTorque(torque);

    const velocity = this.velocity;
    const speed = velocity.length();
    if (speed > 0.01) {
      this.chassis.applyForce(velocity.scale(-this.drag * speed), this.chassis.getCenterOfMass());
    }
    this.airTime = this.grounded ? 0 : this.airTime + timeDelta;
  }

  takeImpact(): number {
    const impact = this.strongestImpact;
    this.strongestImpact = 0;
    return impact;
  }

  private crash(cause: CrashCause): void {
    this.crashed = cause;
    for (const fixture of this.chassis.getFixtureList() as unknown[]) {
      if (this.riderFixtures.has(fixturePointer(fixture))) setFixtureSensor(fixture, true);
    }
    this.rider = new Ragdoll(this.chassis);
    if (cause !== 'impact') return;

    for (const joint of this.joints.splice(0)) joint.destroy();
    const velocity = this.velocity;
    this.wheels.forEach((wheel, index) => {
      wheel.setFilterData(COLLISION.cart, COLLISION.rider);
      wheel.setLinearVelocity(velocity.add(vec2(index === 0 ? -2.5 : 2.5, 4)));
    });
    this.chassis.applyAngularImpulse(this.stats.chassisMass * 0.5);
  }
}

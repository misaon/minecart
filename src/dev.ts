import { engineStep, setEngineManualStep } from 'littlejsengine';
import { BASE_UPGRADES, CART_GEOMETRY, totalMass, type UpgradeLevels } from './cart/stats';
import { slopeAt } from './core/math';
import type { Game } from './game/game';
import type { Session } from './game/session';

type Policy = (session: Session) => boolean;

interface SimulationOptions {
  readonly seed?: number;
  readonly upgrades?: Partial<UpgradeLevels>;
  readonly policy?: keyof typeof POLICIES;
  readonly maxSeconds?: number;
}

interface SimulationReport {
  readonly seed: number;
  readonly policy: string;
  readonly distance: number;
  readonly reason: string;
  readonly seconds: number;
  readonly topSpeed: number;
  readonly endedOn: string;
  readonly brakeShare: number;
}

const FRAMES_PER_SECOND = 60;
const STEP_FRAMES = 6;
const LOOK_AHEAD_SECONDS = 0.35;

function featureAt(session: Session, x: number) {
  return session.track.features.find((live) => x >= live.startX && x <= live.endX)?.feature;
}

const levelsPitch: Policy = (session) => {
  const { cart } = session;
  const landingX = cart.position.x + cart.velocity.x * LOOK_AHEAD_SECONDS;
  const ahead = featureAt(session, landingX);
  const groundPitch = ahead ? -Math.atan(slopeAt(ahead.points, landingX)) : 0;
  const pitch = cart.chassis.angle + cart.chassis.getAngularVelocity() * LOOK_AHEAD_SECONDS;
  return pitch < groundPitch - 0.06;
};

const POLICIES = {
  never: () => false,
  always: () => true,
  pitch: (session) => !session.cart.grounded && levelsPitch(session),
  cautious: (session) => {
    const { cart } = session;
    if (!cart.grounded) return levelsPitch(session);
    const x = cart.position.x;
    const limit = session.track.upcomingLimit(x, 90);
    if (!limit) return false;
    const speed = cart.velocity.length();
    const deceleration =
      (0.6 * 2 * cart.stats.brakeTorque) / (CART_GEOMETRY.wheelRadius * totalMass(cart.stats));
    const needed = (speed ** 2 - (limit.speed * 0.92) ** 2) / (2 * deceleration);
    return needed > 0 && limit.x - x < needed + 2 + speed * 0.2;
  },
} satisfies Record<string, Policy>;

export function installDevTools(game: Game): void {
  const simulate = (options: SimulationOptions = {}): SimulationReport => {
    const policy = options.policy ?? 'cautious';
    const maxFrames = (options.maxSeconds ?? 240) * FRAMES_PER_SECOND;
    let brakeFrames = 0;
    let sampledFrames = 0;
    let topSpeed = 0;

    setEngineManualStep(true);
    game.debugRun = {
      seed: options.seed,
      upgrades: { ...BASE_UPGRADES, ...options.upgrades },
    };
    game.autopilot = POLICIES[policy];
    game.startRun();
    const { session } = game;

    let frames = 0;
    while (game.phase === 'playing' && frames < maxFrames) {
      engineStep(STEP_FRAMES);
      frames += STEP_FRAMES;
      sampledFrames++;
      if (session.cart.brake > 0.5) brakeFrames++;
      topSpeed = Math.max(topSpeed, session.speed);
    }

    game.autopilot = undefined;
    setEngineManualStep(false);
    return {
      seed: session.seed,
      policy,
      distance: Math.round(session.distance),
      reason: session.ended ?? 'timeout',
      seconds: Math.round(frames / FRAMES_PER_SECOND),
      topSpeed: Math.round(topSpeed * 10) / 10,
      endedOn: featureAt(session, session.cart.position.x)?.kind ?? 'gap',
      brakeShare: Math.round((brakeFrames / Math.max(1, sampledFrames)) * 100) / 100,
    };
  };

  const step = (frames = 1): void => {
    setEngineManualStep(true);
    engineStep(frames);
  };

  Object.assign(window, { minecart: { game, simulate, step } });
}

import { setSoundVolume, Sound, type SoundInstance } from 'littlejsengine';
import { clamp } from '../core/math';

type ZzfxParameters = (number | undefined)[];

const MASTER_VOLUME = 0.35;

const DEFINITIONS = {
  click: [0.6, 0, 420, 0.005, 0.02, 0.04, 1, 1.5],
  coin: [0.7, 0, 1675, 0, 0.06, 0.24, 1, 1.82, 0, 0, 837, 0.06],
  land: [1, 0.1, 90, 0.005, 0.03, 0.14, 0, 1.2, -6, 0, 0, 0, 0, 1.2],
  crash: [1.1, 0, 280, 0.01, 0.05, 0.6, 4, 1.9, 0, 0, 0, 0, 0, 0.6, 0, 0.5],
  clack: [0.45, 0.05, 180, 0, 0.01, 0.035, 4, 2, 0, 0, 0, 0, 0, 0.8],
  buy: [0.9, 0, 520, 0.01, 0.08, 0.22, 1, 1.4, 0, 0, 260, 0.08],
  deny: [0.7, 0, 140, 0.01, 0.06, 0.12, 2, 1, -1],
  record: [1, 0, 660, 0.02, 0.2, 0.4, 1, 1.6, 0, 0, 330, 0.12, 0.12],
  stall: [0.8, 0, 300, 0.02, 0.15, 0.35, 1, 1.2, -3.5],
  rumble: [1, 0, 55, 0, 0.8, 0, 4, 1, 0, 0, 0, 0, 0, 0.9],
  screech: [1, 0, 2100, 0, 0.8, 0, 2, 0.5, 0, 0, 0, 0, 0, 0.5, 31, 0, 0, 1, 0, 0.2],
} as const satisfies Record<string, ZzfxParameters>;

export type SfxName = keyof typeof DEFINITIONS;

let sounds: Record<SfxName, Sound> | undefined;

function bank(): Record<SfxName, Sound> {
  sounds ??= Object.fromEntries(
    Object.entries(DEFINITIONS).map(([name, parameters]) => [name, new Sound([...parameters])]),
  ) as Record<SfxName, Sound>;
  return sounds;
}

export function setAudioEnabled(enabled: boolean): void {
  setSoundVolume(enabled ? MASTER_VOLUME : 0);
}

export function playSfx(name: SfxName, volume = 1, pitch = 1): void {
  bank()[name].play(undefined, volume, pitch);
}

export class RideAudio {
  private readonly rumble: SoundInstance | undefined;
  private readonly screech: SoundInstance | undefined;
  private lastJoint = 0;

  constructor() {
    this.rumble = bank().rumble.playLoop(undefined, 0);
    this.screech = bank().screech.playLoop(undefined, 0);
  }

  update(distance: number, speed: number, grounded: boolean, brake: number): void {
    const rolling = grounded ? clamp(speed / 22) : 0;
    this.rumble?.setVolume(rolling * 0.5, 0.08);
    this.rumble?.setRate(0.7 + rolling * 0.9);
    this.screech?.setVolume(grounded ? brake * clamp(speed / 12) * 0.22 : 0, 0.05);
    this.screech?.setRate(0.8 + clamp(speed / 25) * 0.4);

    const joint = Math.floor(distance / 7);
    if (grounded && joint !== this.lastJoint && speed > 2) {
      playSfx('clack', clamp(speed / 14, 0.3, 1), 0.9 + Math.random() * 0.2);
    }
    this.lastJoint = joint;
  }

  stop(): void {
    this.rumble?.stop(0.2);
    this.screech?.stop(0.1);
  }
}

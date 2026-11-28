import {
  engineObjectsDestroy,
  isTouchDevice,
  keyIsDown,
  keyWasPressed,
  mainCanvasSize,
  mouseIsDown,
  mouseWasPressed,
  setGravity,
  setPaused,
  timeDelta,
  uiSystem,
  UISystemPlugin,
  vec2,
  type UIObject,
} from 'littlejsengine';
import { playSfx, setAudioEnabled } from '../audio/sfx';
import type { UpgradeId, UpgradeLevels } from '../cart/stats';
import { randomSeed } from '../core/rng';
import { refreshSafeArea } from '../core/screen';
import { getEnvironment } from '../environments';
import { detectLanguage, getLanguage, setLanguage, t } from '../i18n';
import {
  applyRun,
  LANGUAGES,
  purchaseUpgrade,
  type RunOutcome,
  type SaveData,
} from '../progression/save';
import { loadSave, storeSave } from '../progression/storage';
import { drawBackground } from '../render/background';
import { celebrate } from '../render/effects';
import { drawHud } from '../render/hud';
import { drawTerrain } from '../render/terrain';
import { applyTheme, layoutViewport } from '../ui/kit';
import {
  buildMenu,
  buildPause,
  buildPauseButton,
  buildResults,
  buildWorkshop,
} from '../ui/screens';
import { Session, type EndReason } from './session';

export const PHASES = ['menu', 'workshop', 'playing', 'paused', 'results'] as const;
export type Phase = (typeof PHASES)[number];

interface Results {
  readonly outcome: RunOutcome;
  readonly reason: EndReason;
  readonly distance: number;
}

const BRAKE_KEYS = ['Space', 'ArrowDown', 'KeyB'] as const;
const PAUSE_KEYS = ['Escape', 'KeyP'] as const;
const HINT_SECONDS = 4;
const LIMIT_NOTICE = 70;

export class Game {
  phase: Phase = 'menu';
  session: Session;
  save: SaveData;
  autopilot: ((session: Session) => boolean) | undefined;
  debugRun: { seed: number | undefined; upgrades: UpgradeLevels } | undefined;

  private screen: UIObject | undefined;
  private results: Results | undefined;
  private recordAtStart = 0;
  private pointerBrake = false;
  private hintTime = 0;
  private layoutKey = '';

  constructor() {
    this.save = loadSave();
    setLanguage(this.save.settings.language ?? detectLanguage());
    setAudioEnabled(this.save.settings.sound);
    new UISystemPlugin();
    applyTheme();
    this.session = this.createSession();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.phase === 'playing') this.pause();
    });
    this.show('menu');
  }

  update(): void {
    if (mouseWasPressed(0)) this.pointerBrake = !uiSystem.isMouseOverUI();
    if (!mouseIsDown(0)) this.pointerBrake = false;

    const playing = this.phase === 'playing';
    const braking =
      playing &&
      (this.autopilot?.(this.session) ??
        (this.pointerBrake || BRAKE_KEYS.some((key) => keyIsDown(key))));
    if (playing && braking) this.hintTime = HINT_SECONDS;
    this.session.update(braking);
  }

  updatePost(): void {
    const layoutKey = `${mainCanvasSize.x}x${mainCanvasSize.y}`;
    if (layoutKey !== this.layoutKey) {
      this.layoutKey = layoutKey;
      refreshSafeArea();
      this.show(this.phase);
    }

    if (PAUSE_KEYS.some((key) => keyWasPressed(key))) {
      if (this.phase === 'playing') this.pause();
      else if (this.phase === 'paused') this.resume();
    }
    if (this.phase === 'paused') return;

    this.session.postUpdate();
    if (this.phase !== 'playing') return;
    this.hintTime += timeDelta;
    if (this.session.finished) this.finishRun();
  }

  render(): void {
    const { environment, track } = this.session;
    drawBackground(environment.palette);
    drawTerrain(track, environment.palette, {
      recordDistance: this.recordAtStart,
      recordLabel: t('hud.record'),
    });
  }

  renderPost(): void {
    if (this.phase !== 'playing' && this.phase !== 'paused') return;
    const { session } = this;
    drawHud({
      distance: session.distance,
      record: this.recordAtStart,
      coins: session.pickedCoins,
      speed: session.speed,
      brake: session.cart.brake,
      limit: session.track.upcomingLimit(session.cart.position.x, LIMIT_NOTICE)?.speed,
      hint: t(isTouchDevice ? 'hud.hintTouch' : 'hud.hintKeys'),
      hintOpacity: Math.min(1, Math.max(0, HINT_SECONDS - this.hintTime)),
    });
  }

  startRun(): void {
    if (this.session.started || this.debugRun) this.session = this.replaceSession();
    this.session.start();
    this.hintTime = 0;
    this.results = undefined;
    setPaused(false);
    this.show('playing');
  }

  private replaceSession(): Session {
    this.session.dispose();
    return this.createSession();
  }

  private createSession(): Session {
    engineObjectsDestroy();
    const environment = getEnvironment(this.save.environment);
    setGravity(vec2(0, -environment.gravity));
    this.recordAtStart = this.save.records[this.save.environment] ?? 0;
    return new Session(
      environment,
      this.debugRun?.upgrades ?? this.save.upgrades,
      this.debugRun?.seed ?? environment.fixedSeed ?? randomSeed(),
    );
  }

  private finishRun(): void {
    const { session } = this;
    if (!session.ended) return;
    const outcome = applyRun(this.save, {
      environment: this.save.environment,
      distance: session.distance,
      pickedCoins: session.pickedCoins,
    });
    this.commit(outcome.save);
    this.results = { outcome, reason: session.ended, distance: session.distance };
    if (outcome.isRecord && outcome.previousRecord > 0) {
      playSfx('record');
      celebrate(session.cart.focus.pos.add(vec2(0, 1)));
    }
    this.show('results');
  }

  private commit(save: SaveData): void {
    this.save = save;
    storeSave(save);
  }

  private pause(): void {
    setPaused(true);
    this.show('paused');
  }

  private resume(): void {
    setPaused(false);
    this.show('playing');
  }

  private openMenu(): void {
    setPaused(false);
    this.session = this.replaceSession();
    this.show('menu');
  }

  private buy(id: UpgradeId): void {
    const result = purchaseUpgrade(this.save, id);
    if (result.status === 'bought') {
      this.commit(result.save);
      playSfx('buy');
    } else {
      playSfx('deny');
    }
    this.show('workshop');
  }

  private toggleSound(): void {
    const sound = !this.save.settings.sound;
    this.commit({ ...this.save, settings: { ...this.save.settings, sound } });
    setAudioEnabled(sound);
    this.show('menu');
  }

  private toggleLanguage(): void {
    const next = LANGUAGES[(LANGUAGES.indexOf(getLanguage()) + 1) % LANGUAGES.length] ?? 'cs';
    setLanguage(next);
    this.commit({ ...this.save, settings: { ...this.save.settings, language: next } });
    this.show('menu');
  }

  private show(phase: Phase): void {
    this.phase = phase;
    this.screen?.destroy();
    const view = layoutViewport();
    switch (phase) {
      case 'menu':
        this.screen = buildMenu(view, this.save, {
          play: () => this.startRun(),
          workshop: () => this.show('workshop'),
          toggleSound: () => this.toggleSound(),
          toggleLanguage: () => this.toggleLanguage(),
        });
        break;
      case 'workshop':
        this.screen = buildWorkshop(view, this.save, {
          buy: (id) => this.buy(id),
          back: () => this.openMenu(),
          play: () => this.startRun(),
        });
        break;
      case 'playing':
        this.screen = buildPauseButton(view, () => this.pause());
        break;
      case 'paused':
        this.screen = buildPause(view, {
          resume: () => this.resume(),
          restart: () => this.startRun(),
          menu: () => this.openMenu(),
        });
        break;
      case 'results':
        this.screen = this.results
          ? buildResults(view, this.results.outcome, this.results.reason, this.results.distance, {
              retry: () => this.startRun(),
              workshop: () => this.show('workshop'),
              menu: () => this.openMenu(),
            })
          : undefined;
        break;
    }
  }
}

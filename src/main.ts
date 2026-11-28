import '@fontsource-variable/fredoka/wght.css';
import {
  box2dInit,
  engineInit,
  setCanvasPixelRatio,
  setDebugKey,
  setDebugWatermark,
  setFontDefault,
  setGLEnable,
  setShowSplashScreen,
} from 'littlejsengine';
import { registerSW } from 'virtual:pwa-register';
import { refreshSafeArea } from './core/screen';
import { Game } from './game/game';
import { FONT_FAMILY } from './render/canvas';

const MAX_PIXEL_RATIO = 2;
const FONT_PROBE = 'Minecart ěščřžýáíéúůďťň 0123456789';

let game: Game | undefined;

async function gameInit(): Promise<void> {
  await box2dInit();
  refreshSafeArea();
  game = new Game();
  if (import.meta.env.DEV) (await import('./dev')).installDevTools(game);
}

async function boot(): Promise<void> {
  if (import.meta.env.PROD) registerSW({ immediate: true });
  await Promise.all(
    [600, 700].map((weight) => document.fonts.load(`${weight} 24px ${FONT_FAMILY}`, FONT_PROBE)),
  ).catch(() => undefined);

  setGLEnable(false);
  setShowSplashScreen(false);
  setCanvasPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  setFontDefault(FONT_FAMILY);
  setDebugKey('Backquote');
  setDebugWatermark(false);

  await engineInit(
    gameInit,
    () => game?.update(),
    () => game?.updatePost(),
    () => game?.render(),
    () => game?.renderPost(),
  );
}

void boot();

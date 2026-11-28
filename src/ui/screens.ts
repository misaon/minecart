import type { UIObject } from 'littlejsengine';
import { MAX_UPGRADE_LEVEL, UPGRADE_IDS, type UpgradeId } from '../cart/stats';
import type { EndReason } from '../game/session';
import { formatMeters, getLanguage, t, type TranslationKey } from '../i18n';
import { upgradeCost } from '../progression/economy';
import type { RunOutcome, SaveData } from '../progression/save';
import { circle, roundedRect, type Ctx } from '../render/canvas';
import {
  backdrop,
  button,
  coinAmount,
  createRoot,
  drawing,
  panel,
  text,
  UI_COLORS,
  type UiViewport,
} from './kit';

export interface MenuActions {
  readonly play: () => void;
  readonly workshop: () => void;
  readonly toggleSound: () => void;
  readonly toggleLanguage: () => void;
}

export interface WorkshopActions {
  readonly buy: (id: UpgradeId) => void;
  readonly back: () => void;
  readonly play: () => void;
}

export interface PauseActions {
  readonly resume: () => void;
  readonly restart: () => void;
  readonly menu: () => void;
}

export interface ResultsActions {
  readonly retry: () => void;
  readonly workshop: () => void;
  readonly menu: () => void;
}

const REASON_KEYS: Record<EndReason, TranslationKey> = {
  stalled: 'over.stalled',
  rolledBack: 'over.rolledBack',
  rider: 'over.rider',
  impact: 'over.impact',
  fell: 'over.fell',
};

const UPGRADE_ICONS: Record<UpgradeId, (ctx: Ctx, x: number, y: number) => void> = {
  bearings(ctx, x, y) {
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#5b636e';
    circle(ctx, x, y, 27);
    ctx.stroke();
    circle(ctx, x, y, 10);
    ctx.stroke();
    ctx.fillStyle = '#c9d1da';
    for (let ball = 0; ball < 6; ball++) {
      const angle = (ball / 6) * Math.PI * 2;
      circle(ctx, x + Math.cos(angle) * 18.5, y + Math.sin(angle) * 18.5, 5);
      ctx.fill();
    }
  },
  brakes(ctx, x, y) {
    circle(ctx, x - 3, y, 24);
    ctx.fillStyle = '#5b636e';
    ctx.fill();
    circle(ctx, x - 3, y, 8);
    ctx.fillStyle = '#c9d1da';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x - 3, y, 31, -0.75, 0.75);
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.strokeStyle = UI_COLORS.red;
    ctx.stroke();
  },
  suspension(ctx, x, y) {
    ctx.strokeStyle = '#5b636e';
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 18, y - 28);
    ctx.lineTo(x + 18, y - 28);
    ctx.moveTo(x - 18, y + 28);
    ctx.lineTo(x + 18, y + 28);
    ctx.stroke();
    ctx.strokeStyle = UI_COLORS.blue;
    ctx.beginPath();
    ctx.moveTo(x, y - 26);
    for (let coil = 0; coil < 5; coil++) {
      ctx.lineTo(x + (coil % 2 === 0 ? 15 : -15), y - 20 + coil * 10);
    }
    ctx.lineTo(x, y + 26);
    ctx.stroke();
  },
  ballast(ctx, x, y) {
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#3b4148';
    circle(ctx, x, y - 20, 9);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 17, y - 12);
    ctx.lineTo(x + 17, y - 12);
    ctx.lineTo(x + 27, y + 28);
    ctx.lineTo(x - 27, y + 28);
    ctx.closePath();
    ctx.fillStyle = '#5b636e';
    ctx.fill();
    ctx.lineJoin = 'round';
    ctx.stroke();
  },
};

function coinsPill(root: UIObject, x: number, y: number, coins: number): void {
  const box = panel(root, x, y, 170, 50, UI_COLORS.cream);
  box.cornerRadius = 25;
  coinAmount(box, 0, 0, coins.toLocaleString(getLanguage()), 28);
}

export function buildMenu(view: UiViewport, save: SaveData, actions: MenuActions): UIObject {
  const root = createRoot();
  const centerX = view.portrait ? 0 : view.width * 0.14;
  const top = -view.height / 2 + view.safe.top;
  const left = -view.width / 2 + view.safe.left;
  const playY = view.portrait ? 30 : 14;
  const titleY = playY - (view.portrait ? 196 : 150);
  const record = save.records[save.environment] ?? 0;

  text(root, centerX, titleY, 520, 84, 'MINECART', {
    color: UI_COLORS.yellow,
    outline: UI_COLORS.ink,
    weight: 700,
  });
  text(root, centerX, titleY + 54, 480, 24, t('menu.tagline'), {
    color: UI_COLORS.white,
    outline: UI_COLORS.ink,
  });

  button(root, centerX, playY, 300, 88, t('menu.play'), actions.play, {
    color: UI_COLORS.green,
    navigation: 0,
    autoSelect: true,
  });
  button(root, centerX, playY + 94, 300, 64, t('menu.workshop'), actions.workshop, {
    navigation: 1,
  });

  coinsPill(root, left + 105, top + 46, save.coins);
  const recordText =
    record > 0 ? `${t('menu.record')} ${formatMeters(record)}` : t('menu.noRecord');
  text(root, left + 20 + 130, top + 94, 260, 22, recordText, {
    color: UI_COLORS.white,
    outline: UI_COLORS.ink,
    weight: 700,
    align: 'left',
  });

  const cornerX = view.width / 2 - view.safe.right - 50;
  const cornerY = top + 48;
  button(root, cornerX, cornerY, 62, 62, save.settings.sound ? '♪' : '×', actions.toggleSound, {
    color: save.settings.sound ? UI_COLORS.cream : UI_COLORS.creamDark,
    textScale: 0.62,
  });
  button(root, cornerX - 74, cornerY, 62, 62, getLanguage().toUpperCase(), actions.toggleLanguage, {
    color: UI_COLORS.cream,
    textScale: 0.42,
  });
  return root;
}

function upgradeCard(
  root: UIObject,
  x: number,
  y: number,
  width: number,
  height: number,
  id: UpgradeId,
  save: SaveData,
  navigation: number,
  buy: (id: UpgradeId) => void,
): void {
  const level = save.upgrades[id];
  const cost = upgradeCost(id, level);
  const card = panel(root, x, y, width, height);
  const left = -width / 2;

  const iconX = left + 50;
  const tile = panel(card, iconX, 0, 72, 72, UI_COLORS.creamDark);
  tile.cornerRadius = 14;
  tile.shadowOffset.y = 0;
  drawing(card, iconX, 0, UPGRADE_ICONS[id]);

  const textX = left + 98;
  const textWidth = width - 98 - 130;
  text(card, textX + textWidth / 2, -height / 2 + 34, textWidth, 28, t(`upgrade.${id}.name`), {
    align: 'left',
    weight: 700,
  });
  text(card, textX + textWidth / 2, -height / 2 + 63, textWidth, 16, t(`upgrade.${id}.text`), {
    align: 'left',
    color: UI_COLORS.muted,
  });
  drawing(card, textX, height / 2 - 34, (ctx, px, py) => {
    for (let pip = 0; pip < MAX_UPGRADE_LEVEL; pip++) {
      roundedRect(ctx, px + pip * 18, py - 6, 14, 12, 4);
      ctx.fillStyle = pip < level ? UI_COLORS.green : UI_COLORS.creamDark;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = UI_COLORS.ink;
      ctx.stroke();
    }
  });

  const affordable = cost !== undefined && cost <= save.coins;
  const buyButton = button(card, width / 2 - 66, 0, 108, 66, '', () => buy(id), {
    color: affordable ? UI_COLORS.green : UI_COLORS.creamDark,
    disabled: cost === undefined,
    navigation,
  });
  if (cost === undefined) {
    text(buyButton, 0, 2, 96, 24, t('workshop.max'), { weight: 700, color: UI_COLORS.muted });
  } else {
    coinAmount(buyButton, 0, 0, String(cost), 23, affordable ? UI_COLORS.ink : UI_COLORS.muted);
  }
}

export function buildWorkshop(
  view: UiViewport,
  save: SaveData,
  actions: WorkshopActions,
): UIObject {
  const root = createRoot();
  backdrop(root, view, 0.35);
  const top = -view.height / 2 + view.safe.top;

  if (view.portrait) {
    text(root, -110, top + 62, 240, 52, t('workshop.title'), {
      color: UI_COLORS.yellow,
      outline: UI_COLORS.ink,
      weight: 700,
    });
    coinsPill(root, 130, top + 62, save.coins);
    UPGRADE_IDS.forEach((id, index) => {
      upgradeCard(root, 0, top + 190 + index * 144, 444, 132, id, save, index, actions.buy);
    });
    const buttonsY = top + 190 + 4 * 144 + 4;
    button(root, -118, buttonsY, 200, 68, t('common.back'), actions.back, {
      color: UI_COLORS.cream,
      navigation: 4,
    });
    button(root, 110, buttonsY, 216, 68, t('menu.play'), actions.play, {
      color: UI_COLORS.green,
      navigation: 5,
      autoSelect: true,
    });
    return root;
  }

  text(root, -300, -196, 260, 52, t('workshop.title'), {
    color: UI_COLORS.yellow,
    outline: UI_COLORS.ink,
    weight: 700,
    align: 'left',
  });
  coinsPill(root, 326, -196, save.coins);
  UPGRADE_IDS.forEach((id, index) => {
    const x = index % 2 === 0 ? -208 : 208;
    const y = index < 2 ? -92 : 54;
    upgradeCard(root, x, y, 404, 132, id, save, index, actions.buy);
  });
  button(root, -308, 186, 204, 64, t('common.back'), actions.back, {
    color: UI_COLORS.cream,
    navigation: 4,
  });
  button(root, 286, 186, 248, 64, t('menu.play'), actions.play, {
    color: UI_COLORS.green,
    navigation: 5,
    autoSelect: true,
  });
  return root;
}

export function buildPause(view: UiViewport, actions: PauseActions): UIObject {
  const root = createRoot();
  backdrop(root, view, 0.5);
  const box = panel(root, 0, 0, 340, 336);
  text(box, 0, -118, 300, 46, t('pause.title'), { weight: 700 });
  button(box, 0, -42, 268, 72, t('pause.resume'), actions.resume, {
    color: UI_COLORS.green,
    navigation: 0,
    autoSelect: true,
  });
  button(box, 0, 38, 268, 60, t('pause.restart'), actions.restart, { navigation: 1 });
  button(box, 0, 108, 268, 60, t('common.menu'), actions.menu, {
    color: UI_COLORS.blue,
    navigation: 2,
  });
  return root;
}

export function buildResults(
  view: UiViewport,
  outcome: RunOutcome,
  reason: EndReason,
  distance: number,
  actions: ResultsActions,
): UIObject {
  const root = createRoot();
  backdrop(root, view, 0.35);
  const width = view.portrait ? 440 : 520;
  const box = panel(root, 0, 0, width, 420);
  const { reward, isRecord, previousRecord } = outcome;

  text(box, 0, -168, width - 40, 34, t(REASON_KEYS[reason]), {
    weight: 700,
    color: UI_COLORS.muted,
  });
  text(box, 0, -108, width - 40, 78, formatMeters(distance), { weight: 700 });
  text(
    box,
    0,
    -50,
    width - 40,
    26,
    isRecord ? t('over.newRecord') : `${t('menu.record')} ${formatMeters(previousRecord)}`,
    { weight: 700, color: isRecord ? UI_COLORS.red : UI_COLORS.muted },
  );

  const rowWidth = width - 120;
  const rows: readonly (readonly [string, number, boolean])[] = [
    [t('over.distance'), reward.distanceCoins, false],
    [t('over.picked'), reward.pickedCoins, false],
    [t('over.total'), reward.total, true],
  ];
  rows.forEach(([caption, amount, strong], index) => {
    const y = -6 + index * 32 + (strong ? 6 : 0);
    const size = strong ? 26 : 21;
    const weight = strong ? 700 : 600;
    text(box, 0, y, rowWidth, size, caption, { align: 'left', weight });
    text(box, 0, y, rowWidth - 60, size, `+${amount}`, { align: 'right', weight: 700 });
    drawing(box, rowWidth / 2 - 12, y - 1, (ctx, px, py) => {
      circle(ctx, px, py, size * 0.4);
      ctx.fillStyle = UI_COLORS.yellow;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#8a5a00';
      ctx.stroke();
    });
  });

  const buttonsY = 150;
  const gap = 12;
  const retryWidth = view.portrait ? 168 : 208;
  const sideWidth = view.portrait ? 116 : 136;
  const total = retryWidth + 2 * sideWidth + 2 * gap;
  let x = -total / 2;
  const place = (buttonWidth: number): number => {
    const center = x + buttonWidth / 2;
    x += buttonWidth + gap;
    return center;
  };
  button(box, place(retryWidth), buttonsY, retryWidth, 76, t('over.retry'), actions.retry, {
    color: UI_COLORS.green,
    navigation: 0,
    autoSelect: true,
  });
  button(box, place(sideWidth), buttonsY, sideWidth, 76, t('menu.workshop'), actions.workshop, {
    navigation: 1,
    textScale: 0.34,
  });
  button(box, place(sideWidth), buttonsY, sideWidth, 76, t('common.menu'), actions.menu, {
    color: UI_COLORS.blue,
    navigation: 2,
    textScale: 0.34,
  });
  return root;
}

export function buildPauseButton(view: UiViewport, onPause: () => void): UIObject {
  const root = createRoot();
  const x = view.width / 2 - view.safe.right - 44;
  const y = -view.height / 2 + view.safe.top + 42;
  const pause = button(root, x, y, 54, 54, '', onPause, { color: UI_COLORS.cream });
  drawing(pause, 0, 0, (ctx, px, py) => {
    ctx.fillStyle = UI_COLORS.ink;
    ctx.fillRect(px - 10, py - 12, 7, 24);
    ctx.fillRect(px + 3, py - 12, 7, 24);
  });
  return root;
}

import { mainCanvasSize, mainContext } from 'littlejsengine';
import { clamp } from '../core/math';
import { safeArea } from '../core/screen';
import { formatMeters, t } from '../i18n';
import { postedKmh } from '../track/generator';
import { circle, INK, label, roundedRect, type Ctx } from './canvas';

export interface HudModel {
  readonly distance: number;
  readonly record: number;
  readonly coins: number;
  readonly speed: number;
  readonly brake: number;
  readonly limit: number | undefined;
  readonly hint: string | undefined;
  readonly hintOpacity: number;
}

const CREAM = '#fff6dc';

export function drawCoinIcon(ctx: Ctx, x: number, y: number, radius: number): void {
  circle(ctx, x, y, radius);
  ctx.fillStyle = '#ffc531';
  ctx.fill();
  ctx.lineWidth = radius * 0.24;
  ctx.strokeStyle = '#8a5a00';
  ctx.stroke();
  circle(ctx, x, y, radius * 0.5);
  ctx.fillStyle = '#ffe27a';
  ctx.fill();
}

function drawPedal(ctx: Ctx, x: number, y: number, unit: number, brake: number): void {
  const width = 92 * unit;
  const height = 104 * unit;
  const travel = brake * 5 * unit;

  roundedRect(ctx, x, y + 6 * unit, width, height, 18 * unit);
  ctx.fillStyle = 'rgba(42, 27, 18, 0.45)';
  ctx.fill();

  roundedRect(ctx, x, y + travel, width, height, 18 * unit);
  ctx.fillStyle = brake > 0.05 ? '#ff6a4a' : '#e2533b';
  ctx.fill();
  ctx.lineWidth = 4 * unit;
  ctx.strokeStyle = INK;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(42, 27, 18, 0.35)';
  ctx.lineWidth = 5 * unit;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let line = 0; line < 3; line++) {
    const lineY = y + travel + (22 + line * 16) * unit;
    ctx.moveTo(x + 20 * unit, lineY);
    ctx.lineTo(x + width - 20 * unit, lineY);
  }
  ctx.stroke();
  label(ctx, t('hud.brake'), x + width / 2, y + travel + height - 22 * unit, {
    size: 17 * unit,
    weight: 700,
    align: 'center',
    color: CREAM,
  });
}

export function drawHud(model: HudModel): void {
  const ctx = mainContext;
  const { x: width, y: height } = mainCanvasSize;
  const safe = safeArea();
  const unit = clamp(Math.min(width, height) / 430, 0.8, 1.6);
  const left = safe.left + 18 * unit;
  const top = safe.top + 14 * unit;

  label(ctx, formatMeters(model.distance), left, top + 20 * unit, {
    size: 40 * unit,
    weight: 700,
    outline: INK,
  });
  label(ctx, `${t('hud.record')} ${formatMeters(model.record)}`, left, top + 53 * unit, {
    size: 16 * unit,
    color: CREAM,
    outline: INK,
    outlineWidth: 4 * unit,
  });
  drawCoinIcon(ctx, left + 11 * unit, top + 82 * unit, 10 * unit);
  label(ctx, String(model.coins), left + 29 * unit, top + 83 * unit, {
    size: 22 * unit,
    weight: 700,
    color: '#ffe27a',
    outline: INK,
    outlineWidth: 5 * unit,
  });

  const bottom = height - safe.bottom - 20 * unit;
  const speeding = model.limit !== undefined && model.speed > model.limit * 1.03;
  label(ctx, `${Math.round(model.speed * 3.6)} km/h`, left, bottom - 12 * unit, {
    size: 22 * unit,
    weight: 700,
    color: speeding ? '#ff6a4a' : CREAM,
    outline: INK,
    outlineWidth: 5 * unit,
  });
  if (model.limit !== undefined) {
    const signX = left + 26 * unit;
    const signY = bottom - 62 * unit;
    circle(ctx, signX, signY, 24 * unit);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 6 * unit;
    ctx.strokeStyle = '#e23b2e';
    ctx.stroke();
    label(ctx, String(postedKmh(model.limit)), signX, signY + unit, {
      size: 22 * unit,
      weight: 700,
      align: 'center',
      color: INK,
    });
  }
  drawPedal(
    ctx,
    width - safe.right - 22 * unit - 92 * unit,
    bottom - 110 * unit,
    unit,
    model.brake,
  );

  if (model.hint && model.hintOpacity > 0.01) {
    ctx.globalAlpha = model.hintOpacity;
    label(ctx, model.hint, width / 2, safe.top + height * 0.2, {
      size: 26 * unit,
      weight: 700,
      align: 'center',
      outline: INK,
    });
    ctx.globalAlpha = 1;
  }
}

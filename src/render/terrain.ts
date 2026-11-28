import { time } from 'littlejsengine';
import type { Point } from '../core/math';
import type { EnvironmentPalette } from '../environments';
import { SPAWN_X } from '../track/generator';
import { BUFFER_STOP, type LiveFeature, type Track } from '../track/track';
import type { TrackProp } from '../track/types';
import {
  circle,
  FONT_FAMILY,
  INK,
  roundedRect,
  viewBounds,
  worldSpace,
  type Ctx,
  type ViewBounds,
} from './canvas';

export interface TerrainMarkers {
  readonly recordDistance: number;
  readonly recordLabel: string;
}

const STRATA_DEPTHS = [1.5, 3.6] as const;
const GROUND_SKIRT = 8;
const MARKER_INTERVAL = 100;
const COIN_RADIUS = 0.3;
const FLOWER_COLORS = ['#ffffff', '#ffd84a', '#ff8fb3', '#ff5e4d'] as const;

function tracePolyline(ctx: Ctx, points: readonly Point[]): void {
  const [first, ...rest] = points;
  if (!first) return;
  ctx.moveTo(first.x, first.y);
  for (const point of rest) ctx.lineTo(point.x, point.y);
}

function strokeOffset(
  ctx: Ctx,
  points: readonly Point[],
  offset: number,
  width: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(0, offset);
  ctx.beginPath();
  tracePolyline(ctx, points);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.restore();
}

function groupRuns(features: readonly LiveFeature[], view: ViewBounds): Point[][] {
  const runs: Point[][] = [];
  let current: Point[] | undefined;
  for (const live of features) {
    if (live.endX < view.left || live.startX > view.right) {
      current = undefined;
      continue;
    }
    if (!current || live.feature.gapBefore) {
      current = [];
      runs.push(current);
    }
    current.push(...live.feature.points.slice(current.length > 0 ? 1 : 0));
    if (live.feature.gapAfter) current = undefined;
  }
  return runs;
}

function drawChasms(ctx: Ctx, features: readonly LiveFeature[], view: ViewBounds): void {
  let previous: LiveFeature | undefined;
  for (const live of features) {
    const from = previous?.feature.points.at(-1);
    const to = live.feature.points[0];
    previous = live;
    if (!live.feature.gapBefore || !from || !to) continue;
    if (to.x < view.left || from.x > view.right) continue;
    const top = Math.min(from.y, to.y) - 1;
    const shade = ctx.createLinearGradient(0, top, 0, top - 9);
    shade.addColorStop(0, 'rgba(28, 16, 10, 0)');
    shade.addColorStop(1, 'rgba(28, 16, 10, 0.92)');
    ctx.fillStyle = shade;
    ctx.fillRect(from.x - 0.05, view.bottom - 1, to.x - from.x + 0.1, top - view.bottom + 1);
  }
}

function drawGround(
  ctx: Ctx,
  run: readonly Point[],
  view: ViewBounds,
  palette: EnvironmentPalette,
): void {
  const first = run[0];
  const last = run.at(-1);
  if (!first || !last) return;
  const floor = view.bottom - GROUND_SKIRT;

  const ground = new Path2D();
  ground.moveTo(first.x, floor);
  for (const point of run) ground.lineTo(point.x, point.y);
  ground.lineTo(last.x, floor);
  ground.closePath();

  ctx.fillStyle = palette.soil[0];
  ctx.fill(ground);

  ctx.save();
  ctx.clip(ground);
  STRATA_DEPTHS.forEach((depth, index) => {
    ctx.save();
    ctx.translate(0, -depth);
    ctx.fillStyle = palette.soil[index + 1] ?? palette.soil[2];
    ctx.fill(ground);
    ctx.restore();
  });
  ctx.lineJoin = 'round';
  strokeOffset(ctx, run, -0.3, 0.62, palette.grass);
  strokeOffset(ctx, run, -0.12, 0.2, palette.grassLight);
  ctx.restore();
}

function drawRails(ctx: Ctx, run: readonly Point[], palette: EnvironmentPalette): void {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'butt';
  strokeOffset(ctx, run, -0.14, 0.2, palette.ballast);

  ctx.fillStyle = palette.sleeper;
  for (let i = 1; i < run.length - 1; i += 2) {
    const before = run[i - 1];
    const point = run[i];
    const after = run[i + 1];
    if (!before || !point || !after) continue;
    ctx.save();
    ctx.translate(point.x, point.y);
    ctx.rotate(Math.atan2(after.y - before.y, after.x - before.x));
    ctx.fillRect(-0.15, -0.23, 0.3, 0.15);
    ctx.restore();
  }

  strokeOffset(ctx, run, -0.04, 0.08, palette.rail);
  strokeOffset(ctx, run, -0.012, 0.022, palette.railShine);
}

function drawTree(ctx: Ctx, variant: number): void {
  ctx.fillStyle = '#7a4a24';
  ctx.fillRect(-0.13, 0, 0.26, 1.5);
  if (variant % 2 === 0) {
    ctx.fillStyle = '#2f8f3a';
    circle(ctx, 0, 2.2, 1.05);
    ctx.fill();
    circle(ctx, -0.7, 1.75, 0.7);
    ctx.fill();
    circle(ctx, 0.72, 1.8, 0.66);
    ctx.fill();
    ctx.fillStyle = '#48ad45';
    circle(ctx, -0.2, 2.45, 0.6);
    ctx.fill();
    return;
  }
  for (const [base, half, color] of [
    [0.8, 1, '#257a3a'],
    [1.6, 0.8, '#2f8f3a'],
    [2.35, 0.58, '#3fa648'],
  ] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-half, base);
    ctx.lineTo(0, base + 1.3);
    ctx.lineTo(half, base);
    ctx.fill();
  }
}

function drawSign(ctx: Ctx): void {
  ctx.fillStyle = '#6b4526';
  ctx.fillRect(-0.06, 0, 0.12, 1.5);
  ctx.beginPath();
  ctx.moveTo(0, 2.25);
  ctx.lineTo(0.52, 1.35);
  ctx.lineTo(-0.52, 1.35);
  ctx.closePath();
  ctx.fillStyle = '#ffd22e';
  ctx.fill();
  ctx.lineWidth = 0.07;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.fillRect(-0.04, 1.66, 0.08, 0.3);
  circle(ctx, 0, 1.53, 0.05);
  ctx.fill();
}

function drawLimitSign(ctx: Ctx, value: number): void {
  ctx.fillStyle = '#6b4526';
  ctx.fillRect(-0.06, 0, 0.12, 1.5);
  ctx.translate(0, 1.95);
  ctx.scale(0.01, -0.01);
  circle(ctx, 0, 0, 52);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 13;
  ctx.strokeStyle = '#e23b2e';
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = `700 50px ${FONT_FAMILY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(value), 0, 3);
}

function drawProp(ctx: Ctx, prop: TrackProp): void {
  ctx.save();
  ctx.translate(prop.x, prop.y - 0.32);
  ctx.scale(prop.scale, prop.scale);
  switch (prop.kind) {
    case 'tree':
      ctx.scale(1.25, 1.25);
      drawTree(ctx, prop.variant);
      break;
    case 'bush':
      ctx.fillStyle = '#3c9a3f';
      for (const [x, y, radius] of [
        [-0.35, 0.2, 0.32],
        [0.05, 0.32, 0.42],
        [0.42, 0.18, 0.3],
      ] as const) {
        circle(ctx, x, y, radius);
        ctx.fill();
      }
      break;
    case 'rock':
      ctx.fillStyle = '#9aa0a6';
      ctx.beginPath();
      ctx.moveTo(-0.45, 0);
      ctx.lineTo(-0.3, 0.32);
      ctx.lineTo(0.08, 0.44);
      ctx.lineTo(0.42, 0.24);
      ctx.lineTo(0.5, 0);
      ctx.fill();
      ctx.fillStyle = '#b9bec4';
      ctx.beginPath();
      ctx.moveTo(-0.3, 0.32);
      ctx.lineTo(0.08, 0.44);
      ctx.lineTo(0, 0.22);
      ctx.fill();
      break;
    case 'flowers':
      for (const [index, x] of [-0.3, 0, 0.28].entries()) {
        const height = 0.34 + index * 0.07;
        ctx.fillStyle = '#3c9a3f';
        ctx.fillRect(x - 0.02, 0, 0.04, height);
        ctx.fillStyle = FLOWER_COLORS[(prop.variant + index) % FLOWER_COLORS.length] ?? '#ffffff';
        circle(ctx, x, height, 0.09);
        ctx.fill();
      }
      break;
    case 'sign':
      drawSign(ctx);
      break;
    case 'limit':
      drawLimitSign(ctx, prop.value ?? 0);
      break;
  }
  ctx.restore();
}

function drawBoard(ctx: Ctx, x: number, y: number, text: string, fill: string, ink: string): void {
  ctx.save();
  ctx.translate(x, y - 0.3);
  ctx.fillStyle = '#6b4526';
  ctx.fillRect(-0.05, 0, 0.1, 1.25);
  ctx.translate(0, 1.5);
  ctx.scale(0.01, -0.01);
  ctx.font = `700 34px ${FONT_FAMILY}`;
  const width = Math.max(110, ctx.measureText(text).width + 34);
  roundedRect(ctx, -width / 2, -27, width, 54, 10);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 2);
  ctx.restore();
}

function drawBufferStop(ctx: Ctx): void {
  const { x, width, height } = BUFFER_STOP;
  ctx.fillStyle = '#6b4526';
  ctx.fillRect(x - width / 2, -0.3, width, height + 0.3);
  ctx.fillStyle = '#e23b2e';
  ctx.fillRect(x - width / 2 - 0.12, height - 0.42, width + 0.24, 0.3);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - 0.1, height - 0.42, 0.2, 0.3);
}

function drawCoin(ctx: Ctx, x: number, y: number): void {
  const squash = Math.abs(Math.cos(time * 3.2 + x * 0.7));
  ctx.save();
  ctx.translate(x, y + Math.sin(time * 2.5 + x) * 0.06);
  ctx.scale(0.25 + 0.75 * squash, 1);
  circle(ctx, 0, 0, COIN_RADIUS);
  ctx.fillStyle = '#ffc531';
  ctx.fill();
  ctx.lineWidth = 0.06;
  ctx.strokeStyle = '#a36a00';
  ctx.stroke();
  circle(ctx, 0, 0, COIN_RADIUS * 0.55);
  ctx.fillStyle = '#ffe27a';
  ctx.fill();
  ctx.restore();
}

export function drawTerrain(
  track: Track,
  palette: EnvironmentPalette,
  markers: TerrainMarkers,
): void {
  const view = viewBounds(3);
  const visible = track.features.filter(
    (live) => live.endX >= view.left && live.startX <= view.right,
  );
  const runs = groupRuns(track.features, view);

  worldSpace((ctx) => {
    drawChasms(ctx, track.features, view);
    for (const run of runs) drawGround(ctx, run, view, palette);

    if (view.left < BUFFER_STOP.x + 2) drawBufferStop(ctx);
    for (const live of visible) {
      for (const prop of live.feature.props) {
        if (prop.x > view.left - 3 && prop.x < view.right + 3) drawProp(ctx, prop);
      }
    }

    const firstMarker = Math.max(1, Math.ceil((view.left - SPAWN_X) / MARKER_INTERVAL));
    const lastMarker = Math.floor((view.right - SPAWN_X) / MARKER_INTERVAL);
    for (let marker = firstMarker; marker <= lastMarker; marker++) {
      const x = SPAWN_X + marker * MARKER_INTERVAL;
      const y = track.heightAt(x);
      if (y !== undefined) drawBoard(ctx, x, y, `${marker * MARKER_INTERVAL} m`, '#fff6dc', INK);
    }
    if (markers.recordDistance > 20) {
      const x = SPAWN_X + markers.recordDistance;
      const y = x > view.left && x < view.right ? track.heightAt(x) : undefined;
      if (y !== undefined) drawBoard(ctx, x, y + 1.1, markers.recordLabel, '#e23b2e', '#ffffff');
    }

    for (const run of runs) drawRails(ctx, run, palette);

    for (const live of visible) {
      for (const coin of live.coins) {
        if (!coin.taken && coin.x > view.left && coin.x < view.right) drawCoin(ctx, coin.x, coin.y);
      }
    }
  });
}

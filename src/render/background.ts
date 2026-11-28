import { cameraPos, cameraScale, mainCanvasSize, mainContext } from 'littlejsengine';
import type { EnvironmentPalette } from '../environments';
import type { Ctx } from './canvas';

const HILL_LAYERS = [
  { baseline: 0.5, amplitude: 0.13, wavelength: 1.7, parallax: 0.05, phase: 0.4 },
  { baseline: 0.6, amplitude: 0.1, wavelength: 1.15, parallax: 0.11, phase: 2.1 },
  { baseline: 0.71, amplitude: 0.075, wavelength: 0.85, parallax: 0.2, phase: 4.4 },
] as const;

const CLOUDS = [
  { x: 0.05, y: 0.1, size: 1.1 },
  { x: 0.22, y: 0.24, size: 0.7 },
  { x: 0.41, y: 0.07, size: 0.85 },
  { x: 0.58, y: 0.2, size: 1.25 },
  { x: 0.74, y: 0.12, size: 0.65 },
  { x: 0.9, y: 0.27, size: 0.95 },
] as const;

const CLOUD_PARALLAX = 0.025;
const HILL_STEP = 14;

const hash = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

const wrap = (value: number, size: number): number => ((value % size) + size) % size;

function hillHeight(u: number): number {
  return 0.6 * Math.sin(u) + 0.28 * Math.sin(2.3 * u + 1.7) + 0.12 * Math.sin(5.1 * u + 0.5);
}

function drawCloud(ctx: Ctx, x: number, y: number, size: number): void {
  ctx.beginPath();
  ctx.ellipse(x, y, size * 0.5, size * 0.17, 0, 0, Math.PI * 2);
  ctx.ellipse(x - size * 0.2, y - size * 0.1, size * 0.22, size * 0.17, 0, 0, Math.PI * 2);
  ctx.ellipse(x + size * 0.1, y - size * 0.15, size * 0.27, size * 0.21, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawBackground(palette: EnvironmentPalette): void {
  const ctx = mainContext;
  const { x: width, y: height } = mainCanvasSize;
  const unit = Math.min(width, height);
  if (unit < 1) return;
  const scroll = cameraPos.x * cameraScale;

  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, palette.skyTop);
  sky.addColorStop(0.7, palette.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  const sunX = width * 0.8;
  const sunY = height * 0.19;
  const glow = ctx.createRadialGradient(sunX, sunY, unit * 0.04, sunX, sunY, unit * 0.34);
  glow.addColorStop(0, 'rgba(255, 250, 215, 0.75)');
  glow.addColorStop(1, 'rgba(255, 250, 215, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = palette.sun;
  ctx.beginPath();
  ctx.arc(sunX, sunY, unit * 0.075, 0, Math.PI * 2);
  ctx.fill();

  const strip = Math.max(width * 1.4, unit * 3);
  ctx.fillStyle = palette.cloud;
  ctx.globalAlpha = 0.9;
  for (const cloud of CLOUDS) {
    const size = cloud.size * unit * 0.34;
    const x = wrap(cloud.x * strip - scroll * CLOUD_PARALLAX, strip) - size;
    drawCloud(ctx, x, cloud.y * height + unit * 0.05, size);
  }
  ctx.globalAlpha = 1;

  HILL_LAYERS.forEach((layer, index) => {
    const wavelength = layer.wavelength * unit;
    const offset = scroll * layer.parallax;
    const surface = (x: number): number =>
      layer.baseline * height -
      layer.amplitude * unit * hillHeight(((x + offset) / wavelength) * Math.PI * 2 + layer.phase);

    ctx.fillStyle = palette.hills[index] ?? palette.hills[2];
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width + HILL_STEP; x += HILL_STEP) ctx.lineTo(x, surface(x));
    ctx.lineTo(width + HILL_STEP, height);
    ctx.fill();

    if (index === 0) return;
    const spacing = unit * (index === 1 ? 0.16 : 0.23);
    const treeSize = unit * (index === 1 ? 0.035 : 0.055);
    const firstTree = Math.floor(offset / spacing) - 1;
    const lastTree = Math.ceil((offset + width) / spacing) + 1;
    ctx.fillStyle = palette.farTrees;
    ctx.globalAlpha = index === 1 ? 0.55 : 0.8;
    for (let tree = firstTree; tree <= lastTree; tree++) {
      if (hash(tree * 3.7 + index * 19) < 0.35) continue;
      const x = tree * spacing + hash(tree + index * 7) * spacing * 0.7 - offset;
      const size = treeSize * (0.7 + hash(tree * 1.3) * 0.7);
      const base = surface(x) + size * 0.2;
      ctx.beginPath();
      ctx.moveTo(x - size * 0.55, base);
      ctx.lineTo(x, base - size * 2.1);
      ctx.lineTo(x + size * 0.55, base);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  });
}

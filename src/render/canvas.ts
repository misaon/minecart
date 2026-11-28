import { cameraPos, cameraScale, mainCanvasSize, mainContext } from 'littlejsengine';

export type Ctx = CanvasRenderingContext2D;

export const FONT_FAMILY = '"Fredoka Variable", system-ui, sans-serif';
export const INK = '#2a1b12';

export interface ViewBounds {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export function worldSpace(draw: (ctx: Ctx) => void): void {
  const ctx = mainContext;
  ctx.save();
  try {
    ctx.translate(mainCanvasSize.x / 2, mainCanvasSize.y / 2);
    ctx.scale(cameraScale, -cameraScale);
    ctx.translate(-cameraPos.x, -cameraPos.y);
    draw(ctx);
  } finally {
    ctx.restore();
  }
}

export function viewBounds(margin = 0): ViewBounds {
  const halfWidth = mainCanvasSize.x / (2 * cameraScale) + margin;
  const halfHeight = mainCanvasSize.y / (2 * cameraScale) + margin;
  return {
    left: cameraPos.x - halfWidth,
    right: cameraPos.x + halfWidth,
    top: cameraPos.y + halfHeight,
    bottom: cameraPos.y - halfHeight,
  };
}

export function atPose(
  ctx: Ctx,
  x: number,
  y: number,
  clockwiseAngle: number,
  draw: () => void,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-clockwiseAngle);
  draw();
  ctx.restore();
}

export function roundedRect(
  ctx: Ctx,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, Math.min(radius, width / 2, height / 2));
}

export function circle(ctx: Ctx, x: number, y: number, radius: number): void {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
}

export interface LabelStyle {
  readonly size: number;
  readonly color?: string;
  readonly align?: CanvasTextAlign;
  readonly baseline?: CanvasTextBaseline;
  readonly weight?: number;
  readonly outline?: string | undefined;
  readonly outlineWidth?: number;
}

export function label(ctx: Ctx, text: string, x: number, y: number, style: LabelStyle): void {
  const { size, color = '#ffffff', align = 'left', baseline = 'middle', weight = 600 } = style;
  ctx.font = `${weight} ${size}px ${FONT_FAMILY}`;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  if (style.outline) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = style.outlineWidth ?? size * 0.22;
    ctx.strokeStyle = style.outline;
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

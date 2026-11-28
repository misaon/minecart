import {
  CLEAR_BLACK,
  Color,
  mainCanvasSize,
  UIButton,
  UIObject,
  uiSystem,
  UIText,
  vec2,
} from 'littlejsengine';
import { playSfx } from '../audio/sfx';
import { safeArea, type Insets } from '../core/screen';
import { FONT_FAMILY, INK, type Ctx } from '../render/canvas';
import { drawCoinIcon } from '../render/hud';

export const UI_COLORS = {
  ink: INK,
  cream: '#fff6dc',
  creamDark: '#ecdcb4',
  green: '#5ac83c',
  yellow: '#ffc531',
  red: '#e2533b',
  blue: '#58b4f2',
  muted: '#8a7560',
  white: '#ffffff',
} as const;

export interface UiViewport {
  readonly width: number;
  readonly height: number;
  readonly portrait: boolean;
  readonly safe: Insets;
}

export interface TextOptions {
  readonly color?: string;
  readonly align?: 'left' | 'center' | 'right';
  readonly outline?: string;
  readonly weight?: number;
}

export interface ButtonOptions {
  readonly color?: string;
  readonly textColor?: string;
  readonly textScale?: number;
  readonly navigation?: number;
  readonly autoSelect?: boolean;
  readonly disabled?: boolean;
}

const DESIGN_LANDSCAPE = { width: 860, height: 470 };
const DESIGN_PORTRAIT = { width: 470, height: 800 };
const MAX_UI_SCALE = 1.3;

export const toColor = (hex: string, alpha = 1): Color => new Color().setHex(hex).withAlpha(alpha);

const shade = (hex: string, amount: number): Color => {
  const color = toColor(hex);
  const target = amount > 0 ? new Color(1, 1, 1) : new Color(0, 0, 0);
  return color.lerp(target, Math.abs(amount));
};

export function applyTheme(): void {
  uiSystem.defaultFont = FONT_FAMILY;
  uiSystem.defaultCornerRadius = 16;
  uiSystem.defaultLineWidth = 4;
  uiSystem.defaultLineColor = toColor(UI_COLORS.ink);
  uiSystem.defaultTextColor = toColor(UI_COLORS.ink);
  uiSystem.defaultTextFitScale = 1;
  uiSystem.defaultShadowColor = CLEAR_BLACK;
}

export function layoutViewport(): UiViewport {
  const { x: width, y: height } = mainCanvasSize;
  const portrait = height > width * 1.05;
  const design = portrait ? DESIGN_PORTRAIT : DESIGN_LANDSCAPE;
  const fit = Math.min(width / design.width, height / design.height);
  const nativeHeight = Math.max(1, height) / Math.max(0.1, Math.min(fit, MAX_UI_SCALE));
  uiSystem.nativeHeight = nativeHeight;
  const scale = nativeHeight / Math.max(1, height);
  const safe = safeArea();
  return {
    width: width * scale,
    height: nativeHeight,
    portrait,
    safe: {
      top: safe.top * scale,
      right: safe.right * scale,
      bottom: safe.bottom * scale,
      left: safe.left * scale,
    },
  };
}

export const createRoot = (): UIObject => new UIObject(vec2(), vec2());

export function panel(
  parent: UIObject,
  x: number,
  y: number,
  width: number,
  height: number,
  fill: string = UI_COLORS.cream,
): UIObject {
  const object = new UIObject(vec2(x, y), vec2(width, height));
  object.color = toColor(fill);
  object.cornerRadius = 22;
  object.shadowColor = toColor(UI_COLORS.ink, 0.35);
  object.shadowOffset = vec2(0, 7);
  parent.addChild(object);
  return object;
}

export function backdrop(parent: UIObject, view: UiViewport, opacity: number): UIObject {
  const object = new UIObject(vec2(), vec2(view.width + 4, view.height + 4));
  object.color = toColor('#1c100a', opacity);
  object.lineWidth = 0;
  object.cornerRadius = 0;
  parent.addChild(object);
  return object;
}

export function text(
  parent: UIObject,
  x: number,
  y: number,
  width: number,
  size: number,
  content: string,
  options: TextOptions = {},
): UIText {
  const object = new UIText(vec2(x, y), vec2(width, size), content, options.align ?? 'center');
  object.textColor = toColor(options.color ?? UI_COLORS.ink);
  object.fontStyle = String(options.weight ?? 600);
  if (options.outline) {
    object.textLineColor = toColor(options.outline);
    object.textLineWidth = Math.max(3, size * 0.14);
  }
  object.canBeHover = false;
  parent.addChild(object);
  return object;
}

export function button(
  parent: UIObject,
  x: number,
  y: number,
  width: number,
  height: number,
  caption: string,
  onClick: () => void,
  options: ButtonOptions = {},
): UIButton {
  const fill = options.color ?? UI_COLORS.yellow;
  const object = new UIButton(vec2(x, y), vec2(width, height), caption, toColor(fill));
  object.hoverColor = shade(fill, 0.25);
  object.activeColor = shade(fill, -0.15);
  object.disabledColor = toColor(UI_COLORS.creamDark);
  object.textColor = toColor(options.textColor ?? UI_COLORS.ink);
  object.fontStyle = '700';
  object.textFitScale = options.textScale ?? 0.5;
  object.shadowColor = toColor(UI_COLORS.ink, 0.4);
  object.shadowOffset = vec2(0, 5);
  object.extraTouchSize = 8;
  object.disabled = options.disabled ?? false;
  if (options.navigation !== undefined) object.navigationIndex = options.navigation;
  object.navigationAutoSelect = options.autoSelect ?? false;
  object.onClick = () => {
    playSfx('click');
    onClick();
  };
  parent.addChild(object);
  return object;
}

export function drawing(
  parent: UIObject,
  x: number,
  y: number,
  draw: (ctx: Ctx, x: number, y: number) => void,
): UIObject {
  const object = new UIObject(vec2(x, y), vec2());
  object.canBeHover = false;
  object.onRender = () => {
    draw(uiSystem.uiContext as Ctx, object.nativePos.x, object.nativePos.y);
  };
  parent.addChild(object);
  return object;
}

export function coinAmount(
  parent: UIObject,
  x: number,
  y: number,
  amount: string,
  size: number,
  color: string = UI_COLORS.ink,
): void {
  const width = size * 0.62 * amount.length;
  drawing(parent, x - width / 2 - size * 0.25, y, (ctx, px, py) => {
    drawCoinIcon(ctx, px, py, size * 0.42);
  });
  text(parent, x + size * 0.38, y + size * 0.04, width + size, size, amount, {
    color,
    weight: 700,
  });
}

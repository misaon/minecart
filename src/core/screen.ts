export interface Insets {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

let cached: Insets = NO_INSETS;

export function refreshSafeArea(): void {
  const probe = document.getElementById('safe-area-probe');
  if (!probe) {
    cached = NO_INSETS;
    return;
  }
  const style = getComputedStyle(probe);
  const read = (value: string): number => Number.parseFloat(value) || 0;
  cached = {
    top: read(style.paddingTop),
    right: read(style.paddingRight),
    bottom: read(style.paddingBottom),
    left: read(style.paddingLeft),
  };
}

export const safeArea = (): Insets => cached;

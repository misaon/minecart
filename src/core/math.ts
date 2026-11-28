export interface Point {
  readonly x: number;
  readonly y: number;
}

export const clamp = (value: number, min = 0, max = 1): number =>
  Math.min(max, Math.max(min, value));

export const lerp = (from: number, to: number, amount: number): number =>
  from + (to - from) * amount;

export const lerpRange = (range: readonly [number, number], amount: number): number =>
  lerp(range[0], range[1], amount);

export const approach = (value: number, target: number, maxStep: number): number =>
  value < target ? Math.min(target, value + maxStep) : Math.max(target, value - maxStep);

export function heightAt(points: readonly Point[], x: number): number | undefined {
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last || x < first.x || x > last.x) return undefined;
  let low = 0;
  let high = points.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if ((points[middle]?.x ?? Infinity) <= x) low = middle;
    else high = middle;
  }
  const a = points[low] ?? first;
  const b = points[high] ?? last;
  const span = b.x - a.x;
  return span > 0 ? lerp(a.y, b.y, (x - a.x) / span) : a.y;
}

export function slopeAt(points: readonly Point[], x: number): number {
  const before = heightAt(points, x - 0.25);
  const after = heightAt(points, x + 0.25);
  return before === undefined || after === undefined ? 0 : (after - before) / 0.5;
}

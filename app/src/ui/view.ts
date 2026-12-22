import type { Cell, View } from '../engine/types';
/** The transform that shows a photo the way it was read: right way up, and mirrored for the back of the sheet. */
export function viewTransform(v: View, w: number, h: number): { m: [number, number, number, number, number, number]; W: number; H: number } {
  const W = v.turns % 2 ? h : w, H = v.turns % 2 ? w : h;
  let m: [number, number, number, number, number, number] = v.turns === 0 ? [1, 0, 0, 1, 0, 0] : v.turns === 1 ? [0, 1, -1, 0, h, 0] : v.turns === 2 ? [-1, 0, 0, -1, w, h] : [0, -1, 1, 0, 0, w];
  if (v.mirror) m = [-m[0], m[1], -m[2], m[3], W - m[4], m[5]];
  return { m, W, H };
}
export const point = (m: number[], x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
/** Corners of a cell in photo coordinates, a little larger than its dots. */
export function corners(c: Cell, a = 1.05, b = 1.6): [number, number][] {
  return [[-a, -b], [a, -b], [a, b], [-a, b]].map(([i, j]) => [c.x + c.u[0] * i + c.v[0] * j, c.y + c.u[1] * i + c.v[1] * j]);
}
export const dotAt = (c: Cell, k: number): [number, number] => { const i = Math.floor(k / 3) - 0.5, j = (k % 3) - 1; return [c.x + c.u[0] * i + c.v[0] * j, c.y + c.u[1] * i + c.v[1] * j]; };

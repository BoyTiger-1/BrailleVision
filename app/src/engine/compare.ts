import type { Line } from './types';

export type Fix =
  | { kind: 'wrong'; row: number; col: number; want: number; got: number; at: [number, number]; sure: boolean }
  | { kind: 'missing'; row: number; col: number; want: number; after: [number, number] | null }
  | { kind: 'extra'; got: number; at: [number, number] };
export interface Check { fixes: Fix[]; right: number; total: number; /** false when the photo has too few matching cells, or many more cells than the message, so it does not look like this message at all */ same: boolean }

const bits = (d: number) => { let n = 0; while (d) { n += d & 1; d >>= 1; } return n; };

/**
 * Compare a hand-made page with the braille it was meant to be. Both are laid end to end and lined up cell by
 * cell, so one skipped or repeated cell does not make everything after it look wrong.
 */
export function compare(rows: string[], lines: Line[]): Check {
  const want = rows.flatMap((r, row) => [...r].map((c, col) => ({ d: c.charCodeAt(0) - 0x2800, row, col })).filter((c) => c.d > 0));
  const got = lines.flatMap((l, li) => l.cells.map((c, ci) => ({ d: c.dots, conf: c.conf, at: [li, ci] as [number, number] })));
  const n = want.length, m = got.length, W = m + 1, cost = new Float32Array((n + 1) * W);
  for (let j = 1; j <= m; j++) cost[j] = j;
  for (let i = 1; i <= n; i++) { cost[i * W] = i; for (let j = 1; j <= m; j++) cost[i * W + j] = Math.min(cost[(i - 1) * W + j - 1] + swap(want[i - 1].d, got[j - 1].d), cost[(i - 1) * W + j] + 1, cost[i * W + j - 1] + 1); }
  const fixes: Fix[] = []; let i = n, j = m, right = 0;
  while (i || j) {
    const c = cost[i * W + j];
    if (i && j && Math.abs(c - cost[(i - 1) * W + j - 1] - swap(want[i - 1].d, got[j - 1].d)) < 1e-4) {
      const w = want[--i], g = got[--j]; if (w.d === g.d) right++; else fixes.push({ kind: 'wrong', row: w.row, col: w.col, want: w.d, got: g.d, at: g.at, sure: g.conf >= 0.8 });
    } else if (i && Math.abs(c - cost[(i - 1) * W + j] - 1) < 1e-4) { i--; fixes.push({ kind: 'missing', row: want[i].row, col: want[i].col, want: want[i].d, after: j ? got[j - 1].at : null }); }
    else { j--; fixes.push({ kind: 'extra', got: got[j].d, at: got[j].at }); }
  }
  return { fixes: fixes.reverse(), right, total: n, same: n > 0 && right / Math.max(n, m) >= 0.5 };
}
/** Swapping one cell for another costs less when most dots agree. */
const swap = (a: number, b: number) => (a === b ? 0 : 0.5 + bits(a ^ b) * 0.12);

const list = (d: number) => [1, 2, 3, 4, 5, 6].filter((k) => d >> (k - 1) & 1).join(' and ');
const dots = (d: number) => (bits(d) === 1 ? 'dot ' : 'dots ') + list(d);
/** What to do about it, with a stylus or a fingernail. */
export function advise(f: Fix): string {
  if (f.kind === 'missing') return `A cell is missing here. It should be ${dots(f.want)}.`;
  if (f.kind === 'extra') return `This cell should not be here. Press ${dots(f.got)} flat.`;
  const add = f.want & ~f.got, flat = f.got & ~f.want;
  return [add && `Punch ${dots(add)}.`, flat && `Press ${dots(flat)} flat with a fingernail.`].filter(Boolean).join(' ');
}

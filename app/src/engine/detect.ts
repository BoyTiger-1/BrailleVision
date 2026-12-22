import type { Cell, Gray } from './types';
import { localNorm, resize } from './image';

/** Runs the network: one 1x1xHxW float page in, 13 x H/4 x W/4 out. Browser and Node each supply their own. */
export type RunNet = (page: Float32Array, h: number, w: number) => Promise<Float32Array>;

/** Cell width (two dot pitches) the network is happiest with, in pixels. */
export const TARGET_W = 26;
const MAX_PIXELS = 3.2e6;
const sig = (x: number) => 1 / (1 + Math.exp(-x));
const len = (v: [number, number]) => Math.hypot(v[0], v[1]);
export const cellWidth = (c: Cell) => 2 * len(c.u);

export function median(a: number[]): number {
  if (!a.length) return NaN;
  const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Chance the whole cell is right: every dot decision has to be right, and the cell has to exist. */
export const confidence = (c: Cell) => c.p.reduce((a, q) => a * Math.max(q, 1 - q), 1) * Math.min(1, c.score * 1.25);
/** Beside real text the network also half-suggests cells in the empty grid places, with every dot near 50:50. Drop those. */
const EMPTY = 0.06;

/** Find cells at one zoom level. Coordinates come back in the pixels of `g`. */
export async function detectAt(run: RunNet, g: Gray, scale: number, thr = 0.3): Promise<Cell[]> {
  const s = resize(g, g.w * scale, g.h * scale), sx = s.w / g.w, sy = s.h / g.h;
  const W = Math.ceil(s.w / 16) * 16, H = Math.ceil(s.h / 16) * 16;
  const norm = localNorm(s), page = new Float32Array(W * H);
  for (let y = 0; y < s.h; y++) page.set(norm.subarray(y * s.w, (y + 1) * s.w), y * W);
  return decode(await inBands(run, page, H, W), H / 4, W / 4, sx, sy, thr);
}

/** A big page goes through the network in overlapping strips, so an older phone does not run out of memory. */
const BAND = 640, LAP = 160;
async function inBands(run: RunNet, page: Float32Array, H: number, W: number): Promise<Float32Array> {
  if (H <= BAND + 2 * LAP) return run(page, H, W);
  const w = W / 4, h = H / 4, out = new Float32Array(13 * h * w);
  for (let y = 0; y < H; y += BAND) {
    const a = Math.max(0, y - LAP), b = Math.min(H, y + BAND + LAP), part = await run(page.slice(a * W, b * W), b - a, W);
    const n = (b - a) / 4, from = (y - a) / 4, rows = Math.min(BAND, H - y) / 4;
    for (let k = 0; k < 13; k++) out.set(part.subarray((k * n + from) * w, (k * n + from + rows) * w), (k * h + y / 4) * w);
  }
  return out;
}

function decode(o: Float32Array, h: number, w: number, sx: number, sy: number, thr: number): Cell[] {
  const n = h * w, tl = Math.log(thr / (1 - thr)), found: Cell[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, a = o[i];
    if (a <= tl) continue;
    let peak = true;
    for (let dy = -1; dy <= 1 && peak; dy++) for (let dx = -1; dx <= 1; dx++) {
      const X = x + dx, Y = y + dy;
      if (X >= 0 && Y >= 0 && X < w && Y < h && o[Y * w + X] > a) { peak = false; break; }
    }
    if (!peak) continue;
    const q = (k: number) => o[k * n + i];
    const cell: Cell = {
      x: (x + 0.5 + q(7)) * 4 / sx, y: (y + 0.5 + q(8)) * 4 / sy,
      u: [q(9) * 4 / sx, q(10) * 4 / sy], v: [q(11) * 4 / sx, q(12) * 4 / sy],
      p: [1, 2, 3, 4, 5, 6].map((k) => sig(q(k))), score: sig(a),
    };
    if (confidence(cell) > EMPTY) found.push(cell);
  }
  return suppress(found);
}

/** Two cells cannot overlap: keep the more certain one. Uses a coarse grid so a full page stays fast. */
function suppress(cells: Cell[]): Cell[] {
  cells.sort((a, b) => b.score - a.score);
  const size = Math.max(4, (median(cells.map(cellWidth)) || 8) * 2), grid = new Map<string, Cell[]>(), keep: Cell[] = [];
  for (const c of cells) {
    const gx = Math.floor(c.x / size), gy = Math.floor(c.y / size), cu = len(c.u) || 1, cv = len(c.v) || 1;
    let clash = false;
    for (let y = gy - 1; y <= gy + 1 && !clash; y++) for (let x = gx - 1; x <= gx + 1 && !clash; x++) {
      for (const k of grid.get(`${x},${y}`) ?? []) {
        const dx = c.x - k.x, dy = c.y - k.y;
        if (Math.abs(dx * c.u[0] + dy * c.u[1]) / cu < 1.1 * cu && Math.abs(dx * c.v[0] + dy * c.v[1]) / cv < 1.5 * cv) { clash = true; break; }
      }
    }
    if (clash) continue;
    keep.push(c);
    const key = `${gx},${gy}`; const b = grid.get(key); if (b) b.push(c); else grid.set(key, [c]);
  }
  return keep;
}

/** Find the zoom at which cells have the size the network was trained on. Returns null when nothing looks like braille. */
export async function findScale(run: RunNet, g: Gray): Promise<number | null> {
  const long = Math.max(g.w, g.h);
  let best = 0, scale: number | null = null;
  for (const target of [1408, 768, 384, 2112]) {
    if (target === 2112 && (best > 12 || long < 1600)) continue;
    const s = Math.min(target / long, 3);
    const cells = (await detectAt(run, g, s)).filter((c) => c.score > 0.5);
    const w = median(cells.map(cellWidth)) * s;
    if (!(w > 9 && w < 60)) continue;
    const fit = Math.exp(-(Math.log(w / TARGET_W) ** 2) / 0.6);
    const total = cells.reduce((a, c) => a + c.score, 0) * fit;
    if (total > best) { best = total; scale = s * TARGET_W / w; }
  }
  return scale === null ? null : Math.min(scale, Math.sqrt(MAX_PIXELS / (g.w * g.h)));
}

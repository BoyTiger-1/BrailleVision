import type { Cell, Line, PlacedCell } from './types';
import { confidence, median } from './detect';

const len = (v: [number, number]) => Math.hypot(v[0], v[1]);
export const bits = (p: number[]) => p.reduce((a, q, i) => a | (q > 0.5 ? 1 << i : 0), 0);

/** Where c sits relative to a, in units of dot pitch, along and across the reading direction. */
function rel(a: Cell, c: Cell, ux: number, uy: number, pitch: number) {
  const dx = c.x - a.x, dy = c.y - a.y;
  return { along: (dx * ux + dy * uy) / pitch, across: (-dx * uy + dy * ux) / pitch };
}

interface Chain { cells: Cell[]; column: number }

/**
 * Group loose cells into lines of text.
 *
 * Pages in photos are tilted, curved near the spine and seen in perspective, so there is no global
 * grid. Each cell is linked to its nearest neighbour to the right, with the expected slope taken from
 * the links around it; short chains are then joined when one continues where the other stopped.
 */
export function groupLines(cells: Cell[]): Chain[] {
  if (!cells.length) return [];
  const pitch = median(cells.map((c) => (len(c.u) + len(c.v)) / 2));
  const angle = median(cells.map((c) => Math.atan2(c.u[1], c.u[0])));
  const ux = Math.cos(angle), uy = Math.sin(angle);
  const size = pitch * 16, grid = new Map<string, number[]>();
  cells.forEach((c, i) => { const k = `${Math.floor(c.x / size)},${Math.floor(c.y / size)}`; const b = grid.get(k); if (b) b.push(i); else grid.set(k, [i]); });
  const near = (c: Cell) => {
    const gx = Math.floor(c.x / size), gy = Math.floor(c.y / size), out: number[] = [];
    for (let y = gy - 1; y <= gy + 1; y++) for (let x = gx - 1; x <= gx + 1; x++) out.push(...(grid.get(`${x},${y}`) ?? []));
    return out;
  };
  const all = cells.map(near);
  // First pass: slopes from touching neighbours. Second pass: link using the smoothed local slope.
  const slope = cells.map((c, i) => {
    const s: number[] = [];
    for (const j of all[i]) { const r = rel(c, cells[j], ux, uy, pitch); const a = Math.abs(r.along); if (a > 1.5 && a < 3.6 && Math.abs(r.across) < 0.9) s.push(r.across / r.along); }
    return s;
  });
  const smooth = cells.map((_, i) => { const s = all[i].flatMap((j) => slope[j]); return s.length ? median(s) : 0; });
  const next = new Int32Array(cells.length).fill(-1), prev = new Int32Array(cells.length).fill(-1);
  const cand: { i: number; j: number; d: number }[] = [];
  cells.forEach((c, i) => {
    let bj = -1, bd = Infinity;
    for (const j of all[i]) {
      if (j === i) continue;
      const r = rel(c, cells[j], ux, uy, pitch), off = Math.abs(r.across - smooth[i] * r.along);
      if (r.along < 1.4 || r.along > 15 || off > (r.along < 4 ? 1.15 : 0.95)) continue;
      const d = r.along + off * 3;
      if (d < bd) { bd = d; bj = j; }
    }
    if (bj >= 0) cand.push({ i, j: bj, d: bd });
  });
  cand.sort((a, b) => a.d - b.d);
  for (const { i, j } of cand) if (next[i] < 0 && prev[j] < 0) { next[i] = j; prev[j] = i; }
  let chains: Cell[][] = [];
  for (let i = 0; i < cells.length; i++) if (prev[i] < 0) { const c: Cell[] = []; for (let j = i; j >= 0; j = next[j]) c.push(cells[j]); chains.push(c); }

  // Join fragments that carry on from each other (wide tab gaps, a missed cell, a crease).
  const at = (c: Cell) => ({ a: (c.x * ux + c.y * uy) / pitch, b: (-c.x * uy + c.y * ux) / pitch });
  const endSlope = (ch: Cell[], last: boolean) => {
    const e = last ? ch.slice(-6) : ch.slice(0, 6), p = at(e[0]), q = at(e[e.length - 1]);
    return q.a - p.a > 6 ? (q.b - p.b) / (q.a - p.a) : smooth[cells.indexOf(e[0])];
  };
  const columns = splitColumns(chains, at);
  const out: Chain[] = [];
  columns.forEach((group, column) => {
    chains = group;
    for (let merged = true; merged;) {
      merged = false;
      let best = { i: -1, j: -1, d: 1.3 };
      for (let i = 0; i < chains.length; i++) for (let j = 0; j < chains.length; j++) {
        if (i === j) continue;
        const e = at(chains[i][chains[i].length - 1]), s = at(chains[j][0]), da = s.a - e.a;
        if (da < 1.4) continue;
        const db = s.b - e.b, m = (endSlope(chains[i], true) + endSlope(chains[j], false)) / 2;
        const d = Math.abs(db - m * da) + da * 0.004;
        // A long join may not run across a line that is already there.
        if (d < best.d && da > 12 && chains.some((ch, k) => k !== i && k !== j && ch.some((c) => { const p = at(c), t = (p.a - e.a) / da; return t > 0 && t < 1 && Math.abs(p.b - e.b - t * db) < 1.6; }))) continue;
        if (d < best.d) best = { i, j, d };
      }
      if (best.i >= 0) { chains[best.i] = chains[best.i].concat(chains[best.j]); chains.splice(best.j, 1); merged = true; }
    }
    // Reading order. Compare lines where they overlap, so a tilted page still sorts correctly.
    const key = (ch: Cell[]) => { const p = ch.map(at); return p; };
    const keyed = chains.map((c) => ({ c, p: key(c) }));
    const yAt = (p: { a: number; b: number }[], a: number, m: number) => {
      let q = p[0]; for (const t of p) if (Math.abs(t.a - a) < Math.abs(q.a - a)) q = t;
      return q.b + (a - q.a) * m;
    };
    const m = median(smooth);
    keyed.sort((s, t) => {
      const lo = Math.max(s.p[0].a, t.p[0].a), hi = Math.min(s.p[s.p.length - 1].a, t.p[t.p.length - 1].a), mid = (lo + hi) / 2;
      return yAt(s.p, mid, m) - yAt(t.p, mid, m);
    });
    keyed.forEach((k) => out.push({ cells: k.c, column }));
  });
  return out;
}

/** An open book shows two pages. Split them when a tall empty gutter runs between two blocks of text. */
function splitColumns(chains: Cell[][], at: (c: Cell) => { a: number; b: number }): Cell[][][] {
  const pts = chains.flat().map(at);
  if (pts.length < 80) return [chains];
  const lo = Math.min(...pts.map((p) => p.a)), hi = Math.max(...pts.map((p) => p.a));
  const n = Math.ceil(hi - lo) + 1, hist = new Float32Array(n);
  for (const p of pts) hist[Math.floor(p.a - lo)]++;
  let bs = -1, bl = 0;
  for (let i = Math.floor(n * 0.25); i < n * 0.75; i++) { let j = i; while (j < n && hist[j] === 0) j++; if (j - i > bl) { bl = j - i; bs = i; } if (j > i) i = j; }
  if (bl < 9) return [chains];
  const cut = lo + bs + bl / 2;
  const L: Cell[][] = [], R: Cell[][] = [];
  for (const ch of chains) {
    const l = ch.filter((c) => at(c).a < cut), r = ch.filter((c) => at(c).a >= cut);
    if (l.length) L.push(l); if (r.length) R.push(r);
  }
  const big = (g: Cell[][]) => g.filter((c) => c.length >= 6).length >= 4;
  return big(L) && big(R) ? [L, R] : [chains];
}

/** Turn detected cells into lines with word gaps and paragraph breaks. */
export function layout(cells: Cell[]): Line[] {
  const chains = groupLines(cells);
  if (!chains.length) return [];
  const pitch = median(cells.map((c) => (len(c.u) + len(c.v)) / 2));
  const step = (a: Cell, b: Cell) => Math.hypot(b.x - a.x, b.y - a.y);
  // Distance between touching cells. Measured near each gap, because perspective changes it across the page.
  const small = (ch: Cell[]) => ch.slice(1).map((c, i) => step(ch[i], c)).filter((d) => d < pitch * 3.4 && d > pitch * 1.6);
  const global = median(chains.flatMap((c) => small(c.cells))) || pitch * 2.45;
  const lines: Line[] = chains.map(({ cells: ch, column }) => {
    const near = small(ch), adv = near.length >= 4 ? median(near) : global;
    return {
      column, breakBefore: false,
      cells: ch.map((c, i): PlacedCell => {
        let gap = 0;
        if (i) {
          const local = ch.slice(Math.max(1, i - 4), i + 5).map((d, k) => step(ch[Math.max(1, i - 4) + k - 1], d)).filter((d) => d < pitch * 3.4 && d > pitch * 1.6);
          gap = Math.max(0, Math.round(step(ch[i - 1], c) / (local.length >= 3 ? median(local) : adv)) - 1);
        }
        return { ...c, dots: bits(c.p), conf: confidence(c), gap };
      }),
    };
  });
  markBreaks(lines, global);
  return lines;
}

/**
 * Braille fills each line as far as it can. If the first word of a line would have fitted on the line
 * above, the writer started a new line on purpose, so keep that break; otherwise the text just wrapped.
 */
function markBreaks(lines: Line[], adv: number) {
  for (const col of new Set(lines.map((l) => l.column))) {
    const ls = lines.filter((l) => l.column === col);
    const left = Math.min(...ls.map((l) => l.cells[0].x));
    const start = (l: Line) => (l.cells[0].x - left) / adv, end = (l: Line) => (l.cells[l.cells.length - 1].x - left) / adv;
    const ends = ls.map(end).sort((a, b) => a - b), width = ends[Math.floor(ends.length * 0.95)];
    const gaps = ls.slice(1).map((l, i) => l.cells[0].y - ls[i].cells[0].y), pitchY = median(gaps.filter((g) => g > 0));
    ls.forEach((l, i) => {
      l.cells[0].gap = Math.max(0, Math.round(start(l)));
      if (!i) return;
      let first = 1; while (first < l.cells.length && l.cells[first].gap === 0) first++;
      const room = width - end(ls[i - 1]);
      // A new paragraph is indented two cells; a page number or signature sits further in.
      l.breakBefore = room > first + 1.5 || gaps[i - 1] > pitchY * 1.6 || start(l) - start(ls[i - 1]) > 1.5;
    });
  }
  let last = lines[0]?.column;
  for (const l of lines) { if (l.column !== last) l.breakBefore = true; last = l.column; }
}

/** Unicode braille for a line, with empty cells for spaces. Leading indent is left out. */
export const lineToUnicode = (l: Line) => l.cells.map((c, i) => (i ? '\u2800'.repeat(Math.min(c.gap, 40)) : '') + String.fromCharCode(0x2800 + c.dots)).join('');

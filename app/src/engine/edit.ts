import type { Line, PlacedCell } from './types';
import type { Suggestion, Word } from './reader';

/** Edits return new lines and never touch the old ones, so undo is just keeping the previous value. */
const change = (lines: Line[], li: number, f: (c: PlacedCell[]) => PlacedCell[]): Line[] =>
  lines.map((l, i) => (i === li ? { ...l, cells: f(l.cells) } : l)).filter((l) => l.cells.length);
const sure = (c: PlacedCell, dots: number): PlacedCell => ({ ...c, dots, conf: 1 });

export const setDots = (lines: Line[], [l, c]: [number, number], dots: number) => change(lines, l, (cs) => (dots ? cs.map((x, i) => (i === c ? sure(x, dots) : x)) : cs));
export const removeCell = (lines: Line[], [l, c]: [number, number]) => change(lines, l, (cs) => {
  const out = cs.filter((_, i) => i !== c); if (out[c]) out[c] = { ...out[c], gap: Math.max(out[c].gap, cs[c].gap) }; return out;
});
/** Adds a cell after the given one, one cell width along the line, starting as a copy of dot 1. */
export const insertAfter = (lines: Line[], [l, c]: [number, number]) => change(lines, l, (cs) => {
  const a = cs[c]; return [...cs.slice(0, c + 1), { ...a, x: a.x + a.u[0] * 2.4, y: a.y + a.u[1] * 2.4, dots: 1, conf: 1, gap: 0, p: [1, 0, 0, 0, 0, 0], score: 1 }, ...cs.slice(c + 1)];
});
export const setSpaceBefore = (lines: Line[], [l, c]: [number, number], space: boolean) => change(lines, l, (cs) => cs.map((x, i) => (i === c ? { ...x, gap: space ? Math.max(1, x.gap) : 0 } : x)));
export const accept = (lines: Line[], w: Word) => w.cells.reduce((ls, [l, c]) => change(ls, l, (cs) => cs.map((x, i) => (i === c ? { ...x, conf: 1 } : x))), lines);
export const apply = (lines: Line[], w: Word, s: Suggestion) => s.changes.reduce((ls, ch) => setDots(ls, ch.at, ch.dots), accept(lines, w));

/** "dots 1 2 5" for screen readers. */
export const speakDots = (d: number) => { const n = [1, 2, 3, 4, 5, 6].filter((k) => d >> (k - 1) & 1); return n.length ? `dot${n.length > 1 ? 's' : ''} ${n.join(' ')}` : 'empty'; };
/** The same cell seen from behind the paper, as punched on a slate. */
export const mirrorDots = (d: number) => ((d & 7) << 3) | (d >> 3);

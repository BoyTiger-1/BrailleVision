import type { Cell, Gray, Line, PlacedCell, Side, View } from './types';
import { crop, orient, unorient } from './image';
import { cellWidth, confidence, detectAt, findScale, median, TARGET_W, type RunNet } from './detect';
import { layout } from './layout';
import { bits } from './layout';
import { englishShare, type Code, type Louis, type Words } from './language';

/** Cells read with less certainty than this are pointed out to the reader. Chosen on the development photos. */
export const UNSURE = 0.8;

export interface Hint { id: 'far' | 'cut' | 'blur' | 'dark' | 'few' | 'not-english' | 'low-light'; text: string }
export interface PageRead {
  view: View; side: Side; lines: Line[]; hints: Hint[];
  /** Share of the text made of English words, 0 to 1. */
  english: number;
}
export interface Tools { run: RunNet; louis: Louis; words: Words; progress?: (stage: string, done: number) => void }

// ---------------------------------------------------------------- cells -> English

export interface Word { text: string; /** places in `lines`, as [line, cell] */ cells: [number, number][]; conf: number }
export interface Paragraph { words: Word[] }

const uni = (d: number) => String.fromCharCode(0x2800 + d);
const HYPHEN = 0x24;
const core = (w: string) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');

/** "P.S." and "U.K.": liblouis reads the S as the word "so", so spell runs of capital, letter, full stop out here. */
const LETTERS = new Map([...'\u2801\u2803\u2809\u2819\u2811\u280b\u281b\u2813\u280a\u281a\u2805\u2807\u280d\u281d\u2815\u280f\u281f\u2817\u280e\u281e\u2825\u2827\u283a\u282d\u283d\u2835'].map((c, i) => [c, String.fromCharCode(65 + i)]));
const initials = (b: string) => (/^(\u2820[\u2801-\u283e]\u2832){2,}$/.test(b) && [...b].every((c, i) => i % 3 !== 1 || LETTERS.has(c)) ? [...b].map((c, i) => (i % 3 === 1 ? LETTERS.get(c) + '.' : '')).join('') : null);

/** Translate laid-out cells, remembering which cells every printed word came from. */
export function translate(lines: Line[], louis: Louis, code: Code, words?: Words): Paragraph[] {
  const paras: { s: string; at: ([number, number] | null)[] }[] = [];
  let cur: (typeof paras)[number] | null = null, prevHyphen = false;
  lines.forEach((l, li) => {
    if (!l.cells.length) return;
    if (!cur || l.breakBefore) { cur = { s: '', at: [] }; paras.push(cur); }
    else if (!prevHyphen) { cur.s += '\u2800'; cur.at.push(null); }
    l.cells.forEach((c, ci) => {
      if (ci && c.gap) { cur!.s += '\u2800'; cur!.at.push(null); }
      cur!.s += uni(c.dots); cur!.at.push([li, ci]);
    });
    const n = l.cells.length;
    prevHyphen = n > 2 && l.cells[n - 1].dots === HYPHEN && l.cells[n - 1].gap === 0 && l.cells[n - 2].dots !== HYPHEN;
  });
  return paras.map(({ s, at }) => {
    const { text, from } = louis.toEnglish(s, code), out: Word[] = [];
    let i = 0;
    while (i < text.length) {
      if (/\s/.test(text[i])) { i++; continue; }
      let j = i; while (j < text.length && !/\s/.test(text[j])) j++;
      let a = Math.min(from[i], s.length - 1), b = j < text.length ? from[j] : s.length;
      while (a > 0 && at[a - 1]) a--;              // indicators belong to the word they introduce
      while (b < s.length && at[b]) b++;
      const cells = at.slice(a, b).filter((x): x is [number, number] => !!x);
      const prev = out[out.length - 1], first = cells[0];
      let t = initials(s.slice(a, b)) ?? text.slice(i, j);
      if (words && t.includes('-')) { const k = t.replace(/-/, ''), last = cells.findIndex(([l]) => l !== first?.[0]); if (last > 0 && !words.has(core(t)) && words.has(core(k))) t = k; }
      if (prev && first && prev.cells.some((c) => c[0] === first[0] && c[1] === first[1])) prev.text += ' ' + t;
      else out.push({ text: t, cells, conf: Math.min(1, ...cells.map(([l, c]) => lines[l].cells[c].conf)) });
      i = j;
    }
    return { words: out };
  }).filter((p) => p.words.length);
}
/** Typed or copied braille characters, as lines the translator takes. */
export const asLines = (b: string): Line[] => b.split('\n').map((row, y) => {
  const cells: PlacedCell[] = []; let gap = 0;
  [...row].forEach((ch, x) => { const dots = ch.charCodeAt(0) - 0x2800; if (dots <= 0 || dots > 63) { gap++; return; } cells.push({ x: x * 10, y: y * 20, u: [4, 0], v: [0, 4], p: [0, 1, 2, 3, 4, 5].map((k) => dots >> k & 1), score: 1, dots, conf: 1, gap }); gap = 0; });
  return { cells, breakBefore: y > 0, column: 0 };
});
export const plain = (p: Paragraph[]) => p.map((q) => q.words.map((w) => w.text).join(' ')).join('\n');

// ---------------------------------------------------------------- photo -> cells

/** Average certainty below which a page counts as badly lit. Chosen on the development photos. */
const SHAKY = 0.8;
interface Look { view: View; neg: boolean }
/** A dent lit from below has the same shading as a bump lit from above, so a negative stands in for low light. */
const negate = (run: RunNet): RunNet => (p, h, w) => run(p.map((v) => -v), h, w);

async function look(t: Tools, g: Gray, l: Look, scale: number) {
  return detectAt(l.neg ? negate(t.run) : t.run, orient(g, l.view.turns, l.view.mirror), scale);
}
function englishness(t: Tools, cells: Cell[]) {
  const sure = cells.filter((c) => c.score > 0.4), read = translate(layout(sure), t.louis, 2).flatMap((p) => p.words);
  return { n: sure.length, english: englishShare(read, t.words), sum: cells.reduce((a, c) => a + confidence(c), 0), mean: cells.reduce((a, c) => a + confidence(c), 0) / Math.max(1, cells.length) };
}
const looks = (side: Side, turns: View['turns'][]): Look[] => turns.flatMap((r) => [false, true].map((neg) => ({ view: { turns: r, mirror: side === 'back', lowLight: neg !== (side === 'back') }, neg })));

/** The busiest square of text, big enough to judge a view by without reading the whole page again. */
function sample(g: Gray, cells: Cell[], scale: number): Gray {
  const s = Math.min(Math.max(g.w, g.h), 700 / scale);
  if (cells.length < 40) return g;
  const cx = median(cells.map((c) => c.x)), cy = median(cells.map((c) => c.y));
  return crop(g, cx - s / 2, cy - s / 2, s, s);
}

export interface ReadOptions { side?: Side; /** fix the rotation instead of working it out */ turns?: View['turns'] }

export async function readPage(photo: Gray, t: Tools, opt: ReadOptions = {}): Promise<PageRead> {
  const side = opt.side ?? 'front', say = t.progress ?? (() => {});
  say('Looking for braille', 0.05);
  const scale = await findScale(t.run, photo) ?? await findScale(negate(t.run), photo);
  if (scale === null) return { view: { turns: 0, mirror: side === 'back', lowLight: false }, side, lines: [], english: 0, hints: [{ id: 'few', text: 'No braille found. Fill the frame with the page, and let light fall across it from the top or side.' }] };

  say('Checking which way up it is', 0.35);
  // From the front, the back's bumps are dents, so the back starts from the negative.
  const start = (mirror: boolean, neg: boolean): Look => ({ view: { turns: opt.turns ?? 0, mirror, lowLight: neg !== mirror }, neg });
  const first = start(side === 'back', side === 'back');
  let cells = await look(t, photo, first, scale), best = first, judged = englishness(t, cells);
  if (judged.english < 0.75 || cells.length < 12) {
    // Not obviously English: the light may come from below, or the page may be upside down or sideways.
    const base = await detectAt(t.run, photo, scale), patch = sample(photo, base, scale);
    const order: Look[][] = opt.turns !== undefined ? [looks(side, [opt.turns])] : [looks(side, [0]), looks(side, [2]), looks(side, [1, 3])];
    let top = -1; const seen: number[] = [];
    for (const group of order) {
      for (const l of group) {
        const e = englishness(t, await look(t, patch, l, scale)); seen.push(e.n);
        const s = e.english * Math.sqrt(Math.min(e.n, 60));
        if (s > top) { top = s; best = l; judged = e; }
      }
      say('Checking which way up it is', 0.35 + 0.1 * seen.length / 2);
      if (judged.english > 0.6 && judged.n >= 12) break;
    }
    const byLanguage = best;
    if (judged.english >= 0.5 && best !== first) {
      // A small patch can look like English by luck. Believe it only if the whole page agrees.
      cells = await look(t, photo, best, scale); judged = englishness(t, cells);
    }
    if (judged.english < 0.5) {
      // Text that is not English cannot vouch for a view. The other side of the sheet can look like a full page of its
      // own, so assume light from above unless the front is shaky that way and clearly better the other way.
      const a = englishness(t, await look(t, patch, start(false, false), scale)), b = englishness(t, await look(t, patch, start(false, true), scale));
      const below = a.mean < SHAKY && b.mean > a.mean + 0.02 && b.sum > a.sum * 1.25;
      // Nothing at all on the front, and someone asked for the back: the dents are the back.
      const blank = a.sum < b.sum * 0.15;
      best = side === 'back' ? start(true, !below || blank) : start(false, below);
    }
    if (best !== byLanguage || best === first || judged.english < 0.5) cells = await look(t, photo, best, scale);
  }
  say('Reading', 0.8);
  // Cells drawn at the wrong size (specks, print, the table) do not belong to the text.
  const w = median(cells.map(cellWidth));
  cells = cells.filter((c) => { const r = cellWidth(c) / w; return r > 0.6 && r < 1.6; });
  const lines = layout(cells), english = englishShare(translate(lines, t.louis, 2).flatMap((p) => p.words), t.words);
  const hints = advise(photo, cells, best, scale, english);
  const back = ([x, y]: [number, number], vec: boolean) => unorient(x, y, best.view.turns, best.view.mirror, photo.w, photo.h, vec);
  for (const l of lines) for (const c of l.cells) { [c.x, c.y] = back([c.x, c.y], false); c.u = back(c.u, true); c.v = back(c.v, true); }
  say('Done', 1);
  return { view: best.view, side, lines, hints, english };
}

function advise(g: Gray, cells: Cell[], l: Look, scale: number, english: number): Hint[] {
  const out: Hint[] = [], w = TARGET_W / scale;
  const [W, H] = l.view.turns % 2 ? [g.h, g.w] : [g.w, g.h];
  if (cells.length < 4) out.push({ id: 'few', text: 'Very little braille found. Fill the frame with the page.' });
  if (scale > 1.7) out.push({ id: 'far', text: 'The dots are small in this photo. Move closer, or photograph half the page at a time.' });
  if (cells.filter((c) => c.x < w * 0.7 || c.y < w * 0.9 || c.x > W - w * 0.7 || c.y > H - w * 0.9).length > 1) out.push({ id: 'cut', text: 'Some braille runs off the edge of the photo, so words there may be missing.' });
  let m = 0; for (let i = 0; i < g.data.length; i += 97) m += g.data[i]; m /= Math.ceil(g.data.length / 97);
  if (m < 55) out.push({ id: 'dark', text: 'The photo is dark. A lamp to one side of the page makes the dots stand out.' });
  const shaky = cells.filter((c) => c.p.some((p) => p > 0.1 && p < 0.9)).length / Math.max(1, cells.length);
  if (cells.length > 10 && shaky > 0.2) out.push({ id: 'blur', text: 'Many dots are hard to make out. Hold the phone still, tap to focus, and light the page from one side.' });
  if (cells.length >= 8 && english < 0.2) out.push({ id: 'not-english', text: 'These cells do not add up to English words. The page may be maths, music or another language, or it may be the back of the sheet.' });
  return out;
}

// ---------------------------------------------------------------- second opinions

export interface Suggestion { text: string; changes: { at: [number, number]; dots: number }[]; p: number }

/** For a doubtful word, try the next most likely dot patterns and keep the ones that make a real word. */
export function suggest(word: Word, lines: Line[], louis: Louis, code: Code, words: Words, max = 3): Suggestion[] {
  const cells = word.cells.map(([l, c]) => lines[l].cells[c]);
  type Alt = { i: number; dots: number; cost: number };
  const alts: Alt[] = [];
  cells.forEach((c, i) => {
    if (c.conf >= 0.995) return;
    const flips = c.p.map((q, k) => ({ k, cost: Math.abs(Math.log(Math.max(q, 1e-4) / Math.max(1 - q, 1e-4))) })).sort((a, b) => a.cost - b.cost).slice(0, 3);
    for (let m = 1; m < 1 << flips.length; m++) {
      let d = bits(c.p), cost = 0;
      flips.forEach((f, b) => { if (m >> b & 1) { d ^= 1 << f.k; cost += f.cost; } });
      if (d && cost < 9) alts.push({ i, dots: d, cost });
    }
  });
  alts.sort((a, b) => a.cost - b.cost);
  const combos: Alt[][] = alts.slice(0, 24).map((a) => [a]);
  for (let a = 0; a < Math.min(8, alts.length); a++) for (let b = a + 1; b < Math.min(8, alts.length); b++) if (alts[a].i !== alts[b].i) combos.push([alts[a], alts[b]]);
  const seen = new Set([word.text]), out: Suggestion[] = [];
  for (const cs of combos) {
    const s = cells.map((c, i) => uni(cs.find((a) => a.i === i)?.dots ?? c.dots)).join('');
    let text: string; try { text = louis.toEnglish(s, code).text.trim(); } catch { continue; }
    const lv = words.level(core(text));
    if (seen.has(text) || lv < 0 || /\\|\s/.test(text)) continue;
    seen.add(text);
    out.push({ text, p: Math.exp(-cs.reduce((a, c) => a + c.cost, 0) - lv * 0.8), changes: cs.map((a) => ({ at: word.cells[a.i], dots: a.dots })) });
  }
  return out.sort((a, b) => b.p - a.p).slice(0, max);
}

export const needsCheck = (w: Word, words: Words) => w.conf < UNSURE || (w.conf < 0.93 && !!core(w.text) && !words.has(core(w.text)));
export type { PlacedCell };

import type { Word } from './reader';
import type { Line } from './types';

/** One thing to learn: a cell and what it means. The same cell can be "b" inside a word and "but" on its own. */
export interface Sign { id: string; dots: number; means: string; kind: 'letter' | 'part' | 'word' | 'digit' | 'mark' }
const cell = (c: string) => c.charCodeAt(0) - 0x2800;
const ABC = [...'⠁⠃⠉⠙⠑⠋⠛⠓⠊⠚⠅⠇⠍⠝⠕⠏⠟⠗⠎⠞⠥⠧⠺⠭⠽⠵'].map(cell);
const make = (kind: Sign['kind'], dots: number, means: string): Sign => ({ id: `${kind}:${dots}`, dots, means, kind });
export const SIGNS: Sign[] = [
  ...ABC.map((d, i) => make('letter', d, String.fromCharCode(97 + i))),
  ...(['⠮the', '⠯and', '⠿for', '⠷of', '⠾with', '⠡ch', '⠣gh', '⠩sh', '⠹th', '⠱wh', '⠫ed', '⠻er', '⠳ou', '⠪ow', '⠌st', '⠬ing', '⠜ar'].map((s) => make('part', cell(s[0]), s.slice(1)))),
  ...'but can do every from go have just knowledge like more not people quite rather so that us very will it you as'.split(' ').map((w) => make('word', ABC[{ will: 22, it: 23, as: 25 }[w] ?? w.charCodeAt(0) - 97], w)),
  ...[...'1234567890'].map((n, i) => make('digit', ABC[i], n)),
  make('mark', 0x20, 'capital'), make('mark', 0x3c, 'number'),
];
const by = new Map(SIGNS.map((s) => [s.id, s]));
export const sign = (id: string) => by.get(id)!;
const get = (k: Sign['kind'], d: number) => by.get(`${k}:${d}`);
const trim = (s: string) => s.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
const PUNCT = new Set([...'⠂⠲⠦⠖⠆⠒⠤⠄⠴⠢⠔'].map(cell));

export interface Spelled { word: number; text: string; signs: { id: string; cell: number }[] }
/**
 * Which signs a reader has to know for each word. A word is used only when spelling it out sign by sign gives
 * exactly what liblouis read, so the lessons never teach a wrong meaning. Rarer contractions are left out.
 */
export function spell(words: Word[], lines: Line[]): Spelled[] {
  return words.flatMap((w, word) => {
    const ds = w.cells.map(([l, c]) => lines[l].cells[c].dots); let a = 0, b = ds.length;
    const signs: Spelled['signs'] = [], put = (s: Sign | undefined, i: number) => { if (s) signs.push({ id: s.id, cell: i }); return s?.means ?? '\u0000'; };
    while (a < b && ds[a] === 0x20) put(get('mark', 0x20), a++);
    while (b > a + 1 && PUNCT.has(ds[b - 1])) b--;
    let out = '';
    if (ds[a] === 0x3c) { put(get('mark', 0x3c), a); for (let i = a + 1; i < b; i++) out += put(get('digit', ds[i]), i); }
    else if (b - a === 1) out = put(get('part', ds[a]) ?? get('word', ds[a]) ?? get('letter', ds[a]), a);
    else for (let i = a; i < b; i++) out += put(get('letter', ds[i]) ?? get('part', ds[i]), i);
    return trim(w.text).toLowerCase() === out ? [{ word, text: w.text, signs }] : [];
  });
}

export type Known = Record<string, { level: number; seen: number }>;
/** 0 = new, 1 = shown once, 2 and up = answered right. */
export const knows = (k: Known, id: string) => (k[id]?.level ?? 0) >= 2;
export const readable = (s: Spelled, k: Known) => s.signs.every((x) => knows(k, x.id));
const DAY = 864e5;
/** What to do next: go over something old, ask about something shown, or bring in the sign that unlocks most. */
export function nextStep(page: Spelled[], k: Known, now: number, last = ''): { id: string; ask: boolean } | null {
  const ids = [...new Set(page.flatMap((s) => s.signs.map((x) => x.id)))], lv = (id: string) => k[id]?.level ?? 0;
  const due = ids.filter((id) => id !== last && lv(id) >= 2 && now - k[id].seen > DAY * 2 ** (lv(id) - 2)).sort((a, b) => k[a].seen - k[b].seen);
  if (due.length) return { id: due[0], ask: true };
  const open = ids.filter((id) => lv(id) === 1).sort((a, b) => k[a].seen - k[b].seen), fresh = ids.filter((id) => !lv(id));
  if (open.length && (open.length >= 3 || !fresh.length)) return { id: open.find((id) => id !== last) ?? open[0], ask: true };
  if (fresh.length) {
    const worth = (id: string) => page.reduce((a, s) => { const left = new Set(s.signs.map((x) => x.id).filter((x) => !lv(x))); return left.has(id) ? a + 1 / left.size ** 2 : a; }, 0);
    return { id: fresh.map((id) => ({ id, v: worth(id) })).sort((a, b) => b.v - a.v)[0].id, ask: false };
  }
  return null;
}
/** Four answers, the wrong ones being the signs that look most alike. */
export function choices(id: string, pick: () => number): Sign[] {
  const s = sign(id), n = (d: number) => { let c = 0; for (; d; d >>= 1) c += d & 1; return c; };
  const near = SIGNS.filter((x) => x.kind !== 'mark' && x.means !== s.means && (s.kind === 'mark' || (x.kind === 'digit') === (s.kind === 'digit')) && (s.kind !== 'word' || x.kind === 'word') && (s.kind !== 'letter' || x.kind === 'letter')).map((x) => ({ x, v: n(x.dots ^ s.dots) + pick() * 1.5 })).sort((a, b) => a.v - b.v).slice(0, 3).map((o) => o.x);
  return [s, ...near].map((x) => ({ x, v: pick() })).sort((a, b) => a.v - b.v).map((o) => o.x);
}

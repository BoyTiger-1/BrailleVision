import { beforeAll, describe, expect, it } from 'vitest';
import { loadLouis, loadWords } from '../benchmark/lib';
import { advise, compare } from '../src/engine/compare';
import { wrapBraille } from '../src/engine/draw';
import type { Louis, Words } from '../src/engine/language';
import { asLines, translate } from '../src/engine/reader';
import { choices, knows, nextStep, readable, sign, SIGNS, spell, type Known } from '../src/engine/signs';
import { pack, unpack } from '../src/link';

let louis: Louis, words: Words; beforeAll(() => { louis = loadLouis(); words = loadWords(); });
const rows = (s: string) => wrapBraille(louis.toBraille(s, 2).text, 20);

describe('checking a card you punched', () => {
  const card = () => rows('Happy birthday Maya! Love, Dad');
  it('finds nothing wrong with a right one', () => { const r = card(), c = compare(r, asLines(r.join('\n'))); expect(c.fixes).toEqual([]); expect(c.right).toBe(c.total); });
  it('does not mind where the lines break', () => { const r = card(); expect(compare(r, asLines(r.join('\u2800'))).fixes).toEqual([]); });
  it('names the dot that is missing and the one too many', () => {
    const r = card(), bad = [...r[0]], d = bad[1].charCodeAt(0) - 0x2800; expect(d).toBe(0b010011); // h = 1 2 5
    bad[1] = String.fromCharCode(0x2800 + 0b100001); const c = compare(r, asLines([bad.join(''), ...r.slice(1)].join('\n')));
    expect(c.fixes).toHaveLength(1); expect(advise(c.fixes[0])).toBe('Punch dots 2 and 5. Press dot 6 flat with a fingernail.');
  });
  it('a skipped cell is one mistake, not a page of them', () => { const r = card(), s = r.join('\n'), c = compare(r, asLines(s.slice(0, 3) + s.slice(4))); expect(c.fixes.map((f) => f.kind)).toEqual(['missing']); });
  it('knows when the photo is of a much longer page', () => { const long = rows('Today we went to the science museum. I touched a real meteorite! It was heavier than my whole backpack. Can we go back on Saturday at 10:30? I saved you the map.'); expect(compare(card(), asLines(long.join('\n'))).same).toBe(false); });
  it('knows when the photo shows something else', () => { expect(compare(card(), asLines(rows('Two eggs, flour and a pinch of salt').join('\n'))).same).toBe(false); });
});

describe('learning from a page', () => {
  const page = (s: string) => { const l = asLines(rows(s).join('\n')); return spell(translate(l, louis, 2, words).flatMap((p) => p.words), l); };
  it('spells words out only when every sign is certain', () => {
    const p = page('The cat will go. 10 people came for the show, but knowledge is power.'), t = Object.fromEntries(p.map((s) => [s.text, s.signs.map((x) => sign(x.id).means).join('+')]));
    expect(t['The']).toBe('capital+the'); expect(t['cat']).toBe('c+a+t'); expect(t['will']).toBe('will'); expect(t['10']).toBe('number+1+0'); expect(t['but']).toBe('but'); expect(t['show,']).toBe('sh+ow');
  });
  it('every sign it teaches is what liblouis says', () => {
    for (const s of SIGNS) { const c = String.fromCharCode(0x2800 + s.dots); if (s.kind === 'word' || (s.kind === 'part' && ['the', 'and', 'for', 'of', 'with'].includes(s.means))) expect(louis.toEnglish(c, 2).text).toBe(s.means); if (s.kind === 'digit') expect(louis.toEnglish('⠼' + c, 2).text).toBe(s.means); if (s.kind === 'letter') expect(louis.toEnglish('⠰' + c, 2).text).toBe(s.means); if (s.kind === 'part') expect(louis.toEnglish('⠃⠁' + c + '⠁⠃', 2).text).toBe('ba' + s.means + 'ab'); }
  });
  it('a learner who answers right ends up reading the page', () => {
    const p = page('We went to the science museum. I saved you the map.'), k: Known = {}; let n = 0, last = '';
    for (let now = 0; n < 200; n++, now += 1000) { const s = nextStep(p, k, now, last); if (!s) break; const lv = k[s.id]?.level ?? 0; expect(s.ask).toBe(lv > 0); k[s.id] = { level: lv + 1, seen: now }; last = s.id; }
    expect(n).toBeLessThan(60); expect(p.every((s) => readable(s, k))).toBe(true); expect(knows(k, p[0].signs[0].id)).toBe(true);
    expect(nextStep(p, k, 5 * 864e5)?.ask).toBe(true); // and comes back for a refresher another day
  });
  it('offers four different answers with the right one among them', () => { for (const s of SIGNS) { const c = choices(s.id, Math.random); expect(new Set(c.map((x) => x.means)).size).toBe(4); expect(c).toContain(s); } });
});

it('a page survives the trip through a link', async () => { const n = { t: 'Letter “from” Maya', c: 2 as const, b: rows('Dear Dad, today we went to the science museum. Love, Maya') }; const s = await pack(n); expect(s).toMatch(/^[\w-]+$/); expect(await unpack(s)).toEqual(n); await expect(unpack('zzzz')).rejects.toThrow(); });

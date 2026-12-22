import { beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { loadLouis, loadWords } from '../benchmark/lib';
import { wrapBraille } from '../src/engine/draw';
import { accept, apply, insertAfter, mirrorDots, removeCell, setDots, setSpaceBefore, speakDots } from '../src/engine/edit';
import type { Louis, Words } from '../src/engine/language';
import { asLines, needsCheck, plain, translate } from '../src/engine/reader';
import type { Line } from '../src/engine/types';
import { fileName, fromBrf, toBrf } from '../src/exports';
import note from '../src/ui/note.json';

let louis: Louis, words: Words;
beforeAll(() => { louis = loadLouis(); words = loadWords(); });
/** Lines as the reader would produce them from perfect cells. */
const lines = (b: string, conf = 1): Line[] => asLines(b).map((l) => ({ ...l, cells: l.cells.map((c) => ({ ...c, conf })) }));
const text = (l: Line[], code: 1 | 2 | 'us' = 2) => plain(translate(l, louis, code, words));

describe('braille files', () => {
  it('uses the same Braille ASCII as liblouis for all 64 cells', () => {
    // text_nabcc.dis is the North American Braille Computer Code table embossers use
    const dis = fs.readFileSync(new URL('../public/louis/tables/text_nabcc.dis', import.meta.url), 'utf8'), seen = new Map<number, string>();
    for (const m of dis.matchAll(/^display\s+(\S+)\s+(\d+)/gm)) { let ch = m[1]; if (/^\\x/.test(ch)) ch = String.fromCharCode(parseInt(ch.slice(2), 16)); if (ch === '\\s') ch = ' '; if (ch === '\\\\') ch = '\\'; if (/[78]/.test(m[2])) continue; ch = ch.toUpperCase(); const d = m[2] === '0' ? 0 : [...m[2]].reduce((a, k) => a | 1 << (Number(k) - 1), 0); if (!seen.has(d)) seen.set(d, ch); }
    let compared = 0; for (const [d, ch] of seen) if (ch.length === 1 && ch >= ' ' && ch <= '_') { expect(toBrf(String.fromCharCode(0x2800 + d))).toBe(ch); compared++; }
    expect(compared).toBeGreaterThan(55);
  });
  it('goes to a file and back unchanged', () => { const all = Array.from({ length: 64 }, (_, i) => String.fromCharCode(0x2800 + i)).join(''); expect(fromBrf(toBrf(all))).toBe(all); expect(toBrf('⠁\n⠃')).toBe('A\r\nB'); });
  it('makes safe file names', () => { expect(fileName('Letter / from Maya?')).toBe('letter-from-maya'); expect(fileName('???')).toBe('braille'); });
});

describe('writing back', () => {
  for (const s of ['Dear Maya, thank you for the map! We leave at 9:45.', "Don't forget: 3 apples, 12 eggs (large).", 'P.S. Grandma says “hello” to everyone.'])
    for (const g of [1, 2] as const) it(`round trip, ${g === 2 ? 'contracted' : 'uncontracted'}: ${s.slice(0, 20)}`, () => { expect(text(lines(louis.toBraille(s, g).text), g)).toBe(s.replace(/[“”]/g, '"')); });
  it('keeps lines inside the width and loses nothing', () => { const b = louis.toBraille('The quick brown fox jumps over the lazy dog and then sleeps for eleven hours.', 2).text, w = wrapBraille(b, 16); expect(Math.max(...w.map((l) => [...l].length))).toBeLessThanOrEqual(16); expect(w.join('').replace(/\u2800/g, '')).toBe(b.replace(/\u2800/g, '')); });
  it('mirrors a cell for a slate: dots 1-3 and 4-6 change places', () => { expect(mirrorDots(0b000001)).toBe(0b001000); for (let d = 0; d < 64; d++) expect(mirrorDots(mirrorDots(d))).toBe(d); });
});

describe('fixing a reading', () => {
  const start = () => lines(louis.toBraille('cat', 1).text);
  it('changes, adds and removes cells without touching the original', () => {
    const l = start(); expect(text(setDots(l, [0, 0], 0b000011), 1)).toBe('bat'); expect(text(l, 1)).toBe('cat');
    expect(text(removeCell(l, [0, 1]), 1)).toBe('ct'); expect(text(insertAfter(l, [0, 2]), 1)).toBe('cata'); expect(text(setSpaceBefore(l, [0, 1], true), 1)).toBe('c at');
  });
  it('never leaves a cell with no dots', () => { expect(text(setDots(start(), [0, 0], 0), 1)).toBe('cat'); });
  it('asks about shaky cells until someone accepts them', () => {
    const l = lines(louis.toBraille('cat', 1).text, 0.5), w = translate(l, louis, 1, words)[0].words[0]; expect(needsCheck(w, words)).toBe(true);
    const a = accept(l, w); expect(needsCheck(translate(a, louis, 1, words)[0].words[0], words)).toBe(false);
    expect(text(apply(l, w, { text: 'bat', p: 1, changes: [{ at: [0, 0], dots: 0b000011 }] }), 1)).toBe('bat');
  });
  it('says dots the way braille readers do', () => { expect(speakDots(0b010011)).toBe('dots 1 2 5'); expect(speakDots(1)).toBe('dot 1'); });
});

describe('older books', () => {
  it('reads American braille contractions that UEB dropped', () => { expect(text(lines('⠝⠠⠝'), 'us')).toBe('nation'); expect(text(lines('⠝⠠⠝'))).not.toBe('nation'); });
});

it('the sheet on the start page is real contracted braille', () => {
  for (const side of [note.front, note.back] as [string, string][][]) for (const [print, cells] of side) expect(text(lines(cells))).toBe(print);
});

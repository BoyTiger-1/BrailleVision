import { beforeAll, describe, expect, it } from 'vitest';
import { loadLouis, loadNet, loadWords } from '../benchmark/lib';
import { drawPage, wrapBraille } from '../src/engine/draw';
import { orient, resize } from '../src/engine/image';
import { plain, readPage, suggest, translate, type Tools } from '../src/engine/reader';
import type { Gray } from '../src/engine/types';

const LETTER = 'Dear Mom, today we went to the science museum. I touched a real meteorite! It was heavier than my whole backpack. Can we go back on Saturday at 10:30? I saved you the map. Love, Maya';
const BACK = 'Things to bring on the trip: water bottle, two sandwiches, my cane, and the blue notebook with my questions about space.';
let t: Tools;
beforeAll(async () => { t = { run: await loadNet(), louis: loadLouis(), words: loadWords() }; });
const page = (s: string, code: 1 | 2 = 2, width = 30) => wrapBraille(t.louis.toBraille(s, code).text, width);
const read = async (g: Gray, opt = {}) => { const r = await readPage(g, t, opt); return { r, text: plain(translate(r.lines, t.louis, 2, t.words)) }; };

describe('reading a whole page', () => {
  it('reads contracted braille with capitals, numbers and punctuation', async () => { expect((await read(drawPage(page(LETTER)))).text).toBe(LETTER); });
  it('reads uncontracted braille with the same setting', async () => { expect((await read(drawPage(page(LETTER, 1)))).text).toBe(LETTER); });
  it('reads ink dots', async () => { expect((await read(drawPage(page(LETTER), { ink: true }))).text).toBe(LETTER); });
  it('reads a single word', async () => { expect((await read(drawPage(page('mom'), { ink: true, pitch: 28 }))).text).toBe('mom'); });
  it('reads a page photographed upside down', async () => {
    const { r, text } = await read(orient(drawPage(page(LETTER)), 2, false)); expect(text).toBe(LETTER); expect(r.view.turns).toBe(2);
  });
  it('reads a page photographed sideways', async () => { expect((await read(orient(drawPage(page(LETTER)), 1, false))).text).toBe(LETTER); });
  it('reads a page lit from below', async () => { expect((await read(drawPage(page(LETTER), { light: 2.0 }))).text).toBe(LETTER); });
  it('reads a small, soft photo', async () => { const g = drawPage(page(LETTER)); expect((await read(resize(g, g.w * 0.6, g.h * 0.6))).text).toBe(LETTER); });
});

describe('two-sided pages', () => {
  it('reads the front and ignores the dents from the back, then reads the back from the same photo', async () => {
    const g = drawPage(page(LETTER), { back: page(BACK) });
    expect((await read(g)).text).toBe(LETTER);
    const b = await read(g, { side: 'back' }); expect(b.text).toBe(BACK); expect(b.r.view.mirror).toBe(true);
  });
});

it('does not mistake a page in another code for English', async () => {
  const r = await readPage(drawPage(wrapBraille('⠏⠗⠊⠺⠑⠞⠀⠅⠁⠅⠀⠙⠑⠇⠁⠂⠀⠭⠕⠗⠕⠱⠕⠀⠍⠽⠀⠏⠕⠯⠇⠊⠀⠙⠕⠍⠕⠯⠀⠧⠍⠑⠌⠑⠀⠎⠀⠃⠗⠁⠞⠕⠍⠲', 20)), t);
  expect(r.hints.map((h) => h.id)).toContain('not-english'); expect(r.view.turns).toBe(0);
});

describe('paragraphs, doubt and suggestions', () => {
  it('keeps lines the writer broke on purpose', async () => {
    const list = ['Shopping', 'milk', 'two apples', 'bread'].map((s) => t.louis.toBraille(s, 2).text);
    expect((await read(drawPage([...page(LETTER), ...list]))).text.split('\n').slice(-3)).toEqual(['milk', 'two apples', 'bread']);
  });
  it('spells out initials', async () => { expect((await read(drawPage(page('P.S. Mr Lee is from the U.K. and likes tea'))))
    .text).toBe('P.S. Mr Lee is from the U.K. and likes tea'); });
  it('offers the right word when one dot was misread', async () => {
    const { r } = await read(drawPage(page('Please bring the blue notebook home')));
    const c = r.lines[0].cells.find((x) => x.dots === 0b000011)!;    // b
    c.p[1] = 0.45; c.dots = 0b000001; c.conf = 0.55;                    // now reads as a
    const w = translate(r.lines, t.louis, 2)[0].words.find((x) => x.conf < 0.8)!;
    expect(w.text).not.toBe('bring');
    expect(suggest(w, r.lines, t.louis, 2, t.words)[0].text).toBe('bring');
  });
  it('says so when there is no braille', async () => { const r = await readPage({ data: new Float32Array(640 * 480).fill(180), w: 640, h: 480 }, t); expect(r.lines).toHaveLength(0); expect(r.hints[0].id).toBe('few'); });
});

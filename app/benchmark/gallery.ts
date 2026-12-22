// Six of the 50 test photos for the Accuracy page, with what each version read. Good, typical and bad ones.
//   npx tsx benchmark/gallery.ts
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { readPage } from '../src/engine/reader';
import { DATA, list, loadGray, loadLouis, loadNet, loadPage, loadWords, score } from './lib';
const PICK: [string, string][] = [['image_1821', 'A school book'], ['16117401078905499179755929287133', 'Homework, marked in red'], ['592644964b764e4090a3c8b35ea042c7', 'A short exercise'], ['16207179832707389675765890422772', 'A dense table'], ['b5a96649882440b7b7c189349da0dd12', 'Light from the front'], ['eda9f16c8aca4aa3ad6ca74116dbbe72', 'Old, worn paper']];
const old = JSON.parse(fs.readFileSync(path.join(DATA, 'old_reads.json'), 'utf8')), run = await loadNet(), louis = loadLouis(), words = loadWords(), all = list('uploaded', 'test'), out = [];
fs.mkdirSync('public/test-photos', { recursive: true });
for (const [i, [id, name]] of PICK.entries()) {
  const page = await loadPage('uploaded', all.find((r) => r.includes(id))!), g = await loadGray(page.file), read = await readPage(g, { run, louis, words }, { turns: 0 });
  const cells = page.cells.map((c) => [c.x, c.y, c.w, c.h, c.dots, -1, 1]), extra: number[][] = [];
  const s = score(page, read.lines.flatMap((l) => l.cells), (r, t) => { if (t) { const c = cells[page.cells.indexOf(t)]; c[5] = r.dots; c[6] = r.conf!; } else extra.push([r.x, r.y, page.cells[0].w, page.cells[0].h, -1, r.dots, r.conf!]); });
  const o = score(page, old.pages[page.name].page);
  await sharp(page.file).rotate().jpeg({ quality: 74, mozjpeg: true }).toFile(`public/test-photos/${i + 1}.jpg`);
  out.push({ name, w: g.w, h: g.h, tuning: all.findIndex((r) => r.includes(id)) % 2 === 0, words: [o.wordsRight, s.wordsRight, page.words.length], cells: [...cells, ...extra].map((c) => c.map((v, k) => (k < 4 ? Math.round(v) : k === 6 ? Math.round(v * 100) : v))), old: old.pages[page.name].page.map((r: { x: number; y: number; dots: number }) => [Math.round(r.x), Math.round(r.y), r.dots]) });
  console.log(name, o.wordsRight, s.wordsRight, page.words.length, cells.length, extra.length, old.pages[page.name].page.length); (globalThis as { gc?: () => void }).gc?.();
}
fs.writeFileSync('public/test-photos/reads.json', JSON.stringify(out));

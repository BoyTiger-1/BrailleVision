// Scores the reader people actually use (readPage: light choice, scale search, layout) on labelled photos.
//   npx tsx benchmark/new.ts [uploaded test | books val | handwritten val] [dev | locked]
// The photos are Russian and other braille, so the English-based "which way up" step is switched off
// (turns: 0); every photo in the set is already upright. Everything else is as shipped.
import fs from 'node:fs';
import path from 'node:path';
import { UNSURE, readPage } from '../src/engine/reader';
import { add, DATA, f1, list, loadGray, loadLouis, loadNet, loadPage, loadWords, pct, score, zero } from './lib';

const [folder = 'uploaded', split = 'test', part = ''] = process.argv.slice(2);
const run = await loadNet(process.env.MODEL), louis = loadLouis(), words = loadWords();
const parts = { all: zero(), dev: zero(), locked: zero() }, conf: { c: number; ok: boolean; dev: boolean }[] = [], out: Record<string, unknown> = {};
let ms = 0, n = 0;
for (const [i, rel] of list(folder, split).entries()) {
  const dev = i % 2 === 0; if ((part === 'dev' && !dev) || (part === 'locked' && dev)) continue;
  const page = await loadPage(folder, rel), g = await loadGray(page.file), t = performance.now();
  const read = await readPage(g, { run, louis, words }, { turns: 0 }); ms += performance.now() - t; n++;
  const s = score(page, read.lines.flatMap((l) => l.cells), (r, t) => conf.push({ c: r.conf!, ok: t?.dots === r.dots, dev }));
  add(parts.all, s); add(parts[dev ? 'dev' : 'locked'], s); out[page.name] = { ...s, dev, lowLight: read.view.lowLight };
  (globalThis as { gc?: () => void }).gc?.();
  if (process.env.MEM) console.log((process.memoryUsage().rss / 1e6).toFixed(0), g.w, g.h);
  console.log(page.name.slice(0, 34).padEnd(35), dev ? 'dev   ' : 'locked', 'cells', String(s.cells).padStart(4), 'read', String(s.predicted).padStart(4), 'F1', (100 * f1(s)).toFixed(1).padStart(5), 'words', pct(s.wordsRight, s.words).padStart(7), read.view.lowLight ? 'low light' : '');
}
for (const [k, s] of Object.entries(parts)) if (s.cells) console.log(`${folder}/${split} ${k.padEnd(6)} cell F1 ${pct(f1(s), 1)}  recall ${pct(s.right, s.cells)}  precision ${pct(s.right, s.predicted)}  words ${pct(s.wordsRight, s.words)}  (${s.cells} cells, ${s.words} words)`);
console.log(`${(ms / n).toFixed(0)} ms per photo`);
const wrong = conf.filter((c) => !c.ok).length;
for (const t of [0.6, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95]) { const f = conf.filter((c) => c.c < t); console.log(`${t === UNSURE ? '*' : ' '} sure < ${t}: flags ${pct(f.length, conf.length)} of cells, catches ${pct(f.filter((c) => !c.ok).length, wrong)} of ${wrong} wrong cells`); }
const low = conf.filter((c) => c.c < UNSURE), flags = { cells: conf.length, marked: low.length, caught: low.filter((c) => !c.ok).length, wrong };
fs.writeFileSync(path.join(DATA, `new_${folder}_${split}${part}.json`), JSON.stringify({ parts, flags, pages: out }, null, 1));

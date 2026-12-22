// Reads the front and the back of flatbed scans of two-sided pages (DSBI, https://github.com/yeluo1994/DSBI).
// DSBI has no licence, so it is only measured against: nothing from it is in this repo or in the training data.
//   npx tsx benchmark/two_sides.ts [every nth page] [starting at]
import fs from 'node:fs';
import path from 'node:path';
import { mirrorDots } from '../src/engine/edit';
import { readPage } from '../src/engine/reader';
import type { Side } from '../src/engine/types';
import { add, DATA, f1, loadGray, loadLouis, loadNet, loadWords, pct, score, zero, type Page } from './lib';

const from = Number(process.argv[3] ?? 0);
const root = path.join(DATA, 'dsbi/repo'), every = Number(process.argv[2] ?? 4), run = await loadNet(process.env.MODEL), louis = loadLouis(), words = loadWords();
const pages = fs.readFileSync(path.join(root, 'test.txt'), 'utf8').split('\n').map((l) => l.trim().replace(/\\/g, '/')).filter(Boolean).filter((_, i) => i % every === from);
const total = { front: zero(), back: zero() };
for (const p of pages) for (const side of ['front', 'back'] as Side[]) {
  const base = path.join(root, 'data', p.replace(/^data\//, '').replace(/(\+recto)?\.jpg$/, '')) + (side === 'front' ? '+recto' : '+verso');
  const [, xs, ys, ...rows] = fs.readFileSync(base + '.txt', 'utf8').split('\n').map((l) => l.trim().split(/\s+/).map(Number));
  if (!rows.some((r) => r.length === 8)) continue;
  const cells = rows.filter((r) => r.length === 8).map(([r, c, ...d]) => ({ x: (xs[2 * c - 2] + xs[2 * c - 1]) / 2, y: ys[3 * r - 2], w: 2 * (xs[2 * c - 1] - xs[2 * c - 2]), h: 1.5 * (ys[3 * r - 1] - ys[3 * r - 3]), dots: d.reduce((a, v, i) => a | v << i, 0) })).filter((c) => c.dots);
  const read = await readPage(await loadGray(base + '.jpg'), { run, louis, words }, { turns: 0, side });
  // DSBI writes the back's dots as they look from the front, so turn our reading over to compare.
  const s = score({ cells, words: [] } as unknown as Page, read.lines.flatMap((l) => l.cells).map((c) => ({ ...c, dots: side === 'back' ? mirrorDots(c.dots) : c.dots })));
  add(total[side], s); console.log(path.basename(base).slice(0, 40).padEnd(42), 'cells', s.cells, 'read', s.predicted, 'F1', pct(f1(s), 1), read.view.lowLight ? 'low light' : ''); (globalThis as { gc?: () => void }).gc?.();
}
for (const k of ['front', 'back'] as const) console.log(`${k}: cell F1 ${pct(f1(total[k]), 1)}, recall ${pct(total[k].right, total[k].cells)}, ${total[k].cells} cells`);
fs.writeFileSync(path.join(DATA, 'two_sides.json'), JSON.stringify(total));

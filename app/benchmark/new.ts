// Scores the shipped pipeline (app/src/engine + cellnet.onnx) on labelled photos.
//   npx tsx benchmark/new.ts [uploaded test | books val | handwritten val]
import fs from 'node:fs';
import path from 'node:path';
import { detectAt, findScale } from '../src/engine/detect';
import { bits, confidence, layout } from '../src/engine/layout';
import { add, DATA, f1, list, loadGray, loadNet, loadPage, pct, score, zero } from './lib';

const [folder = 'uploaded', split = 'test'] = process.argv.slice(2);
const run = await loadNet(), total = zero(), conf: { c: number; ok: boolean }[] = [], out: Record<string, unknown> = {};
let lineOk = 0, lineAll = 0, ms = 0;
for (const rel of list(folder, split)) {
  const page = await loadPage(folder, rel), g = await loadGray(page.file), t = performance.now();
  const sc = await findScale(run, g), cells = sc ? await detectAt(run, g, sc) : [];
  ms += performance.now() - t;
  const reads = cells.map((c) => ({ x: c.x, y: c.y, dots: bits(c.p), conf: confidence(c) }));
  const s = score(page, reads, (r, t) => conf.push({ c: r.conf!, ok: t?.dots === r.dots }));
  add(total, s); out[page.name] = s;
  // spacing: does our own layout produce the same number of words?
  const words = layout(cells).flatMap((l) => l.cells).filter((c, i) => !i || c.gap).length; lineAll += page.words.length; lineOk += Math.max(0, page.words.length - Math.abs(words - page.words.length));
  console.log(page.name.slice(0, 34).padEnd(35), 'cells', String(s.cells).padStart(4), 'read', String(s.predicted).padStart(4), 'F1', pct(f1(s), 1), 'words', pct(s.wordsRight, s.words), 'scale', sc?.toFixed(2));
}
console.log(`\n${folder}/${split}  cell F1 ${pct(f1(total), 1)}  recall ${pct(total.right, total.cells)}  precision ${pct(total.right, total.predicted)}  words ${pct(total.wordsRight, total.words)}  (${total.cells} cells, ${total.words} words, ${(ms / list(folder, split).length).toFixed(0)} ms/page)`);
const wrong = conf.filter((c) => !c.ok).length;
for (const t of [0.5, 0.6, 0.7, 0.75, 0.8, 0.85, 0.9]) { const f = conf.filter((c) => c.c < t); console.log(`conf < ${t}: flags ${pct(f.length, conf.length)} of cells, catches ${pct(f.filter((c) => !c.ok).length, wrong)} of ${wrong} errors`); }
fs.writeFileSync(path.join(DATA, `new_${folder}_${split}.json`), JSON.stringify({ total, pages: out }, null, 1));

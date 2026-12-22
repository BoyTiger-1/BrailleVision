// Scores the old version's full-page output (old_reads.json) with the same rules as new.ts.
import fs from 'node:fs';
import path from 'node:path';
import { add, DATA, f1, list, loadPage, pct, score, zero } from './lib';
const old = JSON.parse(fs.readFileSync(path.join(DATA, 'old_reads.json'), 'utf8')), t = zero();
for (const r of list('uploaded', 'test')) { const p = await loadPage('uploaded', r); add(t, score(p, old.pages[p.name].page)); }
console.log(`old version, whole photos: cell F1 ${pct(f1(t), 1)}, ${t.right} of ${t.cells} cells right, ${t.predicted} reported, words ${t.wordsRight} of ${t.words}`);

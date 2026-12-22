// Collects the benchmark outputs into src/results.json, which the start page and the Accuracy page read.
// Run new.ts first for: uploaded test dev, uploaded test locked, books val, handwritten val. And two_sides.ts 6 1.
//   npx tsx benchmark/results.ts
import fs from 'node:fs';
import path from 'node:path';
import { add, DATA, f1, list, loadPage, score, zero, type Score } from './lib';
const read = (f: string) => JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8'));
const old = read('old_reads.json'), half = [read('new_uploaded_testdev.json'), read('new_uploaded_testlocked.json')], books = read('new_books_val.json'), hand = read('new_handwritten_val.json'), two = read('two_sides.json');
const t = zero(); for (const r of list('uploaded', 'test')) { const p = await loadPage('uploaded', r); add(t, score(p, old.pages[p.name].page)); }
const all = zero(), flags = { cells: 0, marked: 0, caught: 0, wrong: 0 };
for (const h of half) { add(all, h.parts.all); for (const k in flags) flags[k as 'cells'] += h.flags[k]; }
const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
const sum = (s: Score) => ({ cells: s.cells, cellsRight: s.right, reported: s.predicted, f1: r4(f1(s)), words: s.words, wordsRight: s.wordsRight });
fs.writeFileSync('src/results.json', JSON.stringify({
  photos: list('uploaded', 'test').length, old: { ...sum(t), oneLetter: [old.total.cell_right, old.total.cell_n] },
  all: sum(all), locked: sum(half[1].parts.all), dev: sum(half[0].parts.all), books: sum(books.parts.all), handwritten: sum(hand.parts.all),
  sides: { front: r4(f1(two.front)), back: r4(f1(two.back)), cells: two.front.cells + two.back.cells },
  flags, pages: Object.values({ ...half[0].pages, ...half[1].pages } as Record<string, Score & { dev: boolean }>).map((p) => ({ w: p.words, r: p.wordsRight, c: p.cells, k: p.right, dev: p.dev })),
}) + '\n');

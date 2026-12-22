// Collects the benchmark outputs into src/results.json, which the start page and the Accuracy page read.
//   npx tsx benchmark/results.ts
import fs from 'node:fs';
import path from 'node:path';
import { add, DATA, f1, list, loadPage, score, zero, type Score } from './lib';
const read = (f: string) => JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8'));
const old = read('old_reads.json'), test = read('new_uploaded_test.json'), books = read('new_books_val.json'), hand = read('new_handwritten_val.json');
const t = zero(); for (const r of list('uploaded', 'test')) { const p = await loadPage('uploaded', r); add(t, score(p, old.pages[p.name].page)); }
const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
const sum = (s: Score) => ({ cells: s.cells, cellsRight: s.right, reported: s.predicted, f1: r4(f1(s)), words: s.words, wordsRight: s.wordsRight });
fs.writeFileSync('src/results.json', JSON.stringify({
  photos: list('uploaded', 'test').length, old: { ...sum(t), oneLetter: [old.total.cell_right, old.total.cell_n] },
  all: sum(test.parts.all), locked: sum(test.parts.locked), dev: sum(test.parts.dev), books: sum(books.parts.all), handwritten: sum(hand.parts.all),
  flags: test.flags, pages: Object.values(test.pages as Record<string, Score & { dev: boolean }>).map((p) => ({ w: p.words, r: p.wordsRight, c: p.cells, k: p.right, dev: p.dev })),
}) + '\n');

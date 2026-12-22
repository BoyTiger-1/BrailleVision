// Reads any photo from the command line: npx tsx benchmark/try.ts photo.jpg [front|back] [1|2|us|ru]
import { loadGray, loadLouis, loadNet, loadWords } from './lib';
import { resize } from '../src/engine/image';
import { plain, readPage, translate } from '../src/engine/reader';
const [file, side = 'front', code = '2'] = process.argv.slice(2);
const t = { run: await loadNet(), louis: loadLouis(), words: loadWords() };
let g = await loadGray(file); const m = Math.max(g.w, g.h); if (m > 3000) g = resize(g, g.w * 3000 / m, g.h * 3000 / m);
const r = await readPage(g, t, { side: side as 'front' });
const c = (code === '1' || code === '2' ? Number(code) : code) as 2;
console.log(file.split('/').pop(), g.w, g.h, r.view, 'english', r.english.toFixed(2), 'cells', r.lines.reduce((a, l) => a + l.cells.length, 0), r.hints.map((h) => h.id));
console.log(plain(translate(r.lines, t.louis, c, t.words)).slice(0, 1500));

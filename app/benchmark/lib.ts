import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import * as ort from 'onnxruntime-node';
import sharp from 'sharp';
import { toGray } from '../src/engine/image';
import type { RunNet } from '../src/engine/detect';
import { layout } from '../src/engine/layout';
import { Words, type Louis } from '../src/engine/language';
import type { Cell, Gray } from '../src/engine/types';

const ROOT = path.resolve(import.meta.dirname, '../..');
/** Folder holding the clones made by fetch_data.sh. */
export const DATA = process.env.BV_DATA ?? path.join(ROOT, '..', 'work');
export const ANGELINA = path.join(DATA, 'angelina/repo');
const require = createRequire(import.meta.url);

export async function loadNet(file = path.join(ROOT, 'app/public/model/cellnet.onnx')): Promise<RunNet> {
  const s = await ort.InferenceSession.create(file, { intraOpNumThreads: 2, interOpNumThreads: 1, enableCpuMemArena: false, enableMemPattern: false });
  return async (page, h, w) => { if (process.env.NEG) page = page.map((v) => -v); return (await s.run({ page: new ort.Tensor('float32', page, [1, 1, h, w]) })).cells.data as Float32Array; };
}
export async function loadGray(file: string): Promise<Gray> {
  sharp.cache(false); sharp.concurrency(1);
  const { data, info } = await sharp(file).rotate().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return toGray(data, info.width, info.height);
}
export function loadLouis(): Louis {
  const dir = path.join(ROOT, 'app/public/louis');
  const core = require(path.join(dir, 'core.js')), files: Record<string, string> = {};
  for (const t of core.TABLES) files[t] = fs.readFileSync(path.join(dir, 'tables', t), 'utf8');
  return core.create(require(path.join(dir, 'liblouis.js')), files);
}
export function loadWords(): Words {
  return new Words(JSON.parse(fs.readFileSync(path.join(ROOT, 'app/public/words.json'), 'utf8')));
}

export interface Truth { x: number; y: number; w: number; h: number; dots: number }
export interface Page { name: string; file: string; w: number; h: number; cells: Truth[]; words: number[][]; lines: number[][] }

/** Angelina labels, plus words and lines worked out from the labelled cells. */
export async function loadPage(folder: string, rel: string): Promise<Page> {
  const file = path.join(ANGELINA, folder, rel), meta = await sharp(file).metadata(), W = meta.width!, H = meta.height!;
  const cells = fs.readFileSync(file.slice(0, -4) + '.csv', 'utf8').split('\n').filter((l) => l.trim()).map((l) => {
    const [a, b, c, d, e] = l.split(';').map(Number);
    return { x: (a + c) / 2 * W, y: (b + d) / 2 * H, w: (c - a) * W, h: (d - b) * H, dots: e };
  });
  const asCells = cells.map((c, i) => ({ x: c.x, y: c.y, u: [c.w / 2, 0], v: [0, c.h / 3], p: [0, 1, 2, 3, 4, 5].map((k) => (c.dots >> k) & 1), score: 1, i })) as (Cell & { i: number })[];
  const lines = layout(asCells);
  const words: number[][] = [], ls: number[][] = [];
  for (const l of lines) {
    const ids = l.cells.map((c) => (c as unknown as { i: number }).i); ls.push(ids);
    l.cells.forEach((c, k) => { if (!k || c.gap) words.push([]); words[words.length - 1].push(ids[k]); });
  }
  return { name: path.basename(rel).replace('.labeled.jpg', ''), file, w: W, h: H, cells, words, lines: ls };
}
export const list = (folder: string, split: string) => fs.readFileSync(path.join(ANGELINA, folder, `${split}.txt`), 'utf8').split('\n').map((l) => l.trim().replace(/\\/g, '/')).filter(Boolean);

export interface Read { x: number; y: number; dots: number; conf?: number }
export interface Score { cells: number; found: number; right: number; predicted: number; words: number; wordsRight: number }
export const zero = (): Score => ({ cells: 0, found: 0, right: 0, predicted: 0, words: 0, wordsRight: 0 });
export const add = (a: Score, b: Score) => { for (const k in a) (a as any)[k] += (b as any)[k]; return a; };

/** Match each reading to a labelled cell at the same place (within half a cell) and compare dots. */
export function score(page: Page, reads: Read[], onMatch?: (r: Read, t: Truth | null) => void): Score {
  const used = new Map<number, Read>(); let right = 0;
  for (const r of reads) {
    let bi = -1, bd = 0.5;
    page.cells.forEach((c, i) => { if (used.has(i)) return; const d = Math.max(Math.abs(r.x - c.x) / (c.h * 0.667), Math.abs(r.y - c.y) / c.h); if (d < bd) { bd = d; bi = i; } });
    if (bi >= 0) { used.set(bi, r); if (r.dots === page.cells[bi].dots) right++; }
    onMatch?.(r, bi >= 0 ? page.cells[bi] : null);
  }
  const wordsRight = page.words.filter((w) => w.every((i) => used.get(i)?.dots === page.cells[i].dots)).length;
  return { cells: page.cells.length, found: used.size, right, predicted: reads.length, words: page.words.length, wordsRight };
}
export const pct = (a: number, b: number) => (100 * a / Math.max(1, b)).toFixed(2) + '%';
export const f1 = (s: Score) => 2 * s.right / Math.max(1, s.cells + s.predicted);

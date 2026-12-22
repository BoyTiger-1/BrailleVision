/// <reference lib="webworker" />
import * as ort from 'onnxruntime-web/wasm';
import glue from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url';
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { cellWidth, detectAt, median } from './detect';
import { toGray } from './image';
import type { Louis } from './language';
import { Words } from './language';
import { asLines, needsCheck, plain, readPage, suggest, translate, type ReadOptions, type Word } from './reader';
import type { Code } from './language';
import type { Line } from './types';

let base = '';
let louis: Promise<Louis> | null = null, words: Promise<Words> | null = null, net: Promise<ort.InferenceSession> | null = null;

/** liblouis stays a separate, replaceable file (LGPL), so it is loaded as a plain script rather than bundled. */
async function script(path: string) { (0, eval)(await get(path).then((r) => r.text())); }
async function get(path: string) { const r = await fetch(base + path); if (!r.ok) throw new Error(`Could not load ${path} (${r.status})`); return r; }
const once = <T>(p: Promise<T>, reset: () => void) => p.catch((e) => { reset(); throw e; });

const getLouis = () => louis ??= once((async () => {
  await script('louis/core.js'); await script('louis/liblouis.js');
  const g = self as unknown as { LouisCore: { TABLES: string[]; create(b: unknown, f: Record<string, string>): Louis }; liblouisBuild: unknown };
  const files = await Promise.all(g.LouisCore.TABLES.map(async (t) => [t, await get('louis/tables/' + t).then((r) => r.text())]));
  return g.LouisCore.create(g.liblouisBuild, Object.fromEntries(files));
})(), () => { louis = null; });
const getWords = () => words ??= once(get('words.json').then((r) => r.json()).then((w) => new Words(w)), () => { words = null; });
const getNet = () => net ??= once((async () => {
  ort.env.wasm.wasmPaths = { mjs: new URL(glue, import.meta.url).href, wasm: new URL(wasm, import.meta.url).href };
  ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) >> 1)) : 1;
  return ort.InferenceSession.create(new Uint8Array(await get('model/cellnet.onnx').then((r) => r.arrayBuffer()) as ArrayBuffer), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
})(), () => { net = null; });
const run = async (page: Float32Array, h: number, w: number) => (await (await getNet()).run({ page: new ort.Tensor('float32', page, [1, 1, h, w]) })).cells.data as Float32Array;

export interface Pixels { data: ArrayBuffer; w: number; h: number }
export interface TextWord extends Word { check: boolean }
export interface Glance { cells: number; width: number; tilt: number; cut: boolean; sure: number; light: number; box: [number, number, number, number] | null }

const api = {
  async warm() { await Promise.all([getLouis(), getWords(), getNet()]); return true; },
  async read(p: Pixels, opt: ReadOptions, progress: (stage: string, done: number) => void) {
    if (!net) progress('Getting the reader ready (first time only)', 0.02);
    const [l, w] = await Promise.all([getLouis(), getWords(), getNet()]);
    return readPage(toGray(new Uint8ClampedArray(p.data), p.w, p.h), { run, louis: l, words: w, progress }, opt);
  },
  async translate(lines: Line[], code: Code): Promise<{ words: TextWord[] }[]> {
    const [l, w] = await Promise.all([getLouis(), getWords()]);
    return translate(lines, l, code, w).map((p) => ({ words: p.words.map((x) => ({ ...x, check: needsCheck(x, w) })) }));
  },
  async suggest(word: Word, lines: Line[], code: Code) { const [l, w] = await Promise.all([getLouis(), getWords()]); return suggest(word, lines, l, code, w); },
  async toBraille(text: string, code: Code) { return (await getLouis()).toBraille(text, code); },
  async toEnglish(cells: string, code: Code) { const [l, w] = await Promise.all([getLouis(), getWords()]); return { text: plain(translate(asLines(cells), l, code, w)) }; },
  async version() { return (await getLouis()).version; },
  /** A quick look at a camera frame, to coach the person holding the phone. */
  async glance(p: Pixels): Promise<Glance> {
    const g = toGray(new Uint8ClampedArray(p.data), p.w, p.h); let m = 0;
    for (let i = 0; i < g.data.length; i += 31) m += g.data[i];
    const light = m / Math.ceil(g.data.length / 31);
    const c = (await detectAt(run, g, 1)).filter((x) => x.score > 0.5);
    if (c.length < 3) return { cells: c.length, width: 0, tilt: 0, cut: false, sure: 0, light, box: null };
    const w = median(c.map(cellWidth)), xs = c.map((x) => x.x), ys = c.map((x) => x.y);
    const box: Glance['box'] = [Math.min(...xs) - w, Math.min(...ys) - w, Math.max(...xs) + w, Math.max(...ys) + w];
    return {
      cells: c.length, width: w / Math.min(p.w, p.h), light, tilt: median(c.map((x) => Math.atan2(x.u[1], x.u[0]))) * 180 / Math.PI,
      cut: box[0] < 0 || box[1] < 0 || box[2] > p.w || box[3] > p.h, sure: c.filter((x) => x.p.every((q) => q < 0.1 || q > 0.9)).length / c.length, box,
    };
  },
};
export type Api = typeof api;

self.onmessage = async (e: MessageEvent) => {
  const { id, fn, args } = e.data;
  if (fn === 'base') { base = args[0]; return; }
  try {
    const extra = fn === 'read' ? [(stage: string, done: number) => self.postMessage({ id, progress: { stage, done } })] : [];
    self.postMessage({ id, ok: await (api as unknown as Record<string, (...a: unknown[]) => unknown>)[fn](...args, ...extra) });
  } catch (err) { self.postMessage({ id, error: err instanceof Error ? err.message : String(err) }); }
};

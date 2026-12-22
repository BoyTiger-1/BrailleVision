import type { Api, Pixels } from './worker';
import type { PageRead, ReadOptions } from './reader';

const base = new URL('./', document.baseURI).href;
let worker: Worker | null = null, next = 1;
const waiting = new Map<number, { ok(v: unknown): void; no(e: Error): void; progress?(stage: string, done: number): void }>();

function start(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  worker.postMessage({ fn: 'base', args: [base] });
  worker.onmessage = ({ data }) => {
    const w = waiting.get(data.id); if (!w) return;
    if (data.progress) { w.progress?.(data.progress.stage, data.progress.done); return; }
    waiting.delete(data.id);
    if (data.error) w.no(new Error(data.error)); else w.ok(data.ok);
  };
  worker.onerror = (e) => { for (const w of waiting.values()) w.no(new Error(e.message || 'The reader stopped working. Reload the page and try again.')); waiting.clear(); worker?.terminate(); worker = null; };
  return worker;
}
function call<T>(fn: string, args: unknown[], transfer: Transferable[] = [], progress?: (s: string, d: number) => void): Promise<T> {
  return new Promise((ok, no) => { const id = next++; waiting.set(id, { ok: ok as (v: unknown) => void, no, progress }); start().postMessage({ id, fn, args }, transfer); });
}
type Rest<K extends keyof Api> = (...a: Parameters<Api[K]>) => ReturnType<Api[K]>;

export const engine = {
  warm: () => call<boolean>('warm', []),
  read: (p: Pixels, opt: ReadOptions, progress?: (s: string, d: number) => void) => call<PageRead>('read', [p, opt], [p.data], progress),
  translate: ((lines, code) => call('translate', [lines, code])) as Rest<'translate'>,
  suggest: ((word, lines, code) => call('suggest', [word, lines, code])) as Rest<'suggest'>,
  toBraille: ((text, code) => call('toBraille', [text, code])) as Rest<'toBraille'>,
  toEnglish: ((cells, code) => call('toEnglish', [cells, code])) as Rest<'toEnglish'>,
  glance: ((p) => call('glance', [p], [p.data])) as Rest<'glance'>,
  version: (() => call('version', [])) as Rest<'version'>,
};

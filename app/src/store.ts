import { del, get, keys, set } from 'idb-keyval';
import type { PageRead } from './engine/reader';
import type { Code } from './engine/language';

export interface SavedPage { id: string; photo: Blob; w: number; h: number; read: PageRead }
export interface Doc { id: string; title: string; created: number; updated: number; code: Code; pages: SavedPage[]; preview: string; sample?: string; /** what a hand-made card was meant to say, as rows of braille */ check?: string[] }

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const K = 'doc:';
export const saveDoc = (d: Doc) => { d.updated = Date.now(); return set(K + d.id, d); };
export const loadDoc = (id: string) => get<Doc>(K + id);
export const removeDoc = (id: string) => del(K + id);
export async function allDocs(): Promise<Doc[]> {
  const ks = (await keys()).filter((k): k is string => typeof k === 'string' && k.startsWith(K));
  return (await Promise.all(ks.map((k) => get<Doc>(k)))).filter((d): d is Doc => !!d).sort((a, b) => b.updated - a.updated);
}

export interface Settings { theme: 'auto' | 'light' | 'dark'; size: 1 | 1.25 | 1.5 | 2; code: Code; rate: number; voice: string; coach: boolean; autoShoot: boolean }
const DEFAULTS: Settings = { theme: 'auto', size: 1, code: 2, rate: 1, voice: '', coach: true, autoShoot: true };
export function getSettings(): Settings { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem('bv-settings') ?? '{}') }; } catch { return { ...DEFAULTS }; } }
export function putSettings(s: Settings) { localStorage.setItem('bv-settings', JSON.stringify(s)); applySettings(s); }
export function applySettings(s = getSettings()) {
  const r = document.documentElement; r.dataset.theme = s.theme === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : s.theme;
  r.style.setProperty('--read', String(s.size));
}

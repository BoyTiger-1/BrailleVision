import type { Code } from './engine/language';
/** The card being punched, and how far along it is. */
export interface Card { text: string; rows: string[]; code: Code; width: number; at: number }
const K = 'bv-card';
export const getCard = (): Card | null => { try { const c = JSON.parse(localStorage.getItem(K) ?? 'null') as Card | null; return c && Array.isArray(c.rows) && c.rows.length ? c : null; } catch { return null; } };
export const putCard = (c: Card) => localStorage.setItem(K, JSON.stringify(c));

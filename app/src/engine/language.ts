/** The slice of liblouis the app uses. See public/louis/core.js. */
export interface Louis {
  version: string;
  toBraille(text: string, code: Code): { text: string; from: number[] };
  toEnglish(cells: string, code: Code): { text: string; from: number[] };
}
/** 1 = uncontracted UEB, 2 = contracted UEB (also reads uncontracted), us = American braille from before 2016. */
export type Code = 1 | 2 | 'us';

export class Words {
  private rank = new Map<string, number>();
  /** `lists` runs from the most common words to the rarest. */
  constructor(lists: string[][]) { lists.forEach((l, i) => l.forEach((w) => { if (!this.rank.has(w)) this.rank.set(w, i); })); }
  /** 0 = very common, larger = rarer, -1 = not a word we know. */
  level(word: string): number {
    const w = word.toLowerCase().replace(/\u2019/g, "'"), r = this.rank.get(w) ?? this.rank.get(w.replace(/'(s|d|ll|re|ve|t|m)$/, ''));
    return r ?? -1;
  }
  has(word: string) { return this.level(word) >= 0; }
}

/**
 * How much of a reading is English, from 0 to 1. Counted in braille cells, not letters: a single random cell
 * often stands for a whole word ("knowledge", "every"), so short matches prove little and get little credit.
 */
export function englishShare(words: { text: string; cells: unknown[] }[], dict: Words): number {
  let good = 0, all = 0;
  for (const w of words) {
    const n = w.cells.length, t = w.text.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '');
    all += n;
    if (/^\d[\d.,:/-]*$/.test(t) && n > 1) good += n * 0.7;
    else if (/^[A-Za-z'\u2019]+$/.test(t) && dict.has(t)) good += n * (n >= 4 ? 1 : n === 3 ? 0.9 : n === 2 ? 0.55 : 0.3);
  }
  return all ? good / all : 0;
}

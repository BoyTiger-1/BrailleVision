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
  /** Share of letters that sit in real words of three letters or more, 0 to 1. Used to tell text from noise. */
  score(text: string): number {
    let good = 0, all = 0;
    for (const t of text.split(/\s+/)) {
      const w = t.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '');
      if (!w && !t) continue;
      if (/^\d[\d.,:/-]*$/.test(w)) { all += 1; good += 1; continue; }
      const n = Math.max(t.length, 1);
      all += n;
      if (/^[A-Za-z']+$/.test(w) && this.has(w)) good += w.length <= 2 ? w.length * 0.4 : n;
    }
    return all ? good / all : 0;
  }
}

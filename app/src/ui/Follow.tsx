import type { Word } from '../engine/reader';
import type { Line } from '../engine/types';
import { onSheet } from './Paper';
/** A printed copy for sitting beside someone while they read: each braille line, with the English under each word. */
export function Follow({ lines, words, title }: { lines: Line[]; words: Word[]; title: string }) {
  const { rows, labels } = onSheet(lines, words), cols = Math.max(20, ...rows.map((r) => r.length));
  return <div class="follow" aria-hidden="true"><h2>{title}</h2>{rows.map((r, y) => <svg viewBox={`0 0 ${cols * 10 + 6} 40`}><text x={0} y={16} class="ln">{y + 1}</text>{[...r].map((c, x) => { const d = c.charCodeAt(0) - 0x2800; return [0, 1, 2, 3, 4, 5].map((k) => (d >> k & 1 ? <circle cx={12 + x * 9.4 + (k > 2 ? 4 : 0)} cy={4 + 4.2 * (k % 3)} r={1.45} /> : null)); })}
    {labels.filter((l) => l.row === y).map((l, i, all) => { const room = ((all[i + 1]?.col ?? cols) - l.col) * 9.4 - 2, w = l.text.length * 4.4; return <text x={10.5 + l.col * 9.4} y={25} {...(w > room ? { textLength: room, lengthAdjust: 'spacingAndGlyphs' } : {})}>{l.text}</text>; })}</svg>)}</div>;
}

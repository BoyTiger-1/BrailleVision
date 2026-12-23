import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { engine } from '../engine/client';
import { speakDots } from '../engine/edit';
import { asLines, type Word } from '../engine/reader';
import { getCard, putCard } from '../draft';
import { A, say, useTitle } from './kit';
import { Paper } from './Paper';

/** Walks someone through punching a card on a slate, one cell at a time, from the back of the paper. */
export function Punch() {
  useTitle('Punch a card'); const [card, setCard] = useState(getCard), [talk, setTalk] = useState(false), [words, setWords] = useState<Word[]>([]), next = useRef<HTMLButtonElement>(null);
  const steps = useMemo(() => card?.rows.flatMap((r, row) => { let ci = -1; return [...r].map((c, col) => { const d = c.charCodeAt(0) - 0x2800; if (d) ci++; return { row, col, d, ci }; }); }) ?? [], [card?.rows]);
  useEffect(() => { if (card) engine.translate(asLines(card.rows.join('\n')), card.code).then((p) => setWords(p.flatMap((q) => q.words))).catch(() => {}); }, [card?.rows]);
  const at = card?.at ?? 0, s = steps[at], word = s?.d ? words.find((w) => w.cells.some(([l, c]) => l === s.row && c === s.ci)) : undefined, before = steps[at - 1], newLine = !!s && !!before && before.row !== s.row;
  // From the newest state, so quick taps are all counted.
  const move = (n: number) => setCard((c) => { if (!c) return c; const to = { ...c, at: Math.max(0, Math.min(c.rows.reduce((a, r) => a + r.length, 0), c.at + n)) }; putCard(to); return to; });
  const words1 = (x: typeof s) => (!x ? 'Finished. Turn the paper over.' : (x.col === 0 && x.row ? 'New line. Start at the right. ' : '') + (x.d ? speakDots(x.d) : 'Space. Leave one cell empty.'));
  useEffect(() => { say(words1(s), false); if (talk && typeof speechSynthesis !== 'undefined') { speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(words1(s))); } }, [at, talk]);
  // Listening before the first paint, and only once, so no key press falls in a gap.
  useLayoutEffect(() => { const k = (e: KeyboardEvent) => { if ((e.target as HTMLElement).tagName === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return; if (e.key === 'ArrowLeft' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); move(1); } else if (e.key === 'ArrowRight' || e.key === 'Backspace') { e.preventDefault(); move(-1); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  useEffect(() => () => { if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); }, []);
  if (!card) return <div class="nothing"><Paper rows={['⠠⠝⠕⠹⠬', '⠞⠕ ⠏⠥⠝⠡'.replace(' ', '\u2800'), '⠽⠑⠞']} labels={[{ text: 'Nothing', row: 0, col: 0, len: 5 }, { text: 'to', row: 1, col: 0, len: 2 }, { text: 'punch', row: 1, col: 3, len: 4 }, { text: 'yet', row: 2, col: 0, len: 3 }]} say="An empty card" max={44} /><div class="say"><h1>Write something first</h1><p>Then come back and punch it, one hole at a time.</p><A to="/write" class="btn go">Write a card</A></div></div>;
  const row = card.rows[s?.row ?? card.rows.length - 1], done = !s, rowCells = [...row], punched = done ? rowCells.length : s.col;
  return <div class={`punch${done ? ' done' : ''}`}>
    <h1 class="sr">Punch a card by hand</h1>
    {done ? <Paper rows={card.rows} say="Your finished card, seen from the front" max={40} labels={[]} className="over" /> :
      <div class="slate" aria-hidden="true"><div class="now">{[3, 0, 4, 1, 5, 2].map((k) => <i class={s.d >> k & 1 ? 'on' : ''}><b>{k + 1}</b></i>)}</div></div>}
    <div class="coach">
      {done ? <><h2>Turn it over.</h2><p>Your card says: {card.text}</p><div class="acts"><A to="/read?check=1" class="btn go">Check it with a photo</A><button class="btn" onClick={() => move(-1)}>Back one cell</button><button class="btn" onClick={() => move(-steps.length)}>Start again</button></div></>
        : <><p class="where">Line {s.row + 1} of {card.rows.length}, cell {s.col + 1} of {row.length}</p>
          <h2>{s.d ? speakDots(s.d).replace(/^d/, 'D') : 'Leave a space'}</h2>
          <p>{at === 0 ? 'A slate is a hinged guide with small windows. Close it over the paper, back side up. Start at the right end of the top line and work left.' : newLine ? 'New line. Move down one row and start at the right again.' : word ? <>You are writing <strong>{word.text}</strong></> : s.d ? '' : 'Skip one cell, then carry on to the left.'}</p>
          <div class="acts"><button ref={next} class="btn go" onClick={() => move(1)}>{s.d ? 'Punched. Next cell' : 'Next cell'}</button><button class="btn" disabled={!at} onClick={() => move(-1)}>Back</button><button class="btn" aria-pressed={talk} onClick={() => setTalk(!talk)}>{talk ? 'Stop talking' : 'Talk me through it'}</button></div></>}
    </div>
    {!done && <ol class="rail" dir="rtl" aria-hidden="true">{rowCells.map((c, i) => { const d = c.charCodeAt(0) - 0x2800; return <li class={i < punched ? 'was' : i === s.col ? 'is' : ''}><svg viewBox="0 0 20 30">{[0, 1, 2, 3, 4, 5].map((k) => (d >> k & 1 ? <circle cx={k < 3 ? 15 : 5} cy={5 + 10 * (k % 3)} r={3.4} /> : null))}</svg></li>; })}</ol>}
    <progress value={at} max={steps.length} aria-label="Progress through the card" />
  </div>;
}

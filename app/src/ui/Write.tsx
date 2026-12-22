import { useEffect, useMemo, useState } from 'preact/hooks';
import { engine } from '../engine/client';
import type { Code } from '../engine/language';
import { wrapBraille } from '../engine/draw';
import { asLines, type Word } from '../engine/reader';
import { download, fileName, toBrf } from '../exports';
import { getCard, putCard } from '../draft';
import { pack } from '../link';
import { loadDoc } from '../store';
import { A, count, go, say, useTitle } from './kit';
import { onSheet, Paper } from './Paper';

/** Standard North American braille in millimetres: dot spacing, cell spacing, line spacing, dot width. */
const MM = { dot: 2.34, cell: 6.2, line: 10, size: 1.5 };
const KEEP = 'bv-draft', straight = (t: string) => t.replace(/[\u2018\u2019]/g, "'"), flatten = (t: string) => straight(t).replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, ' ').trim();
/** Shown on the sheet until something is typed. */
const HELLO = 'Dear Maya, yes!';

export function Write({ reply }: { reply: string }) {
  useTitle('Write back');
  const [text, setText] = useState(() => localStorage.getItem(KEEP) ?? ''), [code, setCode] = useState<Code>(2), [width, setWidth] = useState(28), [flip, setFlip] = useState(false), [raw, setRaw] = useState<string[]>([]), [to, setTo] = useState(''), [error, setError] = useState('');
  const [read, setRead] = useState<{ words: Word[]; text: string; rows: string } | null>(null), blank = !text.trim(), shown = blank ? HELLO : text;
  useEffect(() => { if (reply) loadDoc(reply).then((d) => { if (d) { setTo(d.title); setCode(d.code === 1 ? 1 : 2); } }); }, [reply]);
  useEffect(() => {
    localStorage.setItem(KEEP, text); let live = true;
    const t = setTimeout(() => Promise.all(straight(shown).split('\n').map((l) => (l.trim() ? engine.toBraille(l.trim(), code).then((r) => r.text) : ''))).then((ls) => { if (live) { setRaw(ls); setError(''); } }, (e) => { if (live) setError((e as Error).message); }), 140);
    return () => { live = false; clearTimeout(t); };
  }, [text, code]);
  const rows = useMemo(() => raw.flatMap((l) => (l ? wrapBraille(l, width) : [''])), [raw, width]), lines = useMemo(() => asLines(rows.join('\n')), [rows]);
  useEffect(() => { let live = true; if (rows.length) engine.translate(lines, code).then((p) => { if (live) setRead({ words: p.flatMap((q) => q.words), text: p.map((q) => q.words.map((w) => w.text).join(' ')).join('\n'), rows: rows.join('\n') }); }).catch(() => {}); return () => { live = false; }; }, [lines]);
  const fresh = read?.rows === rows.join('\n'), labels = useMemo(() => (read && fresh ? onSheet(lines, read.words).labels : []), [read, fresh]);
  const view = useMemo(() => (innerWidth < 760 && read ? onSheet(asLines(read.rows), read.words, 15) : { rows, labels }), [read, rows, labels]), end = view.rows.length - 1;
  const cells = rows.reduce((a, r) => a + [...r].filter((c) => c !== '\u2800').length, 0), odd = [...rows.join('')].some((c) => c.charCodeAt(0) < 0x2800 || c.charCodeAt(0) > 0x283f), same = fresh && flatten(read!.text) === flatten(text);
  const W = width * MM.cell, H = Math.max(1, rows.length) * MM.line, name = fileName(text.split(/\s+/).slice(0, 5).join(' '));
  const sendLink = async () => { const url = location.href.split('#')[0] + '#/s/' + await pack({ t: text.split('\n')[0].slice(0, 60), c: code, b: rows }); try { if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ url }); else { await navigator.clipboard.writeText(url); say('Link copied. It opens your message in braille and in print.'); } } catch { /* closed the share sheet */ } };
  return <div class="write">
    <h1 class="sr">Write back</h1>
    <Paper rows={view.rows} labels={view.labels} flip={flip} max={34} room={5} top={30} glow={blank || end < 0 ? null : [end, view.rows[end].length]} className="desk-sheet" say={blank ? 'A sheet of braille. Type below and your words appear on it.' : `Your message in braille, ${count(cells, 'cell')} on ${count(rows.length, 'line')}.`}>
      <button class="btn turn" aria-pressed={flip} onClick={() => setFlip(!flip)}>{flip ? 'Back to the front' : 'Turn it over'}</button>
    </Paper>
    <div class="pen">
      <div class="penhead"><label for="msg">{to ? `In reply to ${to}` : 'Type what you want to say'}</label><p role="status">{error || (blank ? '' : odd ? 'Some characters have no six-dot form and will be left out.' : !fresh ? '' : same ? 'Checked: the braille reads back as your words.' : `Read back, it says: ${read!.text.trim()}`)}</p></div>
      <textarea id="msg" value={text} rows={3} placeholder={HELLO} onInput={(e) => setText(e.currentTarget.value)} />
      <div class="acts"><button class="btn go" disabled={blank || !fresh} onClick={() => { putCard({ text, rows: rows.filter(Boolean), code, width, at: 0 }); go('/punch'); }}>Punch it by hand</button><button class="btn" disabled={blank} onClick={() => print()}>Print at true size</button><button class="btn" disabled={blank} onClick={sendLink}>Send a link</button><button class="btn" disabled={blank} onClick={() => download(name + '.brf', toBrf(rows.join('\n')))}>Save for an embosser</button></div>
    </div>
    <div class="under"><section><h2>Which way to make it</h2><p>By hand needs a slate and stylus, a small metal guide and a pin that cost a few dollars. The app shows every hole and can check the finished card from a photo. An embosser is the braille printer many schools have. A normal printer makes flat dots, which can't be felt, but are fine for swell paper or as a guide.</p><p class="backto">{getCard() && <A to="/punch">Carry on with the card you were punching</A>}<A to="/read?check=1">Check a finished card</A></p></section>
      <section class="opts"><fieldset><legend>Who is it for?</legend><label><input type="radio" name="g" checked={code === 2} onChange={() => setCode(2)} /> Someone who reads contracted braille, as most do</label><label><input type="radio" name="g" checked={code === 1} onChange={() => setCode(1)} /> Someone still learning: every letter spelled out</label></fieldset>
        <label class="inline">Cells in a line <input type="number" min={10} max={42} value={width} onChange={(e) => setWidth(Math.max(10, Math.min(42, Number(e.currentTarget.value) || 28)))} /></label></section></div>
    <svg class="true" viewBox={`0 0 ${W} ${H}`} style={{ '--mmw': `${W}mm`, '--mmh': `${H}mm` }} aria-hidden="true">{rows.map((r, y) => [...r].map((c, x) => { const d = c.charCodeAt(0) - 0x2800; return [0, 1, 2, 3, 4, 5].map((k) => (d >> k & 1 ? <circle cx={x * MM.cell + 1.5 + MM.dot * Math.floor(k / 3)} cy={y * MM.line + 1.5 + MM.dot * (k % 3)} r={MM.size / 2} /> : null)); }))}</svg>
  </div>;
}

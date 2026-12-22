import { useEffect, useMemo, useState } from 'preact/hooks';
import { engine } from '../engine/client';
import type { Code } from '../engine/language';
import { wrapBraille } from '../engine/draw';
import { mirrorDots } from '../engine/edit';
import { download, fileName, toBrf } from '../exports';
import { loadDoc } from '../store';
import { Braille, count, say, useTitle } from './kit';

/** Sizes of standard North American braille in millimetres: dot spacing, cell spacing, line spacing, dot width. */
const MM = { dot: 2.34, cell: 6.2, line: 10, size: 1.5 };
const KEEP = 'bv-draft';

export function Write({ reply }: { reply: string }) {
  useTitle('Write back');
  const [text, setText] = useState(() => localStorage.getItem(KEEP) ?? ''), [code, setCode] = useState<Code>(2), [width, setWidth] = useState(28), [slate, setSlate] = useState(false), [raw, setRaw] = useState<string[]>([]), [back, setBack] = useState(''), [to, setTo] = useState(''), [error, setError] = useState('');
  useEffect(() => { if (reply) loadDoc(reply).then((d) => { if (d) { setTo(d.title); setCode(d.code === 1 ? 1 : 2); } }); }, [reply]);
  useEffect(() => {
    localStorage.setItem(KEEP, text); let live = true;
    const t = setTimeout(async () => {
      try { const ls = await Promise.all(text.replace(/[\u2018\u2019]/g, "'").split('\n').map((l) => (l.trim() ? engine.toBraille(l.trim(), code).then((r) => r.text) : ''))); const b = await Promise.all(ls.map((l) => (l ? engine.toEnglish(l, code).then((r) => r.text) : ''))); if (live) { setRaw(ls); setBack(b.join('\n')); setError(''); } }
      catch (e) { if (live) setError((e as Error).message); }
    }, 180); return () => { live = false; clearTimeout(t); };
  }, [text, code]);
  const rows = useMemo(() => raw.flatMap((l) => (l ? wrapBraille(l, width) : [''])), [raw, width]);
  const show = slate ? rows.map((r) => [...r.padEnd(width, '\u2800')].reverse().map((c) => String.fromCharCode(0x2800 + mirrorDots(c.charCodeAt(0) - 0x2800))).join('')) : rows;
  const cells = rows.reduce((a, r) => a + [...r].filter((c) => c !== '\u2800').length, 0), odd = [...rows.join('')].some((c) => c.charCodeAt(0) < 0x2800 || c.charCodeAt(0) > 0x283f);
  const W = width * MM.cell, H = Math.max(1, rows.length) * MM.line, flat = (t: string) => t.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, ' ').trim(), same = flat(back) === flat(text);
  return <div class="write">
    <div class="pagehead"><h1>Write back</h1>{to && <p>In reply to {to}</p>}</div>
    <div class="desk">
      <div class="ink"><label for="msg">Your words</label><textarea id="msg" value={text} rows={8} placeholder="Dear Maya," onInput={(e) => setText(e.currentTarget.value)} />
        <fieldset><legend>Braille</legend><label><input type="radio" name="g" checked={code === 2} onChange={() => setCode(2)} /> Contracted, as most readers use</label><label><input type="radio" name="g" checked={code === 1} onChange={() => setCode(1)} /> Uncontracted, for new readers</label></fieldset>
        <label class="inline">Cells in a line <input type="number" min={10} max={42} value={width} onChange={(e) => setWidth(Math.max(10, Math.min(42, Number(e.currentTarget.value) || 28)))} /></label>
        <fieldset><legend>Show it</legend><label><input type="radio" name="v" checked={!slate} onChange={() => setSlate(false)} /> As it will be read</label><label><input type="radio" name="v" checked={slate} onChange={() => setSlate(true)} /> For a slate: punch from the right, on the back of the paper</label></fieldset></div>
      <div class="sheet">
        {error && <div class="alert" role="alert"><p>{error}</p></div>}
        {text.trim() ? <div class="paper" role="img" aria-label={`Braille for your message, ${count(cells, 'cell')} on ${count(rows.length, 'line')}${slate ? ', mirrored for a slate' : ''}`}><svg class="true" viewBox={`0 0 ${W} ${H}`} style={{ '--mmw': `${W}mm`, '--mmh': `${H}mm` }} aria-hidden="true">
          {show.map((r, y) => [...r].map((c, x) => { const d = c.charCodeAt(0) - 0x2800; return [0, 1, 2, 3, 4, 5].map((k) => (d >> k & 1 ? <circle cx={x * MM.cell + 1.5 + MM.dot * Math.floor(k / 3)} cy={y * MM.line + 1.5 + MM.dot * (k % 3)} r={MM.size / 2} /> : null)); }))}</svg></div>
          : <div class="paper blank"><Braille text="⠠⠙⠑⠜⠀⠠⠍⠁⠽⠁⠂" /></div>}
        {text.trim() && <div class="under"><p>{count(cells, 'cell')}, {count(rows.length, 'line')}. {same ? 'Translated back, it matches your words.' : <>Translated back, it reads: “{back.trim()}”</>}{odd && ' Some characters have no six-dot form and will be left out.'}</p>
          <div class="acts"><button class="btn go" onClick={() => download(fileName(text.split(/\s+/).slice(0, 5).join(' ')) + '.brf', toBrf(rows.join('\n')))}>Save for an embosser (.brf)</button><button class="btn" onClick={() => print()}>Print at true size</button><button class="btn" onClick={() => navigator.clipboard.writeText(rows.join('\n')).then(() => say('Braille copied'))}>Copy braille</button></div>
          <p class="dim">Printed dots are flat, so a braille reader cannot feel them. Use the print as a guide for a slate, on swell paper, or to try the camera on.</p></div>}
      </div>
    </div></div>;
}

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { advise, compare } from '../engine/compare';
import { loadDoc, type Doc } from '../store';
import { A, CellGlyph, count, useTitle } from './kit';
import { useBitmap } from './Photo';
import { corners, viewTransform } from './view';

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
/** Holds a photo of a hand-made card against the message it was meant to be. */
export function CheckCard({ id }: { id: string }) {
  useTitle('Check a card'); const [doc, setDoc] = useState<Doc | null | undefined>(undefined), [hot, setHot] = useState<number | null>(null); useEffect(() => { loadDoc(id).then((d) => setDoc(d ?? null)); }, [id]);
  const page = doc?.pages[0], res = useMemo(() => (page && doc?.check ? compare(doc.check, page.read.lines) : null), [doc]);
  if (doc === undefined) return <p class="wait">Opening</p>; if (!doc || !page || !res) return <div class="pagehead"><h1>This card is not on this device</h1><p><A to="/write">Write a new one</A></p></div>;
  const n = res.fixes.length;
  return <div class="reader checking"><section class="shot" aria-label="Photo of your card"><Marked doc={doc} fixes={res.same ? res.fixes : []} hot={hot} /></section>
    <section class="result"><h1>{!res.same ? 'This looks like a different page.' : n ? `${WORDS[n] ?? n} ${n === 1 ? 'cell' : 'cells'} to fix.` : 'It says what you meant.'}</h1>
      {!res.same ? <><p>Only {res.right} of the {res.total} cells match your message. Check that the front of the card faces the camera, with light from one side.</p><div class="acts"><A to="/read?check=1" class="btn go">Take another photo</A><A to={`/page/${doc.id}`} class="btn">Read it as a page</A></div></>
        : <>{n ? <ol class="fixes">{res.fixes.map((f, i) => <li onPointerEnter={() => setHot(i)} onPointerLeave={() => setHot(null)}><button onClick={() => setHot(i)} aria-label={`Show mistake ${i + 1} on the photo`}>{i + 1}</button><p>{f.kind !== 'extra' && <span class="spot">Line {f.row + 1}, cell {f.col + 1}. </span>}{advise(f)}{f.kind === 'wrong' && !f.sure && ' The photo is unclear here, so look closely first.'}</p><span class="pair">{f.kind !== 'missing' && <CellGlyph dots={f.got} />}{f.kind !== 'extra' && <><i aria-hidden="true">→</i><CellGlyph dots={f.want} /></>}</span></li>)}</ol> : <p>All {count(res.total, 'cell')} match. It's ready to give.</p>}
          <p class="dim">{n ? 'Dot numbers are as seen from the front. From the back, dot 1 is at the top right. ' : ''}The camera can be wrong, most of all where dots are faint.</p>
          <div class="acts"><A to="/read?check=1" class={`btn${n ? ' go' : ''}`}>{n ? 'Check it again' : 'Check another photo'}</A><A to="/write" class={`btn${n ? '' : ' go'}`}>Write another</A></div></>}
    </section></div>;
}
function Marked({ doc, fixes, hot }: { doc: Doc; fixes: ReturnType<typeof compare>['fixes']; hot: number | null }) {
  const cv = useRef<HTMLCanvasElement>(null), page = doc.pages[0], im = useBitmap(page.photo), { m, W, H } = viewTransform(page.read.view, page.w, page.h);
  useEffect(() => {
    const c = cv.current; if (!c || !im) return;
    const draw = () => {
      const w = c.clientWidth, d = Math.min(2, devicePixelRatio || 1), k = w * d / W; c.width = Math.round(w * d); c.height = Math.round(H * k); const x = c.getContext('2d')!; x.setTransform(k * m[0], k * m[1], k * m[2], k * m[3], k * m[4], k * m[5]); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0);
      fixes.forEach((f, i) => {
        const p = f.kind === 'missing' ? f.after : f.at, base = p ? page.read.lines[p[0]].cells[p[1]] : page.read.lines[0]?.cells[0]; if (!base) return; const s = f.kind === 'missing' ? (p ? 2.45 : -2.45) : 0, q = { ...base, x: base.x + base.u[0] * s, y: base.y + base.u[1] * s }, pts = corners(q, 1.2, 1.8);
        x.beginPath(); pts.forEach((z, j) => (j ? x.lineTo(...z) : x.moveTo(...z))); x.closePath(); if (f.kind !== 'missing') { x.globalCompositeOperation = 'multiply'; x.fillStyle = '#ffd60a'; x.fill(); x.globalCompositeOperation = 'source-over'; } x.lineWidth = (i === hot ? 6 : 2.5) * d / k; x.strokeStyle = f.kind === 'missing' && i !== hot ? '#ffd60a' : '#070707'; x.stroke();
        const [tx, ty] = pts[0], size = Math.max(15 * d / k, Math.hypot(...q.v) * 1.3); x.fillStyle = '#070707'; x.fillRect(tx, ty - size * 1.3, size * 1.2, size * 1.3); x.fillStyle = '#ffd60a'; x.font = `700 ${size}px 'Atkinson Hyperlegible Next Variable', sans-serif`; x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillText(String(i + 1), tx + size * 0.6, ty - size * 0.6);
      });
    }; draw(); const ro = new ResizeObserver(draw); ro.observe(c); return () => ro.disconnect();
  }, [im, fixes, hot]);
  return <canvas ref={cv} class="photo" style={{ aspectRatio: `${W}/${H}` }} role="img" aria-label={fixes.length ? 'Your card, with each mistake numbered' : 'Your card'} />;
}

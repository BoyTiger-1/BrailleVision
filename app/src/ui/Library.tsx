import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { allDocs, removeDoc, type Doc } from '../store';
import { A, Confirm, count, say, useTitle } from './kit';
import { Paper } from './Paper';
import { useBitmap } from './Photo';
import { viewTransform } from './view';
const day = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'long' });

/** The photo itself, moved in close enough to see the dots. */
function Tile({ doc }: { doc: Doc }) {
  const cv = useRef<HTMLCanvasElement>(null), p = doc.pages[0], im = useBitmap(p.photo);
  useEffect(() => {
    const c = cv.current; if (!c || !im) return; const { m, W, H } = viewTransform(p.read.view, p.w, p.h), first = p.read.lines[0]?.cells[0], u = first ? Math.hypot(...first.u) : W / 60;
    const draw = () => { const w = c.clientWidth, h = c.clientHeight, d = Math.min(2, devicePixelRatio || 1), k = Math.max(w / W, h / H, Math.min(15 / u, w / W * 2.4)); c.width = w * d; c.height = h * d; const x = c.getContext('2d')!, f = first ? [m[0] * first.x + m[2] * first.y + m[4], m[1] * first.x + m[3] * first.y + m[5]] : [0, 0]; const ox = Math.min(0, Math.max(w - W * k, 26 - f[0] * k)), oy = Math.min(0, Math.max(h - H * k, 34 - f[1] * k)); x.setTransform(d * k, 0, 0, d * k, d * ox, d * oy); x.transform(...m); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0); };
    draw(); const ro = new ResizeObserver(draw); ro.observe(c); return () => ro.disconnect();
  }, [im]);
  return <canvas ref={cv} aria-hidden="true" />;
}
export function Library() {
  useTitle('Library'); const [docs, set] = useState<Doc[] | null>(null), [q, setQ] = useState(''); useEffect(() => { allDocs().then(set); }, []);
  const shown = useMemo(() => docs?.filter((d) => (d.title + ' ' + d.preview).toLowerCase().includes(q.toLowerCase())) ?? [], [docs, q]);
  if (!docs) return <p class="wait">Opening</p>;
  if (!docs.length) return <div class="nothing"><Paper rows={['⠠⠽⠗⠀⠋⠌', '⠏⠁⠛⠑⠀⠛⠕⠑⠎', '⠐⠓⠲']} labels={[{ text: 'Your', row: 0, col: 0, len: 3 }, { text: 'first', row: 0, col: 4, len: 2 }, { text: 'page', row: 1, col: 0, len: 4 }, { text: 'goes', row: 1, col: 5, len: 4 }, { text: 'here.', row: 2, col: 0, len: 3 }]} max={48} say="An empty sheet" /><div class="say"><h1>Library</h1><p>Every page you read is kept here, on this device only.</p><div class="acts"><A to="/read" class="btn go">Read a page</A><A to="/read?sample=letter" class="btn">Try a sample</A></div></div></div>;
  return <div class="library"><div class="libhead"><h1>Library</h1><p>{count(docs.length, 'page')}, on this device only</p>{docs.length > 3 && <label class="find"><span class="sr">Search</span><input type="search" placeholder="Search the words" value={q} onInput={(e) => setQ(e.currentTarget.value)} /></label>}</div>
    <ul class={`table n${Math.min(4, shown.length)}`}>{shown.map((d) => <li key={d.id}><A to={d.check ? `/check/${d.id}` : `/page/${d.id}`} class="tile"><Tile doc={d} /><span class="cap2"><strong>{d.title}</strong><span>{d.preview}</span></span></A><p><span>{day(d.created)}{d.pages.length > 1 && `, ${count(d.pages.length, 'page')}`}</span><Confirm label="Delete" question={`Delete “${d.title}”?`} yes="Delete it" onYes={() => removeDoc(d.id).then(() => { set((x) => x!.filter((y) => y.id !== d.id)); say('Deleted'); })} /></p></li>)}</ul>
    {!shown.length && <p class="empty">Nothing matches “{q}”.</p>}</div>;
}

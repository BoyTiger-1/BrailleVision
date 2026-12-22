import { useEffect, useRef, useState } from 'preact/hooks';
interface G { name: string; w: number; h: number; tuning: boolean; words: [may: number, now: number, all: number]; cells: number[][]; old: number[][] }
/** Six real test photos with what each version made of them, drawn cell by cell. */
export function Gallery() {
  const [all, setAll] = useState<G[]>([]), [i, setI] = useState(0), [may, setMay] = useState(false), cv = useRef<HTMLCanvasElement>(null), g = all[i], [im, setIm] = useState<HTMLImageElement | null>(null);
  useEffect(() => { fetch('test-photos/reads.json').then((r) => r.json()).then(setAll).catch(() => {}); }, []);
  useEffect(() => { setIm(null); const x = new Image(); x.onload = () => setIm(x); x.src = `test-photos/${i + 1}.jpg`; return () => { x.onload = null; }; }, [i]);
  useEffect(() => {
    const c = cv.current; if (!c || !im || !g) return; const still = matchMedia('(prefers-reduced-motion: reduce)').matches, t0 = performance.now(); let raf = 0;
    const draw = (now: number) => {
      const w = c.clientWidth, h = c.clientHeight, d = Math.min(2, devicePixelRatio || 1), k = w / g.w; c.width = w * d; c.height = h * d; const x = c.getContext('2d')!; const oy = Math.min(0, Math.max(h - g.h * k, -(Math.min(...g.cells.map((q) => q[1])) - 60) * k)); x.setTransform(d * k, 0, 0, d * k, 0, d * oy); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0);
      const far = still ? 1 : Math.min(1, (now - t0) / 900), sorted = may ? g.old : g.cells, r = g.cells[0][2] * 0.17, dots = (cx: number, cy: number, cw: number, ch: number, bits: number, fill: string) => { x.fillStyle = fill; for (let n = 0; n < 6; n++) if (bits >> n & 1) { x.beginPath(); x.arc(cx + (n < 3 ? -1 : 1) * cw * 0.25, cy + ((n % 3) - 1) * ch * 0.34, r, 0, 7); x.fill(); } };
      const [cw, ch] = [g.cells[0][2], g.cells[0][3]];
      sorted.slice(0, Math.ceil(sorted.length * far)).forEach((q) => {
        if (may) { x.fillStyle = '#ffd60a'; x.fillRect(q[0] - cw * 0.6, q[1] - ch * 0.6, cw * 1.2, ch * 1.2); dots(q[0], q[1], cw, ch, q[2], '#070707'); return; }
        const [X, Y, a, b, want, got] = q; if (want === got) { x.fillStyle = '#070707'; x.fillRect(X - a * 0.55, Y - b * 0.55, a * 1.1, b * 1.1); dots(X, Y, a, b, got, '#fff'); }
        else if (got < 0) { x.strokeStyle = '#070707'; x.lineWidth = 3.4 / k; x.strokeRect(X - a * 0.55, Y - b * 0.55, a * 1.1, b * 1.1); x.strokeStyle = '#ffd60a'; x.lineWidth = 2 / k; x.strokeRect(X - a * 0.55, Y - b * 0.55, a * 1.1, b * 1.1); } else { x.fillStyle = '#ffd60a'; x.fillRect(X - a * 0.55, Y - b * 0.55, a * 1.1, b * 1.1); dots(X, Y, a, b, got, '#070707'); }
      }); if (far < 1) raf = requestAnimationFrame(draw);
    }; raf = requestAnimationFrame(draw); const ro = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); }); ro.observe(c); return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [im, may, g]);
  if (!g) return <div class="gallery" />; const wrong = g.cells.filter((q) => q[4] !== q[5] && q[5] >= 0).length, missed = g.cells.filter((q) => q[5] < 0).length, right = g.cells.filter((q) => q[4] === q[5]).length;
  return <div class="gallery"><canvas ref={cv} role="img" aria-label={may ? `The May version on this photo: ${g.old.length} cells reported, none of the ${g.words[2]} words right` : `This version on this photo: ${g.words[1]} of ${g.words[2]} words right, ${wrong} cells wrong, ${missed} missed`} />
    <div class="galbar"><div class="seg" role="group" aria-label="Version"><button aria-pressed={may} onClick={() => setMay(true)}>May version</button><button aria-pressed={!may} onClick={() => setMay(false)}>This version</button></div>
      <p role="status"><b>{g.words[may ? 0 : 1]}</b> of {g.words[2]} words right. {may ? `It reported ${g.old.length} cells.` : <><span><i class="k ok" />{right} cells right</span> <span><i class="k no" />{wrong} wrong</span> <span><i class="k gone" />{missed} missed</span></>}</p></div>
    <ul class="thumbs">{all.map((x, j) => <li><button aria-pressed={j === i} onClick={() => setI(j)}><img src={`test-photos/${j + 1}.jpg`} alt="" loading="lazy" /><span>{x.name}</span><small>{Math.round(100 * x.words[1] / x.words[2])}%</small></button></li>)}</ul></div>;
}

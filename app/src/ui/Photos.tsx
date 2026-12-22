import { useState } from 'preact/hooks';
interface P { w: number; r: number; c: number; k: number; dev: boolean }
const share = (p: P) => p.r / Math.max(1, p.w);
/** One bar per test photo: the share of its words read correctly, best first. */
export function Photos({ pages, title }: { pages: P[]; title: string }) {
  const ps = [...pages].sort((a, b) => share(b) - share(a)), [at, set] = useState<number | null>(null), W = 600, H = 220, step = W / ps.length, p = at === null ? null : ps[at];
  return <figure class="photos"><h3>{title}</h3>
    <div class="plot" onPointerLeave={() => set(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Words read correctly in each of ${ps.length} photos. Best ${Math.round(100 * share(ps[0]))}%, middle ${Math.round(100 * share(ps[ps.length >> 1]))}%, worst ${Math.round(100 * share(ps[ps.length - 1]))}%. The table below has every photo.`}>
        {[0, 0.5, 1].map((v) => <line x1={0} x2={W} y1={H - v * H} y2={H - v * H} class="grid" vector-effect="non-scaling-stroke" />)}
        {ps.map((q, i) => <g onPointerEnter={() => set(i)} class={i === at ? 'on' : ''}><rect x={i * step} width={step} y={0} height={H} class="hit" /><rect x={i * step + step * 0.2} width={step * 0.6} y={H - Math.max(1.5, share(q) * H)} height={Math.max(1.5, share(q) * H)} class="bar" /></g>)}
      </svg><span class="ax" style={{ top: 0 }}>100%</span><span class="ax" style={{ top: '50%' }}>50%</span>
    </div>
    <figcaption>{p ? `${p.r} of ${p.w} words, ${p.k} of ${p.c} cells` : 'Best photo to worst'}</figcaption></figure>;
}

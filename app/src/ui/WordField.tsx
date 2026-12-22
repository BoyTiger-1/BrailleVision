import { useEffect, useRef, useState } from 'preact/hooks';
/** One dot per word on the test photos: solid when read correctly, hollow when not. */
export function WordField({ old, now, total }: { old: number; now: number; total: number }) {
  const cv = useRef<HTMLCanvasElement>(null), [which, set] = useState<'May' | 'now'>('now'), shown = useRef(old);
  useEffect(() => {
    const c = cv.current!, still = matchMedia('(prefers-reduced-motion: reduce)').matches; let raf = 0, from = shown.current, t0 = 0, seen = false; const to = which === 'now' ? now : old;
    const draw = () => {
      const w = c.clientWidth, h = c.clientHeight, d = Math.min(2, devicePixelRatio || 1); c.width = w * d; c.height = h * d; const x = c.getContext('2d')!; x.scale(d, d);
      let cols = Math.max(20, Math.ceil(Math.sqrt(total * w / h))); while (Math.ceil(total / cols) * w / cols > h) cols++; const s = w / cols; x.fillStyle = x.strokeStyle = '#070707'; x.lineWidth = Math.max(0.7, s * 0.05);
      // walk in a fixed shuffled order, so misses are spread out rather than piled at the end
      for (let i = 0; i < total; i++) { const k = (i * 1471) % total, X = (i % cols + 0.5) * s, Y = (Math.floor(i / cols) + 0.5) * s; x.beginPath(); x.arc(X, Y, s * (k < shown.current ? 0.36 : 0.12), 0, 7); x.fill(); }
    };
    const step = (t: number) => { t0 ||= t; const k = still ? 1 : Math.min(1, (t - t0) / 1000), e = 1 - (1 - k) ** 3; shown.current = Math.round(from + (to - from) * e); draw(); if (k < 1) raf = requestAnimationFrame(step); };
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting && !seen) { seen = true; raf = requestAnimationFrame(step); } }, { threshold: 0.25 }); io.observe(c);
    draw(); const ro = new ResizeObserver(draw); ro.observe(c); return () => { io.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); };
  }, [which, now, old, total]);
  const n = which === 'now' ? now : old;
  return <figure class="field"><canvas ref={cv} role="img" aria-label={`${total} dots, one for each word. ${n} are solid, meaning read correctly.`} />
    <figcaption><div class="seg" role="group" aria-label="Version">{(['May', 'now'] as const).map((v) => <button aria-pressed={which === v} onClick={() => set(v)}>{v === 'May' ? 'May version' : 'This version'}</button>)}</div><p><b>{n.toLocaleString('en')}</b> of {total.toLocaleString('en')} words</p></figcaption></figure>;
}

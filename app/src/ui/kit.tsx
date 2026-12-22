import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

export const go = (path: string) => { location.hash = '#' + path; };
export function A({ to, children, ...p }: { to: string; children: ComponentChildren; class?: string; 'aria-label'?: string; 'aria-current'?: 'page' }) { return <a href={'#' + to} {...p}>{children}</a>; }

/** One message area for the whole app, read out by screen readers and shown briefly on screen. */
let post: (m: string, seen: boolean) => void = () => {};
/** Pass seen = false when the screen already shows the same thing. */
export const say = (m: string, seen = true) => post(m, seen);
export function Announcer() {
  const [m, set] = useState(''); const [show, setShow] = useState(false);
  useEffect(() => { let t = 0; post = (x, seen) => { set(''); requestAnimationFrame(() => set(x)); setShow(seen); clearTimeout(t); t = window.setTimeout(() => setShow(false), 4000); }; }, []);
  return <div class={`toast${show && m ? ' on' : ''}`}><p role="status" aria-live="polite">{m}</p></div>;
}

/** A braille cell drawn with round dots. Hidden from assistive tech: the text around it says what it is. */
export function CellGlyph({ dots, empty = true }: { dots: number; empty?: boolean }) {
  return <svg class="cell" viewBox="0 0 20 30" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map((k) => { const on = dots >> k & 1; return on || empty ? <circle cx={5 + 10 * Math.floor(k / 3)} cy={5 + 10 * (k % 3)} r={on ? 3.6 : 1.1} class={on ? 'on' : 'off'} /> : null; })}</svg>;
}
export function Braille({ text }: { text: string }) { return <span class="braille" aria-hidden="true">{[...text].map((c) => (c === '\n' ? <br /> : <CellGlyph dots={c.charCodeAt(0) - 0x2800} empty={false} />))}</span>; }

export function useTitle(t: string) { useEffect(() => { document.title = t === 'BrailleVision' ? t : `${t} · BrailleVision`; }, [t]); }

/** Confirmation that works with a keyboard and does not use window.confirm. */
export function Confirm({ label, question, yes, onYes }: { label: string; question: string; yes: string; onYes: () => void }) {
  const [open, set] = useState(false); const no = useRef<HTMLButtonElement>(null), first = useRef<HTMLButtonElement>(null), was = useRef(false);
  useEffect(() => { if (open) no.current?.focus(); else if (was.current) first.current?.focus(); was.current = open; }, [open]);
  if (!open) return <button ref={first} class="link" onClick={() => set(true)}>{label}</button>;
  return <span role="group" aria-label={question} class="confirm" onKeyDown={(e) => { if (e.key === 'Escape') set(false); }}><span>{question}</span><button class="link" onClick={() => { set(false); onYes(); }}>{yes}</button><button class="link" ref={no} onClick={() => set(false)}>Keep</button></span>;
}
export const count = (n: number, one: string, many = one + 's') => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;

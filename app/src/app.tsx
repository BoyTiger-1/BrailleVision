import { flushSync, lazy, Suspense } from 'preact/compat';
import { useEffect, useRef, useState } from 'preact/hooks';
import { A, Announcer } from './ui/kit';
import { Home } from './ui/Home';

const Read = lazy(() => import('./ui/Read').then((m) => ({ default: m.Read })));
const PageView = lazy(() => import('./ui/PageView').then((m) => ({ default: m.PageView })));
const Library = lazy(() => import('./ui/Library').then((m) => ({ default: m.Library })));
const Write = lazy(() => import('./ui/Write').then((m) => ({ default: m.Write })));
const Accuracy = lazy(() => import('./ui/Accuracy').then((m) => ({ default: m.Accuracy })));
const Learn = lazy(() => import('./ui/Learn').then((m) => ({ default: m.Learn })));
const Punch = lazy(() => import('./ui/Punch').then((m) => ({ default: m.Punch })));
const CheckCard = lazy(() => import('./ui/Check').then((m) => ({ default: m.CheckCard })));
const Shared = lazy(() => import('./ui/Shared').then((m) => ({ default: m.Shared })));
const Settings = lazy(() => import('./ui/Settings').then((m) => ({ default: m.SettingsPage })));

const NAV = [['/read', 'Read', ' a page'], ['/write', 'Write', ' back'], ['/learn', 'Learn', ''], ['/library', 'Library', ''], ['/accuracy', 'Accuracy', ''], ['/settings', 'Settings', '']] as const;
const route = () => location.hash.replace(/^#/, '') || '/';

export function App() {
  const [path, set] = useState(route); const main = useRef<HTMLElement>(null), first = useRef(true), seen = useRef(path);
  useEffect(() => { const f = () => { if (location.hash === '#main') return; const to = route(), d = document as Document & { startViewTransition?: (f: () => void) => unknown }; if (to === seen.current) return; seen.current = to; if (d.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) d.startViewTransition(() => flushSync(() => set(to))); else set(to); }; addEventListener('hashchange', f); f(); return () => removeEventListener('hashchange', f); }, []);
  const section = path.split('?')[0].split('/')[1] ?? '';
  // Move focus to the new view, so keyboard and screen reader users start at its top.
  useEffect(() => { if (first.current) { first.current = false; return; } window.scrollTo(0, 0); main.current?.focus({ preventScroll: true }); }, [path]);
  const q = new URLSearchParams(path.split('?')[1] ?? ''), id = path.split('?')[0].split('/')[2] ?? '';
  return <>
    <a class="skip" href="#main" onClick={(e) => { e.preventDefault(); main.current?.focus(); }}>Skip to content</a>
    <header class={`top${section === '' ? ' over' : ''}`}>
      <A to="/" class="brand" aria-label="BrailleVision, home">BrailleVision</A>
      <nav aria-label="Main">{NAV.map(([to, label, rest]) => <A to={to} aria-current={path.startsWith(to) || (to === '/library' && (section === 'page' || section === 'check')) || (to === '/write' && section === 'punch') ? 'page' : undefined}>{label}{rest && <span class="rest">{rest}</span>}</A>)}</nav>
    </header>
    <main id="main" ref={main} tabIndex={-1}>
      <Suspense fallback={<p class="wait">Loading</p>}>
        {section === '' ? <Home /> : section === 'read' ? <Read key={path} into={q.get('into') ?? ''} sample={q.get('sample') ?? ''} check={q.has('check')} /> : section === 'page' ? <PageView key={id} id={id} start={Number(q.get('p') ?? 0)} />
          : section === 'learn' ? <Learn key={id} id={id} /> : section === 'punch' ? <Punch /> : section === 'check' ? <CheckCard key={id} id={id} /> : section === 's' ? <Shared key={id} data={id} /> : section === 'library' ? <Library /> : section === 'write' ? <Write reply={q.get('reply') ?? ''} /> : section === 'accuracy' ? <Accuracy /> : section === 'settings' ? <Settings />
          : <div class="pagehead"><h1>Nothing here</h1><p><A to="/">Go to the start page</A></p></div>}
      </Suspense>
    </main>
    <Announcer />
  </>;
}

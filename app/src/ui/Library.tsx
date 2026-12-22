import { useEffect, useMemo, useState } from 'preact/hooks';
import { allDocs, removeDoc, type Doc } from '../store';
import { A, Confirm, count, say, useTitle } from './kit';
const day = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
export function Library() {
  useTitle('Library'); const [docs, set] = useState<Doc[] | null>(null), [q, setQ] = useState(''); useEffect(() => { allDocs().then(set); }, []);
  const shown = useMemo(() => docs?.filter((d) => (d.title + ' ' + d.preview).toLowerCase().includes(q.toLowerCase())) ?? [], [docs, q]);
  return <div><div class="pagehead"><h1>Library</h1>{docs && docs.length > 3 && <label class="find"><span class="sr">Search</span><input type="search" placeholder="Search" value={q} onInput={(e) => setQ(e.currentTarget.value)} /></label>}</div>
    {docs?.length === 0 && <div class="empty"><p>Pages you read are kept here, on this device only.</p><A to="/read" class="btn go">Read a page</A></div>}
    <ul class="shelf">{shown.map((d) => <li key={d.id}><A to={`/page/${d.id}`}><strong>{d.title}</strong><span>{d.preview}</span></A><p>{day(d.created)}<br />{count(d.pages.length, 'page')}<br /><Confirm label="Delete" question={`Delete “${d.title}”?`} yes="Delete it" onYes={() => removeDoc(d.id).then(() => { set((x) => x!.filter((y) => y.id !== d.id)); say('Deleted'); })} /></p></li>)}</ul>
    {docs && docs.length > 0 && !shown.length && <p class="empty">Nothing matches “{q}”.</p>}</div>;
}

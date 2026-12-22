import { useTitle } from './kit';
import { WordField } from './WordField';
import r from '../results.json';
const pc = (x: number, d = 1) => (100 * x).toFixed(d) + '%';
export function Accuracy() {
  useTitle('Accuracy');
  return <div class="about"><div class="pagehead"><h1>How well it reads</h1></div>
    <div class="fieldwrap"><WordField old={r.old.words} now={r.new.words} total={r.words} /></div>
    <p>Placeholder until the second model is scored. {pc(r.new.f1)}</p>
  </div>;
}

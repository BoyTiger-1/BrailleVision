// Writes src/ui/note.json: the landing page letter in contracted UEB, straight from liblouis.
import fs from 'node:fs';
import { loadLouis } from '../benchmark/lib';
const L = loadLouis();
const words = (s: string) => { const t = s.split(' '), b = L.toBraille(s, 2).text.split('\u2800'); if (t.length !== b.length) throw new Error('word counts differ'); return t.map((w, i) => [w, b[i]]); };
fs.writeFileSync(new URL('../src/ui/note.json', import.meta.url), JSON.stringify({
  front: words('Dad, I got the part! Come and see me Friday? I get to fly. Love, Maya'),
  back: words('P.S. The wires are very safe. I asked twice. Bring Grandma and some tissues.'),
}, null, 1));

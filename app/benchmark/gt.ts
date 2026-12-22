// Writes the labelled test photos (cells, lines, words) to gt.json for old_version.py.
import fs from 'node:fs';
import path from 'node:path';
import { DATA, list, loadPage } from './lib';
fs.writeFileSync(path.join(DATA, 'gt.json'), JSON.stringify(await Promise.all(list('uploaded', 'test').map((r) => loadPage('uploaded', r)))));

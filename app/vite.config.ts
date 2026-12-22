import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import preact from '@preact/preset-vite';
import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';

/** Writes dist/sw.js with every built file in its offline list. Sample photos load on demand. */
function offline(): Plugin {
  return {
    name: 'offline', apply: 'build', closeBundle() {
      const out = path.resolve('dist'), walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(path.join(d, f.name)) : [path.join(d, f.name)]));
      const files = walk(out).map((f) => './' + path.relative(out, f).split(path.sep).join('/')).filter((f) => !/sw\.js$|\.map$|samples\/|test-photos\/|LICENSE|package\.json|\.nojekyll|latin-ext/.test(f)).sort();
      const h = crypto.createHash('sha1'); for (const f of files) h.update(f).update(fs.readFileSync(path.join(out, f)));
      fs.writeFileSync(path.join(out, 'sw.js'), fs.readFileSync('scripts/sw.template.js', 'utf8').replace('__VERSION__', 'bv-' + h.digest('hex').slice(0, 10)).replace('__FILES__', JSON.stringify(files)));
      fs.writeFileSync(path.join(out, '.nojekyll'), '');
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [preact(), offline()],
  worker: { format: 'es' },
  build: { target: 'es2022', assetsInlineLimit: 0 },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60000, hookTimeout: 60000, fileParallelism: false, maxWorkers: 1 },
});

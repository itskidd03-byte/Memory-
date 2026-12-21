import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

// APP_BASE lets the GitHub Pages build live under /Memory-/ while the default stays '/'.
const BASE = (process.env.APP_BASE || '/').replace(/\/?$/, '/');
const OUT_DIR = process.env.BUILD_OUT_DIR || 'dist';
const withBase = (p) => `${BASE.replace(/\/+$/, '')}${p}`;

/** Write dist/sw.js with the exact built file list, so browser installs work offline. */
function offlineWorker() {
  return {
    name: 'haunte-offline-worker',
    apply: 'build',
    closeBundle() {
      const all = [];
      const walk = (dir) => {
        for (const name of readdirSync(dir)) {
          const p = join(dir, name);
          if (statSync(p).isDirectory()) walk(p);
          else all.push('/' + relative(OUT_DIR, p).split(sep).join('/'));
        }
      };
      walk(OUT_DIR);
      const shell = all
        .filter((f) => f !== '/sw.js' && f !== '/update.json' && !f.startsWith('/updates/') && !f.startsWith('/audio/'))
        .map(withBase);
      const audio = all.filter((f) => f.startsWith('/audio/')).map(withBase);
      const hash = createHash('sha256');
      for (const f of [...all].sort()) {
        hash.update(f);
        hash.update(readFileSync(join(OUT_DIR, f.slice(1))));
      }
      const version = hash.digest('hex').slice(0, 10);
      const sw = readFileSync('src/sw.template.js', 'utf8')
        .replace('__VERSION__', version)
        .replace('__BASE__', JSON.stringify(BASE))
        .replace('__SHELL__', JSON.stringify(shell))
        .replace('__AUDIO__', JSON.stringify(audio));
      writeFileSync(join(OUT_DIR, 'sw.js'), sw);
    }
  };
}

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));

export default defineConfig({
  base: BASE,
  build: { outDir: OUT_DIR },
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [offlineWorker()]
});

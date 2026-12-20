import { build } from 'esbuild';
import { copyFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const path = name => fileURLToPath(new URL('../' + name, import.meta.url));
await mkdir(path('_output/'), { recursive: true });
await build({
  entryPoints: [path('src/main.mjs')], bundle: true, minify: true, format: 'iife',
  platform: 'browser', target: ['es2022'], outfile: path('_output/game.js'),
  legalComments: 'inline', logLevel: 'info'
});
await Promise.all([
  copyFile(path('src/index.html'), path('_output/index.html')),
  copyFile(path('src/styles.css'), path('_output/styles.css')),
  copyFile(path('node_modules/three/LICENSE'), path('_output/THREE-LICENSE.txt'))
]);

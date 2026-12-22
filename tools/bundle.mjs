import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { root } from './project.mjs';

export const source = file => readFile(join(root, file), 'utf8');

export async function javascript() {
  const bundle = await build({
    absWorkingDir: root,
    entryPoints: ['src/main.js'],
    bundle: true,
    write: false,
    format: 'iife',
    target: 'es2022',
    legalComments: 'inline',
    minify: true
  });
  return bundle.outputFiles[0].text;
}

async function licenses() {
  const notices = ['assets/OFL.txt', 'node_modules/markdown-it/LICENSE',
    'node_modules/entities/LICENSE', 'node_modules/linkify-it/LICENSE', 'node_modules/mdurl/LICENSE',
    'node_modules/punycode.js/LICENSE-MIT.txt', 'node_modules/uc.micro/LICENSE.txt'];
  return (await Promise.all(notices.map(source))).join('\n\n');
}

export async function standalone(files) {
  const [shell, style, script, license, regular, bold] = await Promise.all([
    source('index.html'), source('src/style.css'), javascript(), licenses(),
    readFile(join(root, 'assets/Rfi-400.woff'), 'base64'),
    readFile(join(root, 'assets/Rfi-700.woff'), 'base64')
  ]);
  const css = style.replace('../assets/Rfi-400.woff', 'data:font/woff;base64,' + regular)
    .replace('../assets/Rfi-700.woff', 'data:font/woff;base64,' + bold);
  const data = JSON.stringify(files).replaceAll('<', '\\u003c');
  return shell
    .replace('<link rel="stylesheet" href="src/style.css">', () => '<style>' + css + '</style>\n<!-- ' + license + '-->')
    .replace('<script defer src="app.js"></script>', () =>
      '<script type="application/json" id="content-data">' + data + '</script>\n<script>' + script + '</script>');
}

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { validPath } from '../src/content.js';
import { javascript, source } from './bundle.mjs';
import { root, readSource } from './project.mjs';

export function devServer(directory = root) {
  return createServer(async (request, response) => {
    function send(data, type, status = 200) {
      response.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
      response.end(data);
    }
    try {
      const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      if (path === '/' || path === '/index.html') return send(await source('index.html'), 'text/html; charset=utf-8');
      if (path === '/app.js') return send(await javascript(), 'text/javascript; charset=utf-8');
      if (path === '/src/style.css') return send(await source('src/style.css'), 'text/css; charset=utf-8');
      if (/^\/assets\/Rfi-(400|700)\.woff$/.test(path)) {
        return send(await readFile(join(root, path)), 'font/woff');
      }
      if (path.startsWith('/content/')) {
        const file = path.slice('/content/'.length);
        if (file === 'manifest.json' || validPath(file)) {
          return send(await readSource(directory, file), 'text/plain; charset=utf-8');
        }
      }
      send('Not found', 'text/plain', 404);
    } catch (error) {
      send(error.message, 'text/plain; charset=utf-8', error.code === 'ENOENT' ? 404 : 500);
    }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = devServer();
  server.listen(Number(process.env.PORT || 4173), '127.0.0.1', () => {
    console.log('http://127.0.0.1:' + server.address().port);
  });
}

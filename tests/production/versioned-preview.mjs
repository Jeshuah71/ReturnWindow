import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { preview } from 'vite';

const index = await readFile('dist/index.html', 'utf8');
const worker = await readFile('dist/sw.js', 'utf8');
const nextIndex = index.replace('<title>ReturnWindow</title>', '<title>ReturnWindow updated</title>');
const revision = createHash('md5').update(nextIndex).digest('hex');
const nextWorker = worker.replace(/(url:"index\.html",revision:")[a-f0-9]+/, `$1${revision}`);
if (nextIndex === index || nextWorker === worker) throw new Error('The update fixture must change the shell and its revision.');

let updated = false;
await preview({
  preview: { host: '127.0.0.1', port: 4180, strictPort: true },
  plugins: [{
    name: 'serve-versioned-production-fixture',
    configurePreviewServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = new URL(request.url, 'http://127.0.0.1').pathname;
        if (path === '/__test_release' && request.method === 'POST') {
          updated = true;
          response.writeHead(204).end();
        } else if (updated && ['/', '/index.html', '/sw.js'].includes(path)) {
          const script = path === '/sw.js';
          response.writeHead(200, {
            ...server.config.preview.headers,
            'Content-Type': script ? 'text/javascript' : 'text/html',
            'Cache-Control': 'no-store',
          }).end(script ? nextWorker : nextIndex);
        } else {
          next();
        }
      });
    },
  }],
});

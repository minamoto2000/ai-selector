import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const files = new Map([
  ['/', ['index.html', 'text/html']],
  ['/style.css', ['style.css', 'text/css']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/selector.js', ['selector.js', 'text/javascript']],
  ['/data/recommendations.json', ['data/recommendations.json', 'application/json']],
]);

createServer(async (request, response) => {
  const file = files.get(new URL(request.url, 'http://localhost').pathname);
  if (!file) { response.writeHead(404).end(); return; }
  const [name, contentType] = file;
  try {
    const content = await readFile(new URL(`../site/${name}`, import.meta.url));
    response.writeHead(200, {'Content-Type': `${contentType}; charset=utf-8`, 'Cache-Control':'no-store'}).end(content);
  } catch {
    response.writeHead(500).end();
  }
}).listen(4173, '127.0.0.1', () => console.log('http://127.0.0.1:4173/'));

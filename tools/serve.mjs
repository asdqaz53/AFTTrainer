// 저장소 루트를 http://localhost:4173/AFTTrainer/ 로 제공한다 (GitHub Pages 하위 경로 흉내).
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PREFIX = '/AFTTrainer/';
const PORT = Number(process.env.PORT || 4173);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
};

export function resolveRequest(urlPath) {
  const path = decodeURIComponent(urlPath.split('?')[0]);
  if (!path.startsWith(PREFIX)) return null;
  let rel = path.slice(PREFIX.length) || 'index.html';
  if (rel.endsWith('/')) rel += 'index.html';
  const full = normalize(join(ROOT, rel));
  if (full !== ROOT && !full.startsWith(ROOT + sep)) return null;
  if (full.includes(sep + 'node_modules' + sep) || full.includes(sep + '.git' + sep)) return null;
  return full;
}

const server = createServer(async (req, res) => {
  const file = resolveRequest(req.url || '/');
  if (!file) { res.writeHead(404); res.end('not found'); return; }
  try {
    const s = await stat(file);
    if (!s.isFile()) throw new Error('not file');
    const body = await readFile(file);
    res.writeHead(200, {
      'Content-Type': TYPES[extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(body);
  } catch {
    res.writeHead(404); res.end('not found');
  }
});

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  server.listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${PORT}${PREFIX}`));
}

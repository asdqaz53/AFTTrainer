// 서비스 워커 캐시 버전과 파일 목록을 앱 파일 해시로 만든다 (설계 10, X-07, X-11).
// 실행: npm run stamp   → sw.js의 // STAMP-BEGIN ~ // STAMP-END 사이를 다시 쓴다.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DEFAULT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const TOP = ['index.html', 'manifest.webmanifest'];
const DIRS = ['src', 'icons', 'sounds'];

function walk(root, dir) {
  const full = join(root, dir);
  if (!existsSync(full)) return [];
  return readdirSync(full).sort().flatMap((n) => {
    const p = `${dir}/${n}`;
    return statSync(join(root, p)).isDirectory() ? walk(root, p) : [p];
  });
}

export function computeStamp(root = ROOT_DEFAULT, { override = {} } = {}) {
  const rel = [...TOP, ...DIRS.flatMap((d) => walk(root, d))];
  const h = createHash('sha256');
  for (const f of rel) {
    const content = override[f] !== undefined ? Buffer.from(override[f]) : readFileSync(join(root, f));
    h.update(f).update('\0').update(createHash('sha256').update(content).digest('hex')).update('\n');
  }
  return { version: h.digest('hex').slice(0, 12), files: ['./', ...rel.map((f) => `./${f}`)] };
}

export function readStamp(swText) {
  const v = /const VERSION = '([^']*)';/.exec(swText);
  const f = /const FILES = (\[[\s\S]*?\]);/.exec(swText);
  return { version: v ? v[1] : null, files: f ? JSON.parse(f[1]) : [] };
}

export function writeStamp(swText, { version, files }) {
  const block = `// STAMP-BEGIN (npm run stamp가 쓴다. 직접 고치지 않는다)\nconst VERSION = '${version}';\nconst FILES = ${JSON.stringify(files, null, 1)};\n// STAMP-END`;
  return swText.replace(/\/\/ STAMP-BEGIN[\s\S]*?\/\/ STAMP-END/, block);
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const swPath = join(ROOT_DEFAULT, 'sw.js');
  const stamp = computeStamp(ROOT_DEFAULT);
  writeFileSync(swPath, writeStamp(readFileSync(swPath, 'utf8'), stamp));
  console.log(`stamp ${stamp.version}, ${stamp.files.length} files`);
}

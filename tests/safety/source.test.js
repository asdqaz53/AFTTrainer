import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
function walk(dir, exts) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p, exts));
    else if (exts.some((e) => name.endsWith(e))) out.push(p);
  }
  return out;
}
const rel = (p) => relative(ROOT, p).replace(/\\/g, '/');
// 같은 출처의 앱 데이터만 읽는 파일 (상대 경로만 허용)
const NETWORK_ALLOWED = ['sw.js', 'src/ui/loaddata.js'];

describe('source guards', () => {
  it('X-05 네트워크 API는 서비스 워커와 데이터 로더 밖에 없다', () => {
    const files = [...walk(join(ROOT, 'src'), ['.js']), ...(existsSync(join(ROOT, 'sw.js')) ? [join(ROOT, 'sw.js')] : [])];
    const bad = [];
    for (const f of files) {
      const text = readFileSync(f, 'utf8');
      if (/\b(fetch|XMLHttpRequest|WebSocket|sendBeacon|EventSource)\b/.test(text) && !NETWORK_ALLOWED.includes(rel(f))) bad.push(rel(f));
      if (/https?:\/\//.test(text.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, '').replace(/https:\/\/www\.youtube\.com\/results/g, ''))) bad.push(`${rel(f)} (외부 주소)`);
    }
    expect(bad).toEqual([]);
    const loader = join(ROOT, 'src/ui/loaddata.js');
    if (existsSync(loader)) {
      const t = readFileSync(loader, 'utf8');
      for (const m of t.matchAll(/fetch\(([^)]*)\)/g)) expect(m[1], 'fetch 인자는 상대 경로 변수').not.toMatch(/https?:|\/\//);
    }
  });

  it('X-06 index.html에 CSP가 있고 외부 주소가 없다', () => {
    const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
    const csp = /<meta[^>]+http-equiv=["']Content-Security-Policy["'][^>]+content="([^"]+)"/i.exec(html);
    expect(csp, 'CSP meta 태그').toBeTruthy();
    expect(csp[1]).toContain("default-src 'self'");
    expect(csp[1]).toContain("script-src 'self'");
    expect(csp[1]).not.toMatch(/unsafe-inline|unsafe-eval|https?:/);
    expect(html).not.toMatch(/(src|href)=["']https?:\/\//i);
    expect(html).not.toMatch(/(src|href)=["']\//); // 절대 경로 금지 (하위 경로 배포, E-13)
    expect(html).toMatch(/<html lang="ko" data-theme="dark">/);
    const manifest = JSON.parse(readFileSync(join(ROOT, 'manifest.webmanifest'), 'utf8'));
    expect(manifest.start_url).toBe('./');
    expect(manifest.scope).toBe('./');
    for (const i of manifest.icons) expect(i.src).not.toMatch(/^\/|https?:/);
  });

  it('X-08 src/core는 window·document·indexedDB·Date.now·Math.random을 쓰지 않는다', () => {
    const bad = [];
    for (const f of walk(join(ROOT, 'src/core'), ['.js'])) {
      const code = readFileSync(f, 'utf8').replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
      if (/\b(window|document|indexedDB|navigator|localStorage)\b|Date\.now|Math\.random|new Date\(\)/.test(code)) bad.push(rel(f));
    }
    expect(bad).toEqual([]);
  });

  it('X-10 커밋되는 fixture의 체중·키 값은 가짜 표시가 있다', () => {
    const bad = [];
    for (const f of walk(join(ROOT, 'tests/fixtures'), ['.json', '.js'])) {
      const text = readFileSync(f, 'utf8');
      if (/heightCm|weightKg/.test(text) && !/["']?fake["']?\s*:\s*true/.test(text)) bad.push(rel(f));
    }
    expect(bad).toEqual([]);
  });
});

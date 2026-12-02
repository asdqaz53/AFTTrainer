import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeStamp, readStamp } from '../../tools/stamp.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const walk = (dir) => readdirSync(join(ROOT, dir)).flatMap((n) => {
  const p = `${dir}/${n}`;
  return statSync(join(ROOT, p)).isDirectory() ? walk(p) : [p];
});

describe('service worker stamp', () => {
  it('X-07 캐시 목록에 src·data의 모든 파일, 아이콘, 소리, 껍데기가 있다', () => {
    const { files } = readStamp(readFileSync(join(ROOT, 'sw.js'), 'utf8'));
    for (const f of [...walk('src'), ...walk('icons'), ...walk('sounds')]) expect(files, f).toContain(`./${f}`);
    for (const f of ['./', './index.html', './manifest.webmanifest']) expect(files).toContain(f);
    expect(files.some((f) => f.startsWith('./tools/') || f.startsWith('./tests/') || f.startsWith('./docs/'))).toBe(false);
  });

  it('X-11 sw.js 스탬프가 지금 파일 해시와 같다 (다르면 npm run stamp)', () => {
    const now = computeStamp(ROOT);
    const inFile = readStamp(readFileSync(join(ROOT, 'sw.js'), 'utf8'));
    expect(inFile.version).toBe(now.version);
    expect(inFile.files).toEqual(now.files);
  });

  it('X-11b 파일 한 바이트만 바뀌어도 버전이 바뀐다', () => {
    const a = computeStamp(ROOT);
    const b = computeStamp(ROOT, { override: { 'src/version.js': 'export const VERSION = "9.9.9";\n' } });
    expect(a.version).not.toBe(b.version);
    expect(a.version).toMatch(/^[0-9a-f]{12}$/);
  });
});

describe('service worker behaviour', () => {
  it('X-07b 설치 때 HTTP 캐시를 건너뛰고 새 파일을 받는다, 알림을 누르면 앱으로', () => {
    const sw = readFileSync(join(ROOT, 'sw.js'), 'utf8');
    expect(sw).toMatch(/cache: 'reload'/);
    expect(sw).toMatch(/notificationclick/);
  });
});

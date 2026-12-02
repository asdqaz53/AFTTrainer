// 알림음 3개를 코드로 만든다 (외부 소리 파일을 받지 않는다). 실행: node tools/make-sounds.mjs
import { mkdirSync, writeFileSync } from 'node:fs';

const RATE = 22050;

export function tone(specs) {
  // specs: [{hz, sec}] 이어 붙이기. 앞뒤 10ms 페이드로 딸깍 소리를 없앤다
  const samples = [];
  for (const { hz, sec, gap = 0 } of specs) {
    const n = Math.round(sec * RATE);
    const fade = Math.round(0.01 * RATE);
    for (let i = 0; i < n; i++) {
      const env = Math.min(1, i / fade, (n - 1 - i) / fade);
      samples.push(Math.round(Math.sin((2 * Math.PI * hz * i) / RATE) * env * 0.6 * 32767));
    }
    for (let i = 0; i < Math.round(gap * RATE); i++) samples.push(0);
  }
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((s, i) => data.writeInt16LE(s, i * 2));
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

const dir = new URL('../sounds/', import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL('beep-1.wav', dir), tone([{ hz: 880, sec: 0.25 }]));
writeFileSync(new URL('beep-2.wav', dir), tone([{ hz: 660, sec: 0.18, gap: 0.06 }, { hz: 880, sec: 0.18 }]));
writeFileSync(new URL('beep-3.wav', dir), tone([{ hz: 1320, sec: 0.15, gap: 0.05 }, { hz: 1320, sec: 0.15, gap: 0.05 }, { hz: 1320, sec: 0.2 }]));
console.log('sounds written');

import { describe, it, expect } from 'vitest';
import { remainingSec, currentSegment } from '../../src/core/timer.js';

describe('timer', () => {
  it('U-06 남은 시간은 벽시계 기준, 0 아래로 안 내려감, 구간 건너뛰기', () => {
    expect(remainingSec({ startedAt: 0, durationSec: 90 }, 30_000)).toBe(60);
    expect(remainingSec({ startedAt: 0, durationSec: 90 }, 30_400)).toBe(60);
    expect(remainingSec({ startedAt: 0, durationSec: 90 }, 5 * 60 * 1000)).toBe(0);
    expect(currentSegment([{ sec: 60 }, { sec: 120 }, { sec: 60 }], 0, 200_000)).toEqual({ index: 2, remainingSec: 40, done: false });
    expect(currentSegment([{ sec: 60 }, { sec: 120 }, { sec: 60 }], 0, 0)).toEqual({ index: 0, remainingSec: 60, done: false });
    expect(currentSegment([{ sec: 60 }, { sec: 120 }, { sec: 60 }], 0, 60_000)).toEqual({ index: 1, remainingSec: 120, done: false });
    expect(currentSegment([{ sec: 60 }, { sec: 120 }, { sec: 60 }], 0, 999_000)).toEqual({ index: 2, remainingSec: 0, done: true });
  });
});

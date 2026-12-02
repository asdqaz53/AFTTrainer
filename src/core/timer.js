// 타이머는 벽시계 기준이다. 앱이 뒤에 있다가 돌아와도 남은 시간이 맞다 (U-06).

export function remainingSec({ startedAt, durationSec }, nowMs) {
  const left = durationSec - (nowMs - startedAt) / 1000;
  return left > 0 ? Math.ceil(left - 1e-9) : 0;
}

export function currentSegment(segments, startedAt, nowMs) {
  let elapsed = Math.max(0, (nowMs - startedAt) / 1000);
  for (let i = 0; i < segments.length; i++) {
    if (elapsed < segments[i].sec) {
      return { index: i, remainingSec: Math.ceil(segments[i].sec - elapsed - 1e-9), done: false };
    }
    elapsed -= segments[i].sec;
  }
  return { index: Math.max(0, segments.length - 1), remainingSec: 0, done: true };
}

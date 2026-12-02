// 운동 중 화면 꺼짐 방지 (설계 8.4). 지원하지 않거나 거부되면 조용히 빠진다 (E-11)
export function holdWakeLock(ctx) {
  let lock = null;
  let active = true;
  const want = async () => {
    if (!active || !ctx.settings.wakeLock || !navigator.wakeLock || document.visibilityState !== 'visible') return;
    try {
      const l = await navigator.wakeLock.request('screen');
      // 기다리는 사이 화면을 떠났으면 바로 놓는다
      if (!active) { l.release(); return; }
      lock = l;
    } catch { lock = null; }
  };
  const onVis = () => { if (document.visibilityState === 'visible') want(); };
  document.addEventListener('visibilitychange', onVis);
  want();
  return () => {
    active = false;
    document.removeEventListener('visibilitychange', onVis);
    if (lock) { try { lock.release(); } catch { /* 무시 */ } lock = null; }
  };
}

// 설정 기본값 (설계 5.7, 8.6). 진동은 기본 끔, 알림은 소리 + 팝업
export const DEFAULT_SETTINGS = {
  schemaVersion: 1, id: 'app', lastBackupAt: null, firstUseAt: null, theme: 'dark', restSecDefault: null,
  alertSound: 'beep-1', alertVolume: 1, voiceGuide: false, systemNotify: true, vibration: false, wakeLock: true,
  reducedMotion: false, appVersionSeen: null, splitScreenTipShown: false,
};

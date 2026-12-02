// 테스트용 가짜 데이터 한 벌 (모든 저장소 종류를 포함, B-09)
export function sampleDump() {
  return {
    profile: {
      schemaVersion: 1, id: 'me', fake: true, heightCm: 175, birthYear: 2007, sex: 'M', standard: 'combat', daysPerWeek: 3,
      startDate: '2027-03-01', enlistTarget: { year: 2028, month: 3 },
      gyms: [{ id: 'gA', name: '본가 헬스장', equipment: ['leg_press', 'dumbbell'] }, { id: 'gB', name: '학교 앞', equipment: ['dumbbell'] }],
      lastPlace: 'gA', formChecked: {}, weekOverride: null,
      healthScreen: { answers: [false, false], date: '2027-03-01', noticeAcknowledgedAt: null },
    },
    bodyLogs: [
      { schemaVersion: 1, date: '2027-03-01', weightKg: 78.4, waistCm: 86 },
      { schemaVersion: 1, date: '2027-03-08', weightKg: 77.9 },
    ],
    checkIns: [
      { schemaVersion: 1, id: 'c1', date: '2027-03-01', place: 'gA', condition: 'good', sleep: 'good', soreness: [], pain: [], minutes: 60 },
    ],
    sessions: [
      { schemaVersion: 1, id: '2027-03-01-1', date: '2027-03-01', phase: 'P1', place: 'gA', mode: 'gym', slotId: 'P1-A', checkInId: 'c1', planVersion: 1, items: [{ exerciseId: 'leg_press', kind: 'strength', sets: [{ targetReps: 8, targetKg: 40, done: true }], feedback: 'ok', skipped: null, note: '' }], startedAt: 1, completedAt: 2 },
      { schemaVersion: 1, id: '2027-03-03-1', date: '2027-03-03', phase: 'P1', place: 'gB', mode: 'gym', slotId: 'P1-B', checkInId: null, planVersion: 1, items: [], startedAt: 3, completedAt: 4 },
    ],
    exerciseStates: [
      { schemaVersion: 1, exerciseId: 'leg_press', workingKg: 40, repTarget: 9, repRange: [8, 12], lastFeedback: 'ok', hardStreak: 0, lastDoneDate: '2027-03-01', history: [], noIncreaseLeft: 0 },
      { schemaVersion: 1, exerciseId: 'pushup', workingKg: 0, repTarget: 6, repRange: [5, 15], lastFeedback: null, hardStreak: 0, lastDoneDate: null, history: [], noIncreaseLeft: 0, variant: 'pushup_incline' },
    ],
    mockTests: [
      { schemaVersion: 1, date: '2027-05-03', ageBand: '17-21', column: 'M|C', scoringVersion: '2025-06-01', results: { MDL: 60, HRP: 20, SDC: 150, PLK: 90, '2MR': 1200 }, scores: { MDL: 50, HRP: 63, SDC: 59, PLK: 60, '2MR': 59 }, total: 291, pass: { general: false, combat: false }, substitutions: {} },
    ],
    setupNotes: [
      { schemaVersion: 1, key: 'gA|leg_press', gymId: 'gA', exerciseId: 'leg_press', text: '등받이 3, 안전봉 2' },
      { schemaVersion: 1, key: 'gB|leg_press', gymId: 'gB', exerciseId: 'leg_press', text: '등받이 5' },
    ],
    settings: { schemaVersion: 1, id: 'app', lastBackupAt: null, firstUseAt: '2027-03-01', theme: 'dark', alertSound: true, systemNotify: false, vibration: false, voiceGuide: false, wakeLock: true },
  };
}

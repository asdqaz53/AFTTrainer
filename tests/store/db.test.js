import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { openStore } from '../../src/store/db.js';
import { validate, SCHEMA_VERSION, STORES } from '../../src/store/schema.js';
import { placeLabel } from '../../src/core/profile.js';
import { sampleDump } from '../fixtures/sample-dump.js';

let n = 0;
const fresh = (opts = {}) => openStore({ indexedDB, name: `t${Date.now()}-${++n}`, ...opts });
const load = async (store, dump) => {
  await store.put('profile', dump.profile);
  await store.put('settings', dump.settings);
  for (const k of ['bodyLogs', 'checkIns', 'sessions', 'exerciseStates', 'mockTests', 'setupNotes']) for (const o of dump[k]) await store.put(k, o);
};

describe('store', () => {
  it('D-00 저장소 목록', () => {
    expect(STORES).toEqual(['profile', 'bodyLogs', 'checkIns', 'sessions', 'exerciseStates', 'mockTests', 'setupNotes', 'settings', 'snapshots', 'meta']);
    expect(SCHEMA_VERSION).toBe(1);
  });

  it('D-01 저장 → 읽기 왕복', async () => {
    const s = await fresh();
    const d = sampleDump();
    await load(s, d);
    expect(await s.get('profile', 'me')).toEqual(d.profile);
    expect(await s.get('settings', 'app')).toEqual(d.settings);
    expect(await s.list('sessions')).toEqual(d.sessions);
    expect(await s.list('exerciseStates')).toEqual(d.exerciseStates);
    expect(await s.list('mockTests')).toEqual(d.mockTests);
    expect(await s.get('bodyLogs', '2027-03-08')).toEqual(d.bodyLogs[1]);
    await s.delete('bodyLogs', '2027-03-08');
    expect(await s.get('bodyLogs', '2027-03-08')).toBeUndefined();
  });

  it('D-02 검증 실패는 저장되지 않고 기존 값은 그대로', async () => {
    const s = await fresh();
    const d = sampleDump();
    await s.put('bodyLogs', d.bodyLogs[0]);
    await expect(s.put('bodyLogs', { ...d.bodyLogs[0], weightKg: 770 })).rejects.toThrow();
    expect((await s.get('bodyLogs', '2027-03-01')).weightKg).toBe(78.4);
    await expect(s.put('profile', { ...d.profile, daysPerWeek: 9 })).rejects.toThrow();
    expect(validate('sessions', { ...d.sessions[0], schemaVersion: undefined }).ok).toBe(false);
    expect(validate('nope', {}).ok).toBe(false);
  });

  it('D-03 BodyLog 같은 날 두 번 → 덮어쓰기', async () => {
    const s = await fresh();
    await s.put('bodyLogs', { schemaVersion: 1, date: '2027-03-01', weightKg: 78 });
    await s.put('bodyLogs', { schemaVersion: 1, date: '2027-03-01', weightKg: 77.5 });
    expect(await s.list('bodyLogs')).toEqual([{ schemaVersion: 1, date: '2027-03-01', weightKg: 77.5 }]);
  });

  it('D-04 / D-05 낮은 버전 DB → 보관본을 만든 뒤 마이그레이션, 기록 수는 같다', async () => {
    const name = `mig-${Date.now()}`;
    const s1 = await openStore({ indexedDB, name });
    await load(s1, sampleDump());
    s1.close();
    const migrations = { 1: (dump) => ({ ...dump, sessions: dump.sessions.map((x) => ({ ...x, migrated: true })) }) };
    const s2 = await openStore({ indexedDB, name, migrations, currentVersion: 2 });
    const sessions = await s2.list('sessions');
    expect(sessions.length).toBe(2);
    expect(sessions.every((x) => x.migrated)).toBe(true);
    expect((await s2.list('bodyLogs')).length).toBe(2);
    expect((await s2.list('setupNotes')).length).toBe(2);
    const snaps = await s2.list('snapshots');
    expect(snaps.map((x) => x.label)).toContain('before-migration');
    expect(snaps.find((x) => x.label === 'before-migration').dump.sessions[0].migrated).toBeUndefined();
    expect(await s2.schemaVersion()).toBe(2);
  });

  it('D-06 진행 중 세션 저장 후 다시 열기 → 세트 체크 상태 유지', async () => {
    const name = `cur-${Date.now()}`;
    const s1 = await openStore({ indexedDB, name });
    const cur = { ...sampleDump().sessions[0], completedAt: null, items: [{ exerciseId: 'leg_press', kind: 'strength', sets: [{ targetReps: 8, targetKg: 40, done: true }, { targetReps: 8, targetKg: 40, done: false }], feedback: null, skipped: null, note: '' }] };
    await s1.saveCurrentSession(cur);
    s1.close();
    const s2 = await openStore({ indexedDB, name });
    expect(await s2.currentSession()).toEqual(cur);
    await s2.saveCurrentSession(null);
    expect(await s2.currentSession()).toBeNull();
  });

  it('D-07 IndexedDB를 못 열면 unavailable로 시작', async () => {
    expect(await openStore({ indexedDB: undefined })).toMatchObject({ unavailable: true });
    const broken = { open: () => { throw new Error('SecurityError'); } };
    const r = await openStore({ indexedDB: broken });
    expect(r.unavailable).toBe(true);
    expect(r.reason).toContain('SecurityError');
    const failing = { open: () => { const req = {}; setTimeout(() => { req.error = new Error('QuotaExceeded'); req.onerror && req.onerror(); }, 0); return req; } };
    expect((await openStore({ indexedDB: failing })).unavailable).toBe(true);
  });

  it('D-08 세팅 메모: 헬스장·운동마다 하나, 100자 제한, 섞이지 않음', async () => {
    const s = await fresh();
    const d = sampleDump();
    for (const o of d.setupNotes) await s.put('setupNotes', o);
    expect((await s.get('setupNotes', 'gA|leg_press')).text).toBe('등받이 3, 안전봉 2');
    expect((await s.get('setupNotes', 'gB|leg_press')).text).toBe('등받이 5');
    await expect(s.put('setupNotes', { ...d.setupNotes[0], text: '가'.repeat(101) })).rejects.toThrow();
    await s.put('setupNotes', { ...d.setupNotes[0], text: '가'.repeat(100) });
    expect(validate('setupNotes', { ...d.setupNotes[0], key: 'gB|leg_press' }).ok).toBe(false); // key가 내용과 다름
  });

  it('D-09 헬스장 삭제 → 메모와 지난 세션은 남고 장소는 "삭제된 헬스장"', async () => {
    const s = await fresh();
    const d = sampleDump();
    await load(s, d);
    const profile = { ...d.profile, gyms: d.profile.gyms.filter((g) => g.id !== 'gB'), lastPlace: 'gA' };
    await s.put('profile', profile);
    expect((await s.list('sessions')).find((x) => x.place === 'gB')).toBeTruthy();
    expect(await s.get('setupNotes', 'gB|leg_press')).toBeTruthy();
    expect(placeLabel('gB', profile)).toBe('삭제된 헬스장');
    expect(placeLabel('gA', profile)).toBe('본가 헬스장');
    expect(placeLabel('home', profile)).toBe('집');
  });

  it('D-10 dumpAll / replaceAll / snapshot', async () => {
    const s = await fresh();
    const d = sampleDump();
    await load(s, d);
    const dump = await s.dumpAll();
    expect(dump.sessions.length).toBe(2);
    expect(dump.profile).toEqual(d.profile);
    const s2 = await fresh();
    await s2.put('bodyLogs', { schemaVersion: 1, date: '2020-01-01', weightKg: 70 });
    await s2.replaceAll(dump);
    expect(await s2.dumpAll()).toEqual(dump);
    // 잘못된 객체가 하나라도 있으면 아무것도 바뀌지 않는다
    const bad = { ...dump, sessions: [...dump.sessions, { id: 'x' }] };
    await expect(s2.replaceAll(bad)).rejects.toThrow();
    expect(await s2.dumpAll()).toEqual(dump);
    for (let i = 0; i < 7; i++) await s2.snapshot(`snap-${i}`);
    const snaps = await s2.list('snapshots');
    expect(snaps.length).toBe(5);
    expect(snaps.at(-1).label).toBe('snap-6');
  });
});

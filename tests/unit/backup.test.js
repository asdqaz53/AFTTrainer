import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { exportBackup, parseBackupText, validateBackup, importBackup, backupDue } from '../../src/core/backup.js';
import { openStore } from '../../src/store/db.js';
import { sampleDump } from '../fixtures/sample-dump.js';

const fixture = (name) => readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8');
let n = 0;
const fresh = (opts = {}) => openStore({ indexedDB, name: `b${Date.now()}-${++n}`, ...opts });
const dump = sampleDump();

describe('backup', () => {
  it('B-01 / B-09 내보내기 → 빈 DB에 불러오기 → 모든 기록이 같다 (헬스장·세팅 메모 포함)', async () => {
    const b = exportBackup(dump, '2027-05-01T10:00:00');
    expect(b).toMatchObject({ app: 'aft-trainer', schemaVersion: 1, exportedAt: '2027-05-01T10:00:00' });
    expect(Object.keys(b.data).sort()).toEqual(['bodyLogs', 'checkIns', 'exerciseStates', 'mockTests', 'profile', 'sessions', 'settings', 'setupNotes']);
    expect(b.counts).toEqual({ bodyLogs: 2, checkIns: 1, sessions: 2, exerciseStates: 2, mockTests: 1, setupNotes: 2 });
    const parsed = parseBackupText(JSON.stringify(b));
    expect(parsed.ok).toBe(true);
    const s = await fresh();
    await importBackup(s, parsed.backup);
    const after = await s.dumpAll();
    expect(after).toEqual(dump);
    expect(after.profile.gyms.length).toBe(2);
    expect(after.setupNotes.length).toBe(2);
  });

  it('RF-4 확장자가 .txt인 백업도 내용이 맞으면 받는다', () => {
    const text = JSON.stringify(exportBackup(dump, '2027-05-01T10:00:00'));
    expect(parseBackupText(text).ok).toBe(true);
    expect(parseBackupText('﻿' + text).ok).toBe(true);
    expect(parseBackupText('\n  ' + text + '\r\n').ok).toBe(true);
    expect(parseBackupText(fixture('backup-v1.json')).ok).toBe(true);
  });

  it('B-02 counts가 실제와 다르면 거부', () => {
    const p = parseBackupText(fixture('backup-broken.json'));
    expect(p.ok).toBe(true);
    const v = validateBackup(p.backup, 1);
    expect(v.ok).toBe(false);
    expect(v.reason).toContain('손상');
  });

  it('B-03 다른 앱·손상된 JSON → 거부와 이유', () => {
    const other = parseBackupText(JSON.stringify({ app: 'other', schemaVersion: 1, data: {} }));
    expect(other.ok).toBe(false);
    expect(other.reason).toContain('이 앱의 백업 파일이 아니에요');
    const broken = parseBackupText('{"app":"aft-trainer", "data": [');
    expect(broken.ok).toBe(false);
    expect(broken.reason.length).toBeGreaterThan(0);
    expect(parseBackupText('').ok).toBe(false);
    expect(parseBackupText('null').ok).toBe(false);
    const noData = validateBackup({ app: 'aft-trainer', schemaVersion: 1, counts: {}, data: { sessions: 'x' } }, 1);
    expect(noData.ok).toBe(false);
  });

  it('B-04 더 새 스키마 → 거부 + 앱을 업데이트하세요', () => {
    const v = validateBackup(parseBackupText(fixture('backup-future.json')).backup, 1);
    expect(v.ok).toBe(false);
    expect(v.reason).toContain('앱을 업데이트하세요');
  });

  it('B-05 옛 스키마 백업 → 마이그레이션 후 불러오기', async () => {
    const migrations = { 1: (d) => ({ ...d, sessions: d.sessions.map((x) => ({ ...x, migrated: true })) }) };
    const s = await fresh({ migrations, currentVersion: 2 });
    const backup = parseBackupText(fixture('backup-v1.json')).backup;
    expect(validateBackup(backup, 2).ok).toBe(true);
    await importBackup(s, backup, { migrations, currentVersion: 2 });
    const sessions = await s.list('sessions');
    expect(sessions.length).toBe(2);
    expect(sessions.every((x) => x.migrated)).toBe(true);
  });

  it('B-06 불러오기 직전 현재 데이터 보관본', async () => {
    const s = await fresh();
    await s.put('bodyLogs', { schemaVersion: 1, date: '2020-01-01', weightKg: 70 });
    await importBackup(s, exportBackup(dump, '2027-05-01T10:00:00'));
    const snap = (await s.list('snapshots')).find((x) => x.label === 'before-import');
    expect(snap.dump.bodyLogs).toEqual([{ schemaVersion: 1, date: '2020-01-01', weightKg: 70 }]);
  });

  it('B-07 미리보기: 기간, 세션 수, 마지막 운동일', () => {
    const v = validateBackup(exportBackup(dump, '2027-05-01T10:00:00'), 1);
    expect(v.ok).toBe(true);
    expect(v.preview).toEqual({ from: '2027-03-01', to: '2027-03-03', sessions: 2, lastWorkout: '2027-03-03', exportedAt: '2027-05-01T10:00:00' });
    const empty = validateBackup(exportBackup({ ...dump, sessions: [] }, '2027-05-01T10:00:00'), 1);
    expect(empty.preview).toMatchObject({ from: null, to: null, sessions: 0, lastWorkout: null });
  });

  it('B-08 마지막 백업 7일 지남 → 알림, 6일이면 없음', () => {
    expect(backupDue({ lastBackupAt: '2027-05-01T10:00:00', firstUseAt: '2027-03-01' }, '2027-05-08')).toBe(true);
    expect(backupDue({ lastBackupAt: '2027-05-01T10:00:00', firstUseAt: '2027-03-01' }, '2027-05-07')).toBe(false);
    expect(backupDue({ lastBackupAt: null, firstUseAt: '2027-03-01' }, '2027-03-07')).toBe(false);
    expect(backupDue({ lastBackupAt: null, firstUseAt: '2027-03-01' }, '2027-03-08')).toBe(true);
    expect(backupDue(null, '2027-03-08')).toBe(false);
  });
});

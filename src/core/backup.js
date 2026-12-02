// 백업 파일 내보내기·불러오기 (설계 9.2). 파일 이름이나 확장자는 보지 않고 내용만 본다 (RF-4).
import { SCHEMA_VERSION, DATA_STORES } from '../store/schema.js';
import { MIGRATIONS, migrateDump } from '../store/migrations.js';
import { daysBetween } from './dates.js';

export const APP_ID = 'aft-trainer';
const LIST_STORES = DATA_STORES.filter((s) => s !== 'profile' && s !== 'settings');

function countsOf(data) {
  const c = {};
  for (const s of LIST_STORES) c[s] = (data[s] || []).length;
  return c;
}

export function exportBackup(dump, nowIso) {
  const data = {};
  for (const s of DATA_STORES) data[s] = dump[s] === undefined ? (LIST_STORES.includes(s) ? [] : null) : dump[s];
  return { app: APP_ID, schemaVersion: SCHEMA_VERSION, exportedAt: nowIso, counts: countsOf(data), data };
}

export function backupFileName(today) {
  return `aft-trainer-backup-${today.replace(/-/g, '')}.json`;
}

export function parseBackupText(text) {
  const s = String(text == null ? '' : text).replace(/^﻿/, '').trim();
  if (!s) return { ok: false, reason: '빈 파일이에요' };
  let obj;
  try {
    obj = JSON.parse(s);
  } catch {
    return { ok: false, reason: '파일을 읽을 수 없어요. 백업 파일이 손상됐거나 다른 파일이에요' };
  }
  if (!obj || typeof obj !== 'object' || obj.app !== APP_ID) return { ok: false, reason: '이 앱의 백업 파일이 아니에요' };
  return { ok: true, backup: obj };
}

export function validateBackup(backup, currentVersion = SCHEMA_VERSION) {
  const fail = (reason) => ({ ok: false, reason, preview: null });
  if (!backup || backup.app !== APP_ID) return fail('이 앱의 백업 파일이 아니에요');
  if (typeof backup.schemaVersion !== 'number') return fail('백업 파일이 손상됐어요 (버전 없음)');
  if (backup.schemaVersion > currentVersion) return fail('더 새 버전 앱에서 만든 백업이에요. 앱을 업데이트하세요');
  const data = backup.data;
  if (!data || typeof data !== 'object') return fail('백업 파일이 손상됐어요 (데이터 없음)');
  for (const s of LIST_STORES) if (data[s] !== undefined && !Array.isArray(data[s])) return fail(`백업 파일이 손상됐어요 (${s})`);
  const counts = countsOf(data);
  // 옛 버전 백업에는 없는 저장소가 있을 수 있다: 백업이 적어 둔 저장소만 센다
  if (!backup.counts || typeof backup.counts !== 'object') return fail('백업 파일이 손상됐어요 (기록 수 없음)');
  for (const s of Object.keys(backup.counts)) {
    if (!LIST_STORES.includes(s)) continue;
    if (backup.counts[s] !== counts[s]) return fail('백업 파일이 손상됐어요 (기록 수가 맞지 않음)');
  }
  for (const s of LIST_STORES) if (data[s] !== undefined && backup.counts[s] === undefined) return fail('백업 파일이 손상됐어요 (기록 수가 맞지 않음)');
  const sessions = data.sessions || [];
  const dates = sessions.map((x) => x.date).filter(Boolean).sort();
  const doneDates = sessions.filter((x) => x.completedAt != null).map((x) => x.date).sort();
  return {
    ok: true,
    reason: '',
    preview: {
      from: dates[0] || null,
      to: dates[dates.length - 1] || null,
      sessions: sessions.length,
      lastWorkout: doneDates[doneDates.length - 1] || null,
      exportedAt: backup.exportedAt || null,
    },
  };
}

// 불러오기 직전에 지금 데이터를 보관하고, 옛 버전이면 마이그레이션한 뒤 한 번에 바꾼다 (B-05, B-06)
export async function importBackup(store, backup, { migrations = MIGRATIONS, currentVersion = SCHEMA_VERSION } = {}) {
  await store.snapshot('before-import');
  const data = {};
  for (const s of DATA_STORES) data[s] = backup.data[s] === undefined ? (LIST_STORES.includes(s) ? [] : null) : backup.data[s];
  const migrated = migrateDump(data, backup.schemaVersion, currentVersion, migrations);
  await store.replaceAll(migrated);
}

export function backupDue(settings, today) {
  if (!settings) return false;
  const from = settings.lastBackupAt ? settings.lastBackupAt.slice(0, 10) : settings.firstUseAt;
  if (!from) return false;
  return daysBetween(from, today) >= 7;
}

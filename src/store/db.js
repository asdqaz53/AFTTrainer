// IndexedDB 저장소 (설계 9.1). 열기에 실패해도 앱이 죽지 않고 unavailable을 돌려준다 (D-07).
import { STORES, DATA_STORES, KEY_PATHS, SCHEMA_VERSION, validate } from './schema.js';
import { MIGRATIONS, migrateDump } from './migrations.js';

const DB_VERSION = 1;
const SNAPSHOT_KEEP = 5;

const req = (r) => new Promise((resolve, reject) => {
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});
const done = (tx) => new Promise((resolve, reject) => {
  tx.oncomplete = () => resolve();
  tx.onerror = () => reject(tx.error);
  tx.onabort = () => reject(tx.error || new Error('트랜잭션 취소'));
});

function openRaw(indexedDB, name) {
  return new Promise((resolve, reject) => {
    let r;
    try {
      r = indexedDB.open(name, DB_VERSION);
    } catch (e) {
      reject(e);
      return;
    }
    r.onupgradeneeded = () => {
      const db = r.result;
      for (const s of STORES) {
        if (db.objectStoreNames.contains(s)) continue;
        const kp = KEY_PATHS[s];
        const os = kp ? db.createObjectStore(s, { keyPath: kp }) : db.createObjectStore(s, { autoIncrement: true });
        if (s === 'sessions') os.createIndex('date', 'date');
      }
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error || new Error('IndexedDB 열기 실패'));
    r.onblocked = () => reject(new Error('다른 탭이 저장소를 쓰고 있어요'));
  });
}

function emptyDump() {
  return { profile: null, bodyLogs: [], checkIns: [], sessions: [], exerciseStates: [], mockTests: [], setupNotes: [], settings: null };
}

function checkDump(dump) {
  const errors = [];
  for (const s of DATA_STORES) {
    const v = dump[s];
    const list = s === 'profile' || s === 'settings' ? (v ? [v] : []) : v || [];
    if (!Array.isArray(list)) { errors.push(`${s}: 목록이 아님`); continue; }
    list.forEach((o, i) => {
      const r = validate(s, o);
      if (!r.ok) errors.push(`${s}[${i}]: ${r.errors.join(', ')}`);
    });
  }
  return errors;
}

export async function openStore({ indexedDB, name = 'aft-trainer', migrations = MIGRATIONS, currentVersion = SCHEMA_VERSION, now = () => new Date().toISOString() } = {}) {
  if (!indexedDB) return { unavailable: true, reason: '이 브라우저는 저장소(IndexedDB)를 쓸 수 없어요' };
  let db;
  try {
    db = await openRaw(indexedDB, name);
  } catch (e) {
    return { unavailable: true, reason: String((e && (e.name || e.message)) || e) + (e && e.message && e.name ? `: ${e.message}` : '') };
  }

  const tx = (stores, mode) => db.transaction(stores, mode);
  const store = {
    close() { db.close(); },
    async get(s, key) {
      return req(tx([s], 'readonly').objectStore(s).get(key));
    },
    async list(s) {
      return req(tx([s], 'readonly').objectStore(s).getAll());
    },
    async put(s, obj) {
      const r = validate(s, obj);
      if (!r.ok) throw new Error(`저장할 수 없어요: ${r.errors.join(', ')}`);
      const t = tx([s], 'readwrite');
      t.objectStore(s).put(obj);
      await done(t);
    },
    async delete(s, key) {
      const t = tx([s], 'readwrite');
      t.objectStore(s).delete(key);
      await done(t);
    },
    async dumpAll() {
      const d = emptyDump();
      const t = tx(DATA_STORES, 'readonly');
      const get = (s) => req(t.objectStore(s).getAll());
      const [profile, bodyLogs, checkIns, sessions, exerciseStates, mockTests, setupNotes, settings] = await Promise.all(DATA_STORES.map(get));
      d.profile = profile.find((p) => p.id === 'me') || null;
      Object.assign(d, { bodyLogs, checkIns, sessions, exerciseStates, mockTests, setupNotes });
      d.settings = settings.find((x) => x.id === 'app') || null;
      return d;
    },
    // 모두 검증한 뒤 트랜잭션 하나로 바꾼다. 하나라도 틀리면 아무것도 바꾸지 않는다
    async replaceAll(dump, { schemaVersion } = {}) {
      const errors = checkDump(dump);
      if (errors.length) throw new Error(`불러올 수 없어요: ${errors.slice(0, 3).join(' / ')}`);
      const t = tx([...DATA_STORES, 'meta'], 'readwrite');
      // 스키마 버전도 같은 트랜잭션에 쓴다: 중간에 앱이 꺼져도 마이그레이션이 두 번 돌지 않는다
      if (schemaVersion != null) t.objectStore('meta').put({ id: 'schema', version: schemaVersion });
      for (const s of DATA_STORES) {
        const os = t.objectStore(s);
        os.clear();
        const v = dump[s];
        const list = s === 'profile' || s === 'settings' ? (v ? [v] : []) : v || [];
        for (const o of list) os.put(o);
      }
      await done(t);
    },
    // 여러 객체를 한 트랜잭션에: 세션 끝내기(운동 상태 + 세션 + 진행 중 세션 지우기)가 반만 되지 않게
    async commit(puts, { clearCurrent = false } = {}) {
      for (const [s, obj] of puts) {
        const r = validate(s, obj);
        if (!r.ok) throw new Error(`저장할 수 없어요: ${r.errors.join(', ')}`);
      }
      const names = [...new Set([...puts.map(([s]) => s), 'meta'])];
      const t = tx(names, 'readwrite');
      for (const [s, obj] of puts) t.objectStore(s).put(obj);
      if (clearCurrent) t.objectStore('meta').delete('currentSession');
      await done(t);
    },
    async clear(s) {
      const t = tx([s], 'readwrite');
      t.objectStore(s).clear();
      await done(t);
    },
    async snapshot(label) {
      const dump = await store.dumpAll();
      const t = tx(['snapshots'], 'readwrite');
      const os = t.objectStore('snapshots');
      os.add({ label, createdAt: now(), dump });
      await done(t);
      const keys = await req(tx(['snapshots'], 'readonly').objectStore('snapshots').getAllKeys());
      if (keys.length > SNAPSHOT_KEEP) {
        const t2 = tx(['snapshots'], 'readwrite');
        for (const k of keys.slice(0, keys.length - SNAPSHOT_KEEP)) t2.objectStore('snapshots').delete(k);
        await done(t2);
      }
    },
    async currentSession() {
      const m = await store.get('meta', 'currentSession');
      return m ? m.session : null;
    },
    async saveCurrentSession(session) {
      const t = tx(['meta'], 'readwrite');
      if (session) t.objectStore('meta').put({ id: 'currentSession', session });
      else t.objectStore('meta').delete('currentSession');
      await done(t);
    },
    async schemaVersion() {
      const m = await store.get('meta', 'schema');
      return m ? m.version : null;
    },
    async setSchemaVersion(version) {
      const t = tx(['meta'], 'readwrite');
      t.objectStore('meta').put({ id: 'schema', version });
      await done(t);
    },
  };

  // 버전 확인과 마이그레이션 (D-04, D-05)
  try {
    const v = await store.schemaVersion();
    if (v == null) {
      await store.setSchemaVersion(currentVersion);
    } else if (v < currentVersion) {
      await store.snapshot('before-migration');
      const migrated = migrateDump(await store.dumpAll(), v, currentVersion, migrations);
      await store.replaceAll(migrated, { schemaVersion: currentVersion });
    }
  } catch (e) {
    db.close();
    return { unavailable: true, reason: `저장소 준비 실패: ${e && e.message ? e.message : e}` };
  }
  return store;
}

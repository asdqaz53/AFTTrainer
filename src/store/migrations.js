// 스키마 마이그레이션. 키는 "이 버전에서 다음 버전으로". 지금은 v1뿐이라 비어 있다.
// 새 저장소(object store)가 필요하면 db.js의 DB_VERSION도 올려야 onupgradeneeded가 만든다.
// 새 버전을 만들면 MIGRATIONS[n] = (dump) => dump 를 넣고 SCHEMA_VERSION을 올린다.
export const MIGRATIONS = {};

export function migrateDump(dump, from, to, migrations = MIGRATIONS) {
  let d = dump;
  for (let v = from; v < to; v++) {
    const m = migrations[v];
    if (!m) throw new Error(`마이그레이션 없음: v${v} → v${v + 1}`);
    d = m(d);
  }
  return d;
}

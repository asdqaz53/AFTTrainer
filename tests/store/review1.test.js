import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { openStore } from '../../src/store/db.js';
import { sampleDump } from '../fixtures/sample-dump.js';

describe('review 1: store', () => {
  it('D-11 마이그레이션 결과와 스키마 버전을 한 트랜잭션에 쓴다', async () => {
    const s = await openStore({ indexedDB, name: `r1-${Date.now()}` });
    await s.replaceAll(sampleDump(), { schemaVersion: 7 });
    expect(await s.schemaVersion()).toBe(7);
    await expect(s.replaceAll({ ...sampleDump(), sessions: [{ id: 'bad' }] }, { schemaVersion: 9 })).rejects.toThrow();
    expect(await s.schemaVersion()).toBe(7);
  });
});

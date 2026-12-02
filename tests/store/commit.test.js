import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { openStore } from '../../src/store/db.js';
import { sampleDump } from '../fixtures/sample-dump.js';

describe('store commit', () => {
  it('D-12 세션 끝내기는 한 트랜잭션: 하나라도 틀리면 아무것도 안 바뀐다', async () => {
    const s = await openStore({ indexedDB, name: `c-${Date.now()}` });
    const d = sampleDump();
    await s.saveCurrentSession(d.sessions[0]);
    await expect(s.commit([['exerciseStates', d.exerciseStates[0]], ['sessions', { id: 'bad' }]], { clearCurrent: true })).rejects.toThrow();
    expect(await s.list('exerciseStates')).toEqual([]);
    expect(await s.currentSession()).toEqual(d.sessions[0]);
    await s.commit([['exerciseStates', d.exerciseStates[0]], ['sessions', d.sessions[0]]], { clearCurrent: true });
    expect((await s.list('exerciseStates')).length).toBe(1);
    expect((await s.list('sessions')).length).toBe(1);
    expect(await s.currentSession()).toBeNull();
    await s.snapshot('x');
    await s.clear('snapshots');
    expect(await s.list('snapshots')).toEqual([]);
  });
});

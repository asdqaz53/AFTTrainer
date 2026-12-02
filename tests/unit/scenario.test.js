import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { simulate12Weeks } from '../../tools/scenario-sim.mjs';

const load = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const input = {
  exercises: load('../../src/data/exercises.json'),
  programs: load('../../src/data/programs.json'),
  scoring: load('../../src/data/aft-scoring.json'),
  equipment: load('../../src/data/equipment.json').map((e) => e.id),
};

describe('scenario', () => {
  it('L-10 12주 시나리오가 기대값 파일과 같다 (규칙을 바꿨으면 node tools/make-scenario.mjs 후 차이 검토)', () => {
    expect(simulate12Weeks(input)).toEqual(load('../fixtures/scenario-12w.expected.json'));
  });

  it('L-10b 상식 검사: 무게는 시작의 3배 이하, 줄지 않는 주 거리, 공백 주는 0', () => {
    const weeks = simulate12Weeks(input);
    const byId = Object.fromEntries(input.exercises.map((e) => [e.id, e]));
    for (const w of weeks) {
      for (const [id, kg] of Object.entries(w.kg)) {
        if (typeof kg === 'number' && byId[id].startKg > 0) expect(kg, `${w.week} ${id}`).toBeLessThanOrEqual(byId[id].startKg * 3);
      }
    }
    expect(weeks[4].runKm).toBe(0);
    for (const w of weeks.slice(9)) expect(w.runKm, `week ${w.week}`).toBeGreaterThan(2);
  });
});

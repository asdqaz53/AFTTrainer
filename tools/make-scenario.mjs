// 12주 시나리오 기대값 파일을 다시 만든다 (L-10). 규칙을 일부러 바꿨을 때만 실행하고, 차이를 검토한 뒤 커밋한다.
// 실행: node tools/make-scenario.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { simulate12Weeks } from './scenario-sim.mjs';

const load = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const weeks = simulate12Weeks({
  exercises: load('../src/data/exercises.json'),
  programs: load('../src/data/programs.json'),
  scoring: load('../src/data/aft-scoring.json'),
  equipment: load('../src/data/equipment.json').map((e) => e.id),
});
writeFileSync(new URL('../tests/fixtures/scenario-12w.expected.json', import.meta.url), JSON.stringify(weeks, null, 1) + '\n');
for (const w of weeks) console.log(w.week, w.phase, JSON.stringify(w.kg), `${w.runKm}km`);

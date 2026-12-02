// programs.json 생성기 (개발용). 1차 출시: 애니메이션이 있는 운동만 쓴다 (V-10).
// 실행: node tools/make-programs.mjs
import { writeFileSync } from 'node:fs';

// 셋째 인자: 이 운동이 연습하는 AFT 종목 ('MDL'|'HRP'|'SDC'|'PLK'). 있으면 aftRelated
const it = (exerciseId, priority, aftEvent) => (aftEvent ? { exerciseId, priority, aftRelated: true, aftEvent } : { exerciseId, priority });
const slot = (id, name, items, cardio, lowerDay) => ({ id, name, items, cardio, lowerDay });

// P1 기초: 전신, 머신·덤벨·맨몸. 러닝은 걷기·뛰기 (러닝 계획이 단계로 판단)
const P1A = slot('P1-A', '전신 A', [it('leg_press', 1), it('chest_press', 1, 'HRP'), it('lat_pulldown', 2), it('db_rdl', 1, 'MDL'), it('plank', 1, 'PLK'), it('pushup', 2, 'HRP')], 'easy', true);
const P1B = slot('P1-B', '전신 B', [it('goblet_squat', 1), it('shoulder_press', 2), it('seated_row', 2), it('leg_curl', 3), it('dead_bug', 2), it('pushup', 1, 'HRP')], 'easy', true);
const P1C = slot('P1-C', '전신 C', [it('leg_press', 1), it('chest_press', 1, 'HRP'), it('lat_pulldown', 2), it('lunge', 2), it('bird_dog', 3), it('plank', 1, 'PLK')], 'easy', true);
const P1D = slot('P1-D', '전신 D', [it('goblet_squat', 1), it('chest_press', 2, 'HRP'), it('seated_row', 2), it('glute_bridge', 3), it('mountain_climber_slow', 3), it('pushup', 1, 'HRP')], 'easy', true);
const P1E = slot('P1-E', '유산소 + 코어', [it('plank', 1, 'PLK'), it('dead_bug', 2), it('bird_dog', 2)], 'easy', false);

// P2 성장: 상·하체 분할. 인터벌은 상체 날에만
const UA = slot('P2-UA', '상체 A', [it('chest_press', 1, 'HRP'), it('lat_pulldown', 1), it('shoulder_press', 2), it('seated_row', 2), it('pushup', 1, 'HRP'), it('plank', 2, 'PLK')], 'interval', false);
const LA = slot('P2-LA', '하체 A', [it('leg_press', 1), it('db_rdl', 1, 'MDL'), it('leg_curl', 2), it('lunge', 2), it('dead_bug', 3)], 'light', true);
const UB = slot('P2-UB', '상체 B', [it('shoulder_press', 1), it('seated_row', 1), it('chest_press', 2, 'HRP'), it('lat_pulldown', 2), it('pushup', 1, 'HRP'), it('bird_dog', 3)], 'easy', false);
const LB = slot('P2-LB', '하체 B', [it('goblet_squat', 1), it('db_rdl', 1, 'MDL'), it('glute_bridge', 2), it('leg_curl', 3), it('plank', 2, 'PLK')], 'light', true);
const P2C = slot('P2-C', '체력 + 코어', [it('pushup', 1, 'HRP'), it('plank', 1, 'PLK'), it('mountain_climber_slow', 2), it('dead_bug', 3)], 'easy', false);

// P3 AFT 맞춤: AFT 종목 관련 운동 우선
const P3A = slot('P3-A', 'AFT 하체 (MDL)', [it('db_rdl', 1, 'MDL'), it('leg_press', 1, 'MDL'), it('plank', 1, 'PLK'), it('lat_pulldown', 3), it('dead_bug', 3)], 'light', true);
const P3B = slot('P3-B', 'AFT 상체 (HRP)', [it('pushup', 1, 'HRP'), it('chest_press', 1, 'HRP'), it('seated_row', 2), it('plank', 1, 'PLK'), it('dead_bug', 3)], 'interval', false);
const P3C = slot('P3-C', 'AFT 하체 2', [it('goblet_squat', 1, 'MDL'), it('db_rdl', 1, 'MDL'), it('shuttle_farmers', 1, 'SDC'), it('lunge', 2), it('bird_dog', 3)], 'light', true);
const P3D = slot('P3-D', 'AFT 상체 2', [it('pushup', 1, 'HRP'), it('plank', 1, 'PLK'), it('shoulder_press', 2), it('seated_row', 2)], 'interval', false);
const P3E = slot('P3-E', '러닝 + 코어', [it('plank', 1, 'PLK'), it('dead_bug', 2), it('bird_dog', 2)], 'easy', false);

const frames = (A, B, C, D, E) => ({ 2: [A, B], 3: [A, B, C], 4: [A, B, C, D], 5: [A, B, C, D, E] });
const taper = (s) => ({ ...s, id: s.id.replace('P3', 'T') });

const home20 = slot('H-20', '홈트 20분', [it('pushup', 1, 'HRP'), it('plank', 1, 'PLK'), it('bw_squat', 2), it('glute_bridge', 2), it('dead_bug', 3)], null, false);
const home30 = slot('H-30', '홈트 30분', [it('pushup', 1, 'HRP'), it('plank', 1, 'PLK'), it('bw_squat', 2), it('lunge', 2), it('glute_bridge', 2), it('bird_dog', 3), it('mountain_climber_slow', 3), it('dead_bug', 3)], null, false);

const programs = {
  P1: frames(P1A, P1B, P1C, P1D, P1E),
  P2: { 2: [UA, LA], 3: [UA, LA, UB], 4: [UA, LA, UB, LB], 5: [UA, LA, UB, LB, P2C] },
  P3: frames(P3A, P3B, P3C, P3D, P3E),
  TAPER: frames(taper(P3A), taper(P3B), taper(P3C), taper(P3D), taper(P3E)),
  home: { 20: [home20], 30: [home30] },
};
writeFileSync(new URL('../src/data/programs.json', import.meta.url), JSON.stringify(programs, null, 1) + '\n');
console.log('programs written');

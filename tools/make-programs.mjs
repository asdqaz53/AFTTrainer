// programs.json 생성기 (개발용). 1차 출시: 애니메이션이 있는 운동만 쓴다 (V-10).
// 실행: node tools/make-programs.mjs
import { writeFileSync } from 'node:fs';

// 셋째 인자: 이 운동이 연습하는 AFT 종목 ('MDL'|'HRP'|'SDC'|'PLK'). 있으면 aftRelated
const it = (exerciseId, priority, aftEvent) => (aftEvent ? { exerciseId, priority, aftRelated: true, aftEvent } : { exerciseId, priority });
const slot = (id, name, items, cardio, lowerDay) => ({ id, name, items, cardio, lowerDay });

// 헬스장은 기구 위주. 맨몸 운동(푸쉬업·플랭크·코어)은 홈트가 맡는다 (결정 55).
// 힙 힌지는 혼자 배우기 쉬운 백익스텐션으로 하고, AFT 단계에서 트랩바 데드리프트로 옮긴다 (결정 56).

// P1 기초: 전신 기구 운동 + 편한 유산소. 체지방 줄이기와 기초 체력·근력
const P1A = slot('P1-A', '전신 A', [it('leg_press', 1), it('chest_press', 1, 'HRP'), it('lat_pulldown', 2), it('back_extension', 1, 'MDL'), it('leg_curl', 3)], 'easy', true);
const P1B = slot('P1-B', '전신 B', [it('leg_press', 1), it('shoulder_press', 2), it('seated_row', 1), it('back_extension', 2, 'MDL'), it('leg_extension', 3)], 'easy', true);
const P1C = slot('P1-C', '전신 C', [it('leg_press', 1), it('chest_press', 1, 'HRP'), it('lat_pulldown', 2), it('leg_curl', 2), it('back_extension', 2, 'MDL')], 'easy', true);
const P1D = slot('P1-D', '전신 D', [it('leg_press', 1), it('chest_press', 2, 'HRP'), it('seated_row', 2), it('back_extension', 2, 'MDL'), it('leg_extension', 3)], 'easy', true);
const P1E = slot('P1-E', '유산소 + 가벼운 기구', [it('lat_pulldown', 2), it('seated_row', 2), it('back_extension', 3, 'MDL')], 'easy', false);

// P2 성장: 상·하체 분할. 인터벌은 상체 날에만
const UA = slot('P2-UA', '상체 A', [it('chest_press', 1, 'HRP'), it('lat_pulldown', 1), it('shoulder_press', 2), it('seated_row', 2)], 'interval', false);
const LA = slot('P2-LA', '하체 A', [it('leg_press', 1), it('back_extension', 1, 'MDL'), it('leg_curl', 2), it('leg_extension', 3)], 'light', true);
const UB = slot('P2-UB', '상체 B', [it('shoulder_press', 1), it('seated_row', 1), it('chest_press', 2, 'HRP'), it('lat_pulldown', 2)], 'easy', false);
const LB = slot('P2-LB', '하체 B', [it('leg_press', 1), it('back_extension', 1, 'MDL'), it('leg_extension', 2), it('leg_curl', 3)], 'light', true);
const P2C = slot('P2-C', '유산소 + 가벼운 기구', [it('chest_press', 2, 'HRP'), it('lat_pulldown', 2), it('back_extension', 3, 'MDL')], 'easy', false);

// P3 AFT 맞춤: AFT 종목 관련 운동 우선. 푸쉬업·플랭크는 시험 종목이라 헬스장 운동 끝에 다시 넣는다
const P3A = slot('P3-A', 'AFT 하체 (MDL)', [it('trapbar_deadlift', 1, 'MDL'), it('leg_press', 1, 'MDL'), it('lat_pulldown', 3), it('plank', 1, 'PLK')], 'light', true);
const P3B = slot('P3-B', 'AFT 상체 (HRP)', [it('chest_press', 1, 'HRP'), it('seated_row', 2), it('pushup', 1, 'HRP'), it('plank', 1, 'PLK')], 'interval', false);
const P3C = slot('P3-C', 'AFT 하체 2', [it('leg_press', 1, 'MDL'), it('trapbar_deadlift', 1, 'MDL'), it('shuttle_farmers', 1, 'SDC'), it('back_extension', 2, 'MDL')], 'light', true);
const P3D = slot('P3-D', 'AFT 상체 2', [it('shoulder_press', 2), it('seated_row', 2), it('pushup', 1, 'HRP'), it('plank', 1, 'PLK')], 'interval', false);
const P3E = slot('P3-E', '러닝 + 마무리', [it('back_extension', 2, 'MDL'), it('plank', 1, 'PLK')], 'easy', false);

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

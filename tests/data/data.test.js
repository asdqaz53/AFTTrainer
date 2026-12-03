import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { scoreEvent, EVENTS } from '../../src/core/aft.js';
import { LOCKED } from '../../src/core/locks.js';
import { pickExercise } from '../../src/core/substitutes.js';

const load = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const exercises = load('../../src/data/exercises.json');
const poses = load('../../src/data/poses.json');
const programs = load('../../src/data/programs.json');
const scoring = load('../../src/data/aft-scoring.json');
const skeleton = load('../../src/data/skeleton.json');
const equipmentCatalog = load('../../src/data/equipment.json');
const oldRecords = load('../fixtures/old-record-ids.json');
const byId = Object.fromEntries(exercises.map((e) => [e.id, e]));
const poseIds = new Set(poses.map((p) => p.id));

function slotExerciseIds() {
  const ids = [];
  for (const phase of ['P1', 'P2', 'P3', 'TAPER']) for (const d of ['2', '3', '4', '5']) for (const s of programs[phase][d]) for (const it of s.items) ids.push(it.exerciseId);
  for (const m of ['20', '30']) for (const s of programs.home[m]) for (const it of s.items) ids.push(it.exerciseId);
  return ids;
}

describe('data', () => {
  it('V-01 운동마다 이름·부위·기구·핵심 3·실수 2+·애니메이션 키·근거', () => {
    const ids = new Set();
    for (const e of exercises) {
      expect(ids.has(e.id), e.id).toBe(false);
      ids.add(e.id);
      expect(typeof e.name, e.id).toBe('string');
      expect(e.muscles.length, e.id).toBeGreaterThan(0);
      expect(Array.isArray(e.joints), e.id).toBe(true);
      expect(Array.isArray(e.equipment), e.id).toBe(true);
      expect(['strength', 'bodyweight', 'cardio', 'warmup', 'aft']).toContain(e.kind);
      expect(e.cues.length, e.id).toBe(3);
      expect(e.mistakes.length, e.id).toBeGreaterThanOrEqual(2);
      expect('anim' in e, e.id).toBe(true);
      expect(typeof e.breathing, e.id).toBe('string');
      expect(typeof e.setup, e.id).toBe('string');
      expect(e.sources.length, e.id).toBeGreaterThan(0);
      expect(e.repRange[0], e.id).toBeLessThanOrEqual(e.repRange[1]);
      expect(['barbell', 'dumbbell', 'machine', 'bodyweight']).toContain(e.increment);
      const known = new Set(equipmentCatalog.map((q) => q.id));
      for (const q of e.equipment) expect(known.has(q), `${e.id} ${q}`).toBe(true);
    }
  });

  it('V-02 모든 애니메이션 id가 poses에 있고, 쓰이지 않는 포즈가 없다', () => {
    const used = new Set(exercises.map((e) => e.anim).filter(Boolean));
    for (const a of used) expect(poseIds.has(a), a).toBe(true);
    for (const p of poseIds) expect(used.has(p), p).toBe(true);
  });

  it('V-03 키프레임 관절 각도가 사람의 관절 범위 안', () => {
    for (const p of poses) {
      expect(p.durationMs, p.id).toBeGreaterThan(0);
      expect(p.keyframes[0].t, p.id).toBe(0);
      for (const k of p.keyframes) {
        expect(k.t >= 0 && k.t < 1, p.id).toBe(true);
        for (const [joint, [lo, hi]] of Object.entries(skeleton.ranges)) {
          const v = k.angles[joint];
          expect(typeof v, `${p.id} ${joint}`).toBe('number');
          expect(v >= lo && v <= hi, `${p.id} t=${k.t} ${joint}=${v}`).toBe(true);
          const v2 = k.angles[joint + '2'];
          if (v2 !== undefined) expect(v2 >= lo && v2 <= hi, `${p.id} t=${k.t} ${joint}2=${v2}`).toBe(true);
        }
      }
    }
  });

  it('V-03b 좌우가 번갈아 움직이는 동작은 반대쪽 팔다리가 따로 움직인다', () => {
    const alternating = ['march_in_place', 'treadmill', 'shuttle_farmers', 'bike', 'lunge', 'mountain_climber_slow', 'dead_bug', 'bird_dog', 'dynamic_stretch'];
    for (const id of alternating) {
      const p = poses.find((x) => x.id === id);
      const differs = p.keyframes.some((k) => ['hip', 'knee', 'shoulder'].some((j) => k.angles[j + '2'] !== undefined && k.angles[j + '2'] !== k.angles[j]));
      expect(differs, id).toBe(true);
    }
  });

  it('V-04 대체 운동 id가 있고 대체 사슬에 순환이 없다', () => {
    for (const e of exercises) {
      for (const s of e.subs) expect(byId[s], `${e.id} → ${s}`).toBeTruthy();
      for (const v of e.progression || []) expect(byId[v], `${e.id} progression ${v}`).toBeTruthy();
    }
    const state = {};
    const visit = (id, path) => {
      if (state[id] === 'done') return;
      expect(state[id], `순환: ${[...path, id].join(' → ')}`).not.toBe('open');
      state[id] = 'open';
      for (const s of byId[id].subs) visit(s, [...path, id]);
      state[id] = 'done';
    };
    for (const e of exercises) visit(e.id, []);
  });

  it('V-05 programs의 모든 운동 id가 있고, 단계×주 횟수 조합이 빠짐없다', () => {
    for (const phase of ['P1', 'P2', 'P3', 'TAPER']) {
      for (const d of ['2', '3', '4', '5']) {
        const frame = programs[phase][d];
        expect(Array.isArray(frame) && frame.length > 0, `${phase}/${d}`).toBe(true);
        for (const s of frame) {
          expect(typeof s.id).toBe('string');
          expect(typeof s.name).toBe('string');
          expect(typeof s.lowerDay).toBe('boolean');
          expect(['light', 'interval', 'easy', null]).toContain(s.cardio);
          if (s.lowerDay) expect(s.cardio, `${s.id} 하체 날 인터벌 금지`).not.toBe('interval');
        }
      }
    }
    for (const m of ['20', '30']) expect(programs.home[m].length).toBeGreaterThan(0);
    for (const id of slotExerciseIds()) expect(byId[id], id).toBeTruthy();
  });

  it('V-06 점수표: 모든 종목×나이대×열에 표, 단조, 0~100', () => {
    for (const ev of EVENTS) {
      const e = scoring.events[ev];
      expect(['higher', 'lower']).toContain(e.better);
      for (const band of scoring.ageBands) {
        for (const col of ['M|C', 'F']) {
          const rows = e.table[band] && e.table[band][col];
          expect(rows && rows.length > 0, `${ev} ${band} ${col}`).toBe(true);
          for (const [, pts] of rows) expect(pts >= 0 && pts <= 100).toBe(true);
          const sorted = [...rows].sort((a, b) => (e.better === 'higher' ? a[0] - b[0] : b[0] - a[0]));
          for (let i = 1; i < sorted.length; i++) expect(sorted[i][1] >= sorted[i - 1][1], `${ev} ${band} ${col} 단조`).toBe(true);
        }
      }
    }
  });

  // 공식 표 대조 완료 (verifiedAt). 설계 11.1에 적힌 사용자 조사값은 22~26세 열과 같았다.
  it('V-07 60점·100점 기준값이 공식 점수표와 일치 (17~21세 M|C)', () => {
    expect(scoring.verifiedAt).toBe('2026-12-03');
    const c = { ageBand: '17-21', column: 'M|C' };
    const sixty = { MDL: 150, HRP: 15, SDC: 148, PLK: 90, '2MR': 1197 };
    const worse = { MDL: 149, HRP: 14, SDC: 149, PLK: 89, '2MR': 1198 };
    for (const ev of EVENTS) {
      expect(scoreEvent(scoring, ev, sixty[ev], c), ev).toBe(60);
      expect(scoreEvent(scoring, ev, worse[ev], c), ev).toBeLessThan(60);
    }
    const hundred = { MDL: 340, HRP: 58, SDC: 89, PLK: 220, '2MR': 802 };
    for (const ev of EVENTS) expect(scoreEvent(scoring, ev, hundred[ev], c), ev).toBe(100);
  });

  it('V-07b 22~26세 M|C는 설계 11.1의 사용자 조사값과 같다', () => {
    const c = { ageBand: '22-26', column: 'M|C' };
    const sixty = { MDL: 150, HRP: 14, SDC: 151, PLK: 85, '2MR': 1185 };
    const hundred = { MDL: 350, HRP: 61, SDC: 90, PLK: 215, '2MR': 805 };
    for (const ev of EVENTS) {
      expect(scoreEvent(scoring, ev, sixty[ev], c), ev).toBe(60);
      expect(scoreEvent(scoring, ev, hundred[ev], c), ev).toBe(100);
    }
  });

  it('V-08 잠금 대상 운동에 자세 체크리스트 4~6개', () => {
    for (const id of LOCKED) {
      expect(byId[id], id).toBeTruthy();
      expect(byId[id].formChecklist.length >= 4 && byId[id].formChecklist.length <= 6, id).toBe(true);
    }
  });

  it('V-09 옛 기록이 가리키는 운동 id가 모두 남아 있다', () => {
    for (const id of oldRecords) expect(byId[id], id).toBeTruthy();
  });

  it('V-10 애니메이션이 없는 운동은 루틴에 나올 수 없다', () => {
    for (const id of slotExerciseIds()) expect(byId[id].anim, `${id}는 프로그램에 있는데 애니메이션이 없음`).toBeTruthy();
    const allEq = equipmentCatalog.map((q) => q.id);
    const unlockCtx = { p1WeeksDone: 99, formChecked: Object.fromEntries(LOCKED.map((l) => [l, '2027-01-01'])) };
    for (const e of exercises) {
      for (const eq of [allEq, [], ['dumbbell']]) {
        const got = pickExercise(e.id, { exercisesById: byId, equipment: eq, unlockCtx, excludeIds: [], excludeJoints: [] });
        if (got) expect(byId[got].anim, `${e.id} → ${got}`).toBeTruthy();
      }
    }
  });

  it('V-11 홈트 운동은 기구 없음, 점프 없음', () => {
    for (const m of ['20', '30']) {
      for (const s of programs.home[m]) {
        for (const it of s.items) {
          expect(byId[it.exerciseId].equipment, it.exerciseId).toEqual([]);
          expect(byId[it.exerciseId].jump, it.exerciseId).toBeFalsy();
        }
      }
    }
  });

  it('V-12 맨몸 진행 사슬의 변형은 모두 애니메이션이 있다', () => {
    for (const e of exercises) for (const v of e.progression || []) expect(byId[v].anim, v).toBeTruthy();
  });
});

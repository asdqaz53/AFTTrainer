// 모의 AFT (설계 8.7, 11): 종목별 기록 → 점수·총점·통과. 대체 종목은 "추정", 점수표 미확인이면 경고
import { h, clear, button, card, banner, numberInput, confirmDialog } from '../components.js';
import { scoreMockTest, rescore, EVENTS } from '../../core/aft.js';
import { kgToLbsFloor, formatDuration, parseKg } from '../../core/units.js';
import { parseClock } from '../time.js';
import { finishSession } from '../workout.js';
import { loadHistory } from '../history.js';
import { formatKoreanDate } from '../time.js';
import { lineChart } from '../chart.js';

export const EVENT_NAMES = { MDL: '데드리프트 (3회 최대)', HRP: '핸드릴리즈 푸쉬업', SDC: '스프린트·드래그·캐리', PLK: '플랭크', '2MR': '2마일 달리기' };
const SUB_NAMES = { db_rdl: '덤벨 RDL 가벼운 측정', back_extension: '백익스텐션 가벼운 측정', barbell: '바벨 데드리프트', shuttle: '셔틀런 + 파머스 워크' };

// 말이 되는 기록 범위 (초). 범위 밖은 입력 실수로 보고 이유를 보여 준다
const RANGES = { SDC: [60, 360, '스프린트·드래그·캐리는 1:00~6:00'], PLK: [10, 300, '플랭크는 0:10~5:00'], '2MR': [600, 2400, '2마일은 10:00~40:00'] };

function timeInput(label, value, range) {
  // 휴대폰 숫자 자판에는 ":"가 없다: 2:28, 2.28, 2 28, 228 모두 받는다
  const input = h('input', { class: 'input', type: 'text', inputmode: 'decimal', 'aria-label': label, placeholder: '예: 2:28 또는 228', autocomplete: 'off' });
  if (value) input.value = value;
  const err = h('div', { class: 'error' });
  const el = h('label', { class: 'stack' }, h('span', { class: 'field-label', text: label }), input, err);
  const read = () => {
    const t = input.value.trim();
    if (!t) { err.textContent = ''; return { ok: true, value: null }; }
    let v = parseClock(t);
    // 2마일에 1~2자리 숫자만 쓰면 분으로 본다 (19 → 19:00)
    if (range && range[0] >= 600 && /^\d{1,2}$/.test(t)) v = Number(t) * 60;
    if (v == null) { err.textContent = '분:초 형식으로 적어 주세요 (예: 2:28 또는 228)'; return { ok: false }; }
    if (range && (v < range[0] || v > range[1])) { err.textContent = `${range[2]} 사이로 적어 주세요`; return { ok: false }; }
    err.textContent = '';
    return { ok: true, value: v };
  };
  return { el, input, read };
}

function scoreLine(ev, r, mock) {
  const s = r.scores[ev];
  const sub = mock.substitutions && mock.substitutions[ev];
  const raw = mock.results[ev];
  if (ev === 'MDL' && mock.lightTestReps != null) {
    return h('div', { class: 'list-item', dataset: { ev } },
      h('div', { class: 'grow' }, h('p', { text: EVENT_NAMES[ev] }), h('p', { class: 'muted small', text: `${SUB_NAMES[(mock.substitutions || {}).MDL] || '가벼운 측정'} ${mock.lightTestReps}회` })),
      h('span', { class: 'muted', text: '측정 안 함' }));
  }
  const shown = raw == null ? '기록 없음' : ev === 'MDL' ? `${raw} kg (${kgToLbsFloor(raw)} lbs)` : ev === 'HRP' ? `${raw}회` : formatDuration(raw);
  return h('div', { class: 'list-item', dataset: { ev } },
    h('div', { class: 'grow' }, h('p', { text: EVENT_NAMES[ev] }), h('p', { class: 'muted small', text: shown + (sub ? ` · ${SUB_NAMES[sub] || sub} (추정)` : '') })),
    h('span', { class: s != null && s < 60 ? 'num-m danger-text' : 'num-m', text: s == null ? '-' : `${s}점` }));
}

export function resultCard(ctx, mock, prev) {
  const scoring = ctx.data.scoring;
  const box = h('section', { class: 'card', dataset: { mockResult: '' } });
  box.appendChild(h('div', { class: 'card-title' }, h('h2', { text: formatKoreanDate(mock.date) }), mock.estimated ? h('span', { class: 'pr-badge', text: '일부 추정' }) : null));
  if (mock.scoringUnverified) box.appendChild(banner('warn', '점수표 미확인: 공식 표와 대조하기 전 값이에요'));
  if (!mock.ageBand) { box.appendChild(banner('warn', mock.reason || '점수표에 없는 나이대예요')); return box; }
  for (const ev of EVENTS) box.appendChild(scoreLine(ev, mock, mock));
  const change = prev && typeof prev.total === 'number' && typeof mock.total === 'number' ? mock.total - prev.total : null;
  box.appendChild(h('div', { class: 'row' }, h('span', { class: 'grow', text: '총점' }), h('span', { class: 'num-l', text: mock.total == null ? '-' : String(mock.total) }),
    change != null ? h('span', { class: change >= 0 ? 'muted' : 'danger-text', text: `${change >= 0 ? '+' : ''}${change}` }) : null));
  if (mock.total == null) {
    box.appendChild(h('p', { class: 'muted small', text: '다섯 종목을 다 재야 총점과 통과 여부가 나와요.' }));
  } else {
    box.appendChild(h('p', { text: `일반 300점: ${mock.pass.general ? '통과' : '통과 못함'}` }));
    box.appendChild(h('p', { text: `전투 350점: ${mock.pass.combat ? '통과' : '통과 못함'}` }));
  }
  box.appendChild(h('p', { class: 'muted small', text: `점수표 ${mock.scoringVersion}${scoring.verifiedAt && mock.scoringVersion === scoring.version ? ` (공식 표 대조 ${scoring.verifiedAt})` : ''}` }));
  if (mock.scoringVersion !== scoring.version) {
    const r = rescore(mock, scoring);
    box.appendChild(h('p', { class: 'muted small', text: `지금 점수표(${r.scoringVersion})로 다시 계산하면 ${r.rescored.total == null ? '-' : r.rescored.total}점` }));
  }
  return box;
}

export async function render(ctx) {
  const root = h('main', { class: 'screen', dataset: { screen: 'mock' } });
  const current = await ctx.store.currentSession();
  const mockSession = current && current.mode === 'mockAft' ? current : null;
  let entering = !!mockSession;
  let latest = null;

  const draw = async () => {
    clear(root);
    const hist = await loadHistory(ctx.store);
    const tests = hist.mockTests;
    root.appendChild(h('h1', { text: '모의 AFT' }));
    if (ctx.data.scoring.verifiedAt == null) root.appendChild(banner('warn', '점수표 미확인'));

    if (latest) {
      root.appendChild(resultCard(ctx, latest, tests.filter((t) => t.date < latest.date).pop()));
      root.appendChild(button('확인', { variant: 'action', size: 'xl', block: true, onTap: () => { latest = null; draw(); } }));
      return;
    }

    if (entering) {
      const subs = {};
      if (mockSession) {
        root.appendChild(banner('info', '오늘은 모의 AFT 날이에요. 준비운동 뒤 종목 순서대로 재고 기록을 적어 주세요.'));
        for (const it of mockSession.items) if (it.aftEvent && it.substitution) subs[it.aftEvent] = it.substitution;
      }
      // 데드리프트가 아직 잠겨 있으면 정해진 가벼운 무게로 몇 회 했는지만 잰다. 점수는 매기지 않는다 (설계 11)
      const light = mockSession ? mockSession.items.find((i) => i.aftEvent === 'MDL' && i.lightTest) : null;
      if (light) root.appendChild(banner('info', light.exerciseId === 'back_extension'
        ? '데드리프트는 아직 잠겨 있어요. 백익스텐션을 바른 자세로 몇 회 했는지만 적어요 (목표 15회). 점수는 매기지 않아요.'
        : `데드리프트는 아직 잠겨 있어요. 덤벨 RDL ${light.sets[0].targetKg} kg로 바른 자세로 몇 회 했는지만 적어요. 점수는 매기지 않아요.`));
      const mdl = light
        ? numberInput({ label: `${SUB_NAMES[light.exerciseId] || '가벼운 측정'} (회)`, unit: '회', min: 0, max: 50 })
        : numberInput({ label: EVENT_NAMES.MDL, unit: 'kg', min: 0, max: 300 });
      const lbs = h('p', { class: 'muted small' });
      if (!light) mdl.input.addEventListener('input', () => {
        const r = parseKg(mdl.input.value, { min: 0, max: 300 });
        lbs.textContent = r.ok ? `= ${kgToLbsFloor(r.value)} lbs` : '';
      });
      const hrp = numberInput({ label: EVENT_NAMES.HRP, unit: '회', min: 0, max: 150 });
      const sdc = timeInput(EVENT_NAMES.SDC, '', RANGES.SDC);
      const plk = timeInput(EVENT_NAMES.PLK, '', RANGES.PLK);
      const run = timeInput(EVENT_NAMES['2MR'], '', RANGES['2MR']);
      const err = h('div');
      const submit = async () => {
        const vals = {};
        let ok = true;
        const m = mdl.input.value.trim() ? mdl.read() : { ok: true, value: null };
        const p = hrp.input.value.trim() ? hrp.read() : { ok: true, value: null };
        if (p.ok && p.value != null && !Number.isInteger(p.value)) { p.ok = false; hrp.input.setAttribute('aria-invalid', 'true'); clear(err).appendChild(banner('warn', '푸쉬업 횟수는 정수로 적어 주세요')); }
        for (const [k, r] of [['MDL', m], ['HRP', p], ['SDC', sdc.read()], ['PLK', plk.read()], ['2MR', run.read()]]) {
          if (!r.ok) ok = false; else vals[k] = r.value;
        }
        let lightReps = null;
        if (light) { lightReps = vals.MDL; vals.MDL = null; }
        if (!ok) return;
        if (EVENTS.every((e) => vals[e] == null) && lightReps == null) { clear(err).appendChild(banner('warn', '한 종목 이상 기록을 적어 주세요')); return; }
        // 자정을 넘겨 적어도 계획된 모의 AFT 날짜로 기록한다
        const today = mockSession ? mockSession.date : ctx.today();
        const r = scoreMockTest(ctx.data.scoring, ctx.profile, vals, today, { substitutions: subs });
        const mock = { schemaVersion: 1, date: today, ...r, results: vals, substitutions: subs, ...(lightReps != null ? { lightTestReps: lightReps } : {}) };
        try {
          await ctx.store.put('mockTests', mock);
          if (mockSession) {
            for (const it of mockSession.items) {
              if (it.aftEvent) { it.result = vals[it.aftEvent]; it.sets.forEach((x) => { x.done = vals[it.aftEvent] != null || (it.aftEvent === 'MDL' && lightReps != null); }); }
              it.finished = true;
            }
            await finishSession(ctx, mockSession, hist);
          }
        } catch (e) {
          clear(err).appendChild(banner('warn', `저장하지 못했어요: ${e.message}`));
          return;
        }
        latest = mock;
        entering = false;
        draw();
      };
      root.append(card(mdl.el, lbs), card(hrp.el), card(sdc.el), card(plk.el), card(run.el), err,
        h('div', { class: 'thumb-zone' },
          button('점수 보기', { variant: 'action', size: 'xl', block: true, onTap: submit }),
          !mockSession ? button('취소', { variant: 'ghost', block: true, onTap: () => { entering = false; draw(); } })
            : button('오늘은 모의 AFT 안 하기', { variant: 'ghost', block: true, onTap: async () => {
              const ok = await confirmDialog('오늘 모의 AFT를 그만둘까요?', { ok: '그만두기', detail: '기록하지 않고, 다음 운동 날에 다시 물어봐요.' });
              if (!ok) return;
              await ctx.store.saveCurrentSession(null);
              ctx.navigate('home');
            } })));
      return;
    }

    if (!tests.length) {
      root.appendChild(card(h('p', { text: '아직 모의 AFT 기록이 없어요.' }), h('p', { class: 'muted small', text: 'P2 단계부터 4주마다 운동 대신 모의 AFT를 해요. 직접 잰 기록이 있으면 지금 적어도 돼요.' })));
    } else {
      const last = tests[tests.length - 1];
      root.appendChild(resultCard(ctx, last, tests[tests.length - 2]));
      const totals = tests.filter((t) => typeof t.total === 'number').map((t) => ({ x: t.date, y: t.total }));
      if (totals.length >= 2) root.appendChild(card(h('h3', { text: '총점 변화' }), lineChart(totals, { unit: '점', guide: ctx.profile.standard === 'combat' ? 350 : 300 })));
      if (tests.length > 1) {
        root.appendChild(card(h('h3', { text: '지난 기록' }), h('ul', { class: 'list' }, ...tests.slice(0, -1).reverse().map((t) => h('li', { class: 'list-item' }, h('span', { class: 'grow', text: formatKoreanDate(t.date) }), h('span', { text: t.total == null ? '-' : `${t.total}점` }))))));
      }
    }
    root.appendChild(h('div', { class: 'spacer' }));
    root.appendChild(h('div', { class: 'thumb-zone' }, button('기록 입력', { variant: 'action', size: 'xl', block: true, onTap: () => { entering = true; draw(); } })));
  };
  await draw();
  return root;
}

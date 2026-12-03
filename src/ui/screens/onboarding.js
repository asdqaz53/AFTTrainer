// 첫 설정 (설계 8.1). 1~4와 7만 필수, 5(헬스장)·6(수준)은 "나중에" 가능.
import { h, clear, button, chips, numberInput, banner } from '../components.js';
import { validateProfile } from '../../core/profile.js';
import { initialState } from '../../core/progression.js';

export const HEALTH_QUESTIONS = [
  '심장 질환 진단을 받은 적이 있나요?',
  '운동할 때 가슴 통증을 느낀 적이 있나요?',
  '어지럽거나 정신을 잃은 적이 있나요?',
  '운동하면 더 나빠질 수 있는 뼈·관절 문제가 있나요?',
  '혈압·심장 등으로 먹는 약이 있나요?',
];

export const COMMON_EQUIPMENT = ['leg_press', 'leg_curl', 'leg_extension', 'back_extension', 'chest_press', 'shoulder_press', 'lat_pulldown', 'cable_row', 'cable', 'dumbbell', 'bench', 'barbell', 'squat_rack', 'treadmill', 'bike'];
const STEPS = 7;

function freshState() {
  return {
    step: 0,
    health: [null, null, null, null, null],
    noticeAck: false,
    showNotice: false,
    heightCm: '', birthYear: '', sex: null, weightKg: '', waistCm: '',
    enlistYear: null, enlistMonth: null, enlistUnknown: false, standard: 'combat',
    daysPerWeek: 3,
    gymName: '내 헬스장', equipment: [...COMMON_EQUIPMENT],
    pushups: '', runMin: '',
    saveError: '',
  };
}

function progress(step) {
  const bar = h('div', { class: 'steps', role: 'progressbar', 'aria-valuemin': '1', 'aria-valuemax': String(STEPS), 'aria-valuenow': String(step) });
  for (let i = 1; i <= STEPS; i++) bar.appendChild(h('i', { class: i <= step ? 'on' : '' }));
  return bar;
}

export function startVariant(pushups) {
  const n = Number(pushups);
  if (pushups === '' || pushups == null || !Number.isFinite(n) || n < 5) return 'pushup_incline';
  if (n < 15) return 'pushup_knee';
  return 'pushup_standard';
}

export function render(ctx) {
  const s = freshState();
  const root = h('main', { class: 'screen full', dataset: { screen: 'onboarding' } });
  const go = (to) => { s.step = to; draw(); };

  function nav({ onNext, nextLabel = '다음', disabled = false, later }) {
    return h('div', { class: 'thumb-zone' },
      button(nextLabel, { variant: 'action', size: 'xl', block: true, disabled, onTap: onNext }),
      later ? button('나중에', { variant: 'ghost', block: true, onTap: later }) : null,
      null);
  }

  const views = {
    0: () => [
      h('h1', { text: 'AFT 트레이너' }),
      h('p', { text: '입대 전 체력 시험(AFT)을 준비하는 헬스장 운동 도우미예요. 매일 운동 직전에 몸 상태를 알려 주면 그날 루틴을 짜 드려요.' }),
      h('p', { class: 'muted', text: '기록은 이 휴대폰 안에만 저장돼요.' }),
      h('div', { class: 'spacer' }),
      h('div', { class: 'thumb-zone' },
        button('시작하기', { variant: 'action', size: 'xl', block: true, onTap: () => go(1) }),
        button('백업에서 불러오기', { block: true, onTap: () => ctx.navigate('backup', { from: 'onboarding' }) })),
    ],
    1: () => {
      if (s.showNotice) {
        return [
          progress(1),
          h('h1', { text: '진료를 먼저 받아 보세요' }),
          h('p', { text: '"예"라고 답한 항목이 있어요. 운동을 시작하기 전에 의사와 상담하고, 운동해도 된다는 확인을 받는 것이 안전해요.' }),
          h('p', { class: 'muted', text: '이 앱은 의료 조언을 하지 않아요.' }),
          h('div', { class: 'spacer' }),
          h('div', { class: 'thumb-zone' },
            button('확인했어요', { variant: 'action', size: 'xl', block: true, onTap: () => { s.noticeAck = true; s.showNotice = false; go(2); } }),
            button('답 고치기', { variant: 'ghost', block: true, onTap: () => { s.showNotice = false; draw(); } })),
        ];
      }
      const all = s.health.every((v) => v !== null);
      return [
        progress(1),
        h('h1', { text: '건강 확인' }),
        h('p', { class: 'muted', text: '다섯 가지만 답해 주세요.' }),
        ...HEALTH_QUESTIONS.map((q, i) => h('div', { class: 'stack', dataset: { q: String(i) } },
          h('p', { text: q }),
          chips([{ value: 'yes', label: '예' }, { value: 'no', label: '아니오' }], s.health[i] === null ? null : s.health[i] ? 'yes' : 'no', {
            label: q,
            onChange: (v) => { s.health[i] = v === 'yes'; draw(); },
          }))),
        nav({
          disabled: !all,
          onNext: () => {
            if (s.health.some(Boolean) && !s.noticeAck) { s.showNotice = true; draw(); return; }
            go(2);
          },
        }),
      ];
    },
    2: () => {
      const height = numberInput({ label: '키', unit: 'cm', min: 100, max: 250, value: s.heightCm });
      const birth = numberInput({ label: '출생연도', unit: '년', min: 1940, max: 2020, value: s.birthYear });
      const weight = numberInput({ label: '체중', unit: 'kg', min: 30, max: 250, value: s.weightKg });
      const waist = numberInput({ label: '허리둘레 (선택)', unit: 'cm', min: 40, max: 200, value: s.waistCm });
      const sexErr = h('div', { class: 'error' });
      return [
        progress(2),
        h('h1', { text: '몸 정보' }),
        height.el, birth.el,
        h('div', { class: 'stack' }, h('span', { class: 'field-label', text: '성별 (AFT 점수표 열)' }),
          chips([{ value: 'M', label: '남성' }, { value: 'F', label: '여성' }], s.sex, { label: '성별', onChange: (v) => { s.sex = v; sexErr.textContent = ''; } }), sexErr),
        weight.el, waist.el,
        nav({
          onNext: () => {
            s.heightCm = height.input.value; s.birthYear = birth.input.value; s.weightKg = weight.input.value; s.waistCm = waist.input.value;
            const okH = height.read().ok;
            const b = birth.read();
            const okB = b.ok && Number.isInteger(b.value);
            if (b.ok && !okB) birth.input.setAttribute('aria-invalid', 'true');
            const okW = weight.read().ok;
            const okWaist = !s.waistCm.trim() || waist.read().ok;
            if (!s.sex) sexErr.textContent = '성별을 골라 주세요';
            if (okH && okB && okW && okWaist && s.sex) go(3);
          },
        }),
      ];
    },
    3: () => {
      const y0 = Number(ctx.today().slice(0, 4));
      const years = [y0, y0 + 1, y0 + 2, y0 + 3].map((y) => ({ value: y, label: `${y}년` }));
      const months = Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: `${i + 1}월` }));
      const ok = s.enlistUnknown || (s.enlistYear && s.enlistMonth);
      const enlistErr = h('div', { class: 'error' });
      return [
        progress(3),
        h('h1', { text: '입대 예정' }),
        h('p', { class: 'muted', text: '입대 달에 맞춰 운동 단계를 나눠요. 모르면 미정을 고르세요 (2028년 3월로 가정해요).' }),
        chips(years, s.enlistUnknown ? null : s.enlistYear, { label: '입대 연도', onChange: (v) => { s.enlistYear = v; s.enlistUnknown = false; draw(); } }),
        chips(months, s.enlistUnknown ? null : s.enlistMonth, { label: '입대 달', onChange: (v) => { s.enlistMonth = v; s.enlistUnknown = false; draw(); } }),
        chips([{ value: 'unknown', label: '미정' }], s.enlistUnknown ? 'unknown' : null, { label: '미정', onChange: () => { s.enlistUnknown = true; s.enlistYear = null; s.enlistMonth = null; draw(); } }),
        h('h2', { text: '목표 기준' }),
        chips([{ value: 'combat', label: '전투 병과 350점 (추천)' }, { value: 'general', label: '일반 300점' }], s.standard, { label: '목표 기준', onChange: (v) => { s.standard = v; } }),
        h('p', { class: 'muted small', text: '전투 기준은 성별과 상관없이 남성 열 점수표를 써요. 더 엄격한 쪽으로 준비하면 안전해요.' }),
        enlistErr,
        nav({ disabled: !ok, onNext: () => {
          const now = ctx.today().slice(0, 7);
          if (!s.enlistUnknown && `${s.enlistYear}-${String(s.enlistMonth).padStart(2, '0')}` < now) { enlistErr.textContent = '지난 달은 고를 수 없어요'; return; }
          go(4);
        } }),
      ];
    },
    4: () => [
      progress(4),
      h('h1', { text: '일주일에 몇 번 운동할까요?' }),
      chips([3, 4, 5].map((d) => ({ value: d, label: `${d}회` })), s.daysPerWeek, { label: '주 운동 횟수', onChange: (v) => { s.daysPerWeek = v; } }),
      h('p', { class: 'muted', text: '바쁜 주에는 홈에서 그 주만 2회로 줄일 수 있어요.' }),
      nav({ onNext: () => go(5) }),
    ],
    5: () => {
      const name = h('input', { class: 'input', 'aria-label': '헬스장 이름', value: s.gymName, maxlength: '30' });
      const list = ctx.data.equipment.map((e) => ({ value: e.id, label: e.name }));
      return [
        progress(5),
        h('h1', { text: '헬스장과 기구' }),
        h('label', { class: 'stack' }, h('span', { class: 'field-label', text: '헬스장 이름' }), name),
        h('p', { class: 'muted small', text: '있는 기구를 골라 주세요. 없는 기구를 쓰는 운동은 대체 운동으로 바꿔요. 헬스장은 설정에서 더 넣을 수 있어요.' }),
        chips(list, s.equipment, { multi: true, label: '기구', onChange: (v) => { s.equipment = v; } }),
        nav({
          onNext: () => { s.gymName = name.value.trim() || '내 헬스장'; go(6); },
          later: () => { s.gymName = '내 헬스장'; s.equipment = [...COMMON_EQUIPMENT]; go(6); },
        }),
      ];
    },
    6: () => {
      const push = numberInput({ label: '푸쉬업 (한 번에)', unit: '개', min: 0, max: 200, value: s.pushups });
      const run = numberInput({ label: '쉬지 않고 달리기', unit: '분', min: 0, max: 300, value: s.runMin });
      return [
        progress(6),
        h('h1', { text: '지금 수준' }),
        h('p', { class: 'muted', text: '모르면 나중에 해도 돼요. 그러면 가장 쉬운 단계부터 시작해요.' }),
        push.el, run.el,
        nav({
          onNext: () => {
            s.pushups = push.input.value; s.runMin = run.input.value;
            const okP = !s.pushups.trim() || push.read().ok;
            const okR = !s.runMin.trim() || run.read().ok;
            if (okP && okR) go(7);
          },
          later: () => { s.pushups = ''; s.runMin = ''; go(7); },
        }),
      ];
    },
    7: () => [
      progress(7),
      h('h1', { text: '시작하기 전에' }),
      h('ul', { class: 'stack' },
        h('li', { text: '이 앱은 의료 조언이 아니에요. 운동 방법과 양을 제안할 뿐이에요.' }),
        h('li', { text: '관절이 찌르듯 아프면 그 운동을 멈추세요. 통증이 3일 넘게 가면 병원 진료를 받으세요.' }),
        h('li', { text: '운동만으로는 체중이 천천히 줄 수 있어요. 허리둘레와 모의 AFT 점수로 변화를 보세요.' })),
      s.saveError ? banner('warn', s.saveError) : null,
      h('div', { class: 'spacer' }),
      nav({ nextLabel: '동의하고 시작', onNext: () => finish() }),
    ],
  };

  async function finish() {
    const today = ctx.today();
    const n = (v) => Number(String(v).trim().replace(',', '.'));
    const profile = {
      schemaVersion: 1, id: 'me',
      heightCm: n(s.heightCm), birthYear: n(s.birthYear), sex: s.sex, standard: s.standard, daysPerWeek: s.daysPerWeek,
      startDate: today,
      enlistTarget: s.enlistUnknown ? null : { year: s.enlistYear, month: s.enlistMonth },
      gyms: [{ id: 'g1', name: s.gymName, equipment: s.equipment }],
      lastPlace: 'g1', formChecked: {}, weekOverride: null, benchSafetyConfirmedAt: null,
      healthScreen: { answers: s.health.map(Boolean), date: today, noticeAcknowledgedAt: s.health.some(Boolean) ? today : null },
      level: { pushups: s.pushups.trim() ? n(s.pushups) : null, runMin: s.runMin.trim() ? n(s.runMin) : null },
    };
    const v = validateProfile(profile);
    if (!v.ok) { s.saveError = v.errors.join(', '); draw(); return; }
    try {
      await ctx.saveProfile(profile);
      await ctx.store.put('bodyLogs', { schemaVersion: 1, date: today, weightKg: n(s.weightKg), ...(s.waistCm.trim() ? { waistCm: n(s.waistCm) } : {}) });
      const push = ctx.data.exercises.find((e) => e.id === 'pushup');
      if (push) await ctx.store.put('exerciseStates', { ...initialState(push), variant: startVariant(s.pushups.trim()) });
    } catch (e) {
      s.saveError = `저장하지 못했어요. 다시 눌러 주세요 (${e.message})`;
      draw();
      return;
    }
    ctx.navigate('home');
  }

  function draw() {
    clear(root);
    if (s.step > 1) root.appendChild(h('div', { class: 'topbar' }, button('이전', { variant: 'ghost', onTap: () => go(s.step - 1) })));
    for (const el of views[s.step]()) if (el) root.appendChild(el);
    window.scrollTo(0, 0);
  }
  draw();
  return root;
}

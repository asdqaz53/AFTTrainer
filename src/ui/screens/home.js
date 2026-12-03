// 홈 (설계 8.2): 위는 읽는 정보, 아래 엄지 영역에 "오늘 운동 시작"
import { h, button, chips, card, banner, toast } from '../components.js';
import { phaseFor } from '../../core/phases.js';
import { resolveEnlist, aftColumn } from '../../core/profile.js';
import { enlistCountdown, weekStart, daysBetween, addDays, ageOn } from '../../core/dates.js';
import { weeklyCount, homeWeeklyCount, HOME_TARGET_PER_WEEK } from '../../core/planner.js';
import { effectiveDaysPerWeek, validateWeekOverride, deriveAdjustments } from '../../core/checkin.js';
import { backupDue } from '../../core/backup.js';
import { painSkipWarning } from '../../core/records.js';
import { ageBandFor } from '../../core/aft.js';
import { formatDuration } from '../../core/units.js';
import { loadHistory, previewPlan, sessionMinutes, PHASE_NAMES, exerciseName, lastCheckIn } from '../history.js';
import { JOINT_NAMES } from '../../core/planner.js';

function trend(list, key, today) {
  const withVal = list.filter((x) => typeof x[key] === 'number');
  if (!withVal.length) return null;
  const last = withVal[withVal.length - 1];
  const from = withVal.find((x) => x.date >= addDays(today, -28)) || last;
  return { from: from[key], to: last[key], same: from === last };
}

function dots(done, target) {
  const d = h('div', { class: 'dots', 'aria-hidden': 'true' });
  for (let i = 0; i < Math.max(target, done); i++) d.appendChild(h('i', { class: i < done ? 'dot done' : 'dot' }));
  return d;
}

export async function render(ctx) {
  const today = ctx.today();
  const p = ctx.profile;
  const hist = await loadHistory(ctx.store);
  const enlist = resolveEnlist(p);
  const ph = phaseFor({ startDate: p.startDate, enlist, today });
  const cd = enlistCountdown(today, enlist);
  const preview = previewPlan(ctx, hist);
  const current = await ctx.store.currentSession();
  const root = h('main', { class: 'screen', dataset: { screen: 'home' } });

  // 맨 위: 입대까지, 단계
  root.appendChild(h('div', { class: 'stack' },
    h('p', { class: 'muted', text: `입대까지 D-${Math.max(0, cd.days)}${enlist.assumed ? ' (가정)' : ''} · ${PHASE_NAMES[ph.phase]} ${ph.weekInPhase}주차` }),
    preview.session
      ? h('h1', { text: preview.session.mode === 'mockAft' ? '다음: 모의 AFT' : `다음: ${preview.session.slotName} (약 ${sessionMinutes(ctx, preview.session)}분)` })
      : h('h1', { text: '루틴을 만들 수 없어요' })));
  if (!preview.session) root.appendChild(banner('warn', preview.notices[0] || '프로필을 확인해 주세요'));
  if (ph.shortWarning) root.appendChild(banner('info', '입대까지 남은 기간이 짧아 기초 단계를 4주만 하고 AFT 맞춤 단계로 가요.'));

  // 백업
  if (backupDue(ctx.settings, today)) {
    const days = ctx.settings.lastBackupAt ? daysBetween(ctx.settings.lastBackupAt.slice(0, 10), today) : null;
    root.appendChild(banner('warn', days != null ? `마지막 백업 ${days}일 전` : '아직 백업을 안 했어요', button('백업', { onTap: () => ctx.navigate('backup') })));
  }

  if (current) {
    root.appendChild(banner('info', '끝내지 않은 운동이 있어요. 아래 버튼으로 이어서 하세요'));
  }
  if (ctx.updateReady && !current) {
    root.appendChild(banner('info', '업데이트가 있어요', button('적용', { variant: 'action', onTap: () => ctx.applyUpdate() })));
  }

  // 통증 경고 (C-07, RF-5b)
  const last = lastCheckIn(hist);
  if (last) {
    const adj = deriveAdjustments(last, hist.checkIns.slice(-6));
    if (adj.painWarning) root.appendChild(banner('warn', `${JOINT_NAMES[adj.painWarning.joint]} 통증이 ${adj.painWarning.streak}회 연속이에요. 운동을 쉬고 병원 진료를 받아 보세요.`));
  }
  const seenIds = new Set(hist.sessions.flatMap((s) => (s.items || []).map((i) => i.exerciseId)));
  for (const id of seenIds) {
    if (painSkipWarning(hist.sessions, id)) root.appendChild(banner('warn', `${exerciseName(ctx, id)}을(를) 아파서 3번 연속 건너뛰었어요. 그 부위 진료를 받아 보세요.`));
  }

  // 이번 주
  const target = effectiveDaysPerWeek(p, today);
  const count = weeklyCount(hist.sessions, today);
  const homeCount = homeWeeklyCount(hist.sessions, today);
  const weekCard = card(
    h('div', { class: 'card-title' }, h('h3', { text: `이번 주 ${count}/${target}` }), dots(count, target)),
    // 헬스장은 기구 위주라 AFT 종목인 푸쉬업·플랭크는 홈트가 맡는다 (결정 55, 58)
    h('p', { class: homeCount >= HOME_TARGET_PER_WEEK ? 'muted small' : 'small', dataset: { homeWeek: '' }, text: `홈트 ${homeCount}/${HOME_TARGET_PER_WEEK} · 푸쉬업·플랭크는 홈트에서 해요${homeCount >= HOME_TARGET_PER_WEEK ? '' : ' (20분이면 충분해요)'}` }),
  );
  const overrideBox = h('div', { class: 'stack', dataset: { weekOverride: '' }, hidden: true },
    h('p', { class: 'muted small', text: '이번 주만 횟수를 바꿔요. 다음 주 월요일에 원래대로 돌아가요.' }),
    chips([2, 3, 4, 5].map((d) => ({ value: d, label: `${d}회` })), target, {
      label: '이번 주 횟수',
      onChange: async (days) => {
        const o = { weekStart: weekStart(today), days };
        if (!validateWeekOverride(o).ok) return;
        await ctx.saveProfile({ ...p, weekOverride: days === p.daysPerWeek ? null : o });
        ctx.navigate('home');
      },
    }));
  weekCard.appendChild(h('button', { type: 'button', class: 'btn-link', onClick: () => { overrideBox.hidden = !overrideBox.hidden; } }, '이번 주만 바꾸기'));
  weekCard.appendChild(overrideBox);
  root.appendChild(weekCard);

  // 몸 변화
  const w = trend(hist.bodyLogs, 'weightKg', today);
  const waist = trend(hist.bodyLogs, 'waistCm', today);
  root.appendChild(card(
    h('div', { class: 'card-title' }, h('h3', { text: '몸 변화 (4주)' })),
    h('p', { text: w ? (w.same ? `체중 ${w.to} kg` : `체중 ${w.from} → ${w.to} kg`) : '체중 기록이 없어요' }),
    waist ? h('p', { text: waist.same ? `허리 ${waist.to} cm` : `허리 ${waist.from} → ${waist.to} cm` }) : h('p', { class: 'muted small', text: '허리둘레는 주 1회 재면 변화를 보기 좋아요' }),
    button('체중·허리 기록', { onTap: () => ctx.navigate('bodylog') })));

  // AFT
  const lastMock = hist.mockTests[hist.mockTests.length - 1];
  const band = ageBandFor(ageOn(p.birthYear, today), ctx.data.scoring.ageBands);
  const runRows = band ? ctx.data.scoring.events['2MR'].table[band][aftColumn(p)] : null;
  const sixty = runRows ? (runRows.find((r) => r[1] === 60) || [])[0] : null;
  const lastMockSession = [...hist.sessions].reverse().find((s) => s.mode === 'mockAft' && s.completedAt);
  const mockFrom = (lastMockSession && lastMockSession.date) || (lastMock && lastMock.date) || p.startDate;
  const untilMock = daysBetween(today, addDays(mockFrom, 28));
  root.appendChild(card(
    h('div', { class: 'card-title' }, h('h3', { text: 'AFT' })),
    h('p', { text: `2마일 ${lastMock && lastMock.results['2MR'] ? `최근 ${formatDuration(lastMock.results['2MR'])}` : '기록 없음'}${sixty ? ` · 60점 기준 ${formatDuration(sixty)}` : ''}` }),
    h('p', { class: 'muted', text: ph.phase === 'P1' ? '모의 AFT는 P2부터 4주마다 해요' : untilMock > 0 ? `다음 모의 AFT: ${untilMock}일 뒤` : '다음 운동 날에 모의 AFT를 해요' })));

  root.appendChild(h('div', { class: 'spacer' }));
  root.appendChild(h('div', { class: 'thumb-zone' },
    button(current ? '하던 운동 이어서 하기' : '오늘 운동 시작', {
      variant: 'action', size: 'xl', block: true,
      disabled: !preview.session && !current,
      onTap: () => ctx.navigate(current ? 'session' : 'checkin'),
    })));

  if (ctx.flash) { toast(ctx.flash); ctx.flash = null; }
  return root;
}

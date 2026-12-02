// 세션 끝 요약: 오늘 세운 최고 기록과 다음 무게 변화 (설계 8.4)
import { h, button, card } from '../components.js';
import { exerciseName } from '../history.js';
import { formatDuration } from '../../core/units.js';

const AFT_NAMES = { MDL: '데드리프트', HRP: '핸드릴리즈 푸쉬업', SDC: '스프린트·드래그·캐리', PLK: '플랭크', '2MR': '2마일' };

export function recordLabel(ctx, key, value) {
  const [kind, id] = key.includes(':') ? key.split(':') : [key, ''];
  const name = id ? exerciseName(ctx, id) : '';
  if (kind === 'kg') return `${name} ${value} kg`;
  if (kind === 'reps') return `${name} ${value}회`;
  if (kind === 'sec') return `${name} ${value}초`;
  if (key === 'runMaxKm') return `한 번에 가장 멀리 ${value.toFixed(2)} km`;
  if (key === 'run2mi') return `2마일 ${formatDuration(value)}`;
  if (kind === 'aft') return id === 'total' ? `모의 AFT 총점 ${value}점` : `모의 AFT ${AFT_NAMES[id] || id} ${value}점`;
  return `${value}`;
}

export function render(ctx) {
  const s = ctx.lastSummary || { changes: [], records: [], minutes: 0 };
  const root = h('main', { class: 'screen full', dataset: { screen: 'summary' } },
    h('h1', { text: '수고했어요!' }),
    h('p', { class: 'muted', text: `${s.minutes || 0}분 운동했어요.` }));
  if (s.records.length) {
    root.appendChild(card(h('h2', { text: '오늘 세운 최고 기록' }),
      h('ul', { class: 'list', dataset: { records: '' } }, ...s.records.map((r) => h('li', { class: 'list-item' }, h('span', { class: 'pr-badge new', text: '최고 기록!' }), h('span', { class: 'grow', text: recordLabel(ctx, r.key, r.value) }), h('span', { class: 'muted small', text: `전 ${r.previous}` }))))));
  }
  if (s.changes.length) {
    root.appendChild(card(h('h2', { text: '다음에는' }),
      h('ul', { class: 'list' }, ...s.changes.map((c) => h('li', { class: 'list-item' }, h('span', { class: 'grow', text: c.name }), h('span', { text: c.text }))))));
  }
  if (s.notices && s.notices.length) root.appendChild(card(...s.notices.map((n) => h('p', { class: 'muted small', text: n }))));
  root.append(h('div', { class: 'spacer' }), h('div', { class: 'thumb-zone' }, button('홈으로', { variant: 'action', size: 'xl', block: true, onTap: () => ctx.navigate('home') })));
  return root;
}

// 바벨 운동 자세 확인 (설계 6.6): 체크리스트를 모두 체크하면 그 운동의 자세 확인 날짜를 저장한다
import { h, button, card, clear } from '../components.js';
import { LOCKED, unlockWeeks } from '../../core/locks.js';
import { daysBetween } from '../../core/dates.js';
import { formatKoreanDate } from '../time.js';

export function render(ctx) {
  const root = h('main', { class: 'screen full', dataset: { screen: 'formcheck' } });
  const draw = () => {
    clear(root);
    const p = ctx.profile;
    const weeks = Math.max(0, Math.floor(daysBetween(p.startDate, ctx.today()) / 7));
    root.append(
      h('div', { class: 'topbar' }, button('닫기', { variant: 'ghost', onTap: () => ctx.navigate('settings') })),
      h('h1', { text: '바벨 운동 자세 확인' }),
      h('p', { class: 'muted', text: '헬스장 트레이너나 자세를 아는 사람에게 빈 바로 보여 주고 아래 항목을 확인받으세요. 다 맞으면 [자세 확인 완료]를 눌러요.' }),
      h('p', { class: 'muted small', text: `지금 운동한 지 ${weeks}주예요.` }));
    for (const id of LOCKED) {
      const ex = ctx.data.exercises.find((e) => e.id === id);
      if (!ex) continue;
      const checked = new Set();
      const doneAt = (p.formChecked || {})[id];
      const finish = button('자세 확인 완료', { variant: 'action', block: true, disabled: true, onTap: async () => {
        await ctx.saveProfile({ ...ctx.profile, formChecked: { ...(ctx.profile.formChecked || {}), [id]: ctx.today() } });
        draw();
      } });
      const items = (ex.formChecklist || []).map((text, i) => {
        const b = h('button', { type: 'button', class: 'chip', 'aria-pressed': 'false', dataset: { check: String(i) }, text });
        b.addEventListener('click', () => {
          if (checked.has(i)) checked.delete(i); else checked.add(i);
          b.setAttribute('aria-pressed', checked.has(i) ? 'true' : 'false');
          finish.disabled = checked.size !== ex.formChecklist.length;
        });
        return b;
      });
      root.appendChild(h('section', { class: 'card', dataset: { lock: id } },
        h('div', { class: 'card-title' }, h('h3', { text: ex.name }), h('span', { class: 'muted small', text: `운동 ${unlockWeeks(id)}주 + 자세 확인` })),
        doneAt
          ? h('p', { text: `✓ 확인함 (${formatKoreanDate(doneAt)})${weeks < unlockWeeks(id) ? ` · ${unlockWeeks(id) - weeks}주 뒤에 열려요` : ''}` })
          : h('div', { class: 'stack' }, h('div', { class: 'chips' }, ...items), finish)));
    }
    root.appendChild(card(h('p', { class: 'muted small', text: '1차 버전에는 바벨 운동의 동작 그림이 아직 없어서, 열려도 루틴에는 그림이 생긴 뒤에 나와요.' })));
  };
  draw();
  return root;
}

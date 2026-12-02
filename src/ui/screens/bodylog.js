// 체중·허리 기록 (설계 5.2): 체중 필수, 허리 선택. 같은 날 다시 쓰면 덮어쓴다
import { h, button, numberInput, banner } from '../components.js';
import { formatKoreanDate } from '../time.js';

export async function render(ctx) {
  const today = ctx.today();
  const logs = (await ctx.store.list('bodyLogs')).sort((a, b) => (a.date < b.date ? 1 : -1));
  const todays = logs.find((l) => l.date === today);
  const weight = numberInput({ label: '체중', unit: 'kg', min: 30, max: 250, value: todays ? todays.weightKg : '' });
  const waist = numberInput({ label: '허리둘레 (선택)', unit: 'cm', min: 40, max: 200, value: todays && todays.waistCm ? todays.waistCm : '' });
  const err = h('div');
  const save = async () => {
    const w = weight.read();
    const hasWaist = waist.input.value.trim() !== '';
    const ws = hasWaist ? waist.read() : { ok: true };
    if (!w.ok || !ws.ok) return;
    try {
      await ctx.store.put('bodyLogs', { schemaVersion: 1, date: today, weightKg: w.value, ...(hasWaist ? { waistCm: ws.value } : {}) });
      ctx.flash = '저장했어요';
      ctx.navigate('home');
    } catch (e) {
      err.replaceChildren(banner('warn', `저장하지 못했어요: ${e.message}`));
    }
  };
  return h('main', { class: 'screen full', dataset: { screen: 'bodylog' } },
    h('div', { class: 'topbar' }, button('닫기', { variant: 'ghost', onTap: () => ctx.navigate('home') }), h('span', { class: 'status', text: formatKoreanDate(today) })),
    h('h1', { text: '체중·허리 기록' }),
    h('p', { class: 'muted small', text: '체중은 하루에 1~2kg 오르내려요. 같은 시간(아침, 화장실 다녀온 뒤)에 재면 비교하기 좋아요.' }),
    weight.el, waist.el, err,
    logs.length ? h('ul', { class: 'list' }, ...logs.slice(0, 5).map((l) => h('li', { class: 'list-item' },
      h('span', { class: 'grow', text: formatKoreanDate(l.date) }), h('span', { text: `${l.weightKg} kg${l.waistCm ? ` · ${l.waistCm} cm` : ''}` })))) : null,
    h('div', { class: 'spacer' }),
    h('div', { class: 'thumb-zone' }, button('저장', { variant: 'action', size: 'xl', block: true, onTap: save })));
}

// 폰 교체 도움말 (설계 9.3)
import { h, button, card } from '../components.js';

export function render(ctx) {
  return h('main', { class: 'screen full', dataset: { screen: 'help' } },
    h('div', { class: 'topbar' }, button('닫기', { variant: 'ghost', onTap: () => ctx.navigate(ctx.profile ? 'settings' : 'onboarding') })),
    h('h1', { text: '폰 바꿀 때' }),
    card(h('ol', { class: 'stack' },
      h('li', { text: '옛 폰: 설정 → 백업 내보내기·불러오기 → 백업 파일 저장(또는 공유하기). 카톡 "나에게 보내기"나 드라이브에 올려요.' }),
      h('li', { text: '새 폰: 같은 앱 주소를 크롬으로 열고, 메뉴에서 "홈 화면에 추가"를 눌러요.' }),
      h('li', { text: '새 폰 앱의 첫 화면에서 [백업에서 불러오기] → 받은 파일을 골라요.' }),
      h('li', { text: '두 폰의 기록 화면에서 마지막 운동 날짜가 같은지 확인해요. 같으면 끝이에요.' }))),
    card(h('p', { class: 'muted small', text: '기록은 서버 없이 휴대폰 안에만 있어요. 앱을 지우거나 브라우저 데이터를 지우면 기록도 사라지니, 일주일에 한 번 백업해 두세요.' })));
}

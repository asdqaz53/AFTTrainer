// 자리 표시 첫 설정 화면. Task 15에서 채운다.
import { h, button } from '../components.js';

export function render() {
  return h('main', { class: 'screen full', dataset: { screen: 'onboarding' } },
    h('h1', { text: 'AFT 트레이너' }),
    h('p', { class: 'muted', text: '입대 전 체력 시험(AFT)을 준비하는 운동 도우미예요.' }),
    h('div', { class: 'spacer' }),
    h('div', { class: 'thumb-zone' }, button('시작하기', { variant: 'action', size: 'xl', block: true })));
}

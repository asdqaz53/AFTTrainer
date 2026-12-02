// 자리 표시 화면. 다음 작업에서 채운다.
import { h } from '../components.js';

export function render() {
  return h('main', { class: 'screen', dataset: { screen: 'formcheck' } }, h('h1', { text: '준비 중' }));
}

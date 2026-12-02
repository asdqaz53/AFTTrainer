// 화면 부품 (설계 8.0). CSP가 인라인 style 속성을 막으므로 스타일은 클래스나 el.style로만 준다.
import { parseKg } from '../core/units.js';

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'style') Object.assign(el.style, v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'value') el.value = v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

// variant: 'default' | 'action' | 'ghost' | 'danger' | 'easy' | 'ok' | 'hard'. size: 'xl'이면 72px
export function button(label, { variant = 'default', size, onTap, sub, block = false, disabled = false, attrs = {} } = {}) {
  const cls = ['btn'];
  if (variant !== 'default') cls.push(`btn-${variant}`);
  if (size === 'xl') cls.push('btn-xl');
  if (block) cls.push('btn-block');
  const b = h('button', { type: 'button', class: cls.join(' '), disabled, ...attrs }, h('span', { text: label }), sub ? h('span', { class: 'sub', text: sub }) : null);
  if (onTap) b.addEventListener('click', (e) => { if (!b.disabled) onTap(e); });
  return b;
}

// options: [{value, label}] 또는 문자열. multi면 여러 개, 아니면 하나. onChange(selected)
export function chips(options, selected, { multi = false, onChange, danger = false, label } = {}) {
  const opts = options.map((o) => (typeof o === 'object' ? o : { value: o, label: String(o) }));
  let sel = multi ? new Set(selected || []) : selected;
  const wrap = h('div', { class: 'chips', role: 'group', 'aria-label': label || null });
  const render = () => {
    for (const b of wrap.children) {
      const v = b.dataset.value;
      const on = multi ? sel.has(v) : String(sel) === v;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  };
  for (const o of opts) {
    const b = h('button', { type: 'button', class: danger ? 'chip chip-danger' : 'chip', dataset: { value: String(o.value) }, text: o.label });
    b.addEventListener('click', () => {
      const raw = opts.find((x) => String(x.value) === b.dataset.value).value;
      if (multi) {
        if (sel.has(raw)) sel.delete(raw); else sel.add(raw);
        if (onChange) onChange([...sel]);
      } else {
        sel = raw;
        if (onChange) onChange(raw);
      }
      render();
    });
    wrap.appendChild(b);
  }
  render();
  return wrap;
}

function toastRoot() {
  let r = document.getElementById('toast-root');
  if (!r) { r = h('div', { id: 'toast-root', 'aria-live': 'polite' }); document.body.appendChild(r); }
  return r;
}

// 되돌리기 토스트 (설계 8.0-4). action: {label, onTap}
export function closeToasts() {
  const r = document.getElementById('toast-root');
  if (r) clear(r);
}

// 토스트는 한 번에 하나만. 새 토스트가 오면 이전 것은 닫힌다 (지난 되돌리기가 남지 않게)
export function toast(text, { action, ms = 5000 } = {}) {
  const root = toastRoot();
  clear(root);
  let timer = null;
  const close = () => { clearTimeout(timer); if (el.parentNode) el.parentNode.removeChild(el); };
  const el = h('div', { class: 'toast', role: 'status' },
    h('span', { class: 'grow', text }),
    action ? button(action.label, { onTap: () => { close(); action.onTap(); } }) : null);
  root.appendChild(el);
  timer = setTimeout(close, ms);
  return { close, el };
}

// 되돌릴 수 없는 작업에만 쓰는 확인 창 (설계 8.0-4)
export function confirmDialog(text, { ok = '확인', cancel = '취소', danger = false, detail } = {}) {
  return new Promise((resolve) => {
    const done = (v) => { if (back.parentNode) back.parentNode.removeChild(back); resolve(v); };
    const back = h('div', { class: 'modal-back', role: 'dialog', 'aria-modal': 'true' },
      h('div', { class: 'modal' },
        h('h2', { text }),
        detail ? (detail instanceof Node ? detail : h('p', { class: 'muted', text: detail })) : null,
        h('div', { class: 'btn-row' },
          button(cancel, { onTap: () => done(false), attrs: { 'data-role': 'cancel' } }),
          button(ok, { variant: danger ? 'danger' : 'action', onTap: () => done(true), attrs: { 'data-role': 'ok' } }))));
    document.body.appendChild(back);
  });
}

// 큰 알림 팝업 (휴식 끝, 러닝 구간). 8초 뒤 저절로 닫힌다
export function alertPopup({ title, body }, { ms = 8000 } = {}) {
  const old = document.querySelector('.modal-back.alert-back');
  if (old) old.remove();
  const back = h('div', { class: 'modal-back alert-back', role: 'alertdialog', 'aria-live': 'assertive' },
    h('div', { class: 'modal alert' }, h('div', { class: 'num-m', text: title }), body ? h('p', { text: body }) : null,
      button('확인', { variant: 'action', size: 'xl', block: true, onTap: () => back.remove() })));
  document.body.appendChild(back);
  setTimeout(() => back.remove(), ms);
  return back;
}

// 숫자 입력. 쉼표는 소수점으로 받고 범위 밖은 이유를 보여 준다 (RF-3)
export function numberInput({ label, unit, min, max, value, placeholder, id } = {}) {
  const input = h('input', { class: 'input', type: 'text', inputmode: 'decimal', autocomplete: 'off', id: id || null, placeholder: placeholder || '', 'aria-label': label });
  if (value != null) input.value = String(value);
  const err = h('div', { class: 'error', 'aria-live': 'polite' });
  const el = h('label', { class: 'stack' }, h('span', { class: 'field-label', text: label }), h('div', { class: 'input-row' }, input, unit ? h('span', { class: 'unit', text: unit }) : null), err);
  const read = () => {
    const r = parseKg(input.value, { min, max });
    err.textContent = r.ok ? '' : r.reason;
    input.setAttribute('aria-invalid', r.ok ? 'false' : 'true');
    return r;
  };
  input.addEventListener('blur', () => { if (input.value.trim()) read(); });
  return { el, input, read };
}

export function card(...children) {
  return h('section', { class: 'card' }, ...children);
}

// 앱 안 SVG 아이콘 (외부 아이콘 없음)
const ICONS = {
  home: 'M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z',
  records: 'M4 20h16M7 16V9M12 16V5M17 16v-4',
  mock: 'M12 2l3 6 6 .9-4.5 4.3 1 6.3L12 16.6 6.5 19.5l1-6.3L3 8.9 9 8z',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  warn: 'M12 3l10 18H2zM12 10v5M12 18v.5',
  info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 11v6M12 7v.5',
  star: 'M12 2l3 6 6 .9-4.5 4.3 1 6.3L12 16.6 6.5 19.5l1-6.3L3 8.9 9 8z',
  close: 'M6 6l12 12M18 6L6 18',
};
export function icon(name, cls = 'icon') {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', cls);
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', ICONS[name] || ICONS.info);
  p.setAttribute('fill', 'none');
  p.setAttribute('stroke', 'currentColor');
  p.setAttribute('stroke-width', '2');
  p.setAttribute('stroke-linecap', 'round');
  p.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(p);
  return svg;
}

export function banner(kind, text, ...extra) {
  return h('div', { class: `banner ${kind}`, role: kind === 'warn' ? 'alert' : 'status' }, icon(kind === 'warn' ? 'warn' : 'info'), h('div', { class: 'grow', text }), ...extra);
}

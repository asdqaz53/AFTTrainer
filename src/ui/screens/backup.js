// 백업 내보내기·불러오기 (설계 9.2). 파일 이름·확장자는 보지 않고 내용으로 판단한다 (RF-4)
import { h, clear, button, card, banner, confirmDialog, toast } from '../components.js';
import { exportBackup, parseBackupText, validateBackup, importBackup, backupFileName } from '../../core/backup.js';
import { formatKoreanDate } from '../time.js';
import { DEFAULT_SETTINGS } from '../defaults.js';

function download(text, name) {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function render(ctx, params = {}) {
  const fromOnboarding = params.from === 'onboarding' || !ctx.profile;
  const root = h('main', { class: 'screen full', dataset: { screen: 'backup' } });
  const importBox = h('div', { class: 'stack' });
  const input = h('input', { type: 'file', hidden: true, 'aria-label': '백업 파일' });

  async function afterExport(nowIso) {
    await ctx.saveSettings({ lastBackupAt: nowIso });
    draw();
  }

  async function makeBackup() {
    const nowIso = ctx.nowIso();
    const b = exportBackup(await ctx.store.dumpAll(), nowIso);
    return { text: JSON.stringify(b), name: backupFileName(ctx.today()), nowIso };
  }

  function showPreview(backup, v) {
    clear(importBox);
    const p = v.preview;
    importBox.appendChild(h('section', { class: 'card', dataset: { preview: '' } },
      h('h3', { text: '이 백업 파일' }),
      h('p', { text: p.from ? `기간 ${formatKoreanDate(p.from)} ~ ${formatKoreanDate(p.to)}` : '운동 기록 없음' }),
      h('p', { text: `세션 ${p.sessions}개 · 마지막 운동 ${p.lastWorkout ? formatKoreanDate(p.lastWorkout) : '없음'}` }),
      p.exportedAt ? h('p', { class: 'muted small', text: `내보낸 때 ${formatKoreanDate(p.exportedAt)} ${p.exportedAt.slice(11, 16)}` }) : null,
      button('이 파일로 바꾸기', { variant: 'action', block: true, onTap: async () => {
        const ok = await confirmDialog('지금 기록을 이 파일로 바꿀까요?', { ok: '바꾸기', detail: '지금 기록은 바꾸기 전에 휴대폰 안에 자동으로 한 벌 보관해요.' });
        if (!ok) return;
        try {
          await importBackup(ctx.store, backup);
          await ctx.store.saveCurrentSession(null);
        } catch (e) {
          clear(importBox).appendChild(banner('warn', `불러오지 못했어요. 지금 기록은 그대로예요 (${e.message})`));
          return;
        }
        ctx.profile = await ctx.store.get('profile', 'me');
        const s = await ctx.store.get('settings', 'app');
        await ctx.saveSettings({ ...DEFAULT_SETTINGS, ...(s || {}) });
        ctx.flash = '백업을 불러왔어요';
        ctx.navigate(ctx.profile ? 'home' : 'onboarding');
      } })));
  }

  input.addEventListener('change', async () => {
    const f = input.files && input.files[0];
    input.value = '';
    if (!f) return;
    let text;
    try { text = await f.text(); } catch { clear(importBox).appendChild(banner('warn', '파일을 읽을 수 없어요')); return; }
    const parsed = parseBackupText(text);
    if (!parsed.ok) { clear(importBox).appendChild(banner('warn', parsed.reason)); return; }
    const v = validateBackup(parsed.backup);
    if (!v.ok) { clear(importBox).appendChild(banner('warn', v.reason)); return; }
    showPreview(parsed.backup, v);
  });

  function draw() {
    clear(root);
    root.append(
      h('div', { class: 'topbar' }, button('닫기', { variant: 'ghost', onTap: () => ctx.navigate(fromOnboarding ? 'onboarding' : 'settings') }), h('span', { class: 'status', text: '백업' })),
      h('h1', { text: fromOnboarding ? '백업에서 불러오기' : '백업' }));
    if (!fromOnboarding) {
      const last = ctx.settings.lastBackupAt;
      const exportCard = card(
        h('h2', { text: '내보내기' }),
        h('p', { text: '운동·체중 기록이 들어 있는 개인 파일이에요. 카톡 "나에게 보내기"나 내 드라이브처럼 나에게만 보내세요.' }),
        h('p', { class: 'muted small', text: last ? `마지막 백업: ${formatKoreanDate(last)}` : '아직 백업을 안 했어요' }),
        button('백업 파일 저장', { variant: 'action', block: true, onTap: async () => {
          const b = await makeBackup();
          download(b.text, b.name);
          await afterExport(b.nowIso);
          toast('백업 파일을 저장했어요. 다운로드 폴더를 확인하세요');
        } }));
      const canShareFiles = (() => {
        try { return !!(navigator.canShare && navigator.canShare({ files: [new File(['{}'], 'x.json', { type: 'application/json' })] })); } catch { return false; }
      })();
      if (canShareFiles) {
        exportCard.appendChild(button('공유하기 (카톡·드라이브)', { block: true, onTap: async () => {
          const b = await makeBackup();
          try {
            await navigator.share({ files: [new File([b.text], b.name, { type: 'application/json' })], title: 'AFT 트레이너 백업' });
            await afterExport(b.nowIso);
          } catch { /* 사용자가 취소 */ }
        } }));
      }
      root.appendChild(exportCard);
    }
    root.appendChild(card(
      h('h2', { text: '불러오기' }),
      h('p', { class: 'muted', text: '예전 폰에서 내보낸 백업 파일을 고르세요. 이름이 바뀌었거나 .txt로 저장된 파일도 괜찮아요.' }),
      input,
      button('백업 파일 고르기', { block: true, onTap: () => input.click() }),
      importBox));
    root.appendChild(button('폰 바꿀 때 (도움말)', { variant: 'ghost', block: true, onTap: () => ctx.navigate('help') }));
  }
  draw();
  return root;
}

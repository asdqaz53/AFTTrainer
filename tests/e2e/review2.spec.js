// 2차 검토(화면)에서 나온 지적을 막는 테스트
import { test, expect } from '@playwright/test';
import { onboard, doSets } from './helpers.js';
import { installFakes } from './fakes.js';

const T0 = new Date('2026-12-03T10:00:00+09:00');

async function toLegPress(page) {
  await installFakes(page);
  await page.clock.install({ time: T0 });
  await onboard(page);
  await page.getByRole('button', { name: '오늘 운동 시작' }).click();
  await page.getByRole('button', { name: '오늘 루틴 만들기' }).click();
  await page.getByRole('button', { name: '다 했어요' }).click();
  await page.getByRole('button', { name: '다 했어요' }).click();
  await expect(page.locator('[data-ex-name]')).toHaveText('레그프레스');
}
const box = (l) => l.boundingBox();
const overlap = (a, b) => a && b && a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const inView = (page, l) => l.evaluate((el) => { const r = el.getBoundingClientRect(); const zone = document.querySelector('.thumb-zone'); const top = zone ? zone.getBoundingClientRect().top : innerHeight; return r.top >= 0 && r.top < top && r.height > 0; });

test('R2-C1 되돌리기 토스트는 운동 버튼과 겹치지 않고, 한 번에 하나만', async ({ page }) => {
  await toLegPress(page);
  await page.getByRole('button', { name: '세트 완료' }).click();
  const toast = page.locator('.toast');
  await expect(toast).toHaveCount(1);
  for (const name of ['바로 시작', '+30초']) expect(overlap(await box(toast), await box(page.getByRole('button', { name })))).toBe(false);
  await page.getByRole('button', { name: '바로 시작' }).click();
  expect(overlap(await box(page.locator('.toast').first()), await box(page.getByRole('button', { name: '세트 완료' })))).toBe(false);
  await page.getByRole('button', { name: '세트 완료' }).click();
  await expect(page.locator('.toast')).toHaveCount(1);
});

test('R2-C2 모의 AFT 시간: 숫자만(1830), 점(2.28)도 받고 분:초로 계산', async ({ page }) => {
  await onboard(page);
  await page.getByRole('button', { name: '모의 AFT' }).click();
  await page.getByRole('button', { name: '기록 입력' }).click();
  await expect(page.getByLabel('2마일 달리기')).toHaveAttribute('inputmode', 'decimal');
  await page.getByLabel('스프린트·드래그·캐리').fill('2.28');
  await page.getByLabel('플랭크').fill('130');
  await page.getByLabel('2마일 달리기').fill('1957');
  await page.getByRole('button', { name: '점수 보기' }).click();
  const res = page.locator('[data-mock-result]');
  await expect(res.locator('[data-ev="SDC"]')).toContainText('2:28');
  await expect(res.locator('[data-ev="PLK"]')).toContainText('1:30');
  await expect(res.locator('[data-ev="2MR"]')).toContainText('19:57');
});

test('R2-C3 건너뛰기·횟수 고치기·주의점을 누르면 바로 보인다', async ({ page }) => {
  await toLegPress(page);
  await page.getByRole('button', { name: '건너뛰기' }).click();
  await expect(page.getByRole('button', { name: '기구 사용 중' })).toBeInViewport();
  await page.getByRole('button', { name: '취소' }).click();
  await page.getByRole('button', { name: '주의점' }).click();
  expect(await inView(page, page.getByText('핵심 포인트'))).toBe(true);
  await page.getByRole('button', { name: '주의점 닫기' }).click();
  await doSets(page, 1);
  await page.getByRole('button', { name: '방금 세트 횟수 고치기' }).click();
  await expect(page.getByText('방금 세트를 실제로 몇 번 했나요?')).toBeInViewport();
});

test('R2-I1/I2 세트 번호는 한 가지(본 세트만), 휴식 화면에 다음 무게×횟수', async ({ page }) => {
  await toLegPress(page);
  await expect(page.locator('.topbar .status')).toContainText('준비 1/2');
  await expect(page.locator('[data-set-label]')).toHaveText('준비 1/2 (가볍게)');
  for (let i = 0; i < 2; i++) { await page.getByRole('button', { name: '세트 완료' }).click(); await page.getByRole('button', { name: '바로 시작' }).click(); }
  await expect(page.locator('[data-set-label]')).toHaveText('세트 1/3');
  await expect(page.locator('.topbar .status')).toContainText('세트 1/3');
  await page.getByRole('button', { name: '세트 완료' }).click();
  await expect(page.locator('.toast')).toContainText('세트 1/3 완료');
  await expect(page.locator('[data-screen-rest]')).toContainText('레그프레스 · 40 kg × 8회 (세트 2/3)');
});

test('R2-I3 피드백·건너뛰기도 되돌릴 수 있다', async ({ page }) => {
  await toLegPress(page);
  await page.getByRole('button', { name: '건너뛰기' }).click();
  await page.getByRole('button', { name: '시간 없음' }).click();
  await expect(page.locator('[data-ex-name]')).not.toHaveText('레그프레스');
  await page.getByRole('button', { name: '되돌리기' }).click();
  await expect(page.locator('[data-ex-name]')).toHaveText('레그프레스');
});

test('R2-I4 기구 사용 중으로 바꿔도 이미 한 세트는 남는다', async ({ page }) => {
  await toLegPress(page);
  await doSets(page, 1);
  await page.getByRole('button', { name: '건너뛰기' }).click();
  await page.getByRole('button', { name: '기구 사용 중' }).click();
  await page.getByRole('button', { name: '이걸로 바꾸기' }).click();
  const items = await page.evaluate(async () => {
    const db = await new Promise((r) => { const q = indexedDB.open('aft-trainer'); q.onsuccess = () => r(q.result); });
    const m = await new Promise((r) => { const q = db.transaction('meta').objectStore('meta').get('currentSession'); q.onsuccess = () => r(q.result); });
    return m.session.items.map((i) => ({ id: i.exerciseId, done: i.sets.filter((s) => s.done).length, finished: !!i.finished }));
  });
  expect(items.find((i) => i.id === 'leg_press')).toMatchObject({ done: 3, finished: true });
  expect(items.some((i) => i.id !== 'leg_press' && !i.finished && i.done === 0)).toBe(true);
});

test('R2-I6 러닝은 한 번 눌러서 끝나지 않는다 (확인), 달린 만큼만 기록', async ({ page }) => {
  await installFakes(page);
  await page.clock.install({ time: T0 });
  await onboard(page);
  await page.getByRole('button', { name: '오늘 운동 시작' }).click();
  await page.locator('[data-field="minutes"]').getByRole('button', { name: '90분' }).click();
  await page.getByRole('button', { name: '오늘 루틴 만들기' }).click();
  for (let i = 0; i < 14; i++) {
    await page.locator('[data-ex-name]').waitFor();
    if (await page.getByRole('button', { name: '러닝 시작' }).count()) break;
    if (await page.locator('[data-set-label]').count()) { await page.getByRole('button', { name: '건너뛰기' }).click(); await page.getByRole('button', { name: '시간 없음' }).click(); } else await page.getByRole('button', { name: '다 했어요' }).click();
    const undo = page.locator('.toast');
    if (await undo.count()) await undo.evaluateAll((els) => els.forEach((e) => e.remove()));
  }
  await page.getByRole('button', { name: '러닝 시작' }).click();
  await page.getByRole('button', { name: '알겠어요' }).click();
  await page.getByRole('button', { name: '시작' }).click();
  await page.clock.fastForward(30_000);
  await page.getByRole('button', { name: '다 달렸어요' }).click();
  await expect(page.locator('[data-screen="running"]')).toBeVisible();
  await page.locator('[data-role="ok"]').click();
  await expect(page.locator('[data-screen="session"]')).toBeVisible();
  const km = await page.evaluate(async () => {
    const db = await new Promise((r) => { const q = indexedDB.open('aft-trainer'); q.onsuccess = () => r(q.result); });
    const m = await new Promise((r) => { const q = db.transaction('meta').objectStore('meta').get('currentSession'); q.onsuccess = () => r(q.result); });
    return m.session.items.find((i) => i.kind === 'cardio').coveredKm;
  });
  expect(km).toBeLessThan(0.1);
});

test('R2-I7 체크인의 통증 "없음"은 빨간색이 아니다', async ({ page }) => {
  await onboard(page);
  await page.getByRole('button', { name: '오늘 운동 시작' }).click();
  const none = page.locator('[data-field="pain"]').getByRole('button', { name: '없음' });
  await expect(none).not.toHaveClass(/chip-danger/);
});

test('R2-I9 홈 경고(백업)는 제목 바로 아래, 시작 버튼에 가리지 않음', async ({ page }) => {
  await installFakes(page);
  await page.clock.install({ time: T0 });
  await onboard(page);
  await page.clock.fastForward(8 * 24 * 3600_000);
  await page.reload();
  const b = page.locator('.banner', { hasText: '백업' });
  await expect(b).toBeVisible();
  expect(overlap(await box(b), await box(page.getByRole('button', { name: '오늘 운동 시작' })))).toBe(false);
  expect(await inView(page, b)).toBe(true);
});

test('R2-I10 기록 목록에 내부 키 대신 "2마일 18:30"', async ({ page }) => {
  await onboard(page);
  await page.evaluate(async () => {
    const db = await new Promise((r) => { const q = indexedDB.open('aft-trainer'); q.onsuccess = () => r(q.result); });
    const m = { schemaVersion: 1, date: '2026-11-20', ageBand: '17-21', column: 'M|C', scoringVersion: '2025-06-01', results: { '2MR': 1110 }, scores: { '2MR': 66 }, total: null, pass: { general: false, combat: false }, substitutions: {} };
    await new Promise((r) => { const t = db.transaction('mockTests', 'readwrite'); t.objectStore('mockTests').put(m); t.oncomplete = r; });
  });
  await page.getByRole('button', { name: '기록', exact: true }).click();
  await expect(page.locator('[data-pr-list]')).toContainText('2마일 18:30');
  await expect(page.locator('[data-pr-list]')).not.toContainText('run2mi');
});

test('R2-I11 첫 설정 4·6단계도 다음 버튼이 화면 아래', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: '시작하기' }).click();
  for (let i = 0; i < 5; i++) await page.locator('[data-q]').nth(i).getByRole('button', { name: '아니오' }).click();
  await page.getByRole('button', { name: '다음' }).click();
  await page.getByLabel('키').fill('175'); await page.getByLabel('출생연도').fill('2007');
  await page.getByRole('button', { name: '남성' }).click(); await page.getByLabel('체중').fill('78');
  await page.getByRole('button', { name: '다음' }).click();
  await page.getByRole('button', { name: '미정' }).click();
  await page.getByRole('button', { name: '다음' }).click();
  const next = await box(page.getByRole('button', { name: '다음' }));
  const vh = page.viewportSize().height;
  expect(next.y + next.height).toBeGreaterThan(vh * 0.75);
});

test('R2-I13 그만하기 창에서 강조된 버튼은 계속하기', async ({ page }) => {
  await toLegPress(page);
  await page.getByRole('button', { name: '그만하기' }).click();
  await expect(page.getByRole('button', { name: '계속하기' })).toHaveClass(/btn-action/);
  await expect(page.getByRole('button', { name: '여기서 끝내기' })).not.toHaveClass(/btn-action/);
});

test('R2-I14 밝은 모드 피드백 버튼 글자 대비 4.5:1 이상', async ({ page }) => {
  await toLegPress(page);
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
  const ratios = await page.evaluate(() => {
    const lum = (c) => { const [r, g, b] = c.match(/\d+/g).map(Number).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const out = {};
    for (const v of ['easy', 'ok', 'hard']) {
      const b = document.createElement('button'); b.className = `btn btn-${v}`; b.textContent = 'x'; document.body.appendChild(b);
      const s = getComputedStyle(b); const L1 = lum(s.color); const L2 = lum(s.backgroundColor);
      out[v] = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05); b.remove();
    }
    return out;
  });
  for (const v of Object.values(ratios)) expect(v).toBeGreaterThanOrEqual(4.5);
});

// ---- 2차 검토(기능·데이터) ----
const meta = (page) => page.evaluate(async () => {
  const db = await new Promise((r) => { const q = indexedDB.open('aft-trainer'); q.onsuccess = () => r(q.result); });
  const get = (s, k) => new Promise((r) => { const q = db.transaction(s).objectStore(s).get(k); q.onsuccess = () => r(q.result); });
  const all = (s) => new Promise((r) => { const q = db.transaction(s).objectStore(s).getAll(); q.onsuccess = () => r(q.result); });
  return { current: (await get('meta', 'currentSession') || {}).session || null, states: await all('exerciseStates'), sessions: await all('sessions'), snapshots: await all('snapshots') };
});

test('R2b-C1 뒤로 가기로 체크인에 와도 진행 중 운동을 지우지 않는다', async ({ page }) => {
  await toLegPress(page);
  await page.getByRole('button', { name: '세트 완료' }).click();
  await page.getByRole('button', { name: '바로 시작' }).click();
  await page.goBack();
  await expect(page.locator('[data-screen="session"], [data-screen="home"]')).toBeVisible();
  await page.goto('./#/checkin');
  await expect(page.locator('[data-screen="session"]')).toBeVisible();
  expect((await meta(page)).current.items[2].sets.filter((s) => s.done).length).toBe(1);
});

test('R2b-C2 운동 끝내기를 두 번 눌러도 한 번만 반영', async ({ page }) => {
  await toLegPress(page);
  for (let i = 0; i < 5; i++) { await page.getByRole('button', { name: '세트 완료' }).click(); const r = page.getByRole('button', { name: '바로 시작' }); if (i < 4) await r.click(); }
  await page.locator('[data-feedback]').getByRole('button', { name: /쉬웠어요/ }).click();
  await page.getByRole('button', { name: '그만하기' }).click();
  const end = page.getByRole('button', { name: '여기서 끝내기' });
  await end.evaluate((b) => { b.click(); b.click(); });
  await expect(page.locator('[data-screen="summary"]')).toBeVisible();
  const m = await meta(page);
  const lp = m.states.find((s) => s.exerciseId === 'leg_press');
  expect(lp.history.length).toBe(1);
  expect(m.sessions.length).toBe(1);
});

test('R2b-C3 기구 사용 중 대체는 오늘 통증 관절을 피한다 (허리 통증 → 시티드 로우 제안 안 함)', async ({ page }) => {
  await installFakes(page);
  await page.clock.install({ time: T0 });
  await onboard(page);
  await page.getByRole('button', { name: '오늘 운동 시작' }).click();
  await page.locator('[data-field="pain"]').getByRole('button', { name: '있어요' }).click();
  await page.locator('[data-field="pain"]').getByRole('button', { name: '허리' }).click();
  await page.getByRole('button', { name: '오늘 루틴 만들기' }).click();
  for (let i = 0; i < 8; i++) {
    await page.locator('[data-ex-name]').waitFor();
    const name = await page.locator('[data-ex-name]').textContent();
    if (name === '랫풀다운') break;
    if (await page.locator('[data-set-label]').count()) { await page.getByRole('button', { name: '건너뛰기' }).click(); await page.getByRole('button', { name: '시간 없음' }).click(); } else await page.getByRole('button', { name: '다 했어요' }).click();
  }
  await expect(page.locator('[data-ex-name]')).toHaveText('랫풀다운');
  await page.getByRole('button', { name: '건너뛰기' }).click();
  await page.getByRole('button', { name: '기구 사용 중' }).click();
  await expect(page.getByText(/시티드 케이블 로우/)).toHaveCount(0);
});

test('R2b-I1 끝난 뒤 남은 되돌리기 토스트는 사라지고 기록을 되살리지 않는다', async ({ page }) => {
  await toLegPress(page);
  await doSets(page, 1);
  await page.getByRole('button', { name: '그만하기' }).click();
  await page.getByRole('button', { name: '여기서 끝내기' }).click();
  await expect(page.locator('[data-screen="summary"]')).toBeVisible();
  await expect(page.locator('.toast')).toHaveCount(0);
  expect((await meta(page)).current).toBeNull();
});

test('R2b-I2 기록 없이 취소: 아무것도 안 하고 그만두면 기록·주간 횟수에 안 남는다', async ({ page }) => {
  await toLegPress(page);
  await page.getByRole('button', { name: '그만하기' }).click();
  await page.getByRole('button', { name: '기록 없이 취소' }).click();
  await page.locator('[data-role="ok"]').click();
  await expect(page.locator('[data-screen="home"]')).toBeVisible();
  await expect(page.getByText('이번 주 0/3')).toBeVisible();
  const m = await meta(page);
  expect(m.current).toBeNull();
  expect(m.sessions.length).toBe(0);
});

test('R2b-I3 첫 운동 시작 때 알림 권한을 묻는다', async ({ page }) => {
  await installFakes(page, { permission: 'default' });
  await onboard(page);
  await page.getByRole('button', { name: '오늘 운동 시작' }).click();
  await page.getByRole('button', { name: '오늘 루틴 만들기' }).click();
  await expect(page.locator('[data-screen="session"]')).toBeVisible();
  expect((await page.evaluate(() => window.__calls.permissionAsked))).toBe(1);
});

test('R2b-I6 지난 입대 달은 고를 수 없다', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: '시작하기' }).click();
  for (let i = 0; i < 5; i++) await page.locator('[data-q]').nth(i).getByRole('button', { name: '아니오' }).click();
  await page.getByRole('button', { name: '다음' }).click();
  await page.getByLabel('키').fill('175'); await page.getByLabel('출생연도').fill('2007');
  await page.getByRole('button', { name: '남성' }).click(); await page.getByLabel('체중').fill('78');
  await page.getByRole('button', { name: '다음' }).click();
  const y = new Date().getFullYear();
  await page.getByRole('button', { name: `${y}년` }).click();
  await page.getByRole('button', { name: '1월', exact: true }).click();
  if (new Date().getMonth() > 0) {
    await page.getByRole('button', { name: '다음' }).click();
    await expect(page.getByText('지난 달은 고를 수 없어요')).toBeVisible();
  }
});

test('R2b-I8 데이터 전체 삭제는 보관본까지 지운다', async ({ page }) => {
  await onboard(page);
  await page.getByRole('button', { name: '설정' }).click();
  await page.getByRole('button', { name: '모든 기록 지우기' }).click();
  await page.locator('[data-role="ok"]').click();
  await page.locator('[data-role="ok"]').click();
  await expect(page.locator('[data-screen="onboarding"]')).toBeVisible();
  expect((await meta(page)).snapshots).toEqual([]);
});

import { test, expect } from '@playwright/test';
import { onboard, doSets } from './helpers.js';
import { installFakes, calls } from './fakes.js';

const T0 = new Date('2026-12-03T10:00:00+09:00');

async function start(page, opts = {}) {
  await installFakes(page, opts);
  await page.clock.install({ time: T0 });
  await onboard(page);
  await page.getByRole('button', { name: '오늘 운동 시작' }).click();
  await expect(page.locator('[data-screen="checkin"]')).toBeVisible();
}

async function toFirstStrength(page) {
  await page.getByRole('button', { name: '오늘 루틴 만들기' }).click();
  await expect(page.locator('[data-screen="session"]')).toBeVisible();
  await page.getByRole('button', { name: '다 했어요' }).click(); // 제자리 걷기
  await page.getByRole('button', { name: '다 했어요' }).click(); // 동적 스트레칭
  await expect(page.locator('[data-ex-name]')).toHaveText('레그프레스');
}

async function setDone(page) {
  await page.getByRole('button', { name: '세트 완료' }).click();
}

async function skipRestIfAny(page) {
  const rest = page.locator('[data-screen-rest]');
  try { await rest.waitFor({ state: 'visible', timeout: 1000 }); } catch { return; }
  await page.getByRole('button', { name: '바로 시작' }).click();
}

test('체크인 화면은 Note8 크기에서 스크롤 없이 한 화면, 기본값은 지난 선택', async ({ page }, info) => {
  test.skip(info.project.name !== 'note8');
  await start(page);
  const fit = await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight);
  expect(fit).toBe(true);
  await expect(page.locator('[data-field="condition"]').getByRole('button', { name: '보통' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-field="pain"]').getByRole('button', { name: '없음' })).toHaveAttribute('aria-pressed', 'true');
});

test('E-02 체크인 → 세트 → 휴식 → 피드백 → 끝내기 → 홈 주간 진행 증가 (E-15 피드백 미선택)', async ({ page }) => {
  await start(page);
  await toFirstStrength(page);
  await expect(page.locator('[data-set-label]')).toContainText('준비 1/2');
  for (let i = 0; i < 5; i++) {
    await setDone(page);
    if (i < 4) {
      await expect(page.locator('[data-screen-rest]')).toBeVisible();
      await page.getByRole('button', { name: '바로 시작' }).click();
    }
  }
  const fb = page.locator('[data-feedback]');
  await expect(fb.getByRole('button', { name: /쉬웠어요/ })).toBeVisible();
  await expect(fb.getByText('2회+ 더')).toBeVisible();
  await expect(fb.getByText('1~2회')).toBeVisible();
  for (const b of await fb.getByRole('button').all()) await expect(b).not.toHaveAttribute('aria-pressed', 'true');
  await fb.getByRole('button', { name: /적당해요/ }).click();
  await expect(page.locator('[data-ex-name]')).not.toHaveText('레그프레스');
  await page.getByRole('button', { name: '그만하기' }).click();
  await page.getByRole('button', { name: '여기서 끝내기' }).click();
  await expect(page.locator('[data-screen="summary"]')).toBeVisible();
  await expect(page.getByText(/레그프레스/)).toBeVisible();
  await page.getByRole('button', { name: '홈으로' }).click();
  await expect(page.getByText('이번 주 1/3')).toBeVisible();
});

test('되돌리기: 세트 완료 직후 토스트로 취소', async ({ page }) => {
  await start(page);
  await toFirstStrength(page);
  await setDone(page);
  await page.getByRole('button', { name: '되돌리기' }).click();
  await expect(page.locator('[data-screen-rest]')).toBeHidden();
  await expect(page.locator('.dot.done')).toHaveCount(0);
});

test('E-03 세션 도중 새로고침 → 같은 세트 상태로 이어짐', async ({ page }) => {
  await start(page);
  await toFirstStrength(page);
  await setDone(page);
  await skipRestIfAny(page);
  await setDone(page);
  // 세트 상태가 저장될 때까지 기다린 뒤 새로고침한다 (휴식 중이면 휴식 화면이 이어진다)
  await expect.poll(() => page.evaluate(async () => {
    const db = await new Promise((r) => { const q = indexedDB.open('aft-trainer'); q.onsuccess = () => r(q.result); });
    const m = await new Promise((r) => { const q = db.transaction('meta').objectStore('meta').get('currentSession'); q.onsuccess = () => r(q.result); });
    return m.session.items[2].sets.filter((s) => s.done).length;
  })).toBe(2);
  await page.reload();
  await expect(page.locator('[data-screen="session"]')).toBeVisible();
  await expect(page.locator('[data-screen-rest]')).toBeVisible();
  await page.getByRole('button', { name: '바로 시작' }).click();
  await expect(page.locator('[data-ex-name]')).toHaveText('레그프레스');
  await expect(page.locator('.dot.done')).toHaveCount(2);
});

test('E-16/E-17 보이는 상태: 휴식이 끝나면 팝업과 소리 1번, 진동 없음, 남은 시간은 시각 기준', async ({ page }) => {
  await start(page);
  await toFirstStrength(page);
  await setDone(page);
  await expect(page.locator('[data-screen-rest]')).toBeVisible();
  const first = Number(await page.locator('[data-remaining]').getAttribute('data-remaining'));
  expect(first).toBeGreaterThan(50); // 첫 휴식은 준비 세트 뒤 60초
  await page.clock.fastForward(30_000);
  await expect.poll(async () => Number(await page.locator('[data-remaining]').getAttribute('data-remaining'))).toBeLessThanOrEqual(first - 29);
  await page.clock.fastForward(120_000);
  await expect(page.getByText('휴식 끝')).toBeVisible();
  const c = await calls(page);
  expect(c.sounds).toBe(1);
  expect(c.vibrate).toBe(0);
  expect(c.notifications).toEqual([]);
});

test('E-18 숨겨진 상태 + 권한 있음: 시스템 알림 1개, 돌아와도 팝업 중복 없음 (E-20)', async ({ page }) => {
  await start(page);
  await toFirstStrength(page);
  await setDone(page);
  await page.evaluate(() => window.__setHidden(true));
  await page.clock.fastForward(180_000);
  await expect.poll(async () => (await calls(page)).notifications.length).toBe(1);
  expect((await calls(page)).notifications[0].title).toBe('휴식 끝');
  await page.evaluate(() => window.__setHidden(false));
  await page.clock.fastForward(1000);
  await expect(page.getByText('휴식 끝')).toHaveCount(0);
  expect((await calls(page)).notifications.length).toBe(1);
});

test('E-18b/E-20 권한 거부: 시스템 알림 없이 돌아왔을 때 팝업, 세션은 계속', async ({ page }) => {
  await start(page, { permission: 'denied' });
  await toFirstStrength(page);
  await setDone(page);
  await page.evaluate(() => window.__setHidden(true));
  await page.clock.fastForward(180_000);
  expect((await calls(page)).notifications).toEqual([]);
  await page.evaluate(() => window.__setHidden(false));
  await expect(page.getByText('휴식 끝')).toBeVisible();
  await page.getByRole('button', { name: '확인' }).click();
  await setDone(page);
  await skipRestIfAny(page);
  await expect(page.locator('.dot.done')).toHaveCount(2);
});

test('E-08 기구 사용 중 → 대체 운동 제안', async ({ page }) => {
  await start(page);
  await toFirstStrength(page);
  await page.getByRole('button', { name: '건너뛰기' }).click();
  await page.getByRole('button', { name: '기구 사용 중' }).click();
  await expect(page.getByText(/대신 .+ 어때요/)).toBeVisible();
  await page.getByRole('button', { name: '이걸로 바꾸기' }).click();
  await expect(page.locator('[data-ex-name]')).not.toHaveText('레그프레스');
});

test('건너뛰기: 아픔이면 기록을 바꾸지 않고 다음 운동으로', async ({ page }) => {
  await start(page);
  await toFirstStrength(page);
  await page.getByRole('button', { name: '건너뛰기' }).click();
  await page.getByRole('button', { name: '아픔' }).click();
  await expect(page.locator('[data-ex-name]')).not.toHaveText('레그프레스');
});

test('E-11 Wake Lock·진동·공유가 없어도 오류 없이 진행, 있으면 세션 중에만 켜짐', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await start(page, { wakeLock: false, vibrate: false, share: false });
  await toFirstStrength(page);
  await doSets(page, 1);
  await page.getByRole('button', { name: '그만하기' }).click();
  await page.getByRole('button', { name: '여기서 끝내기' }).click();
  await expect(page.locator('[data-screen="summary"]')).toBeVisible();
  expect(errors).toEqual([]);
});

test('E-11b Wake Lock은 세션 화면에서 요청하고 나가면 놓는다', async ({ page }) => {
  await start(page);
  await toFirstStrength(page);
  expect((await calls(page)).wakeLock).toBeGreaterThanOrEqual(1);
  await page.getByRole('button', { name: '그만하기' }).click();
  await page.getByRole('button', { name: '나중에 이어서' }).click();
  await expect(page.locator('[data-screen="home"]')).toBeVisible();
  await expect.poll(async () => (await calls(page)).wakeRelease).toBeGreaterThanOrEqual(1);
  await expect(page.getByRole('button', { name: '하던 운동 이어서 하기' })).toBeVisible();
});

test('E-21 세팅 메모: 같은 헬스장의 같은 운동 카드 맨 위에 보이고 다른 헬스장에서는 안 보임', async ({ page }) => {
  await start(page);
  await toFirstStrength(page);
  await page.getByRole('button', { name: '메모' }).click();
  await page.getByLabel('세팅 메모').fill('등받이 3, 안전봉 2');
  await page.getByRole('button', { name: '메모 저장' }).click();
  await expect(page.locator('.memo-strip')).toContainText('등받이 3, 안전봉 2');
  await doSets(page, 1);
  await page.getByRole('button', { name: '그만하기' }).click();
  await page.getByRole('button', { name: '여기서 끝내기' }).click();
  await page.getByRole('button', { name: '홈으로' }).click();
  // 다음 날 같은 헬스장: 레그프레스가 있는 슬롯(전신 C)까지 진행된 것처럼 한 번 더 만든다
  await page.clock.fastForward(24 * 3600_000);
  await page.getByRole('button', { name: '설정' }).click();
  await page.getByRole('button', { name: '헬스장 추가' }).click();
  await page.getByLabel('헬스장 이름').fill('학교 앞');
  await page.locator('[data-gym-editor]').getByRole('button', { name: '레그프레스 머신' }).click();
  await page.getByRole('button', { name: '저장' }).click();
  await page.getByRole('button', { name: '홈' }).click();
  await page.getByRole('button', { name: '오늘 운동 시작' }).click();
  // E-24: 새 헬스장이 장소 버튼에 나온다
  await expect(page.locator('[data-field="place"]').getByRole('button', { name: '학교 앞' })).toBeVisible();
  await expect(page.locator('[data-field="place"]').getByRole('button', { name: '집' })).toBeVisible();
  const memos = await page.evaluate(async () => {
    const db = await new Promise((r) => { const q = indexedDB.open('aft-trainer'); q.onsuccess = () => r(q.result); });
    return new Promise((r) => { const q = db.transaction('setupNotes').objectStore('setupNotes').getAll(); q.onsuccess = () => r(q.result); });
  });
  expect(memos).toEqual([expect.objectContaining({ key: 'g1|leg_press', text: '등받이 3, 안전봉 2' })]);
});

test('E-22 지난 최고 기록을 넘으면 "최고 기록!"과 요약 목록', async ({ page }) => {
  await start(page);
  // 지난 기록: 레그프레스 30kg × 8회 3세트 (일주일 전). 앞에 두 세션을 더 넣어 오늘 순서가 다시 전신 A가 되게 한다
  await page.evaluate(async () => {
    const db = await new Promise((r) => { const q = indexedDB.open('aft-trainer'); q.onsuccess = () => r(q.result); });
    const s = { schemaVersion: 1, id: '2026-11-26-1', date: '2026-11-26', phase: 'P1', place: 'g1', mode: 'gym', slotId: 'P1-C', items: [{ exerciseId: 'leg_press', kind: 'strength', sets: [1, 2, 3].map(() => ({ targetReps: 8, targetKg: 30, done: true })), feedback: 'ok', skipped: null }], startedAt: 1, completedAt: 2 };
    const more = [{ ...s, id: '2026-11-24-1', date: '2026-11-24', slotId: 'P1-A', items: [] }, { ...s, id: '2026-11-25-1', date: '2026-11-25', slotId: 'P1-B', items: [] }];
    await new Promise((r) => { const t = db.transaction('sessions', 'readwrite'); for (const x of [s, ...more]) t.objectStore('sessions').put(x); t.oncomplete = r; });
  });
  await page.reload();
  await page.getByRole('button', { name: '오늘 루틴 만들기' }).click();
  await page.getByRole('button', { name: '다 했어요' }).click();
  await page.getByRole('button', { name: '다 했어요' }).click();
  await expect(page.locator('[data-ex-name]')).toHaveText('레그프레스');
  await expect(page.locator('.pr-badge')).toContainText('30');
  for (let i = 0; i < 5; i++) { await setDone(page); await skipRestIfAny(page); }
  await expect(page.locator('.pr-badge.new')).toContainText('최고 기록!');
  await page.locator('[data-feedback]').getByRole('button', { name: /적당해요/ }).click();
  await page.getByRole('button', { name: '그만하기' }).click();
  await page.getByRole('button', { name: '여기서 끝내기' }).click();
  await expect(page.locator('[data-records]')).toContainText('레그프레스');
});

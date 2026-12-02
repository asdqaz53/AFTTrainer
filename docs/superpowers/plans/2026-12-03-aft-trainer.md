# AFT 트레이너 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 갤럭시 휴대폰 홈 화면에 설치해 헬스장에서 오프라인으로 쓰는 운동 웹앱(PWA)을 만든다. 체크인으로 그날 루틴을 짜고, 2D 동작 애니메이션, 이어폰 알림, 기록·최고 기록, 모의 AFT, 백업을 제공한다.

**Architecture:** 빌드 없는 순수 JavaScript ES 모듈이다. `src/core`는 날짜와 시드를 인자로 받는 순수 함수, `src/store`는 IndexedDB 래퍼, `src/anim`은 SVG 졸라맨, `src/ui`는 화면이다. 운동·포즈·프로그램·점수표는 `src/data/*.json`에 둔다. 서비스 워커는 `tools/stamp.mjs`가 만든 파일 목록과 해시 버전으로 앱 전체를 캐시한다.

**Tech Stack:** JavaScript (ES2020), HTML/CSS, IndexedDB, Service Worker, Web Audio, Notifications. 개발 도구는 Node 24, Vitest, fake-indexeddb, fast-check, Playwright, ESLint와 eslint-plugin-compat, http-server이다.

**Spec:** `docs/design.md` (v3 + 8.0 화면 디자인 + 8.6 알림 + 5.8/5.9/6.10/6.11), `docs/test-design.md` (테스트 ID와 기대 동작의 기준)

## Global Constraints

- 앱(휴대폰에 올라가는 파일)에는 의존성 0개. npm 패키지는 개발 도구만 (`devDependencies`)
- 언어 수준 ES2020. CSS 최신 기능(중첩, `:has`, 컨테이너 쿼리) 금지. browserslist 임시값 `Chrome >= 109, Samsung >= 20`이며, 수동 테스트 1에서 Note8 실제 버전을 확인하면 고친다
- 모든 경로는 상대 경로. 앱은 하위 경로(`/AFTTrainer/`)에서 동작해야 한다
- 외부 네트워크 요청 0건. 외부 스크립트, 글꼴, CDN 금지. 유튜브 검색은 사용자가 누르는 링크(`target=_blank`)로만
- `src/core`는 `window`, `document`, `indexedDB`, `Date.now`, `Math.random`을 직접 쓰지 않는다. 오늘은 `today: 'YYYY-MM-DD'`, 시각은 `nowMs`, 난수는 `seed`로 받는다
- 날짜는 로컬 `YYYY-MM-DD` 문자열. 주의 시작은 월요일
- UI 문구는 한국어 짧은 존댓말 (설계 8.0-8). 버튼 높이 56px 이상, 세트 완료와 피드백 버튼은 72px, 버튼 간격 12px 이상, 본문 18px
- 색은 설계 8.0-3의 CSS 변수만 쓴다. 기본은 다크 모드
- 안전 상한: 1회 증량은 상체 2.5kg, 하체 5kg. 7일 10% 이내 (최소 단위 1회는 허용). 가벼운 날, 회복 주간, 공백 복귀 세션, 피드백 없음은 증량 없음
- 알림 기본값: 소리 + 팝업, 진동 끔
- 저장 객체마다 `schemaVersion: 1`
- 테스트 이름은 `test-design.md`의 ID로 시작한다 (예: `it('G-11 7일 10% 상한', ...)`). 기대 동작은 그 표의 문장이 기준이다
- 커밋 메시지 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
- 이 폴더는 exFAT 드라이브라 `git config --global --add safe.directory E:/AFTTrainer`가 필요할 수 있다

## Review Focus

1. 자정을 넘긴 세션 (23:40 시작, 00:30 끝): 세션 날짜는 시작 날짜. 주간 횟수와 "다음 차례"도 시작 날짜 기준 → Task 10 `RF-1`
2. 하루 두 번 운동 (아침 헬스장, 저녁 홈트): 둘 다 주간 횟수에 들어가고, 헬스장 "다음 차례"는 헬스장 세션만큼만 움직인다 → Task 10 `RF-2`
3. 숫자 입력 실수: "77,3"(쉼표), 빈칸, "0", "770"(체중 오타) → 쉼표는 소수점으로 받고, 범위(체중 30~250kg, 키 100~250cm, 운동 무게 0~400kg) 밖은 거부 문구 → Task 2 `RF-3`
4. 카톡으로 받은 백업 파일의 이름·확장자가 바뀜 (`.txt`, `파일(1).json`): 확장자가 아니라 내용으로 판별 → Task 12 `RF-4`
5. 운동을 "아픔"으로 전부 건너뜀: 진행 상태, 최고 기록, 피드백 연속 수가 바뀌지 않는다. 같은 운동을 "아픔"으로 3회 건너뛰면 그 부위 통증 경고 → Task 6 `RF-5`, Task 11 `RF-5b`

---

## 파일 구조

```
AFTTrainer/
  index.html              앱 껍데기, CSP, manifest 링크
  manifest.webmanifest    이름, 아이콘, display: standalone, start_url: "./"
  sw.js                   서비스 워커 (STAMP 블록은 tools/stamp.mjs가 씀)
  icons/                  192, 512 png, maskable
  sounds/                 beep-1.wav, beep-2.wav, beep-3.wav (1초 이하, 직접 생성)
  src/
    core/   units dates timer aft profile phases checkin progression gaps
            substitutes running locks planner records backup .js
    data/   exercises.json poses.json programs.json aft-scoring.json skeleton.json
    store/  db.js schema.js migrations.js
    anim/   pose.js figure.js
    ui/     app.js router.js theme.css components.js alerts.js
            screens/ onboarding home checkin session rest running mockaft records settings backup .js
  tools/    stamp.mjs pose-editor.html make-sounds.mjs serve.mjs
  tests/    unit/ store/ data/ safety/ e2e/ fixtures/ manual/
  package.json  vitest.config.js  playwright.config.js  eslint.config.js  .gitignore
```

---

### Task 1: 프로젝트 뼈대와 도구

**Files:**
- Create: `package.json`, `.gitignore`, `vitest.config.js`, `playwright.config.js`, `eslint.config.js`, `index.html`(빈 껍데기), `tools/serve.mjs`, `tests/unit/smoke.test.js`

**Interfaces:**
- Produces: npm 스크립트 `test`(vitest run, tests/unit·store·data·safety), `test:e2e`(playwright), `lint`(eslint src tools), `stamp`(node tools/stamp.mjs), `serve`(node tools/serve.mjs). `tools/serve.mjs`는 저장소 루트를 `http://localhost:4173/AFTTrainer/`로 제공한다 (하위 경로 흉내, E-13). Playwright `webServer`가 이것을 띄운다. 프로젝트는 2개: `note8` (viewport 412×846, deviceScaleFactor 3.5, isMobile, hasTouch), `s26ultra` (viewport 412×915)

- [ ] **Step 1:** `git init`, `.gitignore`(node_modules, test-results, playwright-report, coverage), `npm init -y` 후 devDependencies 설치: `vitest @vitest/coverage-v8 fake-indexeddb fast-check @playwright/test eslint eslint-plugin-compat globals`. `npx playwright install chromium`
- [ ] **Step 2:** 실패하는 스모크 테스트 작성: `tests/unit/smoke.test.js` — `import { VERSION } from '../../src/version.js'; expect(VERSION).toMatch(/^\d+\.\d+\.\d+$/)`
- [ ] **Step 3:** `npx vitest run tests/unit/smoke.test.js` → Expected: FAIL (모듈 없음)
- [ ] **Step 4:** `src/version.js`에 `export const VERSION = '0.1.0'`. ESLint flat config: `ecmaVersion: 2020`, `sourceType: 'module'`, `plugin:compat/recommended`, `settings.browsers` 대신 package.json `browserslist: ["Chrome >= 109", "Samsung >= 20"]`
- [ ] **Step 5:** `npm test` → PASS 1, `npm run lint` → 오류 0
- [ ] **Step 6:** 커밋: 문서(docs/)와 뼈대 전부. `git commit -m "chore: project scaffold, test tooling, approved design docs"`

---

### Task 2: units, dates, timer

**Files:**
- Create: `src/core/units.js`, `src/core/dates.js`, `src/core/timer.js`
- Test: `tests/unit/units.test.js`, `tests/unit/dates.test.js`, `tests/unit/timer.test.js`

**Interfaces:**
- Produces:
  - `kgToLbs(kg:number):number` (소수 둘째 자리), `kgToLbsFloor(kg):number` (정수 내림)
  - `parseKg(text:string, {min,max}):{ok:true,value}|{ok:false,reason}` (쉼표를 소수점으로 바꿈)
  - `parseDuration('m:ss'):number` (초. 형식 오류면 throw `Error('시간 형식')`), `formatDuration(sec):'m:ss'`
  - `roundToIncrement(kg, equipment:'barbell'|'dumbbell'|'machine'|'bodyweight', {down?:boolean}):number` (barbell 2.5, dumbbell 2, machine 5)
  - `daysBetween(a,b):number`, `addDays(d,n):string`, `weekStart(d):string` (월요일), `enlistCountdown(today, {year,month}):{days, weeks}` (D-day = 그 달 1일), `ageOn(birthYear, date):number` (date의 연도 - birthYear - 1. 생일 정보가 없어 보수적으로 근사. 나이대 경계에서 더 어린 쪽)
  - `remainingSec({startedAt:number, durationSec}, nowMs):number` (0 미만이면 0), `currentSegment(segments:[{sec}], startedAt, nowMs):{index, remainingSec, done}`

- [ ] **Step 1:** 테스트 작성: U-01~U-06 각각 하나씩, 그리고 `RF-3`:
  ```js
  it('RF-3 쉼표·빈칸·범위', () => {
    expect(parseKg('77,3', {min:30,max:250})).toEqual({ ok:true, value:77.3 });
    expect(parseKg('', {min:30,max:250}).ok).toBe(false);
    expect(parseKg('0', {min:30,max:250}).ok).toBe(false);
    expect(parseKg('770', {min:30,max:250}).ok).toBe(false);
  });
  ```
  U-01의 값: `kgToLbs(100) === 220.46`, `kgToLbsFloor(68) === 149`. U-03은 `daysBetween('2028-02-28','2028-03-01') === 2`, 연말 경계 `daysBetween('2027-12-31','2028-01-01') === 1`. U-06은 `remainingSec({startedAt:0,durationSec:90}, 5*60*1000) === 0`, 그리고 `currentSegment([{sec:60},{sec:120},{sec:60}], 0, 200_000)`이 `{index:2, remainingSec:40, done:false}`
- [ ] **Step 2:** `npx vitest run tests/unit/units.test.js tests/unit/dates.test.js tests/unit/timer.test.js` → Expected: FAIL (모듈 없음)
- [ ] **Step 3:** 세 모듈을 구현한다. 날짜는 `YYYY-MM-DD`를 UTC 자정으로 해석해서 계산한다 (일광 절약 시간 영향 없음)
- [ ] **Step 4:** 같은 명령 → PASS
- [ ] **Step 5:** `git commit -m "feat(core): units, dates, timer"`

---

### Task 3: AFT 점수 계산

**Files:**
- Create: `src/core/aft.js`, `tests/fixtures/scoring-small.json`
- Test: `tests/unit/aft.test.js`

**Interfaces:**
- Consumes: `kgToLbsFloor`, `ageOn` (Task 2)
- Produces:
  - 점수표 형식은 설계 11.1 (`version, source, verifiedAt, ageBands, events{EV:{unit, better, table{band:{'M|C':[[value,points]...], F:[...]}}}}, standards`). 시간 단위 종목의 value는 초
  - `ageBandFor(age, ageBands):string|null`
  - `scoreEvent(scoring, event, value, {ageBand, column}):number` (설계 11.2 규칙)
  - `scoreMockTest(scoring, {birthYear, sex, standard}, results:{MDL:kg,HRP,SDC,PLK,'2MR'}, date, {substitutions={}}):{ageBand, column, scoringVersion, scores, total, pass:{general,combat}, estimated, scoringUnverified}`. 나이대가 표에 없으면 `ageBand:null`, 점수 없음, `reason:'점수표에 없는 나이대'`
  - `rescore(mockTest, scoring):{rescored:{scores,total,pass}, scoringVersion}` (원래 필드는 바꾸지 않음, A-12)

- [ ] **Step 1:** `scoring-small.json`을 만든다: 나이대 `17-21`, `22-26`. 종목마다 다섯 줄(0·60·80·90·100점) 정도의 작은 표, `verifiedAt: null`, `version: 'test-1'`. A-01~A-12 테스트 작성. 핵심 기대값: A-03 → 2MR 표에 `[1185,60]`, `[1140,70]`이 있으면 1186초는 0점이 아니라 그 아래 행 점수, 1184초는 60점. A-08 → 총점 349점이면 `pass.general === true`, `pass.combat === false`
- [ ] **Step 2:** `npx vitest run tests/unit/aft.test.js` → FAIL
- [ ] **Step 3:** 구현한다. "높을수록 좋은" 종목: value 이하인 표 값 중 가장 큰 것의 점수. "낮을수록 좋은" 종목: value 이상인 표 값 중 가장 작은 것의 점수. 범위 밖은 0 또는 100
- [ ] **Step 4:** → PASS
- [ ] **Step 5:** `git commit -m "feat(core): AFT scoring"`

---

### Task 4: 프로필, 단계, 바벨 잠금

**Files:**
- Create: `src/core/profile.js`, `src/core/phases.js`, `src/core/locks.js`
- Test: `tests/unit/profile.test.js`, `tests/unit/phases.test.js`, `tests/unit/locks.test.js`

**Interfaces:**
- Consumes: Task 2 dates
- Produces:
  - `validateProfile(p):{ok, errors:string[]}` (P-01. `gyms`는 1개 이상, `daysPerWeek` 3~5)
  - `resolveEnlist(p):{year, month, assumed:boolean}` (미정이면 2028-03, P-02)
  - `aftColumn(p):'M|C'|'F'`
  - `phaseFor({startDate, enlist:{year,month}, today}):{phase:'P1'|'P2'|'P3'|'TAPER', weekInPhase:number, p1WeeksDone:number, shortWarning:boolean}` (설계 6.1, P-03~P-05)
  - `isDeloadWeek({startDate, today, phase}):boolean` (P2·P3에서 6주마다 6번째 주. 테이퍼는 제외)
  - `LOCKED = ['bench_press','barbell_squat','barbell_deadlift','trapbar_deadlift']`, `unlockWeeks(exerciseId):number` (트랩바 4, 나머지 6)
  - `isUnlocked(exerciseId, {p1WeeksDone, formChecked}):boolean` (L-12)
  - `needsBenchSafetyConfirm(profile):boolean` (`profile.benchSafetyConfirmedAt`이 없으면 true, L-13)

- [ ] **Step 1:** P-01~P-07, `isUnlocked` 경우 4개(트랩바 3주=false, 4주+체크=true, 벤치 5주+체크=false, 6주 체크 없음=false) 테스트 작성. P-03 기대값: `startDate`가 D-60주 → `today`=start+8주는 P2, D-16주는 P3, D-1주는 TAPER
- [ ] **Step 2:** `npx vitest run tests/unit/profile.test.js tests/unit/phases.test.js tests/unit/locks.test.js` → FAIL
- [ ] **Step 3:** 구현한다. P1 길이 = min(8주, max(4주, (D-16주) - start)). P-04/P-05처럼 D-16주가 4주 안에 오면 P2 없이 P3로 가고 `shortWarning: true`
- [ ] **Step 4:** → PASS
- [ ] **Step 5:** `git commit -m "feat(core): profile, phases, barbell locks"`

---

### Task 5: 체크인

**Files:**
- Create: `src/core/checkin.js`
- Test: `tests/unit/checkin.test.js`

**Interfaces:**
- Produces:
  - `defaultCheckIn(last:CheckIn|null, profile):CheckIn` (C-08, C-11: 통증은 빈 목록, 장소는 `profile.lastPlace`, 없으면 첫 헬스장)
  - `deriveAdjustments(checkIn, recentCheckIns:CheckIn[]):{setDelta:0|-1, lightDay:boolean, swapHiit:boolean, soreParts:string[], excludedJoints:string[], painWarning:{joint, streak}|null, needsDoctorNotice:boolean, timeMin:number, place:string}` (C-03~C-07)
  - `validateWeekOverride({weekStart, days}):{ok, reason}` (C-09, 최소 2)
  - `effectiveDaysPerWeek(profile, today):number` (`weekOverride.weekStart === weekStart(today)`이면 override 값)
  - `canPlan(profile):{ok, reason}` (C-10: 건강 확인에 '예'가 있는데 `healthScreen.noticeAcknowledgedAt`이 없으면 false)
  - 부위→관절 매핑 상수 `JOINTS = ['shoulder','elbow','wrist','lowerback','knee','ankle']`, 근육 부위 `MUSCLES = ['chest','back','shoulders','arms','core','legs']`

- [ ] **Step 1:** C-03~C-11 테스트 작성. (C-01, C-02는 시간 맞춤이라 Task 10에서)
- [ ] **Step 2:** `npx vitest run tests/unit/checkin.test.js` → FAIL
- [ ] **Step 3:** 구현
- [ ] **Step 4:** → PASS
- [ ] **Step 5:** `git commit -m "feat(core): check-in adjustments"`

---

### Task 6: 무게 진행과 공백 복귀

**Files:**
- Create: `src/core/progression.js`, `src/core/gaps.js`
- Test: `tests/unit/progression.test.js`, `tests/unit/gaps.test.js`

**Interfaces:**
- Consumes: `roundToIncrement` (Task 2)
- Produces:
  - ExerciseState 형식은 설계 5.5. 맨몸 운동은 `variant` 필드(진행 사슬의 현재 운동 id)를 가진다
  - `initialState(exercise):ExerciseState` (가장 가벼운 시작 무게 = `exercise.startKg`, 반복 = 범위 하한)
  - `nextState(state, result:{sets:[{reps, done}], feedback:'easy'|'ok'|'hard'|null, skipped?:'busy'|'pain'|'time'}, ctx:{exercise, today, lightDay, deload, noIncrease, exploration}):ExerciseState`
  - `applySafetyCaps(prevState, proposedState, exercise, today):ExerciseState` (G-11. `nextState`가 마지막에 반드시 호출)
  - `gapAdjustment(lastGymDate:string|null, today):{factor:number, setDelta:number, noIncreaseSessions:number, resetToP1End:boolean}` (H-01~H-04)
  - `applyGap(state, adj, exercise):ExerciseState` (H-05: 기구 단위 내림, `exercise.startKg` 아래로 안 내려감)
  - `exercise.lower:boolean`으로 상체·하체 증량폭을 정한다 (2.5 / 5)

- [ ] **Step 1:** G-01~G-13, H-01~H-06 테스트 작성. 추가로 `RF-5`:
  ```js
  it('RF-5 아픔으로 건너뛴 운동은 상태가 바뀌지 않는다', () => {
    const s = { ...base, hardStreak: 1 };
    const n = nextState(s, { sets: [], feedback: null, skipped: 'pain' }, ctx);
    expect(n).toEqual({ ...s, history: s.history }); // workingKg, repTarget, hardStreak, lastDoneDate 그대로
  });
  ```
  G-09 탐색 기간: `ctx.exploration === true`이고 `easy`면 두 단계(상체 +5kg)까지 증량할 수 있다. 단 G-11 상한은 그대로 적용한다 (상한 계산은 7일 history 기준)
- [ ] **Step 2:** `npx vitest run tests/unit/progression.test.js tests/unit/gaps.test.js` → FAIL
- [ ] **Step 3:** 구현한다. 순서는 피드백 규칙 → 맨몸 변형 전환 → `applySafetyCaps`. 상한 계산은 "7일 전 시점 무게(없으면 현재) × 1.1"과 "현재 + 최소 단위 1회" 중 큰 값이다
- [ ] **Step 4:** → PASS
- [ ] **Step 5:** `git commit -m "feat(core): progression with safety caps, gap returns"`

---

### Task 7: 대체 운동과 러닝 계획

**Files:**
- Create: `src/core/substitutes.js`, `src/core/running.js`
- Test: `tests/unit/substitutes.test.js`, `tests/unit/running.test.js`

**Interfaces:**
- Consumes: `isUnlocked` (Task 4)
- Produces:
  - 운동 데이터 형식 (Task 9에서 실제 파일을 채움): `{id, name, muscles:[...], joints:[...], equipment:[...], kind:'strength'|'bodyweight'|'cardio'|'warmup'|'aft', lower, repRange:[min,max], sets, restSec, startKg, increment:'barbell'|'dumbbell'|'machine'|'bodyweight', subs:[id...], progression?:[id...], anim:string|null, cues:[3], mistakes:[2+], breathing, setup, formChecklist?:[4..6], retired?:true, jump?:true, homeOk?:true, aft?:'MDL'|'HRP'|'SDC'|'PLK'|'2MR', sources:[string]}`
  - `pickExercise(id, ctx:{exercisesById, equipment:string[], unlockCtx, excludeIds:string[], excludeJoints:string[]}):string|null` (원래 운동이 되면 그것, 아니면 `subs`를 순서대로 깊이 우선. 순환 방지. S-01~S-03)
  - `suggestAlternative(id, sessionIds:string[], ctx):string|null` (S-04: 같은 주 근육, `excludeIds`에 세션 운동 포함)
  - `runPlan({phase, weekIndex, lastRuns:[{date, distanceKm, feedback}], timeMin, mock2mrSec:number|null, painJoints:string[], hiitAllowed:boolean}):{type:'walkrun'|'easy'|'interval'|'tempo'|'bike', segments:[{label, sec, kmh}], distanceKm}` (R-01~R-05. 주간 거리 = 지난 주 × 최대 1.1. 무릎·발목 통증이면 `bike`. P3 목표 페이스 = 2마일 기록 기반 `3.2187km / (기록초 × 0.95) × 3600` km/h)

- [ ] **Step 1:** S-01~S-04, R-01~R-05 테스트 작성. 테스트 전용 작은 운동 목록 `tests/fixtures/exercises-small.json`을 만든다 (트랩바, 바벨 데드리프트, 덤벨 RDL, 썰매, 셔틀런, 파머스 워크, 레그프레스, 랫풀다운 정도)
- [ ] **Step 2:** `npx vitest run tests/unit/substitutes.test.js tests/unit/running.test.js` → FAIL
- [ ] **Step 3:** 구현
- [ ] **Step 4:** → PASS
- [ ] **Step 5:** `git commit -m "feat(core): substitutes and running plans"`

---

### Task 8: 애니메이션 엔진과 포즈 편집기

**Files:**
- Create: `src/anim/pose.js`, `src/anim/figure.js`, `src/data/skeleton.json`, `tools/pose-editor.html`
- Test: `tests/unit/anim.test.js`

**Interfaces:**
- Produces:
  - `skeleton.json`: 뼈 길이(머리, 목-엉덩이, 위팔, 아래팔, 허벅지, 정강이, 발)와 관절 범위 `{knee:[0,150], hip:[-30,140], shoulder:[-60,180], elbow:[0,150], ankle:[-30,45], trunk:[-10,100], neck:[-30,40]}`
  - 포즈 형식: `{id, durationMs, equipment:['bench'|'barbell'|'trapbar'|'dumbbell'|'cable'|'seat'|'sled'|'treadmill'|'bike'|'floor'], keyframes:[{t:0..1, angles:{trunk, neck, shoulder, elbow, hip, knee, ankle}, base:{x,y}}]}` (옆모습 한쪽 팔다리)
  - `interpolate(pose, tMs):{angles, base}` (smoothstep 보간, N-01/N-02)
  - `toPoints(angles, base, skeleton):{[joint]:{x,y}}` (N-03)
  - `staticFrames(pose):[{angles,base}]` (N-04)
  - `renderFigure(svgEl, points, equipment)`: DOM에 그리는 함수라 `figure.js`에 두고, 단위 테스트는 하지 않는다 (E-07이 확인)
  - `tools/pose-editor.html`: 관절 슬라이더, 키프레임 추가·삭제, 미리 보기 재생, JSON 복사 버튼. `src/anim`을 상대 경로로 불러온다. 배포 대상 아님 (stamp 목록 제외)

- [ ] **Step 1:** N-01~N-04 테스트 작성. N-03: 무작위 각도 100개에서 `toPoints`의 인접 관절 거리 = skeleton 길이 (오차 1e-9)
- [ ] **Step 2:** `npx vitest run tests/unit/anim.test.js` → FAIL
- [ ] **Step 3:** 구현하고, 편집기 페이지를 만든다
- [ ] **Step 4:** → PASS. `npm run serve` 후 `http://localhost:4173/AFTTrainer/tools/pose-editor.html`을 열어 슬라이더가 그림을 바꾸는지 직접 본다
- [ ] **Step 5:** `git commit -m "feat(anim): pose interpolation, figure renderer, pose editor"`

---

### Task 9: 1차 출시 데이터 (운동, 포즈, 프로그램, 점수표)

**Files:**
- Create: `src/data/exercises.json`, `src/data/poses.json`, `src/data/programs.json`, `src/data/aft-scoring.json`
- Test: `tests/data/data.test.js`

**Interfaces:**
- Consumes: 운동 형식 (Task 7), 포즈 형식과 skeleton (Task 8)
- Produces:
  - `exercises.json`에 설계 7.3의 모든 운동 항목을 넣는다 (잠금 운동과 P2 운동은 `anim: null`). 1차 출시 애니메이션 대상: 레그프레스, 고블릿 스쿼트, 레그컬, 덤벨 RDL, 체스트프레스 머신, 숄더프레스 머신, 랫풀다운, 시티드 케이블 로우, 푸쉬업 4단계, 플랭크, 데드버그, 버드독, 맨몸 스쿼트, 런지, 글루트 브릿지, 마운틴 클라이머(느리게), 러닝머신, 실내 자전거, 준비운동 2종(제자리 걷기, 동적 스트레칭)
  - 각 운동의 `cues`, `mistakes`, `breathing`, `setup`은 설계 7.2를 따른다. `sources`에는 근거(ACSM 지침, NSCA 운동 기술, 미 육군 FM 7-22/H2F 중 해당하는 것)를 적는다
  - `programs.json`: `{P1:{2:[slots],3:[...],4:[...],5:[...]}, P2:{...}, P3:{...}, TAPER:{...}, home:{20:[...],30:[...]}}`. slot은 `{id:'P1-A', items:[{exerciseId, priority:1|2|3, aftRelated?:true}], cardio:'light'|'interval'|'easy'|null, lowerDay:boolean}`
  - `aft-scoring.json`은 Step 4에서 채운다

- [ ] **Step 1:** V-01~V-10 테스트를 작성한다. V-07은 설계 11.1의 60점 기준값(17~21세 M|C: MDL 150 lbs, HRP 14, SDC 151초, PLK 85초, 2MR 1185초)을 기대값으로 쓴다. V-03은 skeleton.json의 관절 범위를 쓴다. V-10은 `anim: null`인 운동이 programs의 slot이나 `anim`이 있는 운동의 `subs` 사슬 첫 후보로 루틴에 나오지 않는지 본다 (planner가 `anim` 없는 운동을 건너뛰는 규칙은 Task 10에서도 검사)
- [ ] **Step 2:** `npx vitest run tests/data` → FAIL (파일 없음)
- [ ] **Step 3:** exercises, programs, poses를 채운다. 포즈는 `tools/pose-editor.html`로 잡는다. 각 포즈마다 편집기 미리 보기로 동작이 맞는지 눈으로 확인한다
- [ ] **Step 4:** AFT 점수표: 미 육군 공식 AFT 점수표(Army Fitness Test scoring scales, 2025년 6월 시행)의 원문을 웹에서 찾는다 (army.mil, H2F 공식 자료). 찾으면 17-21, 22-26 나이대 M|C와 F 열의 모든 점수 행을 옮기고, `source`(문서 이름, URL)와 `verifiedAt`(오늘)을 채운다. 원문을 못 찾으면 60점·100점 기준값만 넣고 `verifiedAt: null`로 둔다. 이 경우 화면이 "점수표 미확인"을 띄운다. 어느 쪽인지 원장에 `Ruling:`으로 남긴다
- [ ] **Step 5:** `npx vitest run tests/data` → PASS
- [ ] **Step 6:** `git commit -m "feat(data): first-release exercises, poses, programs, AFT scoring"`

---

### Task 10: 오늘의 세션 만들기 (planner)

**Files:**
- Create: `src/core/planner.js`, `tests/fixtures/history-*.json`, `tests/fixtures/scenario-12w.expected.json`, `tools/make-scenario.mjs`
- Test: `tests/unit/planner.test.js`, `tests/unit/scenario.test.js`

**Interfaces:**
- Consumes: Task 2~9 전부
- Produces:
  - `planSession({today, profile, data:{exercises, programs, scoring}, states:{[id]:ExerciseState}, sessions:Session[], checkIn, seed}):{session:Session, notices:string[]}`
    - 장소가 `home`이면 `programs.home[timeMin]` (L-15)
    - 그렇지 않으면 단계 틀의 "다음 차례" slot. `nextSlotIndex(sessions, phase, days)` = 이 단계의 **헬스장** 세션 수 % 틀 길이 (L-02, L-16, RF-2)
    - 운동마다 `pickExercise`로 장소 기구·잠금·애니메이션 유무·통증 관절을 반영 (L-05, L-06, L-14, L-17, V-10)
    - 체크인 조정 (세트 -1, 근육통 부위 무게 -20%, 고강도 → 가벼운 유산소)
    - 공백 조정 (`gapAdjustment`, 마지막 **헬스장** 세션 기준)
    - 시간 맞춤: `estimateMin(item) = sets × (45초 + restSec) / 60 + 준비운동 고정 7분`. 넘치면 priority 3 → 2 → 마무리 유산소 순으로 뺀다 (C-01, C-02)
    - 준비운동과 첫 근력 운동의 40%·60% 가벼운 세트를 맨 앞에 (L-04)
    - 회복 주간 세트 60% (올림), 테이퍼 50% (L-03, L-09)
    - 모의 AFT 날: 마지막 모의 AFT(없으면 시작일)로부터 28일 이상이고 단계가 P2/P3면 `mode:'mockAft'` (L-08). 데드리프트 잠금 중이면 MDL 항목은 `lightTest:true`
    - 다른 헬스장의 머신 첫 사용 → `notices`에 '처음 쓰는 기구' (L-18)
    - 벤치프레스 첫 세션 → item에 `safetyConfirm:true` (L-13)
    - 하체 날에는 `cardio`가 interval·tempo여도 light로 (L-11)
  - 만든 Session에는 설계 5.4 필드에 더해 `slotId`(틀의 slot id, 홈트는 `home-20`/`home-30`)와 `mode`가 들어간다
  - `sessionDate(session) = session.date` (시작 날짜. 완료 시각과 무관, RF-1)
  - `weeklyCount(sessions, today):number` (이번 주 시작~오늘, 홈트 포함, 완료된 세션만)

- [ ] **Step 1:** C-01, C-02, L-01~L-18 테스트와 Review Focus 두 개를 작성한다:
  ```js
  it('RF-1 자정을 넘긴 세션은 시작 날짜로 센다', () => {
    const s = done({ date: '2027-03-07', startedAt: t('2027-03-07T23:40'), completedAt: t('2027-03-08T00:30') });
    expect(weeklyCount([s], '2027-03-08')).toBe(0);   // 03-08(월)은 새 주
    expect(weeklyCount([s], '2027-03-07')).toBe(1);
  });
  it('RF-2 하루 두 번 운동', () => {
    const gym = done({ date:'2027-03-02', mode:'gym', slotId:'P1-A' });
    const home = done({ date:'2027-03-02', mode:'home' });
    expect(weeklyCount([gym, home], '2027-03-02')).toBe(2);
    expect(planSession({ ...ctx, sessions:[gym, home] }).session.slotId).toBe('P1-B');
  });
  ```
- [ ] **Step 2:** `npx vitest run tests/unit/planner.test.js` → FAIL
- [ ] **Step 3:** 구현한다. 같은 우선순위 안에서 고를 일이 있으면 `seed`로 만든 결정적 난수(mulberry32)를 쓴다 (L-01)
- [ ] **Step 4:** → PASS
- [ ] **Step 5:** L-10 시나리오 작성. `tools/make-scenario.mjs`는 고정 프로필(fake 표시), 주 3회, 정해진 피드백 패턴(easy, ok, ok, hard 반복), 5주차 10일 공백 1회로 12주를 돌린다. 주간 요약 `{week, phase, kg:{exerciseId:kg}, runKm}`을 `scenario-12w.expected.json`에 쓴다. 테스트는 같은 시뮬레이션 결과를 그 파일과 비교한다. 처음 만들 때 요약을 직접 읽고 무게 흐름이 상식적인지 확인한 뒤 커밋한다 (예: 12주에 레그프레스가 시작 무게의 3배를 넘지 않음)
- [ ] **Step 6:** `npx vitest run tests/unit/scenario.test.js` → PASS
- [ ] **Step 7:** `git commit -m "feat(core): session planner and 12-week scenario"`

---

### Task 11: 최고 기록

**Files:**
- Create: `src/core/records.js`
- Test: `tests/unit/records.test.js`

**Interfaces:**
- Consumes: Session, ExerciseState, MockTest 형식
- Produces:
  - `personalRecords({sessions, mockTests}):{[key]:{value, date, detail}}`. key 예: `kg:lat_pulldown`, `reps:pushup_knee`, `sec:plank`, `run2mi`, `runMaxKm`, `aft:MDL`, `aft:total`
  - `newRecords(session, {sessions, mockTests}):[{key, value, previous}]` (그 세션 전까지의 기록과 비교. K-03: 이전 기록이 없으면 빈 목록)
  - `painSkipWarning(sessions, exerciseId):boolean` (RF-5b)

- [ ] **Step 1:** K-01~K-08 테스트와 `RF-5b`를 작성한다. RF-5b: 같은 운동을 "아픔"으로 3번 연속 건너뛰면 `painSkipWarning === true`. 건너뛴 세션은 최고 기록 후보가 아니다
- [ ] **Step 2:** `npx vitest run tests/unit/records.test.js` → FAIL
- [ ] **Step 3:** 구현
- [ ] **Step 4:** → PASS
- [ ] **Step 5:** `git commit -m "feat(core): personal records"`

---

### Task 12: 저장소와 백업

**Files:**
- Create: `src/store/schema.js`, `src/store/migrations.js`, `src/store/db.js`, `src/core/backup.js`, `tests/fixtures/backup-v1.json`, `backup-broken.json`, `backup-future.json`
- Test: `tests/store/db.test.js`, `tests/unit/backup.test.js`

**Interfaces:**
- Produces:
  - 저장소 이름(IndexedDB object store): `profile`(key 'me'), `bodyLogs`(key date), `checkIns`(key id), `sessions`(key id, index date), `exerciseStates`(key exerciseId), `mockTests`(key date), `setupNotes`(key `${gymId}|${exerciseId}`), `settings`(key 'app'), `snapshots`(key 자동 증가: `{label, createdAt, dump}`)
  - `validate(storeName, obj):{ok, errors}` (schema.js. D-02, D-08의 100자 제한)
  - `openStore({indexedDB, name='aft-trainer'}):Promise<Store|{unavailable:true, reason}>` (D-07)
  - `Store`: `get(store,key)`, `put(store,obj)`(검증 실패면 throw, 기존 값 유지), `list(store)`, `delete(store,key)`, `dumpAll():Dump`, `replaceAll(dump)`(트랜잭션 하나), `snapshot(label)`, `currentSession()`/`saveCurrentSession(s)`(D-06)
  - `MIGRATIONS:{[fromVersion]:(dump)=>dump}`. 열 때 버전이 낮으면 `snapshot('before-migration')` 후 순서대로 적용 (D-04, D-05)
  - `exportBackup(dump, nowIso):{app:'aft-trainer', schemaVersion, exportedAt, counts, data}`
  - `parseBackupText(text):{ok, backup?, reason?}` (파일 이름·확장자는 보지 않고 내용만 본다, RF-4)
  - `validateBackup(backup, currentVersion):{ok, reason, preview:{from, to, sessions, lastWorkout}}` (B-02~B-04, B-07)
  - `importBackup(store, backup)`: `snapshot('before-import')` 후 마이그레이션, `replaceAll` (B-05, B-06)
  - `backupDue(settings, today):boolean` (B-08)

- [ ] **Step 1:** D-01~D-09, B-01~B-09 테스트를 작성한다. 저장소 테스트는 `import 'fake-indexeddb/auto'`로 하고, 테스트마다 새 DB 이름을 쓴다. 추가로 `RF-4`:
  ```js
  it('RF-4 확장자가 .txt인 백업도 내용이 맞으면 받는다', async () => {
    const text = JSON.stringify(exportBackup(dump, '2027-05-01T10:00:00'));
    expect(parseBackupText(text).ok).toBe(true);           // 파일 이름 인자가 아예 없음
    expect(parseBackupText('\uFEFF' + text).ok).toBe(true); // BOM 붙은 파일
  });
  ```
- [ ] **Step 2:** `npx vitest run tests/store tests/unit/backup.test.js` → FAIL
- [ ] **Step 3:** 구현
- [ ] **Step 4:** → PASS
- [ ] **Step 5:** `git commit -m "feat(store): IndexedDB store, migrations, backup import/export"`

---

### Task 13: 안전장치 테스트

**Files:**
- Create: `tests/safety/properties.test.js`, `tests/safety/source.test.js`

**Interfaces:**
- Consumes: `nextState`, `planSession`, `deriveAdjustments`, 데이터 파일

- [ ] **Step 1:** 속성 테스트 X-01, X-02, X-03, X-13을 fast-check로 작성한다. 각각 `{ seed: 20261203, numRuns: 2000 }`이고, 실패하면 fast-check가 시드와 반례를 출력한다 (X-12). 생성기: 피드백 `constantFrom('easy','ok','hard',null)`, 체크인 각 필드, 공백 일수 0~40
- [ ] **Step 2:** 소스 검사 X-05, X-08, X-10을 작성한다 (X-06은 index.html이 생기는 Task 14에서). 파일을 텍스트로 읽어 정규식으로 본다. X-08은 `src/core/**/*.js`에서 `\b(window|document|indexedDB)\b|Date\.now|Math\.random`이 없어야 한다
- [ ] **Step 3:** `npx vitest run tests/safety` → PASS여야 한다 (구현이 이미 있음). 실패하면 반례를 보고 core를 고친다 (테스트를 느슨하게 하지 않는다)
- [ ] **Step 4:** `git commit -m "test(safety): property tests and source guards"`

---

### Task 14: 앱 껍데기, 디자인 시스템, 서비스 워커

**Files:**
- Create: `index.html`, `manifest.webmanifest`, `sw.js`, `icons/*`, `sounds/*`, `tools/stamp.mjs`, `tools/make-sounds.mjs`, `src/ui/theme.css`, `src/ui/components.js`, `src/ui/router.js`, `src/ui/app.js`, `src/ui/alerts.js`
- Test: `tests/safety/stamp.test.js`, `tests/e2e/shell.spec.js`

**Interfaces:**
- Consumes: `openStore` (Task 12)
- Produces:
  - `theme.css`: 설계 8.0-3의 토큰을 `:root[data-theme=dark]`와 `[data-theme=light]`에 둔다. 클래스 `.btn`(min-height 56px), `.btn-xl`(72px), `.btn-action`, `.btn-easy/.btn-ok/.btn-hard`, `.chip`, `.card`, `.memo-strip`, `.pr-badge`, `.num-xl`(72px, `font-variant-numeric: tabular-nums`), `.tabbar`, `.thumb-zone`(position: sticky; bottom: 0). 간격 단위 4px. 전환은 150ms, `prefers-reduced-motion`이면 0
  - `components.js`: `h(tag, props, ...children):Element`, `button(label, {variant, size, onTap})`, `chips(options, selected, {multi})`, `toast(text, {action, ms=5000})`(되돌리기), `confirmDialog(text):Promise<boolean>`, `numberInput({label, unit, min, max})`(`parseKg` 사용)
  - `router.js`: 해시 라우터(`#/home`, `#/records`, `#/mock`, `#/settings`, `#/checkin`, `#/session`, `#/onboarding`). 세션 화면에서는 탭바를 숨긴다
  - `alerts.js`: `createAlerts({audioCtxFactory, notifier, speak, vibrate, isVisible, settings})` → `{restDone(info), segmentChange(seg), unlockAudio()}`. 보이는 상태면 소리와 앱 팝업, 숨겨진 상태면 권한이 있을 때 `registration.showNotification`, 없으면 대기했다가 돌아오면 팝업(E-17, E-18, E-20). 같은 알림은 한 번만 (id로 중복 제거). 진동은 `settings.vibration`일 때만. 음성은 `speechSynthesis`에 ko 음성이 있을 때만 (E-19). 오디오는 첫 사용자 탭 때 `unlockAudio()`로 깨운다 (자동 재생 제한)
  - `tools/make-sounds.mjs`: 짧은 비프 wav 3개(0.25~0.6초, 880/660/1320Hz)를 코드로 만든다. 외부 소리 파일을 받지 않는다
  - `tools/stamp.mjs`: `index.html, manifest.webmanifest, src/**, icons/**, sounds/**` 목록과 각 sha256으로 버전 해시를 만들어, `sw.js`의 `// STAMP-BEGIN` ~ `// STAMP-END` 사이를 `const VERSION='...'; const FILES=[...]`로 바꾼다. `tools/`와 `tests/`는 제외
  - `sw.js`: install에서 FILES 캐시, activate에서 옛 캐시 삭제, fetch는 같은 출처 캐시 우선. `skipWaiting`은 앱이 메시지를 보낼 때만 (세션이 끝난 뒤 업데이트 적용, E-10)
  - `index.html`: CSP `default-src 'self'; img-src 'self' data:; media-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'`. `<html lang="ko" data-theme="dark">`

- [ ] **Step 1:** `tests/safety/source.test.js`에 X-06을 추가한다: `index.html`에 `Content-Security-Policy`가 있고 `default-src 'self'`를 포함하며, `https?://`로 시작하는 src·href가 없다. `tests/safety/stamp.test.js`에 X-07, X-11을 작성한다: stamp를 메모리에서 계산한 결과가 `sw.js`의 VERSION·FILES와 같고, FILES가 `src`·`data`의 모든 파일과 아이콘·소리를 포함한다. `tests/e2e/shell.spec.js`에 E-13(모든 요청이 `/AFTTrainer/` 아래), E-04(오프라인 새로고침 후 앱 열림), E-12(보이는 모든 `button`의 높이 ≥ 56, `document.documentElement.scrollWidth <= innerWidth`)를 작성한다
- [ ] **Step 2:** `npx vitest run tests/safety` (X-06, X-07, X-11 FAIL), `npm run test:e2e -- shell` → FAIL
- [ ] **Step 3:** 구현한다. 앱 시작 순서: 테마 적용 → `openStore` → 저장소를 못 열면 안내 화면(설계 13) → 프로필이 없으면 `#/onboarding` → 아니면 `#/home`. 시작 때 `navigator.storage.persist()`를 요청한다
- [ ] **Step 4:** `node tools/make-sounds.mjs && npm run stamp && npm test && npm run test:e2e -- shell` → PASS
- [ ] **Step 5:** 디자인 확인: Playwright로 테마 견본 화면(버튼 종류, 칩, 카드, 메모 줄, 최고 기록 배지, 큰 숫자)을 다크·밝은 모드로 Note8 크기 스크린샷 2장을 찍어 `docs/screens/`에 저장한다. 사용자에게 보내 확인을 받는다 (기다리지 않고 다음 작업으로 넘어간다. 의견이 오면 theme.css만 고친다)
- [ ] **Step 6:** `git commit -m "feat(ui): app shell, design tokens, alerts, service worker and stamp"`

---

### Task 15: 첫 설정, 홈, 설정 화면

**Files:**
- Create: `src/ui/screens/onboarding.js`, `home.js`, `settings.js`
- Test: `tests/e2e/onboarding.spec.js`, `tests/e2e/settings.spec.js`

**Interfaces:**
- Consumes: `validateProfile`, `canPlan`, `phaseFor`, `enlistCountdown`, `weeklyCount`, `effectiveDaysPerWeek`, `backupDue`, Store
- Produces: 화면은 설계 8.1, 8.2, 8.9와 8.0 배치를 따른다. 홈의 "다음:"은 `planSession`을 체크인 기본값으로 미리 돌린 결과의 slot 이름과 예상 시간이다. 홈의 [이번 주만 바꾸기]는 2~5 칩. 홈의 [체중·허리 기록]은 BodyLog 입력 화면(체중 필수, 허리 선택, `parseKg` 범위 검사)으로 간다. 설정의 헬스장 삭제는 `confirmDialog`. 설정의 "바벨 운동 자세 확인"은 잠금 운동마다 `formChecklist` 항목을 하나씩 체크하게 하고, 다 체크하면 `profile.formChecked[id] = today`를 저장한다 (설계 6.6). 설정에 알림 설정(설계 8.6), 화면 꺼짐 방지, 테마를 둔다

- [ ] **Step 1:** E-01, E-14, E-24 테스트를 작성한다. 건강 확인에 '예'가 있으면 진료 권유 화면이 나오고 [확인했어요] 전에는 다음 단계로 못 가는지 본다 (C-10의 화면 쪽). E-01은 첫 화면의 [백업에서 불러오기] 버튼이 있는지도 본다
- [ ] **Step 2:** `npm run test:e2e -- onboarding settings` → FAIL
- [ ] **Step 3:** 구현
- [ ] **Step 4:** → PASS, `npm test` 그대로 PASS
- [ ] **Step 5:** `git commit -m "feat(ui): onboarding, home, settings"`

---

### Task 16: 체크인, 운동 진행, 휴식

**Files:**
- Create: `src/ui/screens/checkin.js`, `session.js`, `rest.js`
- Test: `tests/e2e/session.spec.js`

**Interfaces:**
- Consumes: `defaultCheckIn`, `deriveAdjustments`, `planSession`, `nextState`, `newRecords`, `suggestAlternative`, `remainingSec`, alerts, Store, `renderFigure`
- Produces: 설계 8.3, 8.4, 8.0-6, 8.0-7. 세트 완료는 즉시 저장 (`saveCurrentSession`)하고 5초 동안 [되돌리기] 토스트를 띄운다. 피드백 버튼에는 기준 문구를 넣고 미리 선택하지 않는다. 운동 카드 위에 세팅 메모 줄을 둔다. 최고 기록을 넘으면 배지를 표시한다. Wake Lock은 세션 중에만 (`settings.wakeLock`). 세션이 끝나면 운동별로 `nextState`를 적용하고, 요약 화면에 새 최고 기록과 다음 무게 변화를 보여 준다. 피드백 없이 끝낸 운동은 `feedback:null`

- [ ] **Step 1:** E-02, E-03, E-08, E-11, E-15, E-16, E-17, E-18, E-20, E-21, E-22를 작성한다. 오디오·알림·Wake Lock·speechSynthesis는 `page.addInitScript`로 가짜 객체를 넣어 호출을 기록한다. 시간은 `page.clock`으로 앞당긴다. 체크인 화면이 Note8 크기에서 스크롤 없이 들어오는지(`scrollHeight <= innerHeight`)도 본다 (설계 8.0-10)
- [ ] **Step 2:** `npm run test:e2e -- session` → FAIL
- [ ] **Step 3:** 구현
- [ ] **Step 4:** → PASS
- [ ] **Step 5:** `git commit -m "feat(ui): check-in, workout session, rest timer and alerts"`

---

### Task 17: 러닝, 홈트, 모의 AFT, 기록 화면

**Files:**
- Create: `src/ui/screens/running.js`, `mockaft.js`, `records.js`
- Test: `tests/e2e/running.spec.js`, `tests/e2e/mockaft.spec.js`, `tests/e2e/records.spec.js`

**Interfaces:**
- Consumes: `runPlan`, `currentSegment`, alerts, `scoreMockTest`, `rescore`, `personalRecords`, Store
- Produces: 설계 8.5(처음 사용 때 화면 분할 안내 1회), 8.7(점수표 미확인 경고), 8.8(그래프는 인라인 SVG 꺾은선, 외부 라이브러리 없음). 홈트는 Task 16의 세션 화면을 `mode:'home'`으로 쓴다

- [ ] **Step 1:** E-07, E-09, E-19, E-23과 기록 화면 확인(최고 기록 목록이 보임, 삭제된 헬스장 표시)을 작성한다
- [ ] **Step 2:** `npm run test:e2e -- running mockaft records` → FAIL
- [ ] **Step 3:** 구현
- [ ] **Step 4:** → PASS
- [ ] **Step 5:** `git commit -m "feat(ui): running, home workout, mock AFT, records"`

---

### Task 18: 백업 화면과 폰 교체 흐름

**Files:**
- Create: `src/ui/screens/backup.js`
- Test: `tests/e2e/backup.spec.js`

**Interfaces:**
- Consumes: `exportBackup`, `parseBackupText`, `validateBackup`, `importBackup`, `backupDue`
- Produces: 설계 9.2, 9.3. 내보내기는 Blob 다운로드가 기본이다. `navigator.canShare({files})`가 되면 [공유하기] 버튼을 추가한다. 내보내기 직전 "개인 기록이 들어 있으니 나에게만 보내세요"를 안내한다. 불러오기 화면은 미리보기와 `confirmDialog`를 거친다. 도움말 화면에 폰 교체 4단계를 둔다

- [ ] **Step 1:** E-05(두 번째 browser context = 새 폰. 첫 설정의 불러오기로 기록 일치)와 E-06을 작성한다
- [ ] **Step 2:** `npm run test:e2e -- backup` → FAIL
- [ ] **Step 3:** 구현
- [ ] **Step 4:** → PASS
- [ ] **Step 5:** `git commit -m "feat(ui): backup export/import and phone migration"`

---

### Task 19: 마무리 — 네트워크 검사, 업데이트 배너, 커버리지, 수동 테스트, 배포 준비

**Files:**
- Create: `tests/e2e/privacy.spec.js`, `tests/e2e/update.spec.js`, `tests/manual/acceptance-checklist.md`, `docs/deploy.md`
- Modify: `package.json` (`test:coverage` 스크립트)

- [ ] **Step 1:** X-04를 작성한다 (모든 e2e 시나리오를 다시 돌리며 `page.on('request')`에서 다른 출처 요청이 0건). E-10 업데이트 배너도 작성한다 (sw.js를 바꿔 다시 stamp → 세션 중 배너 없음 → 세션 끝 후 배너)
- [ ] **Step 2:** `npm run test:e2e` 전체 → 새 테스트 FAIL이면 고친 뒤 PASS
- [ ] **Step 3:** `npx vitest run --coverage --coverage.include=src/core/**` → 줄 커버리지 90% 이상. 모자라면 빠진 분기에 테스트를 추가한다
- [ ] **Step 4:** `npm run lint` → 오류 0 (X-09)
- [ ] **Step 5:** `tests/manual/acceptance-checklist.md`에 test-design 6장의 1~16을 체크 목록으로 옮긴다. 1번(브라우저 버전 확인)을 한 뒤 browserslist와 설계 2.1을 고치는 방법도 적는다
- [ ] **Step 6:** `docs/deploy.md`에 GitHub Pages 배포 방법을 적는다: 저장소 만들기(사용자가 직접 계정과 저장소 생성), `git remote add`, Pages 설정(main 브랜치 루트), 접속 주소 `https://<아이디>.github.io/AFTTrainer/`, Note8에서 홈 화면에 추가하는 방법. push는 사용자가 승인한 뒤에만 한다
- [ ] **Step 7:** `npm test && npm run test:e2e && npm run lint` 전부 PASS → `git commit -m "chore: privacy/update e2e, coverage, manual checklist, deploy guide"`

# 배포 (GitHub Pages)

앱은 서버 없이 정적 파일만으로 돈다. GitHub Pages에 올리면 `https://<아이디>.github.io/AFTTrainer/` 주소로 휴대폰에서 열 수 있다. 기록은 각 휴대폰 안(IndexedDB)에만 저장되고, GitHub에는 올라가지 않는다.

> 주의: GitHub 계정과 저장소는 직접 만든다. 저장소에 올리기(push)는 내용을 확인한 뒤 직접 승인했을 때만 한다. 공개 저장소면 코드가 누구에게나 보인다 (기록은 들어 있지 않다).

## 1. 올리기 전 확인

```powershell
npm run stamp
npm test
npm run test:e2e
npm run lint
```

모두 통과해야 한다. `npm run stamp`를 잊으면 테스트(X-11)가 실패하고, 휴대폰이 새 버전을 받지 못한다.

## 2. 저장소 만들기 (처음 한 번)

1. github.com에서 로그인 → 오른쪽 위 [+] → New repository
2. 이름 `AFTTrainer` (이 이름이 주소의 하위 경로가 된다. 다른 이름이면 주소도 바뀐다)
3. Public(무료 Pages) 또는 Private(유료 요금제에서 Pages 가능) 선택, 나머지는 비워 두고 Create

## 3. 연결하고 올리기

```powershell
git remote add origin https://github.com/<아이디>/AFTTrainer.git
```

```powershell
git push -u origin main
```

작업 브랜치(`feat/initial-build`)를 먼저 `main`에 합친 뒤 올린다. `node_modules`, `test-results`, `.superpowers`는 `.gitignore`로 빠진다.

## 4. Pages 켜기

1. 저장소 → Settings → Pages
2. Source: Deploy from a branch, Branch: `main`, 폴더: `/ (root)` → Save
3. 1~2분 뒤 `https://<아이디>.github.io/AFTTrainer/`가 열린다

## 5. Note8에서 홈 화면에 추가

1. Chrome으로 위 주소를 연다 (처음 한 번은 인터넷 필요)
2. 오른쪽 위 ⋮ → [홈 화면에 추가] (또는 [앱 설치]) → 추가
3. 홈 화면의 AFT 트레이너 아이콘으로 연다. 주소창 없이 전체 화면이면 된다
4. 한 번 연 뒤에는 비행기 모드에서도 열린다 (오프라인 캐시)

삼성 인터넷: 메뉴 ≡ → [현재 페이지 추가] → [홈 화면].

## 6. 업데이트

1. 고친 뒤 `npm run stamp` → 테스트 → 커밋 → `git push`
2. 휴대폰에서 앱을 열면 새 버전을 받아 두고, 운동이 끝난 뒤 홈에 "업데이트가 있어요 [적용]"이 뜬다. 운동 중에는 바뀌지 않는다
3. [적용]을 누르면 새 버전으로 다시 열린다. 기록은 그대로다

## 7. 문제가 생기면

- 화면이 하얗게 나오면: 주소 끝이 `/AFTTrainer/`인지 확인 (대소문자 구분)
- 새 버전이 안 오면: `sw.js`의 VERSION이 바뀌었는지 확인 (`npm run stamp`)
- 기록을 잃지 않으려면: 설정 → 백업을 주 1회. 브라우저 데이터를 지우면 기록도 지워진다

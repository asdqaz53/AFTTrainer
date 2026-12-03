// 홈 화면 "이번 주" 카드의 홈트 줄 (결정 58). 3단계·테이퍼는 헬스장에도 푸쉬업·플랭크가 있다 (결정 55)
import { HOME_TARGET_PER_WEEK } from '../core/planner.js';

export function homeWeekText(homeCount, phase) {
  const head = `홈트 ${homeCount}/${HOME_TARGET_PER_WEEK}`;
  if (phase === 'P3' || phase === 'TAPER') return `${head} · 코어·맨몸 보충`;
  return `${head} · 푸쉬업·플랭크는 홈트에서 해요${homeCount >= HOME_TARGET_PER_WEEK ? '' : ' (20분이면 충분해요)'}`;
}

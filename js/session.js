// 1回分の遊びの進み具合。通常モードとエンドレスモードの違いはここだけで扱う

export const QUESTION_COUNT = 10;

/** @param {'normal' | 'endless'} mode */
export function createSession(mode) {
  let answered = 0;
  let score = 0;
  let missed = false;

  return {
    get answered() { return answered; },
    /** 通常モードでは正解数、エンドレスモードでは連続正解数 */
    get score() { return score; },
    get finished() { return mode === 'endless' ? missed : answered >= QUESTION_COUNT; },
    record(isCorrect) {
      answered += 1;
      if (isCorrect) score += 1;
      else missed = true;
    },
  };
}

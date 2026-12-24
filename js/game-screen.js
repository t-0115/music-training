// どのゲームにも共通の画面: 進み具合、次の問題への切り替え、結果、記録の保存

import { createSession, QUESTION_COUNT } from './session.js';

const TEMPLATE = `
  <div class="game-header">
    <h1 tabindex="-1"></h1>
    <button type="button" class="quit">やめる</button>
  </div>
  <p class="progress"></p>
  <p class="prompt" hidden></p>
  <p class="status" aria-live="polite"></p>
  <div class="game-keyboard"></div>
  <p class="legend" hidden></p>
  <p class="error" role="alert"></p>
  <div class="controls">
    <button type="button" class="next primary" hidden></button>
  </div>
`;

const RESULT_TEMPLATE = `
  <h1 tabindex="-1">結果</h1>
  <p class="result-condition"></p>
  <p class="result-score"></p>
  <p class="result-best"></p>
  <div class="controls">
    <button type="button" class="retry primary">もう一度遊ぶ</button>
    <button type="button" class="quit">トップに戻る</button>
  </div>
`;

const MODE_LABELS = { normal: '通常モード', endless: 'エンドレスモード' };

/** 点数の表示。例: 「10問中7問正解」「5問連続正解」 */
export const scoreText = (mode, score) =>
  (mode === 'endless' ? `${score}問連続正解` : `${QUESTION_COUNT}問中${score}問正解`);

/**
 * @param {HTMLElement} container
 * @param {object} options
 *   title: 見出し、condition: 結果画面に出す設定の説明
 *   mode: 'normal' / 'endless'
 *   nextDelay: 正解してから次の問題へ進むまでの時間(ミリ秒)
 *   recordKey: 記録の保存先
 *   onAsk(): 新しい問題を出すとき、onRetry(): もう一度遊ぶとき、onExit(): トップに戻るとき
 */
export function createGameScreen(container, {
  title, condition, mode, nextDelay, recordKey, store, player, onAsk, onRetry, onExit,
}) {
  const previousBest = store.getRecord(recordKey);
  const session = createSession(mode);
  let nextTimer;

  container.innerHTML = TEMPLATE;
  const $ = (selector) => container.querySelector(selector);
  const nextButton = $('.next');
  $('h1').textContent = title;
  $('.quit').addEventListener('click', exit);
  nextButton.addEventListener('click', () => (session.finished ? showResult() : ask()));

  function ask() {
    cancelAutoNext();
    nextButton.hidden = true;
    setStatus('');
    setError('');
    showProgress(session.answered + 1);
    onAsk();
  }

  function showProgress(number) {
    $('.progress').textContent = mode === 'endless'
      ? `${number}問目・連続正解 ${session.score}`
      : `${QUESTION_COUNT}問中${number}問目・正解 ${session.score}`;
  }

  /** kindは 'is-correct' / 'is-wrong'。省略すると普通の文字 */
  function setStatus(text, kind = '') {
    $('.status').className = `status ${kind}`;
    $('.status').textContent = text;
  }

  function setError(text) {
    $('.error').textContent = text;
  }

  /** 回答の結果を記録して表示し、正解なら自動で次へ進む */
  function finishQuestion(correct, text) {
    session.record(correct);
    // 途中でページを閉じても残るように、連続記録は正解のたびに保存する
    if (mode === 'endless' || session.finished) store.submitRecord(recordKey, session.score);
    setStatus(text, correct ? 'is-correct' : 'is-wrong');
    showProgress(session.answered);
    if (correct && !session.finished) nextTimer = setTimeout(ask, nextDelay);
    else showNextButton();
  }

  function showNextButton() {
    nextButton.textContent = session.finished ? '結果を見る' : '次の問題';
    nextButton.hidden = false;
    nextButton.focus({ preventScroll: true });
  }

  /** 正解した後に聞き直したら、自動では進まず、ボタンで進むようにする */
  function pauseAutoNext() {
    if (nextTimer === undefined) return;
    cancelAutoNext();
    showNextButton();
  }

  function cancelAutoNext() {
    clearTimeout(nextTimer);
    nextTimer = undefined;
  }

  function showResult() {
    player.stop();
    const { score } = session;
    const isNewRecord = score > 0 && (previousBest === null || score > previousBest);
    container.innerHTML = RESULT_TEMPLATE;
    $('.result-condition').textContent = `${condition} / ${MODE_LABELS[mode]}`;
    $('.result-score').textContent = scoreText(mode, score);
    $('.result-best').textContent = isNewRecord
      ? '最高記録を更新しました!' : `最高記録: ${scoreText(mode, store.getRecord(recordKey))}`;
    $('.retry').addEventListener('click', onRetry);
    $('.quit').addEventListener('click', exit);
    $('h1').focus();
  }

  function exit() {
    cancelAutoNext();
    player.stop();
    container.replaceChildren();
    onExit();
  }

  return {
    $,
    start() {
      $('h1').focus();
      ask();
    },
    /** 「次の問題」の左にボタンを足す */
    addButton(label, onClick) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.addEventListener('click', onClick);
      nextButton.before(button);
      return button;
    },
    setStatus,
    setError,
    finishQuestion,
    pauseAutoNext,
  };
}

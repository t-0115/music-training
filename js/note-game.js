// ゲーム1「音当て」の画面

import { BASE_MIDI, KEY_HIGH, KEY_LOW } from './config.js';
import { createKeyboard } from './keyboard.js';
import { createNoteQuiz } from './note-quiz.js';
import { createSession, QUESTION_COUNT } from './session.js';
import { noteRecordKey } from './storage.js';
import { noteLabel } from './theory.js';

const TEMPLATE = `
  <div class="game-header">
    <h1 id="game-title" tabindex="-1"></h1>
    <button type="button" class="quit">やめる</button>
  </div>
  <p class="progress"></p>
  <p class="status" aria-live="polite"></p>
  <div class="game-keyboard"></div>
  <p class="legend" hidden></p>
  <div class="controls">
    <button type="button" class="replay">もう一度聞く</button>
    <button type="button" class="replay-base" hidden>基準音だけ聞く</button>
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

const BASE_NOTE = { duration: 0.9, gap: 0.15 };
// 正解してから次の問題へ進むまでの時間(ミリ秒)。エンドレスはテンポを優先する
const NEXT_DELAY = { normal: 1000, endless: 600 };

export const EAR_LABELS = { absolute: '絶対音感', relative: '相対音感' };
export const NOTES_LABELS = { 7: '白鍵のみ', 12: '黒鍵を含む' };
export const MODE_LABELS = { normal: '通常モード', endless: 'エンドレスモード' };

/** 点数の表示。例: 「10問中7問正解」「5問連続正解」 */
export const scoreText = (mode, score) =>
  (mode === 'endless' ? `${score}問連続正解` : `${QUESTION_COUNT}問中${score}問正解`);

/**
 * @param {HTMLElement} container
 * @param {object} options
 *   settings: { ear, notes, mode, notation }
 *   onExit(): トップに戻るとき
 */
export function startNoteGame(container, { settings, player, store, onExit }) {
  const { ear, notes, mode, notation } = settings;
  const isRelative = ear === 'relative';
  const recordKey = noteRecordKey(settings);
  const previousBest = store.getRecord(recordKey);
  const session = createSession(mode);
  const quiz = createNoteQuiz({ ear, notes, low: KEY_LOW, high: KEY_HIGH, baseMidi: BASE_MIDI });
  let question;
  let nextTimer;
  let phase = 'listening'; // listening(まだ問題を聞いていない) → answering → answered

  container.innerHTML = TEMPLATE;
  const $ = (selector) => container.querySelector(selector);
  const status = $('.status');
  const nextButton = $('.next');
  const keyboard = createKeyboard($('.game-keyboard'), {
    low: KEY_LOW, high: KEY_HIGH, notation, usable: quiz.candidates, onPress: answer,
  });

  $('h1').textContent = `音当て: ${EAR_LABELS[ear]}`;
  if (isRelative) {
    $('.legend').hidden = false;
    $('.legend').textContent = `黄色の鍵盤が基準音(${noteLabel(BASE_MIDI, notation)})です`;
    $('.replay-base').hidden = false;
  }
  $('.quit').addEventListener('click', exit);
  $('.replay').addEventListener('click', () => {
    pauseAutoNext();
    playQuestion();
  });
  $('.replay-base').addEventListener('click', () => {
    pauseAutoNext();
    playBase();
  });
  nextButton.addEventListener('click', () => (session.finished ? showResult() : ask()));
  $('h1').focus();
  ask();

  function ask() {
    cancelAutoNext();
    question = quiz.next();
    phase = 'listening';
    nextButton.hidden = true;
    status.className = 'status';
    keyboard.clearMarks();
    if (isRelative) keyboard.mark(BASE_MIDI, 'base');
    keyboard.setEnabled(false);
    showProgress();
    playQuestion();
  }

  function showProgress() {
    const number = session.answered + (phase === 'answered' ? 0 : 1);
    $('.progress').textContent = mode === 'endless'
      ? `${number}問目・連続正解 ${session.score}`
      : `${QUESTION_COUNT}問中${number}問目・正解 ${session.score}`;
  }

  function setReplayEnabled(enabled) {
    $('.replay').disabled = !enabled;
    $('.replay-base').disabled = !enabled;
  }

  async function playQuestion() {
    const firstTime = phase === 'listening';
    if (firstTime) {
      setReplayEnabled(false);
      status.textContent = '音をよく聞いてください';
    }
    try {
      if (question.leadIn.length) {
        const steps = question.leadIn.map((midi) => ({ notes: [midi], ...BASE_NOTE }));
        if (!await player.playSequence(steps)) return; // 途中で別の操作に切り替わった
      }
      await player.playSequence([{ notes: [question.answer], duration: 1.2 }], {
        onStart: () => { if (firstTime) startAnswering(); },
      });
    } catch (error) {
      showError(error);
    }
  }

  function playBase() {
    player.playSequence([{ notes: [BASE_MIDI], ...BASE_NOTE }]).catch(showError);
  }

  function startAnswering() {
    phase = 'answering';
    setReplayEnabled(true);
    keyboard.setEnabled(true);
    status.textContent = isRelative ? '2つ目の音はどれですか?' : '今の音はどれですか?';
  }

  function showError(error) {
    status.textContent = `音を鳴らせませんでした。「もう一度聞く」を押してください。(${error.message})`;
    setReplayEnabled(true);
  }

  function answer(midi) {
    if (phase !== 'answering') return;
    phase = 'answered';
    const { correct, interval } = quiz.judge(question, midi);
    session.record(correct);
    // 途中でページを閉じても残るように、連続記録は正解のたびに保存する
    if (mode === 'endless' || session.finished) store.submitRecord(recordKey, session.score);

    keyboard.setEnabled(false);
    keyboard.clearSelection();
    keyboard.mark(question.answer, 'correct');
    if (!correct) keyboard.mark(midi, 'wrong');

    const answerText = noteLabel(question.answer, notation);
    status.className = `status ${correct ? 'is-correct' : 'is-wrong'}`;
    status.textContent = (correct ? `正解! ${answerText}` : `不正解。正解は ${answerText}`)
      + (interval ? ` (基準音から${interval})` : '');
    showProgress();
    if (correct && !session.finished) {
      nextTimer = setTimeout(ask, NEXT_DELAY[mode]);
    } else {
      showNextButton();
    }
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
    $('.result-condition').textContent =
      `${EAR_LABELS[ear]} / ${NOTES_LABELS[notes]}(${notes}音) / ${MODE_LABELS[mode]}`;
    $('.result-score').textContent = scoreText(mode, score);
    $('.result-best').textContent = isNewRecord
      ? '最高記録を更新しました!' : `最高記録: ${scoreText(mode, store.getRecord(recordKey))}`;
    $('.retry').addEventListener('click', () =>
      startNoteGame(container, { settings, player, store, onExit }));
    $('.quit').addEventListener('click', exit);
    $('h1').focus();
  }

  function exit() {
    cancelAutoNext();
    player.stop();
    container.replaceChildren();
    onExit();
  }
}

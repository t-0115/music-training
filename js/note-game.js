// ゲーム1「音当て」の画面

import { BASE_MIDI, KEY_HIGH, KEY_LOW } from './config.js';
import { createGameScreen } from './game-screen.js';
import { createKeyboard } from './keyboard.js';
import { createNoteQuiz } from './note-quiz.js';
import { noteRecordKey } from './storage.js';
import { noteLabel } from './theory.js';

const BASE_NOTE = { duration: 0.9, gap: 0.15 };
// 正解してから次の問題へ進むまでの時間(ミリ秒)。エンドレスはテンポを優先する
const NEXT_DELAY = { normal: 1000, endless: 600 };
const EAR_LABELS = { absolute: '絶対音感', relative: '相対音感' };
const NOTES_LABELS = { 7: '白鍵のみ(7音)', 12: '黒鍵を含む(12音)' };

/**
 * @param {HTMLElement} container
 * @param {object} options
 *   settings: { ear, notes, mode, notation }
 *   onExit(): トップに戻るとき
 */
export function startNoteGame(container, options) {
  const { settings, player, store, onExit } = options;
  const { ear, notes, mode, notation } = settings;
  const isRelative = ear === 'relative';
  const quiz = createNoteQuiz({ ear, notes, low: KEY_LOW, high: KEY_HIGH, baseMidi: BASE_MIDI });
  let question;
  let phase = 'listening'; // listening(まだ問題を聞いていない) → answering → answered

  const screen = createGameScreen(container, {
    title: `音当て: ${EAR_LABELS[ear]}`,
    condition: `${EAR_LABELS[ear]} / ${NOTES_LABELS[notes]}`,
    mode,
    nextDelay: NEXT_DELAY[mode],
    recordKey: noteRecordKey(settings),
    store,
    player,
    onAsk: ask,
    onRetry: () => startNoteGame(container, options),
    onExit,
  });
  const keyboard = createKeyboard(screen.$('.game-keyboard'), {
    low: KEY_LOW, high: KEY_HIGH, notation, usable: quiz.candidates, onPress: answer,
  });
  const replayButtons = [screen.addButton('もう一度聞く', () => {
    screen.pauseAutoNext();
    playQuestion();
  })];
  if (isRelative) {
    replayButtons.push(screen.addButton('基準音だけ聞く', () => {
      screen.pauseAutoNext();
      playBase();
    }));
    screen.$('.legend').hidden = false;
    screen.$('.legend').textContent = `黄色の鍵盤が基準音(${noteLabel(BASE_MIDI, notation)})です`;
  }
  screen.start();

  function ask() {
    question = quiz.next();
    phase = 'listening';
    keyboard.clearMarks();
    if (isRelative) keyboard.mark(BASE_MIDI, 'base');
    keyboard.setEnabled(false);
    playQuestion();
  }

  function setReplayEnabled(enabled) {
    for (const button of replayButtons) button.disabled = !enabled;
  }

  async function playQuestion() {
    const firstTime = phase === 'listening';
    screen.setError('');
    if (firstTime) {
      setReplayEnabled(false);
      screen.setStatus('音をよく聞いてください');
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
      showPlayError(error);
    }
  }

  function playBase() {
    screen.setError('');
    player.playSequence([{ notes: [BASE_MIDI], ...BASE_NOTE }]).catch(showPlayError);
  }

  function startAnswering() {
    phase = 'answering';
    setReplayEnabled(true);
    keyboard.setEnabled(true);
    screen.setStatus(isRelative ? '2つ目の音はどれですか?' : '今の音はどれですか?');
  }

  function showPlayError(error) {
    screen.setError(`音を鳴らせませんでした。「もう一度聞く」を押してください。(${error.message})`);
    setReplayEnabled(true);
  }

  function answer(midi) {
    if (phase !== 'answering') return;
    phase = 'answered';
    const { correct, interval } = quiz.judge(question, midi);
    keyboard.setEnabled(false);
    keyboard.clearSelection();
    keyboard.mark(question.answer, 'correct');
    if (!correct) keyboard.mark(midi, 'wrong');

    const answerText = noteLabel(question.answer, notation);
    screen.finishQuestion(correct,
      (correct ? `正解! ${answerText}` : `不正解。正解は ${answerText}`)
      + (interval ? ` (基準音から${interval})` : ''));
  }
}

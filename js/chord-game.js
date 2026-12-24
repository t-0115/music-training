// ゲーム2「コード当て」の画面(モードA: コード名を見て、構成音を鍵盤で答える)

import { createChordQuiz } from './chord-quiz.js';
import { KEY_HIGH, KEY_LOW } from './config.js';
import { createGameScreen } from './game-screen.js';
import { createKeyboard } from './keyboard.js';
import { chordRecordKey } from './storage.js';
import { CHORD_TYPES, formatSpelling, pitchClass } from './theory.js';

// 正解してから次の問題へ進むまでの時間(ミリ秒)。構成音を読めるように、音当てより長くする
const NEXT_DELAY = { normal: 1800, endless: 1200 };
// どのコードも3音以上ある。選んでいる途中で、うっかり決定するのを防ぐ
const MIN_NOTES = 3;

/**
 * @param {HTMLElement} container
 * @param {object} options
 *   settings: { chordTypes, mode, notation }
 *   onExit(): トップに戻るとき
 */
export function startChordGame(container, options) {
  const { settings, player, store, onExit } = options;
  const { chordTypes, mode, notation } = settings;
  const quiz = createChordQuiz({ types: chordTypes, rootLow: KEY_LOW, rootHigh: KEY_HIGH });
  let chord;

  const screen = createGameScreen(container, {
    title: 'コード当て: 構成音を答える',
    condition: `コードの種類: ${CHORD_TYPES.filter(({ id }) => chordTypes.includes(id))
      .map(({ label }) => label).join('、')}`,
    mode,
    nextDelay: NEXT_DELAY[mode],
    recordKey: chordRecordKey(settings),
    store,
    player,
    onAsk: ask,
    onRetry: () => startChordGame(container, options),
    onExit,
  });
  const keyboard = createKeyboard(screen.$('.game-keyboard'), {
    low: KEY_LOW,
    high: KEY_HIGH,
    mode: 'multiple',
    notation,
    onPress: (midi, selected) => { submitButton.disabled = selected.length < MIN_NOTES; },
  });
  const submitButton = screen.addButton('決定', submit);
  submitButton.classList.add('primary');
  const listenButton = screen.addButton('もう一度聞く', () => {
    screen.pauseAutoNext();
    playChord();
  });
  screen.$('.prompt').hidden = false;
  screen.start();

  function ask() {
    chord = quiz.next();
    screen.$('.prompt').textContent = chord.name;
    screen.setStatus('構成音をすべて選んで、「決定」を押してください');
    keyboard.clearMarks();
    keyboard.clearSelection();
    keyboard.setEnabled(true);
    submitButton.hidden = false;
    submitButton.disabled = true;
    listenButton.hidden = true; // 音で答えを探せないように、回答後だけ聞ける
  }

  function submit() {
    const selected = keyboard.getSelected();
    const correct = quiz.judgeKeys(chord, selected);
    keyboard.setEnabled(false);
    keyboard.clearSelection();
    const answers = chord.notes.map(({ midi }) => keyFor(midi));
    for (const midi of answers) keyboard.mark(midi, 'correct');
    for (const midi of selected) if (!answers.includes(midi)) keyboard.mark(midi, 'wrong');
    submitButton.hidden = true;
    listenButton.hidden = false;

    const names = chord.notes.map(({ spelling }) => formatSpelling(spelling, notation)).join('、');
    screen.finishQuestion(correct, `${correct ? '正解!' : '不正解。'}${chord.name}は ${names}`);
    playChord();
  }

  function playChord() {
    screen.setError('');
    player.playChord(chord.notes.map(({ midi }) => midi)).catch((error) => {
      screen.setError(`音を鳴らせませんでした。(${error.message})`);
    });
  }

  /** 鍵盤の範囲を超える音を、範囲内の同じ音名の鍵盤に置き換える */
  function keyFor(midi) {
    return KEY_LOW + pitchClass(midi - KEY_LOW);
  }
}

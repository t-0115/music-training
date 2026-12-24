// 動作確認ページ(check.html)専用。ゲームからは使わない

import { createPlayer } from './audio.js';
import { createKeyboard } from './keyboard.js';
import { CHORD_TYPES, formatSpelling, getChord, intervalName, noteLabel } from './theory.js';

const BASE = 60;
const $ = (id) => document.getElementById(id);
const player = createPlayer();
const showError = (error) => { $('error').textContent = `音を鳴らせませんでした。${error.message}`; };
player.preload().catch(showError);
let notation = 'doremi';
let mode = 'single';

const keyboard = createKeyboard($('keyboard'), {
  notation,
  mode,
  onPress(midi) {
    player.playNote(midi).catch(showError);
    showSelection();
  },
});

function showSelection() {
  const selected = keyboard.getSelected();
  let text = selected.map((midi) => noteLabel(midi, notation)).join('、') || '鍵盤を押してください';
  if (mode === 'single' && selected.length) {
    text += ` (${noteLabel(BASE, notation)}からの音程: ${intervalName(BASE, selected[0])})`;
  }
  $('selection').textContent = text;
}

function showChord() {
  const chord = getChord(Number($('root').value), $('type').value);
  const names = chord.notes.map(({ spelling }) => formatSpelling(spelling, notation));
  $('chord-result').textContent = `${chord.name}: ${names.join('、')}`;
  return chord;
}

function fillRoots() {
  const value = $('root').value || String(BASE);
  $('root').replaceChildren(...Array.from({ length: 12 }, (_, i) =>
    new Option(noteLabel(BASE + i, notation), BASE + i)));
  $('root').value = value;
}

$('notation').addEventListener('click', () => {
  notation = notation === 'doremi' ? 'cde' : 'doremi';
  $('notation').textContent = notation === 'doremi' ? 'CDE表示にする' : 'ドレミ表示にする';
  keyboard.setNotation(notation);
  fillRoots();
  showSelection();
  showChord();
});

$('mode').addEventListener('click', () => {
  mode = mode === 'single' ? 'multiple' : 'single';
  $('mode').textContent = mode === 'single' ? '複数選択にする' : '単音選択にする';
  keyboard.setMode(mode);
  showSelection();
});

$('clear').addEventListener('click', () => {
  keyboard.clearSelection();
  keyboard.clearMarks();
  showSelection();
});

$('scale').addEventListener('click', () => {
  player.playSequence([60, 62, 64, 65, 67, 69, 71].map((midi) => ({ notes: [midi], duration: 0.4, gap: 0.05 }))).catch(showError);
});
$('stop').addEventListener('click', () => player.stop());

$('marks').addEventListener('click', () => {
  keyboard.mark(60, 'base');
  keyboard.mark(64, 'correct');
  keyboard.mark(65, 'wrong');
});

$('type').append(...CHORD_TYPES.map(({ id, label }) => new Option(label, id)));
$('root').addEventListener('change', showChord);
$('type').addEventListener('change', showChord);
$('chord').addEventListener('click', () => {
  player.playChord(showChord().notes.map(({ midi }) => midi)).catch(showError);
});

fillRoots();
showChord();

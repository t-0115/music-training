// トップ画面と、画面の切り替え

import { createPlayer } from './audio.js';
import { startChordGame } from './chord-game.js';
import { scoreText } from './game-screen.js';
import { startNoteGame } from './note-game.js';
import { chordRecordKey, createStore, noteRecordKey } from './storage.js';
import { CHORD_TYPES } from './theory.js';

const GAMES = {
  note: { start: startNoteGame, recordKey: noteRecordKey },
  chord: { start: startChordGame, recordKey: chordRecordKey },
};

const topScreen = document.getElementById('top');
const gameScreen = document.getElementById('game');
const form = document.getElementById('settings-form');
const startButton = form.querySelector('[type="submit"]');
const store = createStore();
const player = createPlayer();
player.preload().catch(() => {}); // 失敗しても、ゲームで鳴らすときにもう一度読み込む

const selectedChordTypes = () =>
  [...form.querySelectorAll('[name="chordTypes"]:checked')].map(({ value }) => value);

function fillForm() {
  const { chordTypes, ...settings } = store.getSettings();
  document.getElementById('chord-types').append(...CHORD_TYPES.map(({ id, label }) => {
    const choice = document.createElement('label');
    choice.className = 'choice';
    const input = document.createElement('input');
    Object.assign(input, {
      type: 'checkbox', name: 'chordTypes', value: id, checked: chordTypes.includes(id),
    });
    const text = document.createElement('span');
    text.textContent = label;
    choice.append(input, text);
    return choice;
  }));
  for (const [name, value] of Object.entries(settings)) form.elements[name].value = value;
}

function updateForm() {
  const settings = store.getSettings();
  // 選んだゲームに関係する設定だけを見せる
  for (const element of form.querySelectorAll('[data-game]')) {
    element.hidden = element.dataset.game !== settings.game;
  }
  const missingTypes = settings.game === 'chord' && !selectedChordTypes().length;
  startButton.disabled = missingTypes;
  const best = store.getRecord(GAMES[settings.game].recordKey(settings));
  let text = 'この設定の最高記録: ';
  if (missingTypes) text = 'コードの種類を1つ以上選んでください';
  else text += best === null ? 'まだありません' : scoreText(settings.mode, best);
  document.getElementById('record').textContent = text;
}

function showTop() {
  gameScreen.hidden = true;
  topScreen.hidden = false;
  updateForm();
  window.scrollTo(0, 0);
}

form.addEventListener('change', ({ target }) => {
  if (target.name === 'chordTypes') {
    const types = selectedChordTypes();
    if (types.length) store.setChordTypes(types);
  } else {
    store.setSetting(target.name, target.value);
  }
  updateForm();
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const settings = store.getSettings();
  topScreen.hidden = true;
  gameScreen.hidden = false;
  window.scrollTo(0, 0);
  GAMES[settings.game].start(gameScreen, {
    settings,
    player,
    store,
    onExit() {
      showTop();
      startButton.focus({ preventScroll: true });
    },
  });
});

fillForm();
showTop();

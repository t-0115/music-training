// トップ画面と、画面の切り替え

import { createPlayer } from './audio.js';
import { scoreText, startNoteGame } from './note-game.js';
import { createStore, noteRecordKey } from './storage.js';

const top = document.getElementById('top');
const game = document.getElementById('game');
const form = document.getElementById('note-form');
const store = createStore();
const player = createPlayer();
player.preload().catch(() => {}); // 失敗しても、ゲームで鳴らすときにもう一度読み込む

function showRecord() {
  const settings = store.getSettings();
  const best = store.getRecord(noteRecordKey(settings));
  document.getElementById('record').textContent = best === null
    ? 'この設定の最高記録: まだありません'
    : `この設定の最高記録: ${scoreText(settings.mode, best)}`;
}

function showTop() {
  game.hidden = true;
  top.hidden = false;
  showRecord();
  window.scrollTo(0, 0);
}

for (const [name, value] of Object.entries(store.getSettings())) {
  form.elements[name].value = value;
}
form.addEventListener('change', ({ target }) => {
  store.setSetting(target.name, target.value);
  showRecord();
});
form.addEventListener('submit', (event) => {
  event.preventDefault();
  top.hidden = true;
  game.hidden = false;
  window.scrollTo(0, 0);
  startNoteGame(game, {
    settings: store.getSettings(),
    player,
    store,
    onExit() {
      showTop();
      form.querySelector('[type="submit"]').focus({ preventScroll: true });
    },
  });
});
showTop();

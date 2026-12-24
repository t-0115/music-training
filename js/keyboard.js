// 鍵盤UI: 表示と選択だけを行う。音は鳴らさず、正誤も判定しない(どちらも使う側の役目)

import { isBlackKey, noteLabel, noteNames } from './theory.js';

const MARKS = { base: '基準音', correct: '正解', wrong: '不正解' };

/**
 * @param {HTMLElement} container 鍵盤を入れる要素
 * @param {object} options
 *   low, high: 両端のMIDIノート番号(どちらも白鍵)
 *   mode: 'single'(1音だけ選択) / 'multiple'(押すたびに選択と解除)
 *   notation: 'doremi' / 'cde'
 *   usable: 押せる鍵盤のMIDIノート番号の配列。省略するとすべて押せる
 *   onPress(midi, selected): 鍵盤が押されたとき。selectedは選択中の音の配列
 */
export function createKeyboard(container, {
  low = 60, high = 71, mode = 'single', notation = 'doremi', usable, onPress = () => {},
} = {}) {
  if (isBlackKey(low) || isBlackKey(high)) throw new Error('鍵盤の両端は白鍵にしてください');

  const selected = new Set();
  const marks = new Map(); // midi → 印の種類の集合
  const keys = new Map(); // midi → ボタン
  const midis = Array.from({ length: high - low + 1 }, (_, i) => low + i);
  const whiteCount = midis.filter((midi) => !isBlackKey(midi)).length;

  const isUsable = (midi) => !usable || usable.includes(midi);

  const root = document.createElement('div');
  root.className = 'keyboard';
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', '鍵盤');
  root.style.setProperty('--white-count', whiteCount);

  let whitesBefore = 0;
  for (const midi of midis) {
    const key = document.createElement('button');
    key.type = 'button';
    key.className = isBlackKey(midi) ? 'key key-black' : 'key key-white';
    if (!isUsable(midi)) {
      key.classList.add('is-unused');
      key.disabled = true;
    }
    key.style.setProperty('--position', whitesBefore);
    if (!isBlackKey(midi)) whitesBefore += 1;
    key.addEventListener('click', () => press(midi));
    keys.set(midi, key);
    root.append(key);
  }
  container.replaceChildren(root);
  render();

  function press(midi) {
    if (mode === 'single') {
      selected.clear();
      selected.add(midi);
    } else if (!selected.delete(midi)) {
      selected.add(midi);
    }
    render();
    onPress(midi, getSelected());
  }

  function render() {
    for (const [midi, key] of keys) {
      const keyMarks = marks.get(midi) ?? new Set();
      const label = document.createElement('span');
      label.className = 'key-label';
      label.append(...noteNames(midi, notation).map((name) => {
        const line = document.createElement('span');
        line.textContent = name;
        return line;
      }));
      key.replaceChildren(label);
      key.setAttribute('aria-label',
        [noteLabel(midi, notation), ...[...keyMarks].map((mark) => MARKS[mark])].join(' '));
      key.setAttribute('aria-pressed', selected.has(midi));
      for (const mark of Object.keys(MARKS)) key.classList.toggle(`is-${mark}`, keyMarks.has(mark));
    }
  }

  function getSelected() {
    return [...selected].sort((a, b) => a - b);
  }

  return {
    getSelected,
    clearSelection() {
      selected.clear();
      render();
    },
    setMode(nextMode) {
      mode = nextMode;
      selected.clear();
      render();
    },
    setNotation(nextNotation) {
      notation = nextNotation;
      render();
    },
    setEnabled(enabled) {
      for (const [midi, key] of keys) key.disabled = !enabled || !isUsable(midi);
    },
    /** 印を付ける。kindは 'base'(基準音) / 'correct'(正解) / 'wrong'(不正解) */
    mark(midi, kind) {
      if (!(kind in MARKS)) throw new Error(`未対応の印です: ${kind}`);
      if (!marks.has(midi)) marks.set(midi, new Set());
      marks.get(midi).add(kind);
      render();
    },
    clearMarks() {
      marks.clear();
      render();
    },
  };
}

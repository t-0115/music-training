import test from 'node:test';
import assert from 'node:assert/strict';
import { createChordQuiz } from '../js/chord-quiz.js';
import { chordRecordKey, createStore } from '../js/storage.js';
import { CHORD_TYPES, getChord } from '../js/theory.js';

const quizOf = (types) => createChordQuiz({ types, rootLow: 60, rootHigh: 71 });

test('選んだ種類のコードだけが、12のルートすべてで出る。同じコードは続かない', () => {
  const quiz = quizOf(['minor', 'aug']);
  const chords = Array.from({ length: 3000 }, () => quiz.next());
  assert.deepEqual(new Set(chords.map(({ typeId }) => typeId)), new Set(['minor', 'aug']));
  assert.equal(new Set(chords.map(({ name }) => name)).size, 24);
  assert.ok(chords.every(({ name }, i) => name !== chords[i - 1]?.name));
});

test('鍵盤の判定: オクターブと順番は問わず、過不足があれば不正解', () => {
  const { judgeKeys } = quizOf(['major']);
  const g7 = getChord(67, '7'); // ソ シ レ ファ
  assert.ok(judgeKeys(g7, [62, 65, 67, 71]));
  assert.ok(!judgeKeys(g7, [62, 67, 71]));
  assert.ok(!judgeKeys(g7, [60, 62, 65, 67, 71]));
  assert.ok(!judgeKeys(g7, [62, 64, 67, 71]));
});

test('全96コードが、1オクターブの鍵盤だけで答えられる', () => {
  const { judgeKeys } = quizOf(['major']);
  for (let root = 60; root <= 71; root++) {
    for (const { id } of CHORD_TYPES) {
      const chord = getChord(root, id);
      const keys = chord.notes.map(({ midi }) => 60 + (midi % 12));
      assert.equal(new Set(keys).size, chord.notes.length);
      assert.ok(judgeKeys(chord, keys), chord.name);
    }
  }
});

test('コードの種類の設定: 順番をそろえて保存し、空や知らない種類は受け付けない', () => {
  let saved = null;
  const storage = { getItem: () => saved, setItem: (key, value) => { saved = value; } };
  const store = createStore(storage);
  assert.deepEqual(store.getSettings().chordTypes, ['major', 'minor']);
  store.setChordTypes(['sus4', 'major', '7']);
  const { chordTypes } = createStore(storage).getSettings();
  assert.deepEqual(chordTypes, ['major', '7', 'sus4']);
  assert.throws(() => store.setChordTypes([]));
  assert.equal(chordRecordKey({ chordTypes, mode: 'endless' }), 'chord/a/major+7+sus4/endless');

  saved = '{"settings":{"chordTypes":["x"]}}';
  assert.deepEqual(createStore(storage).getSettings().chordTypes, ['major', 'minor']);
});

test('ゲーム1だけの頃の保存データから、記録と設定を引き継ぐ', () => {
  const old = '{"settings":{"notation":"cde","ear":"relative","notes":"12","mode":"endless"},"records":{"note/relative/12/endless":8}}';
  const store = createStore({ getItem: () => old, setItem() {} });
  assert.equal(store.getRecord('note/relative/12/endless'), 8);
  assert.equal(store.getSettings().ear, 'relative');
  assert.equal(store.getSettings().game, 'note');
});

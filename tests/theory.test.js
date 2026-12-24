import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHORD_TYPES, formatSpelling, getChord, intervalName, isBlackKey,
  noteLabel, pitchClass, samePitchClasses,
} from '../js/theory.js';

const spell = (root, type, notation = 'cde') =>
  getChord(root, type).notes.map((n) => formatSpelling(n.spelling, notation)).join(' ');

test('音名と黒鍵', () => {
  assert.equal(noteLabel(60, 'doremi'), 'ド');
  assert.equal(noteLabel(61, 'doremi'), 'ド♯/レ♭');
  assert.equal(noteLabel(70, 'cde'), 'A♯/B♭');
  const blacks = Array.from({ length: 12 }, (_, i) => 60 + i).filter(isBlackKey);
  assert.deepEqual(blacks, [61, 63, 66, 68, 70]);
});

test('音程名は基準音を変えても正しい', () => {
  assert.equal(intervalName(60, 60), '完全1度');
  assert.equal(intervalName(60, 64), '長3度');
  assert.equal(intervalName(60, 66), '増4度/減5度');
  assert.equal(intervalName(67, 74), '完全5度');
  assert.throws(() => intervalName(60, 73), RangeError);
});

test('Cの全種類の構成音', () => {
  const expected = {
    major: 'C E G', minor: 'C E♭ G', 7: 'C E G B♭', maj7: 'C E G B',
    m7: 'C E♭ G B♭', dim: 'C E♭ G♭', aug: 'C E G♯', sus4: 'C F G',
  };
  for (const { id } of CHORD_TYPES) assert.equal(spell(60, id), expected[id]);
});

test('異名同音のつづり', () => {
  assert.equal(spell(71, 'aug'), 'B D♯ F𝄪');
  assert.equal(spell(65, 'dim'), 'F A♭ C♭');
  assert.equal(spell(64, 'aug'), 'E G♯ B♯');
  assert.equal(spell(60, 'minor', 'doremi'), 'ド ミ♭ ソ');
});

test('黒鍵ルートのコード名', () => {
  const name = (root, type) => getChord(root, type).name;
  assert.equal(name(61, 'minor'), 'C♯m');
  assert.equal(name(61, 'maj7'), 'D♭maj7');
  assert.equal(name(68, 'minor'), 'G♯m');
  // 同数のとき
  assert.equal(name(61, '7'), 'D♭7');
  assert.equal(name(63, 'minor'), 'E♭m');
  assert.equal(name(66, 'major'), 'F♯');
});

test('全96コード: つづりと高さが一致し、𝄪や♭♭はBaugだけ', () => {
  const natural = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const shift = { '': 0, '♯': 1, '♭': -1, '𝄪': 2, '♭♭': -2 };
  const doubles = [];
  for (let root = 60; root <= 71; root++) {
    for (const { id } of CHORD_TYPES) {
      const chord = getChord(root, id);
      for (const { midi, spelling } of chord.notes) {
        const text = formatSpelling(spelling, 'cde');
        assert.equal(pitchClass(natural[text[0]] + shift[text.slice(1)]), pitchClass(midi), chord.name);
        if (Math.abs(spelling.accidental) > 1) doubles.push(chord.name);
      }
    }
  }
  assert.deepEqual(doubles, ['Baug']);
});

test('構成音の比較はオクターブと順番を無視する', () => {
  assert.ok(samePitchClasses([67, 71, 74], [62, 67, 71]));
  assert.ok(!samePitchClasses([60, 64], [60, 64, 67]));
  const notes = (root) => getChord(root, 'aug').notes.map((n) => n.midi);
  assert.ok(samePitchClasses(notes(60), notes(64)));
});

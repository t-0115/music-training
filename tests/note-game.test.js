import test from 'node:test';
import assert from 'node:assert/strict';
import { createNoteQuiz } from '../js/note-quiz.js';
import { createSession } from '../js/session.js';
import { createStore, noteRecordKey } from '../js/storage.js';
import { isBlackKey } from '../js/theory.js';

const quizOf = (ear, notes, extra = {}) =>
  createNoteQuiz({ ear, notes, low: 60, high: 71, baseMidi: 60, ...extra });

function fakeStorage(initial) {
  const items = new Map(initial ? [['music-training', initial]] : []);
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
  };
}

test('出題範囲のすべての音が出て、同じ音は続かない', () => {
  for (const [notes, count] of [['7', 7], ['12', 12]]) {
    const quiz = quizOf('relative', notes);
    const answers = Array.from({ length: 2000 }, () => quiz.next().answer);
    assert.equal(new Set(answers).size, count);
    assert.ok(answers.every((midi, i) => midi !== answers[i - 1]));
    if (notes === '7') assert.ok(!answers.some(isBlackKey));
  }
});

test('絶対音感: 問題の前にほかの音を鳴らさない', () => {
  const quiz = quizOf('absolute', '12');
  for (let i = 0; i < 20; i++) assert.deepEqual(quiz.next().leadIn, []);
});

test('相対音感: 毎回、基準音が先に鳴る。基準音は変更できる', () => {
  const quiz = quizOf('relative', '7', { low: 67, high: 79, baseMidi: 67 });
  for (let i = 0; i < 20; i++) {
    assert.deepEqual(quiz.next().leadIn, [67]);
  }
  assert.equal(quiz.judge({ answer: 74 }, 74).interval, '完全5度');
});

test('判定', () => {
  assert.deepEqual(quizOf('relative', '7').judge({ answer: 64 }, 64), { correct: true, interval: '長3度' });
  assert.deepEqual(quizOf('relative', '7').judge({ answer: 60 }, 62), { correct: false, interval: '完全1度' });
  assert.deepEqual(quizOf('absolute', '7').judge({ answer: 64 }, 65), { correct: false, interval: null });
});

test('通常モードは10問で終わる', () => {
  const session = createSession('normal');
  for (let i = 0; i < 10; i++) {
    assert.equal(session.finished, false);
    session.record(i % 2 === 0);
  }
  assert.equal(session.finished, true);
  assert.equal(session.score, 5);
});

test('エンドレスモードは1回間違えると終わる', () => {
  const session = createSession('endless');
  for (let i = 0; i < 25; i++) session.record(true);
  assert.equal(session.finished, false);
  session.record(false);
  assert.equal(session.finished, true);
  assert.equal(session.score, 25);
});

test('記録は組み合わせごとに分かれ、上回ったときだけ更新され、読み直しても残る', () => {
  const storage = fakeStorage();
  const store = createStore(storage);
  const key = noteRecordKey({ ear: 'absolute', notes: '7', mode: 'normal' });
  const keys = new Set(['absolute', 'relative'].flatMap((ear) => ['7', '12'].flatMap((notes) =>
    ['normal', 'endless'].map((mode) => noteRecordKey({ ear, notes, mode })))));
  assert.equal(keys.size, 8);
  assert.equal(store.getRecord(key), null);
  store.submitRecord(key, 0);
  assert.equal(store.getRecord(key), 0);
  store.submitRecord(key, 7);
  store.submitRecord(key, 5);
  store.setSetting('ear', 'relative');

  const reloaded = createStore(storage);
  assert.equal(reloaded.getRecord(key), 7);
  assert.equal(reloaded.getSettings().ear, 'relative');
  assert.equal([...keys].filter((each) => reloaded.getRecord(each) !== null).length, 1);
});

test('保存データが壊れていても、保存が禁止されていても動く', () => {
  for (const broken of ['{', 'null', '3', '{"settings":{"ear":"x"},"records":[]}']) {
    assert.equal(createStore(fakeStorage(broken)).getSettings().ear, 'absolute');
  }
  const blocked = { getItem() { throw new Error(); }, setItem() { throw new Error(); } };
  const store = createStore(blocked);
  store.submitRecord('a', 3);
  assert.equal(store.getRecord('a'), 3);
});

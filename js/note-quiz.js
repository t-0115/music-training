// ゲーム1「音当て」の出題と判定(画面にも音の再生にも依存しない)
// 絶対音感と相対音感の違いは、問題の前に鳴らす音(leadIn)と、音程名の有無だけ

import { intervalName, isBlackKey } from './theory.js';

const range = (low, high) => Array.from({ length: high - low + 1 }, (_, i) => low + i);

/**
 * @param {object} options
 *   ear: 'absolute'(絶対音感) / 'relative'(相対音感)
 *   notes: '7'(白鍵のみ) / '12'(黒鍵を含む)
 *   random: 0以上1未満の数を返す関数(テスト用に差し替えられる)
 */
export function createNoteQuiz({ ear, notes, low, high, baseMidi, random = Math.random }) {
  const candidates = range(low, high).filter((midi) => notes === '12' || !isBlackKey(midi));
  const pick = (list) => list[Math.floor(random() * list.length)];
  let previous = null;

  return {
    /** 答えに使える鍵盤 */
    candidates,
    /** 次の問題。同じ音は続けて出さない。leadInは、問題の前に鳴らす音 */
    next() {
      const answer = pick(candidates.filter((midi) => midi !== previous));
      previous = answer;
      return { answer, leadIn: ear === 'relative' ? [baseMidi] : [] };
    },
    judge({ answer }, midi) {
      return {
        correct: midi === answer,
        interval: ear === 'relative' ? intervalName(baseMidi, answer) : null,
      };
    },
  };
}

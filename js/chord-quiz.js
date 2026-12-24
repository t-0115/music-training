// ゲーム2「コード当て」の出題と判定(画面にも音の再生にも依存しない)

import { getChord, samePitchClasses } from './theory.js';

/**
 * @param {object} options
 *   types: 出題するコードの種類(CHORD_TYPESのid)の配列
 *   rootLow, rootHigh: ルート音の範囲
 *   random: 0以上1未満の数を返す関数(テスト用に差し替えられる)
 */
export function createChordQuiz({ types, rootLow, rootHigh, random = Math.random }) {
  const candidates = [];
  for (let root = rootLow; root <= rootHigh; root++) {
    for (const type of types) candidates.push({ root, type });
  }
  let previous = null;

  return {
    /** 次の問題のコード。同じコードは続けて出さない */
    next() {
      const choices = candidates.filter((candidate) => candidate !== previous);
      previous = choices[Math.floor(random() * choices.length)];
      return getChord(previous.root, previous.type);
    },
    /** 鍵盤で選んだ音が、コードの構成音と一致するか(オクターブは問わない) */
    judgeKeys: (chord, midis) => samePitchClasses(midis, chord.notes.map(({ midi }) => midi)),
  };
}

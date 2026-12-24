// 音楽理論: 音名、音程、コードの計算だけを行う(画面にも音の再生にも依存しない)
// 音の高さはすべてMIDIノート番号(C4 = 60、半音ごとに1増える)で扱う

const LETTERS = {
  cde: ['C', 'D', 'E', 'F', 'G', 'A', 'B'],
  doremi: ['ド', 'レ', 'ミ', 'ファ', 'ソ', 'ラ', 'シ'],
};
const LETTER_PITCHES = [0, 2, 4, 5, 7, 9, 11];
const ACCIDENTALS = { '-2': '♭♭', '-1': '♭', 0: '', 1: '♯', 2: '𝄪' };

const mod = (n, m) => ((n % m) + m) % m;

/** オクターブを無視した音の種類(0 = C 〜 11 = B) */
export const pitchClass = (midi) => mod(midi, 12);

export const isBlackKey = (midi) => !LETTER_PITCHES.includes(pitchClass(midi));

// つづり(spelling)は { letter: 0〜6(C〜B), accidental: -2〜2(♭♭〜𝄪) } で表す

/** その高さの音のつづり。白鍵は1つ、黒鍵は[♯の名前, ♭の名前]の2つ */
function spellingsOf(midi) {
  const pc = pitchClass(midi);
  const letter = LETTER_PITCHES.indexOf(pc);
  if (letter >= 0) return [{ letter, accidental: 0 }];
  return [
    { letter: LETTER_PITCHES.indexOf(pc - 1), accidental: 1 },
    { letter: LETTER_PITCHES.indexOf(pc + 1), accidental: -1 },
  ];
}

/** つづりを文字にする。notationは 'doremi' か 'cde' */
export const formatSpelling = ({ letter, accidental }, notation) =>
  LETTERS[notation][letter] + ACCIDENTALS[accidental];

/** 鍵盤の音名の一覧。黒鍵は ['ド♯', 'レ♭'] のように2つ返す */
export const noteNames = (midi, notation) =>
  spellingsOf(midi).map((spelling) => formatSpelling(spelling, notation));

/** 鍵盤の音名。黒鍵は「ド♯/レ♭」のように併記する */
export const noteLabel = (midi, notation) => noteNames(midi, notation).join('/');

const INTERVAL_NAMES = [
  '完全1度', '短2度', '長2度', '短3度', '長3度', '完全4度', '増4度/減5度',
  '完全5度', '短6度', '長6度', '短7度', '長7度', '完全8度',
];

/** 2音の間の音程名(1オクターブ以内) */
export function intervalName(baseMidi, targetMidi) {
  const name = INTERVAL_NAMES[Math.abs(targetMidi - baseMidi)];
  if (!name) throw new RangeError('音程名は1オクターブ以内の2音にだけ対応しています');
  return name;
}

// tones: [ルートからの半音数, 度数]。度数があるので、CmをD♯ではなくE♭と書ける
export const CHORD_TYPES = [
  { id: 'major', suffix: '', label: 'メジャー', tones: [[0, 1], [4, 3], [7, 5]] },
  { id: 'minor', suffix: 'm', label: 'マイナー', tones: [[0, 1], [3, 3], [7, 5]] },
  { id: '7', suffix: '7', label: '7', tones: [[0, 1], [4, 3], [7, 5], [10, 7]] },
  { id: 'maj7', suffix: 'maj7', label: 'maj7', tones: [[0, 1], [4, 3], [7, 5], [11, 7]] },
  { id: 'm7', suffix: 'm7', label: 'm7', tones: [[0, 1], [3, 3], [7, 5], [10, 7]] },
  { id: 'dim', suffix: 'dim', label: 'dim', tones: [[0, 1], [3, 3], [6, 5]] },
  { id: 'aug', suffix: 'aug', label: 'aug', tones: [[0, 1], [4, 3], [8, 5]] },
  { id: 'sus4', suffix: 'sus4', label: 'sus4', tones: [[0, 1], [5, 4], [7, 5]] },
];

function spellChordTone(root, [semitones, degree]) {
  const letter = mod(root.letter + degree - 1, 7);
  const pitch = LETTER_PITCHES[root.letter] + root.accidental + semitones;
  // 目的の高さと、幹音(♯や♭の付かない音)との差が、付けるべき♯や♭の数になる
  const accidental = mod(pitch - LETTER_PITCHES[letter] + 6, 12) - 6;
  return { letter, accidental };
}

const countAccidentals = (spellings) =>
  spellings.reduce((sum, { accidental }) => sum + Math.abs(accidental), 0);

/**
 * 基本形のコードを作る。
 * 黒鍵がルートのときは、構成音の♯や♭が少ない方の名前を選ぶ。
 * 同数なら、よく使われる D♭ / E♭ / F♯ / A♭ / B♭ を選ぶ。
 * @returns {{ name, rootMidi, typeId, notes: { midi, spelling }[] }}
 */
export function getChord(rootMidi, typeId) {
  const type = CHORD_TYPES.find(({ id }) => id === typeId);
  if (!type) throw new Error(`未対応のコードの種類です: ${typeId}`);

  const candidates = spellingsOf(rootMidi).map((root) =>
    type.tones.map((tone) => spellChordTone(root, tone)));
  if (pitchClass(rootMidi) !== 6) candidates.reverse(); // F♯以外は♭の名前を優先
  const spellings = candidates.reduce((best, candidate) =>
    (countAccidentals(candidate) < countAccidentals(best) ? candidate : best));

  return {
    // コード名は、音名表示の設定に関わらず英語表記(C, Dm7など)にする
    name: formatSpelling(spellings[0], 'cde') + type.suffix,
    rootMidi,
    typeId,
    notes: type.tones.map(([semitones], i) => ({
      midi: rootMidi + semitones,
      spelling: spellings[i],
    })),
  };
}

/** オクターブと順番を無視して、同じ音の集まりかどうか */
export function samePitchClasses(midisA, midisB) {
  const a = new Set(midisA.map(pitchClass));
  const b = new Set(midisB.map(pitchClass));
  return a.size === b.size && [...a].every((pc) => b.has(pc));
}

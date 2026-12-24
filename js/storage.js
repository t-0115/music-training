// 記録と設定をブラウザ(localStorage)に保存する

import { CHORD_TYPES } from './theory.js';

const STORAGE_KEY = 'music-training';

/** 設定の選択肢。先頭が最初の値 */
export const SETTING_VALUES = {
  game: ['note', 'chord'],
  notation: ['doremi', 'cde'],
  ear: ['absolute', 'relative'],
  notes: ['7', '12'],
  mode: ['normal', 'endless'],
};

const CHORD_TYPE_IDS = CHORD_TYPES.map(({ id }) => id);
const INITIAL_CHORD_TYPES = ['major', 'minor'];

/** 知らない種類を除き、順番をそろえる(選んだ順で記録が分かれないようにする) */
const cleanChordTypes = (ids) =>
  CHORD_TYPE_IDS.filter((id) => Array.isArray(ids) && ids.includes(id));

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

function defaultStorage() {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined; // ブラウザの設定で保存が禁止されている
  }
}

/** 保存できない環境でも、ページを閉じるまでは記録を覚えておく */
export function createStore(storage = defaultStorage()) {
  let data = {};
  try {
    data = JSON.parse(storage?.getItem(STORAGE_KEY)) ?? {};
  } catch {
    // 読めないデータは、記録なしとして扱う
  }
  const saved = isObject(data.settings) ? data.settings : {};
  const settings = Object.fromEntries(Object.entries(SETTING_VALUES).map(([key, values]) =>
    [key, values.includes(saved[key]) ? saved[key] : values[0]]));
  const savedTypes = cleanChordTypes(saved.chordTypes);
  settings.chordTypes = savedTypes.length ? savedTypes : INITIAL_CHORD_TYPES;
  const records = isObject(data.records) ? data.records : {};

  function save() {
    try {
      storage?.setItem(STORAGE_KEY, JSON.stringify({ settings, records }));
    } catch {
      // 容量不足などで保存できなくても、ゲームは続けられるようにする
    }
  }

  return {
    getSettings: () => ({ ...settings }),
    setSetting(key, value) {
      if (!SETTING_VALUES[key]?.includes(value)) throw new Error(`未対応の設定です: ${key}=${value}`);
      settings[key] = value;
      save();
    },
    /** 出題するコードの種類。1つ以上必要 */
    setChordTypes(ids) {
      const types = cleanChordTypes(ids);
      if (!types.length) throw new Error('コードの種類を1つ以上選んでください');
      settings.chordTypes = types;
      save();
    },
    /** 最高記録。まだなければnull */
    getRecord: (key) => (Number.isInteger(records[key]) ? records[key] : null),
    /** 最高記録を上回ったときだけ保存する */
    submitRecord(key, score) {
      const best = this.getRecord(key);
      if (best !== null && score <= best) return;
      records[key] = score;
      save();
    },
  };
}

/** 音当ての記録は「絶対/相対」「7音/12音」「モード」の組み合わせごとに分ける */
export const noteRecordKey = ({ ear, notes, mode }) => `note/${ear}/${notes}/${mode}`;

/** コード当て(モードA)の記録は「選んだコードの種類」「モード」の組み合わせごとに分ける */
export const chordRecordKey = ({ chordTypes, mode }) => `chord/a/${chordTypes.join('+')}/${mode}`;

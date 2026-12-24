// 音の再生: 「いつ、どの音を鳴らすか」と「どんな音色か」を分けている
//
// 音色(instrument)は次の形のオブジェクト。別の音色に替えるときは、
// 同じ形のものを作って createPlayer に渡せばよい。
//   preload()                省略可。音源ファイルの先読み
//   prepare(context, midis)  これから鳴らす音の準備
//   play(context, destination, midi, startTime, duration)
//                            1音を予約し、途中で止めるための関数を返す

// 録音がある音。間の音は、一番近い録音の高さを半音だけ変えて作る
// 録音の長さは3秒なので、それより長い音は出せない
const SAMPLED_MIDIS = [60, 63, 66, 69, 72, 75, 78, 81];
const RELEASE = 0.2; // 鳴り終わりに音が消えるまでの時間(秒)

const nearestSample = (midi) => SAMPLED_MIDIS.reduce((best, sampled) =>
  (Math.abs(sampled - midi) < Math.abs(best - midi) ? sampled : best));

async function fetchSample(midi) {
  const response = await fetch(new URL(`../audio/piano/${midi}.wav`, import.meta.url));
  if (!response.ok) throw new Error(`音源を読み込めませんでした: ${midi}.wav`);
  return response.arrayBuffer();
}

/** 一度だけ実行して結果を使い回す。失敗したときは、次にもう一度試せるようにする */
function once(cache, key, task) {
  if (!cache.has(key)) {
    const promise = task();
    cache.set(key, promise);
    promise.catch(() => cache.delete(key));
  }
  return cache.get(key);
}

/** 録音したグランドピアノの音色。作者とライセンスは audio/piano/CREDITS.txt を参照 */
export function createPianoInstrument() {
  const files = new Map(); // 録音のmidi → 読み込んだファイル
  const decoded = new Map(); // 録音のmidi → 再生できる形にする処理
  const buffers = new Map(); // 録音のmidi → 再生できる形の音

  return {
    async preload() {
      await Promise.all(SAMPLED_MIDIS.map((midi) => once(files, midi, () => fetchSample(midi))));
    },
    async prepare(context, midis) {
      await Promise.all(midis.map(nearestSample).map((midi) => once(decoded, midi, async () => {
        const file = await once(files, midi, () => fetchSample(midi));
        files.delete(midi); // 変換に使うと中身が空になるため、使い回さない
        buffers.set(midi, await context.decodeAudioData(file));
      })));
    },
    play(context, destination, midi, startTime, duration) {
      const sampled = nearestSample(midi);
      const source = context.createBufferSource();
      source.buffer = buffers.get(sampled);
      source.playbackRate.value = 2 ** ((midi - sampled) / 12);

      const release = context.createGain(); // 決めた長さで音を消す
      release.gain.setValueAtTime(1, startTime);
      release.gain.setTargetAtTime(0, startTime + duration, RELEASE / 5);

      // 途中で止めるとき用。上とは別にして、プツッという音を防ぐ
      const fade = context.createGain();
      source.connect(release).connect(fade).connect(destination);
      source.start(startTime);
      source.stop(startTime + duration + RELEASE);
      source.onended = () => fade.disconnect();

      return () => {
        const now = context.currentTime;
        fade.gain.setTargetAtTime(0, now, 0.01);
        source.stop(now + 0.06);
      };
    },
  };
}

/** 同時に鳴らす音の数に応じた1音あたりの音量。和音の音割れを防ぐ(4和音で約0.66倍) */
export const chordGain = (noteCount) => noteCount ** -0.3;

/**
 * 再生役。新しい音を鳴らすと、前の音は止まる。
 * ブラウザの決まりで、最初の再生はクリックやタップの処理の中で呼ぶ必要がある。
 */
export function createPlayer(instrument = createPianoInstrument()) {
  let context;
  let current = null;

  async function prepare(midis) {
    context ??= new AudioContext();
    if (context.state !== 'running') await context.resume();
    await instrument.prepare(context, midis);
  }

  function stop() {
    if (!current) return;
    const playback = current;
    current = null;
    clearTimeout(playback.timer);
    playback.stops.forEach((stopNote) => stopNote());
    playback.finish(false);
  }

  /**
   * 音を順番に鳴らす。
   * @param {{ notes: number[], duration?: number, gap?: number }[]} steps
   *   notes: 同時に鳴らすMIDIノート番号、duration: 長さ(秒)、gap: 次までの間(秒)
   * @param {{ onStart?: () => void }} options onStart: 準備が終わり、鳴り始めるとき
   * @returns {Promise<boolean>} 最後まで鳴ればtrue、途中で止まればfalse
   */
  async function playSequence(steps, { onStart } = {}) {
    stop();
    let finish;
    const finished = new Promise((resolve) => { finish = resolve; });
    const playback = { stops: [], timer: undefined, finish };
    current = playback;

    try {
      await prepare(steps.flatMap(({ notes }) => notes));
    } catch (error) {
      if (current === playback) current = null;
      throw error;
    }
    if (current !== playback) return finished; // 準備中に別の音へ切り替わった

    const start = context.currentTime + 0.05;
    let time = start;
    for (const { notes, duration = 0.8, gap = 0.1 } of steps) {
      const mixer = context.createGain();
      mixer.gain.value = chordGain(notes.length);
      mixer.connect(context.destination);
      for (const midi of notes) {
        playback.stops.push(instrument.play(context, mixer, midi, time, duration));
      }
      time += duration + gap;
    }
    playback.timer = setTimeout(() => {
      current = null;
      finish(true);
    }, (time - context.currentTime) * 1000);
    onStart?.();
    return finished;
  }

  return {
    /** 音源を先に読み込んでおく。最初の音が遅れにくくなる */
    preload: async () => instrument.preload?.(),
    playSequence,
    playNote: (midi, duration = 1.2) => playSequence([{ notes: [midi], duration }]),
    playChord: (midis, duration = 2) => playSequence([{ notes: midis, duration }]),
    stop,
  };
}

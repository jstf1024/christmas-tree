// ============================================================
// audio.js — 纯离线 Web Audio 圣诞八音盒合成器 + 交互音效 + 本地音频播放
// 特性：
//   - 惰性创建 AudioContext + unlock() 优雅兼容 Autoplay 限制
//   - 温暖晶莹的八音盒/钢片琴音色（基频 + 2x/3x 泛音 + 轻柔延迟回声）
//   - 3 首内置经典圣诞旋律（主旋律 + 柔和低音伴奏，lookahead 精准调度）
//   - 手势/交互音效（独立开关，含节流防抖）
//   - 本地音频文件导入（单次创建 MediaElementAudioSourceNode 并复用 <audio>）
//   - 统一母线 masterGain -> analyser -> destination，实时输出 getAudioEnergy()
// ============================================================

import { bus } from "./store.js";

/* --------------------- 音名转频率 --------------------- */
const NOTE_INDEX = {
  C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5,
  "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11,
};

function noteToFreq(note) {
  if (!note || note === "-") return 0;
  const m = /^([A-G](?:#|b)?)(-?\d)$/.exec(note.trim());
  if (!m) return 0;
  const midi = (parseInt(m[2], 10) + 1) * 12 + NOTE_INDEX[m[1]];
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/* --------------------- 3 首内置经典圣诞旋律 --------------------- */
// 格式：[note, beats]（"-" 代表休止）
export const TRACKS = [
  {
    id: "jingle-bells",
    title: "铃儿响叮当",
    en: "Jingle Bells",
    bpm: 132,
    melody: [
      // E E E- | E E E- | E G C D | E---
      ["E5", 1], ["E5", 1], ["E5", 2],
      ["E5", 1], ["E5", 1], ["E5", 2],
      ["E5", 1], ["G5", 1], ["C5", 1.5], ["D5", 0.5],
      ["E5", 4],
      // F F F F | F E E E | E D D E | D- G-
      ["F5", 1], ["F5", 1], ["F5", 1.5], ["F5", 0.5],
      ["F5", 1], ["E5", 1], ["E5", 1], ["E5", 1],
      ["E5", 1], ["D5", 1], ["D5", 1], ["E5", 1],
      ["D5", 2], ["G5", 2],
      // E E E- | E E E- | E G C D | E---
      ["E5", 1], ["E5", 1], ["E5", 2],
      ["E5", 1], ["E5", 1], ["E5", 2],
      ["E5", 1], ["G5", 1], ["C5", 1.5], ["D5", 0.5],
      ["E5", 4],
      // F F F F | F E E E | G G F D | C---
      ["F5", 1], ["F5", 1], ["F5", 1.5], ["F5", 0.5],
      ["F5", 1], ["E5", 1], ["E5", 1], ["E5", 1],
      ["G5", 1], ["G5", 1], ["F5", 1], ["D5", 1],
      ["C5", 4],
    ],
    bass: [
      ["C3", 2], ["G3", 2], ["C3", 2], ["G3", 2],
      ["C3", 2], ["G3", 2], ["C3", 2], ["E3", 2],
      ["F3", 2], ["A3", 2], ["C3", 2], ["G3", 2],
      ["D3", 2], ["A3", 2], ["G3", 2], ["B3", 2],
      ["C3", 2], ["G3", 2], ["C3", 2], ["G3", 2],
      ["C3", 2], ["G3", 2], ["C3", 2], ["E3", 2],
      ["F3", 2], ["A3", 2], ["C3", 2], ["G3", 2],
      ["G3", 2], ["B3", 2], ["C3", 4],
    ],
  },
  {
    id: "silent-night",
    title: "平安夜",
    en: "Silent Night",
    bpm: 84,
    melody: [
      // 3/4 拍，共 24 小节 = 72 拍
      ["G4", 1.5], ["A4", 0.5], ["G4", 1], ["E4", 3],
      ["G4", 1.5], ["A4", 0.5], ["G4", 1], ["E4", 3],
      ["D5", 2], ["D5", 1], ["B4", 3],
      ["C5", 2], ["C5", 1], ["G4", 3],
      ["A4", 2], ["A4", 1], ["C5", 1.5], ["B4", 0.5], ["A4", 1],
      ["G4", 1.5], ["A4", 0.5], ["G4", 1], ["E4", 3],
      ["A4", 2], ["A4", 1], ["C5", 1.5], ["B4", 0.5], ["A4", 1],
      ["G4", 1.5], ["A4", 0.5], ["G4", 1], ["E4", 3],
      ["D5", 2], ["D5", 1], ["F5", 1.5], ["D5", 0.5], ["B4", 1],
      ["C5", 3], ["E5", 3],
      ["C5", 1.5], ["G4", 0.5], ["E4", 1], ["G4", 1.5], ["F4", 0.5], ["D4", 1],
      ["C4", 6],
    ],
    bass: [
      ["C3", 3], ["C3", 3], ["C3", 3], ["C3", 3],
      ["G3", 3], ["G3", 3], ["C3", 3], ["C3", 3],
      ["F3", 3], ["F3", 3], ["C3", 3], ["C3", 3],
      ["F3", 3], ["F3", 3], ["C3", 3], ["C3", 3],
      ["G3", 3], ["G3", 3], ["C3", 3], ["E3", 3],
      ["G3", 3], ["G2", 3], ["C3", 6],
    ],
  },
  {
    id: "we-wish-you",
    title: "祝你圣诞快乐",
    en: "We Wish You a Merry Christmas",
    bpm: 124,
    melody: [
      // 3/4 拍，弱起 1 拍 + 15 小节 + 2 拍收尾 = 48 拍
      ["G4", 1],
      ["C5", 1], ["C5", 0.5], ["D5", 0.5], ["C5", 0.5], ["B4", 0.5],
      ["A4", 1], ["A4", 1], ["A4", 1],
      ["D5", 1], ["D5", 0.5], ["E5", 0.5], ["D5", 0.5], ["C5", 0.5],
      ["B4", 1], ["G4", 1], ["G4", 1],
      ["E5", 1], ["E5", 0.5], ["F5", 0.5], ["E5", 0.5], ["D5", 0.5],
      ["C5", 1], ["A4", 1], ["G4", 0.5], ["G4", 0.5],
      ["A4", 1], ["D5", 1], ["B4", 1],
      ["C5", 2], ["G4", 1],
      // Good tidings we bring...
      ["C5", 1], ["C5", 1], ["C5", 1],
      ["B4", 2], ["B4", 1],
      ["C5", 1], ["B4", 1], ["A4", 1],
      ["G4", 2], ["D5", 1],
      ["E5", 1], ["D5", 0.5], ["C5", 0.5], ["G5", 1],
      ["G4", 1], ["G4", 0.5], ["G4", 0.5], ["A4", 1],
      ["D5", 1], ["B4", 1], ["C5", 2],
      ["-", 1],
    ],
    bass: [
      ["-", 1],
      ["C3", 3], ["F3", 3], ["D3", 3], ["G3", 3],
      ["E3", 3], ["A3", 3], ["F3", 1.5], ["G3", 1.5], ["C3", 3],
      ["C3", 3], ["G3", 3], ["F3", 3], ["G3", 3],
      ["C3", 3], ["G3", 3], ["F3", 1], ["G3", 1], ["C3", 3],
    ],
  },
];

/* --------------------- 音频引擎状态 --------------------- */
let ctx = null;
let masterGain = null;
let musicGain = null;
let sfxGain = null;
let delayNode = null;
let delayFilter = null;
let delayFeedback = null;
let delayWet = null;
let analyser = null;
let localAnalyser = null;
let recordDest = null;
let freqData = null;

// 本地音频元素（单例复用，永不重复 createMediaElementSource）
let localAudioEl = null;
let localMediaSource = null;
let localObjectUrl = null;
let localFileName = "";

// 播放状态
const state = {
  source: "synth",      // "synth" | "local"
  trackIndex: 0,
  playing: false,
  volume: 0.65,
  muted: false,
  sfxEnabled: true,
  unlocked: false,
  localLoaded: false,
  localName: "",
};

// Lookahead 调度器状态
let schedTimer = null;
let melIdx = 0;
let bassIdx = 0;
let nextMelTime = 0;
let nextBassTime = 0;
const LOOKAHEAD_MS = 45;
const SCHEDULE_AHEAD_S = 0.16;

// 实时能量与节拍脉冲平滑状态（同一帧内多个调用方共享采样结果，避免单帧双倍衰减与重复 FFT）
let lastBeatSampleMs = -1;
let smoothEnergy = 0;
let smoothBass = 0;
let smoothMid = 0;
let smoothHigh = 0;
let bassHistory = new Float32Array(28);
let bassHistIdx = 0;
let bassHistFilled = 0;
let prevBassBins = new Float32Array(12);
let beatPulse = 0;
let lastBeatAt = 0;
let beatIntervals = [];
let estimatedBpm = 0;
const beatInfo = {
  energy: 0,
  bass: 0,
  mid: 0,
  high: 0,
  pulse: 0,
  bpm: 0,
  playing: false,
  source: "synth",
};

// 异步播放操作令牌：防止连点播放/暂停/切歌/导入时旧 Promise 覆盖新状态或双轨重叠
let playOpToken = 0;
let activeLocalPlayToken = 0;

// 交互音效节流
let lastWriteSfxAt = 0;
let lastSpreadSfxAt = 0;
let lastGatherSfxAt = 0;

function emitState() {
  bus.emit("audio:state", getAudioState());
}

/** 惰性初始化 AudioContext 与母线拓扑 */
function ensureContext() {
  if (ctx) return ctx;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;

  ctx = new AudioCtx();

  masterGain = ctx.createGain();
  masterGain.gain.value = state.muted ? 0 : state.volume;

  musicGain = ctx.createGain();
  musicGain.gain.value = 0.85;

  sfxGain = ctx.createGain();
  sfxGain.gain.value = state.sfxEnabled ? 0.85 : 0;

  // 轻柔星光回声：musicGain + sfxGain -> delay(0.27s) -> lowpass(2600Hz) -> feedback(0.26) + wet(0.22)
  delayNode = ctx.createDelay(1.0);
  delayNode.delayTime.value = 0.27;
  delayFilter = ctx.createBiquadFilter();
  delayFilter.type = "lowpass";
  delayFilter.frequency.value = 2600;
  delayFeedback = ctx.createGain();
  delayFeedback.gain.value = 0.24; // 严格 < 0.35，杜绝自激
  delayWet = ctx.createGain();
  delayWet.gain.value = 0.22;

  delayNode.connect(delayFilter);
  delayFilter.connect(delayFeedback);
  delayFeedback.connect(delayNode);
  delayFilter.connect(delayWet);
  delayWet.connect(masterGain);

  musicGain.connect(masterGain);
  musicGain.connect(delayNode);
  sfxGain.connect(masterGain);
  sfxGain.connect(delayNode);

  analyser = ctx.createAnalyser();
  analyser.fftSize = 512;
  analyser.smoothingTimeConstant = 0.62;
  freqData = new Uint8Array(analyser.frequencyBinCount);

  // 本地导入音频专用节拍分析器（位于音量控制前，动态范围更宽、时间常数更短，避免高响度流行曲低频饱和失灵）
  localAnalyser = ctx.createAnalyser();
  localAnalyser.fftSize = 512;
  localAnalyser.minDecibels = -80;
  localAnalyser.maxDecibels = -10;
  localAnalyser.smoothingTimeConstant = 0.32;

  masterGain.connect(analyser);
  analyser.connect(ctx.destination);
  if (recordDest) {
    try { masterGain.connect(recordDest); } catch (e) {}
  }

  ctx.addEventListener("statechange", () => {
    state.unlocked = ctx.state === "running";
    emitState();
  });
  state.unlocked = ctx.state === "running";
  return ctx;
}

/** 在用户手势中调用以解锁 AudioContext */
export async function unlockAudio() {
  const c = ensureContext();
  if (!c) return false;
  if (c.state === "suspended") {
    try {
      await c.resume();
    } catch (e) {
      return false;
    }
  }
  state.unlocked = c.state === "running";
  emitState();
  return state.unlocked;
}

/** 渲染单个八音盒/钢片琴音符 */
function playMusicBoxNote(freq, startTime, duration, velocity = 0.22, isBass = false) {
  if (!ctx || !freq || freq <= 0) return;

  const noteGain = ctx.createGain();
  const peak = isBass ? velocity * 0.65 : velocity;
  const attack = isBass ? 0.015 : 0.008;
  const decay = Math.max(duration * 1.15, isBass ? 0.9 : 0.55);

  noteGain.gain.setValueAtTime(0.0001, startTime);
  noteGain.gain.linearRampToValueAtTime(peak, startTime + attack);
  noteGain.gain.exponentialRampToValueAtTime(0.0001, startTime + decay);
  noteGain.connect(musicGain);

  // 基频正弦波
  const osc1 = ctx.createOscillator();
  osc1.type = "sine";
  osc1.frequency.setValueAtTime(freq, startTime);
  osc1.connect(noteGain);

  // 2x 泛音（八音盒清亮金属感）
  const osc2 = ctx.createOscillator();
  osc2.type = "sine";
  osc2.frequency.setValueAtTime(freq * 2, startTime);
  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(isBass ? 0.14 : 0.24, startTime);
  g2.gain.exponentialRampToValueAtTime(0.001, startTime + decay * 0.65);
  osc2.connect(g2);
  g2.connect(noteGain);

  // 3x 微泛音（钢片琴晶莹高频，快速衰减）
  let osc3 = null;
  if (!isBass && freq < 1600) {
    osc3 = ctx.createOscillator();
    osc3.type = "triangle";
    osc3.frequency.setValueAtTime(freq * 3, startTime);
    const g3 = ctx.createGain();
    g3.gain.setValueAtTime(0.075, startTime);
    g3.gain.exponentialRampToValueAtTime(0.0008, startTime + Math.min(0.24, decay * 0.35));
    osc3.connect(g3);
    g3.connect(noteGain);
  }

  const stopAt = startTime + decay + 0.04;
  osc1.start(startTime); osc1.stop(stopAt);
  osc2.start(startTime); osc2.stop(stopAt);
  if (osc3) { osc3.start(startTime); osc3.stop(stopAt); }
}

/* --------------------- 调度器控制 --------------------- */
function stopScheduler() {
  if (schedTimer !== null) {
    clearInterval(schedTimer);
    schedTimer = null;
  }
}

function scheduleSynthStep() {
  if (!ctx || !state.playing || state.source !== "synth") return;
  const track = TRACKS[state.trackIndex] || TRACKS[0];
  const spb = 60 / track.bpm;
  const horizon = ctx.currentTime + SCHEDULE_AHEAD_S;

  while (nextMelTime < horizon) {
    const [note, beats] = track.melody[melIdx];
    const dur = beats * spb;
    const freq = noteToFreq(note);
    if (freq > 0) playMusicBoxNote(freq, nextMelTime, dur, 0.22, false);
    nextMelTime += dur;
    melIdx = (melIdx + 1) % track.melody.length;
  }

  while (nextBassTime < horizon) {
    const [note, beats] = track.bass[bassIdx];
    const dur = beats * spb;
    const freq = noteToFreq(note);
    if (freq > 0) playMusicBoxNote(freq, nextBassTime, dur, 0.16, true);
    nextBassTime += dur;
    bassIdx = (bassIdx + 1) % track.bass.length;
  }
}

function startSynthScheduler(reset = false) {
  stopScheduler();
  if (!ctx) return;
  if (reset) {
    melIdx = 0;
    bassIdx = 0;
  }
  const t0 = ctx.currentTime + 0.04;
  nextMelTime = t0;
  nextBassTime = t0;
  musicGain.gain.cancelScheduledValues(ctx.currentTime);
  musicGain.gain.setTargetAtTime(0.85, ctx.currentTime, 0.03);
  scheduleSynthStep();
  schedTimer = setInterval(scheduleSynthStep, LOOKAHEAD_MS);
}

function fadeOutMusicBus() {
  if (!ctx || !musicGain) return;
  const t = ctx.currentTime;
  musicGain.gain.cancelScheduledValues(t);
  musicGain.gain.setTargetAtTime(0.0001, t, 0.04);
}

/* --------------------- 本地音频元素（复用单例） --------------------- */
function ensureLocalAudioElement() {
  if (localAudioEl) return localAudioEl;
  localAudioEl = document.createElement("audio");
  localAudioEl.loop = true;
  localAudioEl.preload = "auto";
  localAudioEl.crossOrigin = "anonymous";
  localAudioEl.style.display = "none";
  document.body.appendChild(localAudioEl);

  localAudioEl.addEventListener("ended", () => {
    if (state.source === "local" && !localAudioEl.loop) {
      state.playing = false;
      emitState();
    }
  });
  localAudioEl.addEventListener("error", () => {
    bus.emit("ui:toast", { msg: "本地音频解码失败，请换一个 MP3/WAV/OGG/M4A 文件", dur: 3200 });
    state.playing = false;
    emitState();
  });

  return localAudioEl;
}

function ensureLocalAudioConnected() {
  const c = ensureContext();
  if (!c) return false;
  const el = ensureLocalAudioElement();
  if (!localMediaSource) {
    localMediaSource = c.createMediaElementSource(el);
    // 本地音频直接进 masterGain，同时旁路到 localAnalyser 提取纯净节拍（不受音量/音效污染）
    localMediaSource.connect(masterGain);
    if (localAnalyser) localMediaSource.connect(localAnalyser);
  }
  return true;
}

/* --------------------- 对外播放控制 API --------------------- */
export async function playMusic() {
  const token = ++playOpToken;
  const ok = await unlockAudio();
  if (token !== playOpToken) return false;
  if (!ok) {
    bus.emit("ui:toast", { msg: "浏览器拦截了自动播放，请再次点击播放按钮", dur: 2400 });
    emitState();
    return false;
  }

  state.playing = true;
  if (state.source === "local" && state.localLoaded && localAudioEl) {
    stopScheduler();
    ensureLocalAudioConnected();
    activeLocalPlayToken = token;
    try {
      await localAudioEl.play();
      if (token !== playOpToken) {
        if (activeLocalPlayToken === token && localAudioEl && !localAudioEl.paused) {
          localAudioEl.pause();
        }
        return false;
      }
    } catch (e) {
      if (token !== playOpToken) return false;
      state.playing = false;
      bus.emit("ui:toast", { msg: "本地音频播放失败，请重试", dur: 2600 });
    }
  } else {
    state.source = "synth";
    if (localAudioEl && !localAudioEl.paused) localAudioEl.pause();
    startSynthScheduler(false);
  }
  if (token !== playOpToken) return false;
  emitState();
  return state.playing;
}

export function pauseMusic() {
  ++playOpToken;
  state.playing = false;
  stopScheduler();
  fadeOutMusicBus();
  if (localAudioEl && !localAudioEl.paused) localAudioEl.pause();
  emitState();
}

export async function togglePlay() {
  if (state.playing) {
    pauseMusic();
    return false;
  }
  return playMusic();
}

export async function selectTrack(index, autoPlay = true) {
  const token = ++playOpToken;
  const n = TRACKS.length;
  state.trackIndex = ((index % n) + n) % n;
  state.source = "synth";
  if (localAudioEl && !localAudioEl.paused) localAudioEl.pause();
  stopScheduler();
  melIdx = 0;
  bassIdx = 0;
  if (autoPlay) {
    return playMusic();
  } else {
    if (token !== playOpToken) return false;
    state.playing = false;
    fadeOutMusicBus();
    emitState();
    return false;
  }
}

export function nextTrack() {
  if (state.source === "local") {
    return selectTrack(state.trackIndex, true);
  }
  return selectTrack(state.trackIndex + 1, true);
}

export function prevTrack() {
  if (state.source === "local") {
    return selectTrack(state.trackIndex, true);
  }
  return selectTrack(state.trackIndex - 1, true);
}

export async function loadLocalAudioFile(file) {
  if (!file) return false;
  const token = ++playOpToken;
  const ok = await unlockAudio();
  if (token !== playOpToken) return false;
  if (!ok) return false;
  ensureLocalAudioConnected();

  // 停掉内置八音盒并释放旧 ObjectURL
  stopScheduler();
  fadeOutMusicBus();
  if (localAudioEl && !localAudioEl.paused) localAudioEl.pause();
  if (localObjectUrl) {
    try { URL.revokeObjectURL(localObjectUrl); } catch (e) {}
    localObjectUrl = null;
  }

  // 新导入本地音频时重置节拍历史，避免上一首歌的 BPM 残留
  bassHistory.fill(0);
  prevBassBins.fill(0);
  bassHistIdx = 0;
  bassHistFilled = 0;
  beatPulse = 0;
  lastBeatAt = 0;
  beatIntervals.length = 0;
  estimatedBpm = 0;

  localObjectUrl = URL.createObjectURL(file);
  localFileName = file.name.replace(/\.[^.]+$/, "");
  localAudioEl.src = localObjectUrl;
  localAudioEl.currentTime = 0;

  state.localLoaded = true;
  state.localName = localFileName;
  state.source = "local";
  state.playing = true;
  activeLocalPlayToken = token;
  try {
    await localAudioEl.play();
    if (token !== playOpToken) {
      if (activeLocalPlayToken === token && localAudioEl && !localAudioEl.paused) {
        localAudioEl.pause();
      }
      return false;
    }
    bus.emit("ui:toast", { msg: `已导入本地音乐：${localFileName} ♫`, dur: 2600 });
  } catch (e) {
    if (token !== playOpToken) return false;
    state.playing = false;
    bus.emit("ui:toast", { msg: "已载入本地音乐，点击播放即可聆听", dur: 2400 });
  }
  if (token !== playOpToken) return false;
  emitState();
  return true;
}

export async function switchToLocal() {
  if (!state.localLoaded) return false;
  ++playOpToken;
  state.source = "local";
  stopScheduler();
  fadeOutMusicBus();
  return playMusic();
}

export function setVolume(v) {
  state.volume = Math.max(0, Math.min(1, Number(v) || 0));
  if (state.volume > 0 && state.muted) state.muted = false;
  if (ctx && masterGain) {
    masterGain.gain.setTargetAtTime(state.muted ? 0 : state.volume, ctx.currentTime, 0.025);
  }
  emitState();
}

export function setMuted(muted) {
  state.muted = !!muted;
  if (ctx && masterGain) {
    masterGain.gain.setTargetAtTime(state.muted ? 0 : state.volume, ctx.currentTime, 0.025);
  }
  emitState();
}

export function setSfxEnabled(on) {
  state.sfxEnabled = !!on;
  if (ctx && sfxGain) {
    sfxGain.gain.setTargetAtTime(state.sfxEnabled ? 0.85 : 0, ctx.currentTime, 0.02);
  }
  emitState();
}

export function getAudioState() {
  const track = TRACKS[state.trackIndex] || TRACKS[0];
  return {
    ...state,
    currentTitle: state.source === "local" && state.localName
      ? state.localName
      : `${track.title} · ${track.en}`,
    shortTitle: state.source === "local" && state.localName
      ? state.localName
      : track.title,
    tracks: TRACKS.map((t, i) => ({ index: i, id: t.id, title: t.title, en: t.en })),
  };
}

/* --------------------- 交互与手势音效 --------------------- */
function chimeTone(freq, startTime, dur, peak = 0.16, type = "sine") {
  if (!ctx || !sfxGain) return;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, startTime);
  g.gain.linearRampToValueAtTime(peak, startTime + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
  g.connect(sfxGain);

  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, startTime);
  o.connect(g);
  o.start(startTime);
  o.stop(startTime + dur + 0.03);
}

export function playSfx(type) {
  if (!state.sfxEnabled || state.muted) return;
  if (!ctx || ctx.state !== "running") return;

  const t = ctx.currentTime;
  const ms = performance.now();

  if (type === "photo-grab") {
    // 清脆上升风铃三和弦（C6 - E6 - G6）
    chimeTone(1046.5, t, 0.36, 0.14);
    chimeTone(1318.5, t + 0.055, 0.4, 0.13);
    chimeTone(1568.0, t + 0.11, 0.52, 0.15);
  } else if (type === "photo-release") {
    // 柔和下行双音（G5 - D5）
    chimeTone(784.0, t, 0.28, 0.11);
    chimeTone(587.3, t + 0.07, 0.38, 0.1);
  } else if (type === "tree-spread") {
    if (ms - lastSpreadSfxAt < 750) return;
    lastSpreadSfxAt = ms;
    // 轻盈星尘上升琶音（G5 - B5 - D6 - G6）
    [784.0, 987.8, 1174.7, 1568.0].forEach((f, i) => {
      chimeTone(f, t + i * 0.045, 0.32, 0.085);
    });
  } else if (type === "tree-gather") {
    if (ms - lastGatherSfxAt < 750) return;
    lastGatherSfxAt = ms;
    // 温暖星尘回落琶音（D6 - B5 - G5 - C5）
    [1174.7, 987.8, 784.0, 523.3].forEach((f, i) => {
      chimeTone(f, t + i * 0.045, 0.34, 0.08);
    });
  } else if (type === "write-start") {
    if (ms - lastWriteSfxAt < 280) return;
    lastWriteSfxAt = ms;
    // 清脆单音星铃
    chimeTone(1760.0, t, 0.24, 0.11);
    chimeTone(2637.0, t + 0.012, 0.16, 0.045);
  } else if (type === "color-pick") {
    // 隔空选色清脆风铃确认音（E6 - B6 双星铃）
    chimeTone(1318.5, t, 0.26, 0.12);
    chimeTone(1975.5, t + 0.055, 0.34, 0.13);
  } else if (type === "size-pick") {
    // 笔触大小切换轻灵音（A5 - E6）
    chimeTone(880.0, t, 0.2, 0.11);
    chimeTone(1318.5, t + 0.045, 0.26, 0.12);
  } else if (type === "spin-warp") {
    // 圣诞树加速飞旋切入写字画布：上升魔法旋风 + 星辉扫频
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.14, t + 0.45);
    g.gain.linearRampToValueAtTime(0.17, t + 1.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.82);
    g.connect(sfxGain);

    const oscA = ctx.createOscillator();
    oscA.type = "sine";
    oscA.frequency.setValueAtTime(220, t);
    oscA.frequency.exponentialRampToValueAtTime(880, t + 1.45);
    oscA.frequency.exponentialRampToValueAtTime(1174.7, t + 1.78);
    oscA.connect(g);
    oscA.start(t);
    oscA.stop(t + 1.85);

    const oscB = ctx.createOscillator();
    oscB.type = "triangle";
    oscB.frequency.setValueAtTime(330, t);
    oscB.frequency.exponentialRampToValueAtTime(1318.5, t + 1.5);
    const gB = ctx.createGain();
    gB.gain.setValueAtTime(0.0001, t);
    gB.gain.linearRampToValueAtTime(0.075, t + 0.6);
    gB.gain.exponentialRampToValueAtTime(0.0001, t + 1.75);
    oscB.connect(gB);
    gB.connect(sfxGain);
    oscB.start(t);
    oscB.stop(t + 1.8);

    // 螺旋星点琶音点缀
    [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093.0].forEach((f, i) => {
      chimeTone(f, t + 0.12 + i * 0.19, 0.48, 0.075);
    });
  } else if (type === "spin-return") {
    // 从写字画布返回圣诞树：轻柔回旋降落音
    [1318.5, 1046.5, 783.99, 659.25, 523.25].forEach((f, i) => {
      chimeTone(f, t + i * 0.14, 0.45, 0.085);
    });
  } else if (type === "prayer-charge") {
    // 双手合十 2.0 秒祈愿蓄力：温暖空灵的上升星光和弦
    const freqs = [392.0, 493.88, 587.33, 783.99, 987.77];
    freqs.forEach((f, i) => {
      const st = t + i * 0.28;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(0.068, st + 0.36);
      g.gain.exponentialRampToValueAtTime(0.0001, Math.min(t + 2.05, st + 1.15));
      g.connect(sfxGain);
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.setValueAtTime(f, st);
      o.connect(g);
      o.start(st);
      o.stop(Math.min(t + 2.1, st + 1.2));
    });
    // 柔光上升共鸣
    const padGain = ctx.createGain();
    padGain.gain.setValueAtTime(0.0001, t);
    padGain.gain.linearRampToValueAtTime(0.085, t + 1.35);
    padGain.gain.exponentialRampToValueAtTime(0.0001, t + 2.0);
    padGain.connect(sfxGain);
    const padOsc = ctx.createOscillator();
    padOsc.type = "sine";
    padOsc.frequency.setValueAtTime(261.63, t);
    padOsc.frequency.exponentialRampToValueAtTime(523.25, t + 1.95);
    padOsc.connect(padGain);
    padOsc.start(t);
    padOsc.stop(t + 2.04);
  } else if (type === "prayer-bloom") {
    // 满 2.0 秒绽放祝福语：清澈高贵的大九和弦星铃
    const chord = [523.25, 659.25, 783.99, 1046.5, 1174.66, 1567.98];
    chord.forEach((f, i) => {
      chimeTone(f, t + i * 0.055, 1.35 - i * 0.08, 0.115 - i * 0.008);
    });
  }
}

bus.on("sfx:play", (payload) => {
  if (payload && payload.type) playSfx(payload.type);
});

/* --------------------- 实时音频能量与多频段节拍检测（0..1，无音乐平滑归零） --------------------- */
export function getAudioBeatInfo() {
  const nowMs = performance.now();
  // 同一渲染帧内（< 10ms）若已采样（如 main.js 与 app.js EQ 条同帧调用），直接复用缓存，避免衰减速度加倍与历史窗口错乱
  if (lastBeatSampleMs >= 0 && nowMs - lastBeatSampleMs < 10) {
    return beatInfo;
  }
  lastBeatSampleMs = nowMs;

  const activeAnalyser = (state.source === "local" && localAnalyser) ? localAnalyser : analyser;
  if (!activeAnalyser || !freqData || !ctx || ctx.state !== "running" || state.muted || !state.playing) {
    smoothEnergy *= 0.86;
    smoothBass *= 0.84;
    smoothMid *= 0.86;
    smoothHigh *= 0.86;
    beatPulse *= 0.82;
    if (smoothEnergy < 0.002) smoothEnergy = 0;
    if (smoothBass < 0.002) smoothBass = 0;
    if (smoothMid < 0.002) smoothMid = 0;
    if (smoothHigh < 0.002) smoothHigh = 0;
    if (beatPulse < 0.003) beatPulse = 0;
    beatInfo.energy = smoothEnergy;
    beatInfo.bass = smoothBass;
    beatInfo.mid = smoothMid;
    beatInfo.high = smoothHigh;
    beatInfo.pulse = beatPulse;
    beatInfo.bpm = estimatedBpm;
    beatInfo.playing = false;
    beatInfo.source = state.source;
    return beatInfo;
  }

  activeAnalyser.getByteFrequencyData(freqData);
  const binCount = freqData.length; // 256 bins (fftSize=512, ~86Hz/bin @44.1kHz)

  // 低频鼓点区（bin 0..9，约 0~780Hz）：采用平方功率 + 正向频谱通量，彻底避免高响度曲目顶格饱和
  let bassLinSum = 0;
  let bassPowSum = 0;
  let bassFlux = 0;
  const bassEnd = Math.min(10, binCount);
  for (let i = 0; i < bassEnd; i++) {
    const n = freqData[i] / 255;
    const p = n * n;
    bassLinSum += n;
    bassPowSum += p;
    const diff = p - prevBassBins[i];
    if (diff > 0) bassFlux += diff;
    prevBassBins[i] = p;
  }
  const rawBass = Math.min(1, (bassLinSum / Math.max(1, bassEnd)) * 1.25);
  const bassMetric = (bassPowSum / Math.max(1, bassEnd)) * 0.65 + (bassFlux / Math.max(1, bassEnd)) * 1.85;

  // 中频人声/主旋律区（bin 10..48）
  let midSum = 0;
  const midEnd = Math.min(48, binCount);
  for (let i = 10; i < midEnd; i++) midSum += freqData[i];
  const rawMid = Math.min(1, (midSum / Math.max(1, midEnd - 10) / 255) * 1.65);

  // 高频镲片/星光泛音区（bin 48..140）
  let highSum = 0;
  const highEnd = Math.min(140, binCount);
  for (let i = 48; i < highEnd; i++) highSum += freqData[i];
  const rawHigh = Math.min(1, (highSum / Math.max(1, highEnd - 48) / 255) * 1.9);

  // 综合听感能量
  const rawEnergy = Math.min(1, rawBass * 0.45 + rawMid * 0.38 + rawHigh * 0.17);

  // 自适应低频瞬态节拍检测（动态功率基线 + 正向频谱通量 + 190ms 防抖）
  let histAvg = 0;
  for (let i = 0; i < bassHistFilled; i++) histAvg += bassHistory[i];
  histAvg = bassHistFilled > 0 ? histAvg / bassHistFilled : bassMetric;

  bassHistory[bassHistIdx] = bassMetric;
  bassHistIdx = (bassHistIdx + 1) % bassHistory.length;
  if (bassHistFilled < bassHistory.length) bassHistFilled++;

  const onset = bassMetric - histAvg;
  const isBeat =
    bassMetric > 0.055 &&
    onset > Math.max(0.032, histAvg * 0.32) &&
    nowMs - lastBeatAt > 190;

  if (isBeat) {
    const gap = nowMs - lastBeatAt;
    lastBeatAt = nowMs;
    const strength = Math.min(1, 0.55 + onset * 2.4);
    beatPulse = Math.max(beatPulse, strength);
    if (gap >= 260 && gap <= 1400) {
      beatIntervals.push(gap);
      if (beatIntervals.length > 8) beatIntervals.shift();
      const meanGap = beatIntervals.reduce((a, b) => a + b, 0) / beatIntervals.length;
      estimatedBpm = Math.round(Math.max(55, Math.min(190, 60000 / meanGap)));
    }
  } else {
    // 利落衰减，保证鼓点一下一弹，旋转速度与星光呼吸节奏分明
    beatPulse *= 0.86;
    if (beatPulse < 0.004) beatPulse = 0;
  }

  smoothBass += (rawBass - smoothBass) * (rawBass > smoothBass ? 0.42 : 0.16);
  smoothMid += (rawMid - smoothMid) * (rawMid > smoothMid ? 0.34 : 0.15);
  smoothHigh += (rawHigh - smoothHigh) * (rawHigh > smoothHigh ? 0.36 : 0.15);
  smoothEnergy += (rawEnergy - smoothEnergy) * (rawEnergy > smoothEnergy ? 0.35 : 0.14);

  beatInfo.energy = smoothEnergy;
  beatInfo.bass = smoothBass;
  beatInfo.mid = smoothMid;
  beatInfo.high = smoothHigh;
  beatInfo.pulse = beatPulse;
  beatInfo.bpm = state.source === "synth" ? (TRACKS[state.trackIndex]?.bpm || 120) : estimatedBpm;
  beatInfo.playing = true;
  beatInfo.source = state.source;
  return beatInfo;
}

export function getAudioEnergy() {
  return getAudioBeatInfo().energy;
}

/** 供屏幕录制混流使用的音频 MediaStream（不打断正常外放） */
export function getAudioRecordStream() {
  const c = ensureContext();
  if (!c || typeof c.createMediaStreamDestination !== "function") return null;
  if (!recordDest) {
    recordDest = c.createMediaStreamDestination();
    if (masterGain) {
      try { masterGain.connect(recordDest); } catch (e) {}
    }
  }
  return recordDest.stream;
}

// 首次用户交互时自动尝试解锁 AudioContext（不强行开声，保证点击后随时可播放/出音效）
function setupAutoUnlock() {
  const onFirstGesture = () => {
    unlockAudio();
  };
  window.addEventListener("pointerdown", onFirstGesture, { once: true, passive: true });
  window.addEventListener("keydown", onFirstGesture, { once: true, passive: true });
}
setupAutoUnlock();

window.addEventListener("beforeunload", () => {
  stopScheduler();
  if (localObjectUrl) {
    try { URL.revokeObjectURL(localObjectUrl); } catch (e) {}
  }
});

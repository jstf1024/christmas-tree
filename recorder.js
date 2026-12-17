// ============================================================
// recorder.js — 全场景合成录屏引擎（3D 圣诞树 + 写字画布 + 题字/祝福 + 音频混流）
// 支持桌面端与手机浏览器（自动适配 MP4 / WebM，无系统弹窗即可全程录制并下载）
// ============================================================

import { gesture, bus } from "./store.js";
import { getAudioRecordStream, unlockAudio } from "./audio.js";

const isMobileDevice = () =>
  window.innerWidth <= 768 ||
  /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "");

let mediaRecorder = null;
let compCanvas = null;
let compCtx = null;
let compStream = null;
let combinedStream = null;
let rafId = null;
let unsubRender = null;
let timerId = null;
let chunks = [];
let startedAt = 0;
let isRecording = false;
let isStopping = false;
let lastBlobUrl = null;
let lastFilename = "";
let cachedMime = "";

function emitState(extra = {}) {
  bus.emit("recorder:state", {
    recording: isRecording,
    stopping: isStopping,
    elapsedMs: isRecording ? Math.max(0, Date.now() - startedAt) : 0,
    mimeType: cachedMime,
    hasLastVideo: !!lastBlobUrl,
    lastUrl: lastBlobUrl,
    lastFilename,
    ...extra,
  });
}

export function isRecorderSupported() {
  return (
    typeof window !== "undefined" &&
    typeof MediaRecorder !== "undefined" &&
    typeof HTMLCanvasElement !== "undefined" &&
    typeof HTMLCanvasElement.prototype.captureStream === "function"
  );
}

export function pickRecorderMimeType() {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return "";
  }
  // Safari / iOS 优先 MP4（相册与微信可直接预览），Chrome / Edge / Android 优先 VP9/VP8 WebM
  const candidates = [
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4;codecs=avc1,mp4a",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch (e) { /* 忽略 */ }
  }
  return "";
}

function getExtFromMime(mime) {
  return /mp4/i.test(mime || "") ? "mp4" : "webm";
}

function formatDuration(ms) {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawCompositeFrame() {
  if (!compCanvas || !compCtx) return;

  const vw = Math.max(window.innerWidth || 1280, 1);
  const vh = Math.max(window.innerHeight || 720, 1);

  // 动态匹配当前视口方向（手机竖屏/桌面横屏），并限制最大边长保证流畅不卡顿
  const maxLongEdge = isMobileDevice() ? 1080 : 1600;
  const scale = Math.min(1.5, maxLongEdge / Math.max(vw, vh));
  // 编码器要求偶数宽高
  const targetW = Math.max(2, Math.round((vw * scale) / 2) * 2);
  const targetH = Math.max(2, Math.round((vh * scale) / 2) * 2);

  if (compCanvas.width !== targetW || compCanvas.height !== targetH) {
    compCanvas.width = targetW;
    compCanvas.height = targetH;
  }

  const ctx = compCtx;
  ctx.save();
  ctx.fillStyle = "#030a10";
  ctx.fillRect(0, 0, targetW, targetH);

  // 1) 底层 3D 圣诞树画布
  const sceneCanvas = document.getElementById("scene-canvas");
  if (sceneCanvas && sceneCanvas.width > 0 && sceneCanvas.height > 0) {
    try {
      ctx.drawImage(sceneCanvas, 0, 0, targetW, targetH);
    } catch (e) { /* 忽略瞬时帧 */ }
  }

  // 2) 写字画布（当处于 canvas 模式或转场时叠加星云背景 + 荧光笔迹）
  const writeStage = document.getElementById("write-stage");
  const writeCanvas = document.getElementById("write-canvas");
  const inWriteMode =
    gesture.sceneMode === "canvas" ||
    (writeStage && writeStage.classList.contains("is-active"));
  if (inWriteMode) {
    const bgGrad = ctx.createRadialGradient(
      targetW * 0.5, targetH * 0.45, targetW * 0.04,
      targetW * 0.5, targetH * 0.5, Math.max(targetW, targetH) * 0.72
    );
    bgGrad.addColorStop(0, "rgba(18, 36, 32, 0.86)");
    bgGrad.addColorStop(0.55, "rgba(6, 17, 14, 0.92)");
    bgGrad.addColorStop(1, "rgba(2, 8, 6, 0.96)");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, targetW, targetH);

    if (writeCanvas && writeCanvas.width > 0 && writeCanvas.height > 0) {
      try {
        ctx.drawImage(writeCanvas, 0, 0, targetW, targetH);
      } catch (e) {}
    }
  }

  // 3) 食指星轨画布
  const trailCanvas = document.getElementById("trail-canvas");
  if (trailCanvas && trailCanvas.width > 0 && trailCanvas.height > 0) {
    try {
      ctx.drawImage(trailCanvas, 0, 0, targetW, targetH);
    } catch (e) {}
  }

  // 4) 轻柔暗角，保持与网页一致的胶片质感
  const vig = ctx.createRadialGradient(
    targetW * 0.5, targetH * 0.5, Math.min(targetW, targetH) * 0.25,
    targetW * 0.5, targetH * 0.5, Math.max(targetW, targetH) * 0.76
  );
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(1,6,4,0.42)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, targetW, targetH);

  // 5) 题字牌（To: 三镖客）按真实 DOM 位置与文本绘制进视频
  const dedicationNameEl = document.getElementById("dedication-name");
  const dedicationName = (dedicationNameEl?.textContent || "").trim();
  if (dedicationName && !inWriteMode) {
    const padX = Math.max(18, targetW * 0.028);
    const padY = Math.max(18, targetH * 0.032);
    const cardW = Math.min(targetW * 0.42, Math.max(176, targetW * 0.22));
    const cardH = Math.max(70, Math.round(cardW * 0.42));
    ctx.save();
    drawRoundedRectPath(ctx, padX, padY, cardW, cardH, 12);
    ctx.fillStyle = "rgba(4, 14, 10, 0.56)";
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(235, 198, 130, 0.34)";
    ctx.stroke();

    ctx.fillStyle = "rgba(245, 226, 184, 0.68)";
    ctx.font = `500 ${Math.max(10, Math.round(cardH * 0.14))}px "Segoe UI", "PingFang SC", sans-serif`;
    ctx.fillText("FOR YOU · 只为你", padX + 14, padY + cardH * 0.28);

    const nameSize = Math.max(16, Math.round(cardH * 0.3));
    ctx.fillStyle = "#f9e8bf";
    ctx.font = `600 ${nameSize}px "Songti SC", "STSong", "Noto Serif SC", serif`;
    ctx.fillText(`To: ${dedicationName}`, padX + 14, padY + cardH * 0.66, cardW - 28);

    ctx.fillStyle = "rgba(236, 224, 196, 0.52)";
    ctx.font = `400 ${Math.max(9, Math.round(cardH * 0.12))}px "Segoe UI", sans-serif`;
    ctx.fillText("Merry Christmas · 2026", padX + 14, padY + cardH * 0.88);
    ctx.restore();
  }

  // 6) 祈愿祝福文案（若正在显示）
  const wishQuote = document.getElementById("wish-quote");
  const wishTextEl = document.getElementById("wish-quote-text");
  if (wishQuote && wishQuote.classList.contains("is-visible") && wishTextEl?.textContent) {
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const fontSize = Math.max(22, Math.round(Math.min(targetW, targetH) * 0.044));
    ctx.font = `500 ${fontSize}px "Songti SC", "STSong", "Noto Serif SC", serif`;
    ctx.shadowColor = "rgba(255, 214, 128, 0.72)";
    ctx.shadowBlur = 18;
    ctx.fillStyle = "#fff5dc";
    ctx.fillText(wishTextEl.textContent, targetW * 0.5, targetH * 0.5, targetW * 0.84);
    ctx.restore();
  }

  ctx.restore();
}

function startRenderLoop() {
  if (rafId) cancelAnimationFrame(rafId);
  if (unsubRender) { unsubRender(); unsubRender = null; }
  let lastDrawAt = 0;
  // 紧跟 WebGL renderer.render() 同一同步帧绘制，避免浏览器合成器清掉 WebGL 缓冲区导致录屏黑屏
  unsubRender = bus.on("scene:rendered", () => {
    if (!isRecording) return;
    lastDrawAt = performance.now();
    drawCompositeFrame();
  });
  // 保底定时器：若 scene 暂未渲染（例如极早启动瞬间），仍保持画面刷新
  const tick = () => {
    if (!isRecording) return;
    if (performance.now() - lastDrawAt > 45) {
      drawCompositeFrame();
    }
    rafId = requestAnimationFrame(tick);
  };
  drawCompositeFrame();
  rafId = requestAnimationFrame(tick);
}

function triggerDownload(url, filename) {
  try {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.rel = "noopener";
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => a.remove(), 1200);
    return true;
  } catch (e) {
    return false;
  }
}

function cleanupStreams() {
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  if (unsubRender) {
    unsubRender();
    unsubRender = null;
  }
  if (timerId) {
    clearInterval(timerId);
    timerId = null;
  }
  if (compStream) {
    compStream.getTracks().forEach((t) => {
      try { t.stop(); } catch (e) {}
    });
    compStream = null;
  }
  combinedStream = null;
  mediaRecorder = null;
}

export async function startRecording() {
  if (isRecording || isStopping) return false;
  if (!isRecorderSupported()) {
    bus.emit("ui:toast", { msg: "当前浏览器不支持网页录屏，建议使用系统录屏或更新 Chrome / Safari", dur: 3800 });
    return false;
  }

  // 尝试解锁音频以拿到混流音轨（即使当前没放音乐，也保留音轨以便随时开音乐也能录进声音）
  try { await unlockAudio(); } catch (e) {}

  if (!compCanvas) {
    compCanvas = document.createElement("canvas");
    compCtx = compCanvas.getContext("2d", { alpha: false });
  }
  drawCompositeFrame();

  const fps = 30;
  try {
    compStream = compCanvas.captureStream(fps);
  } catch (e) {
    bus.emit("ui:toast", { msg: "录屏画布初始化失败：" + (e.message || e.name), dur: 3600 });
    return false;
  }

  const tracks = [...compStream.getVideoTracks()];
  try {
    const audioStream = getAudioRecordStream();
    if (audioStream) {
      tracks.push(...audioStream.getAudioTracks());
    }
  } catch (e) { /* 无音频轨也可纯视频录制 */ }

  combinedStream = new MediaStream(tracks);
  cachedMime = pickRecorderMimeType();
  const bitrate = isMobileDevice() ? 3_200_000 : 5_500_000;
  const recOptions = cachedMime
    ? { mimeType: cachedMime, videoBitsPerSecond: bitrate }
    : { videoBitsPerSecond: bitrate };

  try {
    mediaRecorder = new MediaRecorder(combinedStream, recOptions);
  } catch (e) {
    // 某些机型对指定 codec 或 bitrate 敏感，回退默认参数重试
    try {
      cachedMime = "";
      mediaRecorder = new MediaRecorder(combinedStream);
    } catch (err2) {
      cleanupStreams();
      bus.emit("ui:toast", { msg: "无法开启录屏：" + (err2.message || err2.name), dur: 3600 });
      return false;
    }
  }

  chunks = [];
  mediaRecorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };
  mediaRecorder.onerror = (ev) => {
    console.error("MediaRecorder error:", ev);
    isRecording = false;
    isStopping = false;
    cleanupStreams();
    emitState({ error: true });
    bus.emit("ui:toast", { msg: "录屏过程中出现异常，已自动结束", dur: 3000 });
  };
  mediaRecorder.onstop = () => {
    const mime = mediaRecorder?.mimeType || cachedMime || "video/webm";
    const blob = new Blob(chunks, { type: mime });
    chunks = [];
    cleanupStreams();
    isRecording = false;
    isStopping = false;

    if (blob.size > 0) {
      if (lastBlobUrl) {
        try { URL.revokeObjectURL(lastBlobUrl); } catch (e) {}
      }
      lastBlobUrl = URL.createObjectURL(blob);
      const stamp = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 19);
      const ext = getExtFromMime(mime);
      lastFilename = `christmas-wish-${stamp}.${ext}`;
      triggerDownload(lastBlobUrl, lastFilename);
      emitState({ saved: true, sizeBytes: blob.size });
      bus.emit("ui:toast", {
        msg: `录屏已保存（${(blob.size / 1024 / 1024).toFixed(1)} MB · .${ext}）✦`,
        dur: 3400,
      });
    } else {
      emitState();
      bus.emit("ui:toast", { msg: "录屏时长太短，未生成视频文件", dur: 2400 });
    }
  };

  isRecording = true;
  startedAt = Date.now();
  startRenderLoop();
  mediaRecorder.start(500);
  timerId = setInterval(() => {
    if (isRecording) emitState();
  }, 500);

  emitState();
  bus.emit("ui:toast", { msg: "已开始录屏（含当前树景、手写画布与音乐）●", dur: 2400 });
  return true;
}

export function stopRecording() {
  if (!isRecording || !mediaRecorder || isStopping) return false;
  isStopping = true;
  emitState();
  try {
    if (mediaRecorder.state !== "inactive") {
      mediaRecorder.stop();
    } else {
      isRecording = false;
      isStopping = false;
      cleanupStreams();
      emitState();
    }
    return true;
  } catch (e) {
    isRecording = false;
    isStopping = false;
    cleanupStreams();
    emitState();
    return false;
  }
}

export function toggleRecording() {
  if (isRecording) return stopRecording();
  return startRecording();
}

export function getRecorderState() {
  return {
    recording: isRecording,
    stopping: isStopping,
    elapsedMs: isRecording ? Math.max(0, Date.now() - startedAt) : 0,
    formattedTime: formatDuration(isRecording ? Date.now() - startedAt : 0),
    supported: isRecorderSupported(),
    hasLastVideo: !!lastBlobUrl,
    lastUrl: lastBlobUrl,
    lastFilename,
  };
}

export function downloadLastRecording() {
  if (!lastBlobUrl || !lastFilename) return false;
  return triggerDownload(lastBlobUrl, lastFilename);
}

window.addEventListener("beforeunload", () => {
  if (isRecording) stopRecording();
  if (lastBlobUrl) {
    try { URL.revokeObjectURL(lastBlobUrl); } catch (e) {}
  }
});

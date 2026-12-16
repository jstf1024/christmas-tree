// ============================================================
// air-write.js — 专属手势写字画布（单指隔空荧光手写 + 鼠标/触屏仙女棒画笔）
// 书写隔离：仅在 sceneMode === 'canvas' 时启用书写与准星；
// 切回圣诞树时完整保留画作，下次切回仍在。
// ============================================================

import { gesture, bus } from "./store.js";

export const WRITE_COLORS = [
  { key: "gold",  name: "香槟金",   core: "#fff7e0", mid: "#ffd88a", glow: "rgba(255, 206, 118, 0.52)" },
  { key: "ice",   name: "极光冰蓝", core: "#eefaff", mid: "#88e2ff", glow: "rgba(116, 212, 255, 0.52)" },
  { key: "rose",  name: "玫瑰粉",   core: "#fff0f6", mid: "#ff9cc4", glow: "rgba(255, 132, 186, 0.52)" },
  { key: "red",   name: "圣诞暖红", core: "#fff0ec", mid: "#ff7266", glow: "rgba(240, 82, 72, 0.52)" },
  { key: "star",  name: "星辰白",   core: "#ffffff", mid: "#e6f0ff", glow: "rgba(216, 232, 255, 0.5)" },
];

export const WRITE_WIDTHS = [
  { key: "thin",   name: "细", value: 2.6 },
  { key: "medium", name: "中", value: 4.4 },
  { key: "thick",  name: "粗", value: 7.0 },
];

const COLOR_MAP = Object.fromEntries(WRITE_COLORS.map((c) => [c.key, c]));
const WIDTH_MAP = Object.fromEntries(WRITE_WIDTHS.map((w) => [w.key, w]));

const config = {
  gestureEnabled: true,
  mouseEnabled: true,   // 进入专门画布后鼠标/触屏默认可用（圣诞树态强制 pointerEvents: none）
  colorKey: "gold",
  widthKey: "medium",
};

let canvas = null;
let ctx = null;
let width = 0;
let height = 0;
let rafId = null;
let lastFrameTime = 0;

// 笔画存储：[{ colorKey, width, points: [{x, y}] }]（切回圣诞树时保留）
const strokes = [];
let activeGestureStroke = null;
let activeMouseStroke = null;

// 食指 EMA 平滑与抬笔防抖
let smoothX = null;
let smoothY = null;
let lastPointSeenAt = 0;
let lastGesturePt = null;
const LIFT_DELAY_MS = 180;
const EMA_ALPHA = 0.42;

// 画布内悬停指尖准星平滑位置（仅 canvas 态且检测到手时显示）
let hoverX = null;
let hoverY = null;

// 鼠标/触摸绘制状态
let pointerDownId = null;

// 仙女棒微星尘粒子
const sparks = [];
const MAX_SPARKS = 260;

function isCanvasActive() {
  return gesture.sceneMode === "canvas";
}

function getColor(key) {
  return COLOR_MAP[key] || WRITE_COLORS[0];
}

function getStrokeWidth(key) {
  return (WIDTH_MAP[key] || WIDTH_MAP.medium).value;
}

function isTouchDevice() {
  return (
    window.innerWidth <= 768 ||
    (typeof navigator !== "undefined" && navigator.maxTouchPoints > 0) ||
    /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "")
  );
}

function syncCanvasPointerEvents() {
  if (!canvas) return;
  // 写字画布激活时：触屏设备默认允许手指直接落笔，不因误关“鼠标画笔”而画不出字
  const interactive = isCanvasActive() && (config.mouseEnabled || isTouchDevice());
  canvas.style.pointerEvents = interactive ? "auto" : "none";
  canvas.classList.toggle("is-drawing", interactive);
}

function emitState() {
  bus.emit("write:state", getWriteState());
}

export function getWriteState() {
  return {
    gestureEnabled: config.gestureEnabled,
    mouseEnabled: config.mouseEnabled,
    colorKey: config.colorKey,
    widthKey: config.widthKey,
    strokeCount: strokes.length,
    colors: WRITE_COLORS,
    widths: WRITE_WIDTHS,
    canvasActive: isCanvasActive(),
  };
}

function resize() {
  if (!canvas || !ctx) return;
  const nextW = window.innerWidth;
  const nextH = window.innerHeight;
  if (nextW <= 0 || nextH <= 0) return;

  const prevW = width;
  const prevH = height;
  const dpr = Math.min(window.devicePixelRatio || 1, isTouchDevice() ? 1.75 : 2);
  width = nextW;
  height = nextH;
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  canvas.style.width = width + "px";
  canvas.style.height = height + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  if (prevW > 0 && prevH > 0 && (width !== prevW || height !== prevH)) {
    const sx = width / prevW;
    const sy = height / prevH;
    const scaled = new Set();
    const scaleStroke = (s) => {
      if (!s || scaled.has(s)) return;
      scaled.add(s);
      for (const pt of s.points) {
        pt.x *= sx;
        pt.y *= sy;
      }
    };

    for (const s of strokes) scaleStroke(s);
    scaleStroke(activeGestureStroke);
    scaleStroke(activeMouseStroke);

    for (const p of sparks) {
      p.x *= sx;
      p.y *= sy;
      p.vx *= sx;
      p.vy *= sy;
    }

    if (smoothX !== null) smoothX *= sx;
    if (smoothY !== null) smoothY *= sy;
    if (hoverX !== null) hoverX *= sx;
    if (hoverY !== null) hoverY *= sy;
    if (lastGesturePt) {
      lastGesturePt.x *= sx;
      lastGesturePt.y *= sy;
    }
  }
}

function spawnSparks(x, y, colorKey, count = 2) {
  const col = getColor(colorKey);
  for (let i = 0; i < count; i++) {
    if (sparks.length >= MAX_SPARKS) sparks.shift();
    const angle = Math.random() * Math.PI * 2;
    const speed = 10 + Math.random() * 34;
    sparks.push({
      x: x + (Math.random() - 0.5) * 6,
      y: y + (Math.random() - 0.5) * 6,
      vx: Math.cos(angle) * speed * 0.65,
      vy: Math.sin(angle) * speed * 0.45 + 14 + Math.random() * 24, // 缓慢飘落
      size: 1.1 + Math.random() * 2.1,
      life: 0,
      maxLife: 0.65 + Math.random() * 0.75,
      color: Math.random() < 0.45 ? col.core : col.mid,
      glow: col.glow,
    });
  }
}

function beginStroke(x, y) {
  const s = {
    colorKey: config.colorKey,
    width: getStrokeWidth(config.widthKey),
    points: [{ x, y }],
  };
  strokes.push(s);
  bus.emit("sfx:play", { type: "write-start" });
  spawnSparks(x, y, s.colorKey, 5);
  emitState();
  return s;
}

function appendPoint(stroke, x, y, minDist = 2.6) {
  if (!stroke) return false;
  const pts = stroke.points;
  const prev = pts[pts.length - 1];
  const d = Math.hypot(x - prev.x, y - prev.y);
  if (d < minDist) return false;
  pts.push({ x, y });
  if (d > 4) spawnSparks(x, y, stroke.colorKey, d > 18 ? 3 : 2);
  return true;
}

function finishGestureStroke() {
  if (activeGestureStroke) {
    activeGestureStroke = null;
    smoothX = null;
    smoothY = null;
    lastGesturePt = null;
  }
}

/** 每帧读取手势 store：仅在专属写字画布（sceneMode === 'canvas'）中启用食指隔空落笔 */
function updateGestureWriting(nowMs) {
  if (!isCanvasActive()) {
    if (activeGestureStroke) finishGestureStroke();
    hoverX = null;
    hoverY = null;
    return;
  }

  // 更新画布内轻巧指尖准星坐标（只要检测到手且非双手张开返回中）
  if (gesture.handPresent && !gesture.bothOpen) {
    const tx = (gesture.point ? gesture.pointX : gesture.indexX) * width;
    const ty = (gesture.point ? gesture.pointY : gesture.indexY) * height;
    if (hoverX === null || hoverY === null) {
      hoverX = tx;
      hoverY = ty;
    } else {
      hoverX += (tx - hoverX) * 0.45;
      hoverY += (ty - hoverY) * 0.45;
    }
  } else {
    hoverX = null;
    hoverY = null;
  }

  const isPointing =
    config.gestureEnabled &&
    gesture.handPresent &&
    gesture.point &&
    gesture.mode === "point" &&
    !gesture.bothOpen &&
    !gesture.prayerActive &&
    !gesture.pinch &&
    gesture.grabbedPhotoId === null;

  if (isPointing) {
    const rawX = gesture.pointX * width;
    const rawY = gesture.pointY * height;
    lastPointSeenAt = nowMs;

    if (smoothX === null || smoothY === null) {
      smoothX = rawX;
      smoothY = rawY;
    } else {
      // 单帧大跳变判定（> 屏幕最小边 18%）：自动断笔重起，避免跨屏连直线
      const jumpLimit = Math.max(120, Math.min(width, height) * 0.18);
      const rawJump = Math.hypot(rawX - smoothX, rawY - smoothY);
      if (rawJump > jumpLimit) {
        finishGestureStroke();
        smoothX = rawX;
        smoothY = rawY;
      } else {
        smoothX += (rawX - smoothX) * EMA_ALPHA;
        smoothY += (rawY - smoothY) * EMA_ALPHA;
      }
    }

    if (!activeGestureStroke) {
      activeGestureStroke = beginStroke(smoothX, smoothY);
      lastGesturePt = { x: smoothX, y: smoothY };
    } else {
      if (appendPoint(activeGestureStroke, smoothX, smoothY, 3.0)) {
        lastGesturePt = { x: smoothX, y: smoothY };
      }
    }
  } else if (activeGestureStroke) {
    if (nowMs - lastPointSeenAt > LIFT_DELAY_MS) {
      finishGestureStroke();
    }
  }
}

/* --------------------- 鼠标 / 触摸画笔 --------------------- */
function allowPointerDraw(e) {
  if (!isCanvasActive()) return false;
  if (e && e.pointerType === "touch") return true; // 手机/平板手指在画布内始终可直接落笔
  return config.mouseEnabled;
}

function onPointerDown(e) {
  if (!allowPointerDraw(e)) return;
  if (e.pointerType !== "touch" && e.button !== undefined && e.button !== 0) return;
  // 多指触控时忽略第二指，避免误连跨屏直线
  if (pointerDownId !== null && e.pointerId !== pointerDownId) return;
  pointerDownId = e.pointerId;
  canvas.setPointerCapture?.(e.pointerId);
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  activeMouseStroke = beginStroke(x, y);
  e.preventDefault();
}

function onPointerMove(e) {
  if (!allowPointerDraw(e) || !activeMouseStroke || e.pointerId !== pointerDownId) return;
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  appendPoint(activeMouseStroke, x, y, 2.2);
  if (e.pointerType === "touch") e.preventDefault();
}

function onPointerEnd(e) {
  if (e.pointerId !== pointerDownId) return;
  activeMouseStroke = null;
  pointerDownId = null;
}

// 兼容极少数不支持 Pointer Events 的老旧移动浏览器
function onTouchStartFallback(e) {
  if ("PointerEvent" in window) return;
  if (!isCanvasActive() || !e.touches || !e.touches.length) return;
  const t = e.touches[0];
  const rect = canvas.getBoundingClientRect();
  activeMouseStroke = beginStroke(t.clientX - rect.left, t.clientY - rect.top);
  e.preventDefault();
}
function onTouchMoveFallback(e) {
  if ("PointerEvent" in window) return;
  if (!isCanvasActive() || !activeMouseStroke || !e.touches || !e.touches.length) return;
  const t = e.touches[0];
  const rect = canvas.getBoundingClientRect();
  appendPoint(activeMouseStroke, t.clientX - rect.left, t.clientY - rect.top, 2.2);
  e.preventDefault();
}
function onTouchEndFallback() {
  if ("PointerEvent" in window) return;
  activeMouseStroke = null;
}

/* --------------------- 三层仙女棒荧光渲染 --------------------- */
function traceSmoothPath(pts) {
  ctx.beginPath();
  if (pts.length === 1) {
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[0].x + 0.1, pts[0].y + 0.1);
    return;
  }
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) * 0.5;
    const my = (pts[i].y + pts[i + 1].y) * 0.5;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x, last.y);
}

function drawStroke(stroke, breathe) {
  const pts = stroke.points;
  if (!pts.length) return;
  const col = getColor(stroke.colorKey);
  const baseW = stroke.width;

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.globalCompositeOperation = "lighter";

  // 第 1 层：外层大范围柔光
  traceSmoothPath(pts);
  ctx.strokeStyle = col.glow;
  ctx.lineWidth = baseW * (3.6 + breathe * 0.35);
  ctx.shadowColor = col.mid;
  ctx.shadowBlur = 18;
  ctx.globalAlpha = 0.42;
  ctx.stroke();

  // 第 2 层：中层主题荧光色
  traceSmoothPath(pts);
  ctx.strokeStyle = col.mid;
  ctx.lineWidth = baseW * 1.45;
  ctx.shadowColor = col.mid;
  ctx.shadowBlur = 10;
  ctx.globalAlpha = 0.88;
  ctx.stroke();

  // 第 3 层：内层高光白芯
  traceSmoothPath(pts);
  ctx.strokeStyle = col.core;
  ctx.lineWidth = Math.max(1.4, baseW * 0.52);
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 0.96;
  ctx.stroke();

  ctx.restore();
}

function updateAndDrawSparks(dt) {
  if (!sparks.length) return;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let i = sparks.length - 1; i >= 0; i--) {
    const p = sparks[i];
    p.life += dt;
    if (p.life >= p.maxLife) {
      sparks.splice(i, 1);
      continue;
    }
    const ratio = 1 - p.life / p.maxLife;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.97;
    p.vy += 12 * dt; // 柔和重力飘落

    const r = p.size * (0.5 + 0.5 * ratio);
    ctx.globalAlpha = ratio * 0.85;
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawFingertipReticle(x, y, colorKey, isWriting, tSec) {
  const col = getColor(colorKey);
  const pulse = 0.5 + 0.5 * Math.sin(tSec * (isWriting ? 11 : 4.2));
  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  // 柔和星光中心晕
  const glowR = isWriting ? 16 + pulse * 4 : 12 + pulse * 3;
  const g = ctx.createRadialGradient(x, y, 0, x, y, glowR);
  g.addColorStop(0, col.core);
  g.addColorStop(0.4, col.mid);
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, glowR, 0, Math.PI * 2);
  ctx.fill();

  // 轻巧纤细星光环
  const ringR = isWriting ? 10 + pulse * 2.5 : 14 + pulse * 2;
  ctx.strokeStyle = isWriting ? col.core : col.mid;
  ctx.globalAlpha = isWriting ? 0.92 : 0.62;
  ctx.lineWidth = isWriting ? 1.6 : 1.15;
  ctx.beginPath();
  ctx.arc(x, y, ringR, 0, Math.PI * 2);
  ctx.stroke();

  // 四向优雅星芒
  const arm = isWriting ? 6.5 : 5;
  ctx.globalAlpha = isWriting ? 0.9 : 0.55;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(x - ringR - arm, y); ctx.lineTo(x - ringR + 2, y);
  ctx.moveTo(x + ringR - 2, y); ctx.lineTo(x + ringR + arm, y);
  ctx.moveTo(x, y - ringR - arm); ctx.lineTo(x, y - ringR + 2);
  ctx.moveTo(x, y + ringR - 2); ctx.lineTo(x, y + ringR + arm);
  ctx.stroke();

  ctx.restore();
}

function tick(nowMs) {
  rafId = requestAnimationFrame(tick);
  const dt = lastFrameTime ? Math.min((nowMs - lastFrameTime) / 1000, 0.05) : 0.016;
  lastFrameTime = nowMs;

  updateGestureWriting(nowMs);

  // 非写字画布（包括圣诞树态与转场态）：清空画布，但保留 strokes 数组以便下次切回继续画
  if (!isCanvasActive()) {
    ctx.clearRect(0, 0, width, height);
    return;
  }

  const hasReticle = hoverX !== null && hoverY !== null;
  if (!strokes.length && !sparks.length && !activeGestureStroke && !activeMouseStroke && !hasReticle) {
    ctx.clearRect(0, 0, width, height);
    return;
  }

  ctx.clearRect(0, 0, width, height);
  const tSec = nowMs * 0.001;
  const breathe = 0.5 + 0.5 * Math.sin(tSec * 2.4);

  for (const s of strokes) drawStroke(s, breathe);
  updateAndDrawSparks(dt);

  if (activeGestureStroke && lastGesturePt) {
    drawFingertipReticle(lastGesturePt.x, lastGesturePt.y, activeGestureStroke.colorKey, true, tSec);
  } else if (hasReticle) {
    drawFingertipReticle(hoverX, hoverY, config.colorKey, false, tSec);
  }
}

/* --------------------- 对外控制接口 --------------------- */
export function setGestureWriteEnabled(on) {
  config.gestureEnabled = !!on;
  if (!config.gestureEnabled) finishGestureStroke();
  emitState();
}

export function setMouseWriteEnabled(on) {
  config.mouseEnabled = !!on;
  syncCanvasPointerEvents();
  if (!config.mouseEnabled) {
    activeMouseStroke = null;
    pointerDownId = null;
  }
  emitState();
}

export function setWriteColor(key) {
  if (!COLOR_MAP[key]) return;
  config.colorKey = key;
  emitState();
}

export function setWriteWidth(key) {
  if (!WIDTH_MAP[key]) return;
  config.widthKey = key;
  emitState();
}

export function undoStroke() {
  if (!strokes.length) return false;
  const popped = strokes.pop();
  if (popped === activeGestureStroke) finishGestureStroke();
  if (popped === activeMouseStroke) activeMouseStroke = null;
  if (ctx) {
    ctx.clearRect(0, 0, width, height);
    const breathe = 0.5 + 0.5 * Math.sin(performance.now() * 0.001 * 2.4);
    for (const s of strokes) drawStroke(s, breathe);
  }
  emitState();
  return true;
}

export function clearStrokes() {
  if (ctx) ctx.clearRect(0, 0, width, height);
  if (!strokes.length && !sparks.length) return false;
  strokes.length = 0;
  sparks.length = 0;
  finishGestureStroke();
  activeMouseStroke = null;
  emitState();
  return true;
}

/** 导出当前画布作品为深空星幕 PNG */
export function exportDrawingPNG() {
  if (!width || !height) return false;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const out = document.createElement("canvas");
  out.width = Math.floor(width * dpr);
  out.height = Math.floor(height * dpr);
  const octx = out.getContext("2d");
  octx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // 深空星幕渐变底色
  const bg = octx.createRadialGradient(width * 0.5, height * 0.42, 20, width * 0.5, height * 0.5, Math.max(width, height) * 0.78);
  bg.addColorStop(0, "#0b1a24");
  bg.addColorStop(0.55, "#050d14");
  bg.addColorStop(1, "#02060a");
  octx.fillStyle = bg;
  octx.fillRect(0, 0, width, height);

  // 柔和背景微星点
  for (let i = 0; i < 95; i++) {
    const sx = ((Math.sin(i * 127.1 + 311.7) * 43758.5453) % 1 + 1) % 1 * width;
    const sy = ((Math.sin(i * 269.5 + 183.3) * 43758.5453) % 1 + 1) % 1 * height;
    const sr = 0.6 + (i % 3) * 0.55;
    octx.fillStyle = i % 5 === 0 ? "rgba(255,224,160,0.55)" : "rgba(216,236,255,0.45)";
    octx.beginPath();
    octx.arc(sx, sy, sr, 0, Math.PI * 2);
    octx.fill();
  }

  // 把所有荧光笔画以相同三层质感绘制到导出图
  const prevCtx = ctx;
  ctx = octx;
  try {
    for (const s of strokes) drawStroke(s, 0.5);
  } finally {
    ctx = prevCtx;
  }

  // 右下角优雅落款
  octx.save();
  octx.fillStyle = "rgba(255, 224, 160, 0.55)";
  octx.font = '300 13px "Cormorant Garamond", "Songti SC", serif';
  octx.textAlign = "right";
  octx.fillText("A Christmas Wish · 2026 ✦", width - 26, height - 22);
  octx.restore();

  const a = document.createElement("a");
  a.download = `christmas-wish-writing-${new Date().toISOString().slice(0, 10)}.png`;
  a.href = out.toDataURL("image/png");
  a.click();
  return true;
}

export function initAirWrite(canvasEl) {
  canvas = canvasEl || document.getElementById("write-canvas");
  if (!canvas) return null;
  ctx = canvas.getContext("2d");
  syncCanvasPointerEvents();

  resize();
  window.addEventListener("resize", resize);

  canvas.addEventListener("pointerdown", onPointerDown, { passive: false });
  canvas.addEventListener("pointermove", onPointerMove, { passive: false });
  canvas.addEventListener("pointerup", onPointerEnd);
  canvas.addEventListener("pointercancel", onPointerEnd);
  canvas.addEventListener("touchstart", onTouchStartFallback, { passive: false });
  canvas.addEventListener("touchmove", onTouchMoveFallback, { passive: false });
  canvas.addEventListener("touchend", onTouchEndFallback);
  canvas.addEventListener("touchcancel", onTouchEndFallback);

  // 监听双场景切换：进入画布时自动确保触控设备可落笔；离开画布时停止当前笔势并保留 strokes
  bus.on("scene:mode-change", () => {
    if (isCanvasActive() && isTouchDevice()) {
      config.mouseEnabled = true;
    }
    if (!isCanvasActive()) {
      finishGestureStroke();
      activeMouseStroke = null;
      pointerDownId = null;
      hoverX = null;
      hoverY = null;
    }
    syncCanvasPointerEvents();
    emitState();
  });

  // Ctrl+Z / Cmd+Z 撤销上一笔（仅在画布激活且非输入框内）
  window.addEventListener("keydown", (e) => {
    if (!isCanvasActive()) return;
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if ((e.ctrlKey || e.metaKey) && (e.key === "z" || e.key === "Z") && !e.shiftKey) {
      if (undoStroke()) {
        e.preventDefault();
        bus.emit("ui:toast", { msg: "已撤销上一笔", dur: 1200 });
      }
    }
  });

  if (!rafId) rafId = requestAnimationFrame(tick);
  emitState();
  return { getWriteState };
}

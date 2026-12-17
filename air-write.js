// ============================================================
// air-write.js — 专属手势写字画布（右手捏合落墨/松开移位 + 鼠标/触屏仙女棒画笔）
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

// 右手画布光标极低延迟平滑状态
let smoothX = null;
let smoothY = null;
let lastGesturePt = null;
const EMA_ALPHA = 0.78;

// 画布内右手悬停准星平滑位置（仅 canvas 态且检测到真实右手时显示）
let hoverX = null;
let hoverY = null;

// 右手食指隔空选色状态（同时保留工具栏悬停选色 + 左手滑动极速切色/笔触大小）
const GAZE_HOLD_MS = 480;
const SWATCH_HIT_PAD = 10;
const TOOLBAR_GUARD_PAD = 14;
let gazeSwatchEl = null;
let gazeSwatchKey = null;
let gazeStartAt = 0;
let gazeProgress = 0;
let gazeCommittedKey = null;
let prevRightMode = "none";
let suppressStrokeUntilRelease = false;
let toolbarEl = null;
let swatchEls = [];
let widthBtnEls = [];
const flashTimers = new WeakMap();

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

function refreshToolbarDom() {
  toolbarEl = document.getElementById("write-toolbar");
  swatchEls = toolbarEl
    ? [...toolbarEl.querySelectorAll(".write-color, .magic-swatch[data-color]")]
    : [];
  widthBtnEls = toolbarEl
    ? [...toolbarEl.querySelectorAll(".write-width-btn[data-width]")]
    : [];
}

function clearGazeHover() {
  if (gazeSwatchEl) {
    gazeSwatchEl.classList.remove("is-gaze-hover");
    gazeSwatchEl.style.removeProperty("--gaze-p");
  }
  gazeSwatchEl = null;
  gazeSwatchKey = null;
  gazeStartAt = 0;
  gazeProgress = 0;
  gazeCommittedKey = null;
}

function flashSwatchConfirm(el) {
  if (!el) return;
  el.classList.remove("is-gaze-confirmed");
  void el.offsetWidth;
  el.classList.add("is-gaze-confirmed");
  const prev = flashTimers.get(el);
  if (prev) clearTimeout(prev);
  flashTimers.set(el, setTimeout(() => {
    el.classList.remove("is-gaze-confirmed");
  }, 460));
}

function isPointInToolbar(px, py) {
  if (!toolbarEl) refreshToolbarDom();
  if (!toolbarEl) return false;
  const r = toolbarEl.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return false;
  return (
    px >= r.left - TOOLBAR_GUARD_PAD &&
    px <= r.right + TOOLBAR_GUARD_PAD &&
    py >= r.top - TOOLBAR_GUARD_PAD &&
    py <= r.bottom + TOOLBAR_GUARD_PAD
  );
}

function findHoveredSwatch(px, py) {
  if (!swatchEls.length) refreshToolbarDom();
  let best = null;
  let bestDist = Infinity;
  for (const el of swatchEls) {
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    if (
      px >= r.left - SWATCH_HIT_PAD &&
      px <= r.right + SWATCH_HIT_PAD &&
      py >= r.top - SWATCH_HIT_PAD &&
      py <= r.bottom + SWATCH_HIT_PAD
    ) {
      const cx = (r.left + r.right) * 0.5;
      const cy = (r.top + r.bottom) * 0.5;
      const d = Math.hypot(px - cx, py - cy);
      if (d < bestDist) {
        bestDist = d;
        best = el;
      }
    }
  }
  return best;
}

function commitGazeColor(el, px, py) {
  const key = el?.dataset?.color;
  if (!key || !COLOR_MAP[key]) return;
  const changed = config.colorKey !== key;
  setWriteColor(key);
  flashSwatchConfirm(el);
  bus.emit("sfx:play", { type: "color-pick" });
  spawnSparks(px, py, key, 10);
  if (changed) {
    bus.emit("ui:toast", { msg: `已切换星光笔色：${getColor(key).name} ✦`, dur: 1200 });
  }
}

/** 每帧读取专属右手态（仅 sceneMode === 'canvas'）：右手松开移位+悬停选色，拇指食指捏合落墨，双手食指交叉撤销时自动停笔 */
function updateGestureWriting(nowMs) {
  if (!isCanvasActive()) {
    if (activeGestureStroke) finishGestureStroke();
    clearGazeHover();
    hoverX = null;
    hoverY = null;
    prevRightMode = "none";
    suppressStrokeUntilRelease = false;
    return;
  }

  const rightActive =
    config.gestureEnabled &&
    gesture.canvasRightPresent &&
    (gesture.canvasRightMode === "move" || gesture.canvasRightMode === "draw") &&
    !gesture.peaceActive &&
    !gesture.prayerActive &&
    !gesture.canvasUndoActive &&
    gesture.grabbedPhotoId === null;

  if (!rightActive) {
    if (activeGestureStroke) finishGestureStroke();
    clearGazeHover();
    hoverX = null;
    hoverY = null;
    prevRightMode = "none";
    suppressStrokeUntilRelease = false;
    return;
  }

  const mode = gesture.canvasRightMode; // 'move' | 'draw'
  const rawX = gesture.canvasRightX * width;
  const rawY = gesture.canvasRightY * height;

  // 极低延迟跟手平滑（app.js 侧已做速度自适应平滑，此处用 0.82 避免二次叠加滞后）
  if (hoverX === null || hoverY === null) {
    hoverX = rawX;
    hoverY = rawY;
  } else {
    const jump = Math.hypot(rawX - hoverX, rawY - hoverY);
    if (jump > Math.max(120, Math.min(width, height) * 0.2)) {
      hoverX = rawX;
      hoverY = rawY;
    } else {
      hoverX += (rawX - hoverX) * 0.82;
      hoverY += (rawY - hoverY) * 0.82;
    }
  }

  const px = hoverX;
  const py = hoverY;
  const hitSwatch = findHoveredSwatch(px, py);
  const inToolbar = !!hitSwatch || isPointInToolbar(px, py);
  const justStartedDraw = mode === "draw" && prevRightMode !== "draw";

  // 松开捏合离开写字态后，解除工具栏落墨屏蔽标记
  if (mode !== "draw") {
    suppressStrokeUntilRelease = false;
  }

  // —— 双通道隔空选色（仅右手食指在颜色圆点热区内） ——
  if (hitSwatch) {
    const key = hitSwatch.dataset.color || "";
    if (gazeSwatchEl !== hitSwatch) {
      clearGazeHover();
      gazeSwatchEl = hitSwatch;
      gazeSwatchKey = key;
      gazeStartAt = nowMs;
      gazeProgress = 0;
      hitSwatch.classList.add("is-gaze-hover");
      hitSwatch.style.setProperty("--gaze-p", "0");
    }

    if (justStartedDraw) {
      // 通道 2：指到颜色圆点时轻捏确认 → 立即选色，且本次不向画布落墨
      suppressStrokeUntilRelease = true;
      gazeCommittedKey = key;
      gazeProgress = 1;
      hitSwatch.style.setProperty("--gaze-p", "1");
      commitGazeColor(hitSwatch, px, py);
    } else if (mode === "move") {
      // 通道 1：松开移位悬停停留 480ms → 自动选色
      const elapsed = nowMs - gazeStartAt;
      gazeProgress = Math.min(1, Math.max(0, elapsed / GAZE_HOLD_MS));
      hitSwatch.style.setProperty("--gaze-p", gazeProgress.toFixed(3));
      if (elapsed >= GAZE_HOLD_MS && gazeCommittedKey !== key) {
        gazeCommittedKey = key;
        commitGazeColor(hitSwatch, px, py);
      }
    }
  } else {
    clearGazeHover();
    // 若在底部工具栏其他区域内开始捏合落墨，也屏蔽本次落墨，防止点工具栏误画一条线
    if (justStartedDraw && inToolbar) {
      suppressStrokeUntilRelease = true;
    }
  }

  // —— 捏合落墨 / 松开抬笔断笔 ——
  const shouldDraw = mode === "draw" && !suppressStrokeUntilRelease && !inToolbar;

  if (shouldDraw) {
    if (smoothX === null || smoothY === null) {
      smoothX = px;
      smoothY = py;
    } else {
      // 单帧大跳变判定（> 屏幕最小边 18%）：自动断笔重起，避免跨屏连直线
      const jumpLimit = Math.max(120, Math.min(width, height) * 0.18);
      const rawJump = Math.hypot(px - smoothX, py - smoothY);
      if (rawJump > jumpLimit) {
        finishGestureStroke();
        smoothX = px;
        smoothY = py;
      } else {
        smoothX += (px - smoothX) * EMA_ALPHA;
        smoothY += (py - smoothY) * EMA_ALPHA;
      }
    }

    if (!activeGestureStroke) {
      activeGestureStroke = beginStroke(smoothX, smoothY);
      lastGesturePt = { x: smoothX, y: smoothY };
    } else {
      if (appendPoint(activeGestureStroke, smoothX, smoothY, 2.8)) {
        lastGesturePt = { x: smoothX, y: smoothY };
      }
    }
  } else if (activeGestureStroke) {
    // 若在书写中误滑入底部工具栏，在抬笔断笔的同时锁定至本次松开捏合，防止滑出工具栏时又自动重连起笔
    if (mode === "draw" && inToolbar) {
      suppressStrokeUntilRelease = true;
    }
    // 松开捏合（已含 app.js 侧 110ms 防抖与迟滞）或移入工具栏：立即优雅抬笔断笔
    finishGestureStroke();
  }

  prevRightMode = mode;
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

function drawFingertipReticle(x, y, colorKey, isWriting, tSec, hoverProgress = 0) {
  const col = getColor(colorKey);
  const pulse = 0.5 + 0.5 * Math.sin(tSec * (isWriting ? 11 : 4.2));
  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  if (isWriting) {
    // 捏合落墨态：收缩亮起为实心当前笔色/香槟金仙女棒光核
    const glowR = 17 + pulse * 4;
    const g = ctx.createRadialGradient(x, y, 0, x, y, glowR);
    g.addColorStop(0, col.core);
    g.addColorStop(0.38, col.mid);
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, glowR, 0, Math.PI * 2);
    ctx.fill();

    // 实心高亮光核
    ctx.fillStyle = col.core;
    ctx.shadowColor = col.mid;
    ctx.shadowBlur = 14;
    ctx.globalAlpha = 0.98;
    ctx.beginPath();
    ctx.arc(x, y, 4.6 + pulse * 1.1, 0, Math.PI * 2);
    ctx.fill();

    // 紧致星光内环
    const ringR = 9.5 + pulse * 1.8;
    ctx.strokeStyle = col.core;
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x, y, ringR, 0, Math.PI * 2);
    ctx.stroke();

    // 四向星芒
    const arm = 6.5;
    ctx.globalAlpha = 0.92;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x - ringR - arm, y); ctx.lineTo(x - ringR + 1.5, y);
    ctx.moveTo(x + ringR - 1.5, y); ctx.lineTo(x + ringR + arm, y);
    ctx.moveTo(x, y - ringR - arm); ctx.lineTo(x, y - ringR + 1.5);
    ctx.moveTo(x, y + ringR - 1.5); ctx.lineTo(x, y + ringR + arm);
    ctx.stroke();
  } else {
    // 移位悬停态：清晰空心星光瞄准光环（直观区分“移笔不落墨”）
    const ringR = 14.5 + pulse * 1.8;

    // 极轻柔外缘微晕（保持中心通透空心）
    ctx.strokeStyle = col.glow;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(x, y, ringR, 0, Math.PI * 2);
    ctx.stroke();

    // 清晰空心主环
    ctx.strokeStyle = col.mid;
    ctx.globalAlpha = 0.88;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.arc(x, y, ringR, 0, Math.PI * 2);
    ctx.stroke();

    // 极细中心准星点
    ctx.fillStyle = col.core;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.arc(x, y, 1.6, 0, Math.PI * 2);
    ctx.fill();

    // 四向细星芒刻度
    const arm = 5.5;
    ctx.strokeStyle = col.core;
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x - ringR - arm, y); ctx.lineTo(x - ringR + 2, y);
    ctx.moveTo(x + ringR - 2, y); ctx.lineTo(x + ringR + arm, y);
    ctx.moveTo(x, y - ringR - arm); ctx.lineTo(x, y - ringR + 2);
    ctx.moveTo(x, y + ringR - 2); ctx.lineTo(x, y + ringR + arm);
    ctx.stroke();

    // 悬停选色蓄力弧（当指在色点上时同步在光环外缘绘制金色蓄力进度）
    if (hoverProgress > 0.02) {
      ctx.strokeStyle = "#ffe6a8";
      ctx.globalAlpha = 0.95;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(x, y, ringR + 4.5, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * hoverProgress);
      ctx.stroke();
    }
  }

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
    drawFingertipReticle(lastGesturePt.x, lastGesturePt.y, activeGestureStroke.colorKey, true, tSec, 0);
  } else if (hasReticle) {
    drawFingertipReticle(hoverX, hoverY, gazeSwatchKey || config.colorKey, false, tSec, gazeProgress);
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

/** 供左手左右滑动调用：一划一切换笔色并触发对应色点光环闪烁反馈 */
export function cycleWriteColor(step = 1) {
  const len = WRITE_COLORS.length;
  const curIdx = Math.max(0, WRITE_COLORS.findIndex((c) => c.key === config.colorKey));
  const nextIdx = (curIdx + (step >= 0 ? 1 : -1) + len) % len;
  const nextColor = WRITE_COLORS[nextIdx];
  config.colorKey = nextColor.key;
  emitState();
  if (!swatchEls.length) refreshToolbarDom();
  const targetEl = swatchEls.find((el) => el.dataset.color === nextColor.key);
  if (targetEl) {
    flashSwatchConfirm(targetEl);
    const r = targetEl.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      spawnSparks((r.left + r.right) * 0.5, (r.top + r.bottom) * 0.5, nextColor.key, 8);
    }
  }
  return nextColor;
}

/** 供左手向上滑动调用：一划一切换笔触大小（细 → 中 → 粗循环）并闪烁反馈 */
export function cycleWriteWidth(step = 1) {
  const len = WRITE_WIDTHS.length;
  const curIdx = Math.max(0, WRITE_WIDTHS.findIndex((w) => w.key === config.widthKey));
  const nextIdx = (curIdx + (step >= 0 ? 1 : -1) + len) % len;
  const nextWidth = WRITE_WIDTHS[nextIdx];
  config.widthKey = nextWidth.key;
  emitState();
  if (!widthBtnEls.length) refreshToolbarDom();
  const targetEl = widthBtnEls.find((el) => el.dataset.width === nextWidth.key);
  if (targetEl) {
    flashSwatchConfirm(targetEl);
  }
  return nextWidth;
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
  octx.fillStyle = "rgba(255, 224, 160, 0.48)";
  octx.font = '300 13px "Cormorant Garamond", "Songti SC", serif';
  octx.textAlign = "right";
  octx.fillText("A Christmas Wish · 2026  ·  ✦ Justin_Fu", width - 26, height - 22);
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
  refreshToolbarDom();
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
      clearGazeHover();
      activeMouseStroke = null;
      pointerDownId = null;
      hoverX = null;
      hoverY = null;
      prevRightMode = "none";
      suppressStrokeUntilRelease = false;
    } else {
      refreshToolbarDom();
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

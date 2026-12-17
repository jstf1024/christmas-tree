// ============================================================
// app.js — MediaPipe 手势识别 + 全部 UI 交互
// ============================================================
import { bootScene, addPhoto, removePhoto, getScreenPhotos, highlightPhoto, pulsePhoto, pickPhotoAtClient } from "./main.js";
import { HandLandmarker, FilesetResolver } from "./vendor/mediapipe/vision_bundle.mjs";
import { gesture, photos, bus, setGrabbedPhoto, clearGrabbedPhoto, setSceneMode } from "./store.js";
import {
  togglePlay, nextTrack, prevTrack, selectTrack, loadLocalAudioFile,
  setVolume, setSfxEnabled, getAudioState, getAudioEnergy, getAudioBeatInfo, unlockAudio,
} from "./audio.js";
import {
  initAirWrite, setGestureWriteEnabled, setMouseWriteEnabled,
  setWriteColor, setWriteWidth, cycleWriteColor, cycleWriteWidth,
  undoStroke, clearStrokes, exportDrawingPNG, getWriteState,
} from "./air-write.js";
import {
  setWishText, setWishPalette, clearWishText, getWishTextState,
} from "./wish-text-3d.js";
import {
  startRecording, toggleRecording, getRecorderState, isRecorderSupported,
} from "./recorder.js";

console.log("✅ app.js loaded");

/* --------------------- DOM --------------------- */
const $ = (id) => document.getElementById(id);
const root = $("experience");
const els = {
  intro: $("intro"),
  startCamera: $("start-camera"),
  startLabel: $("start-camera-label"),
  startCameraSub: $("start-camera-sub"),
  startDemo: $("start-demo"),
  loadStatus: $("load-status"),
  loadStatusText: $("load-status-text"),
  cameraPanel: $("camera-panel"),
  cameraClose: $("camera-close"),
  cameraToggle: $("camera-toggle"),
  videoWrap: $("video-wrap"),
  webcam: $("webcam"),
  overlay: $("hand-overlay"),
  introRecordToggle: $("intro-record-toggle"),
  recordBtn: $("record-btn"),
  recordBtnLabel: $("record-btn-label"),
  recordFloatBtn: $("record-float-btn"),
  recordFloatLabel: $("record-float-label"),
  canvasRecordBtn: $("canvas-record-btn"),
  handCount: $("hand-count"),
  tracking: $("camera-tracking"),
  videoPlaceholder: $("video-placeholder"),
  gesturePill: $("gesture-pill"),
  gestureTitle: $("gesture-title"),
  gestureSub: $("gesture-sub"),
  gestureMeter: $("gesture-meter"),
  gestureDock: $("gesture-dock"),
  trail: $("trail-canvas"),
  fullscreen: $("fullscreen-btn"),
  memoryBtn: $("memory-btn"),
  memoryPanel: $("memory-panel"),
  memoryScrim: $("panel-scrim"),
  memoryClose: $("memory-close"),
  memoryList: $("memory-list"),
  memoryCount: $("memory-count"),
  dropzone: $("dropzone"),
  fileInput: $("memory-file"),
  textInput: $("memory-text"),
  textAdd: $("memory-add-text"),
  viewer: $("photo-viewer"),
  viewerCard: $("viewer-card"),
  viewerImage: $("focus-image"),
  viewerTitle: $("viewer-title"),
  viewerDesc: $("viewer-desc"),
  viewerClose: $("viewer-close"),
  toast: $("toast"),
  toastText: $("toast-text"),
  toastStar: $("toast-star"),
  dedicationName: $("dedication-name"),
  dedicationFoot: $("dedication-foot"),
  dedicationEdit: $("dedication-edit"),
  dedicationEditor: $("dedication-editor"),
  dedicationEditorScrim: $("dedication-editor-scrim"),
  dedicationEditorClose: $("dedication-editor-close"),
  dedicationEditorSave: $("dedication-editor-save"),
  dedicationInput: $("dedication-input"),
  dedicationCount: $("dedication-count"),
  dedicationPreviewName: $("dedication-preview-name"),
  wishQuote: $("wish-quote"),
  wishQuoteText: $("wish-quote-text"),
  wishQuoteEn: $("wish-quote-en"),
  prayerTransition: $("prayer-transition"),
  prayerArc: $("prayer-arc"),
  prayerLabel: $("prayer-label"),
  prayerPreviewBtn: $("prayer-preview-btn"),
  cinemaBtn: $("cinema-btn"),
  cinemaExit: $("cinema-exit"),
  welcomeCard: $("welcome-card"),
  welcomeClose: $("welcome-close"),
  sceneCanvas: $("scene-canvas"),
  writeStage: $("write-stage"),
  writeCanvas: $("write-canvas"),
  enterWriteCanvas: $("enter-write-canvas"),
  canvasWriteSwatches: $("canvas-write-swatches"),
  canvasWriteWidths: $("canvas-write-widths"),
  canvasGestureToggle: $("canvas-gesture-toggle"),
  canvasMouseToggle: $("canvas-mouse-toggle"),
  canvasUndo: $("canvas-undo"),
  canvasClear: $("canvas-clear"),
  canvasSave: $("canvas-save"),
  canvasReturnTree: $("canvas-return-tree"),
  grabBar: $("grab-bar"),
  grabBarTitle: $("grab-bar-title"),
  grabPrev: $("grab-prev"),
  grabNext: $("grab-next"),
  grabRelease: $("grab-release"),
  magicDock: $("magic-dock"),
  magicDrawer: $("magic-drawer"),
  magicToggle: $("magic-toggle"),
  magicCollapse: $("magic-collapse"),
  magicQuickPlay: $("magic-quick-play"),
  magicQuickIcon: $("magic-quick-icon"),
  magicQuickTitle: $("magic-quick-title"),
  musicEq: $("music-eq"),
  musicTrackTitle: $("music-track-title"),
  musicStatusHint: $("music-status-hint"),
  musicPrev: $("music-prev"),
  musicPlay: $("music-play"),
  musicNext: $("music-next"),
  musicImport: $("music-import"),
  musicFile: $("music-file"),
  musicTrackChips: $("music-track-chips"),
  musicVolume: $("music-volume"),
  musicSfxToggle: $("music-sfx-toggle"),
  writeGestureToggle: $("write-gesture-toggle"),
  writeMouseToggle: $("write-mouse-toggle"),
  writeSwatches: $("write-swatches"),
  writeUndo: $("write-undo"),
  writeClear: $("write-clear"),
  writeHint: $("write-hint"),
  wish3dInput: $("wish3d-input"),
  wish3dApply: $("wish3d-apply"),
  wish3dPresets: $("wish3d-presets"),
  wish3dPalettes: $("wish3d-palettes"),
  wish3dClear: $("wish3d-clear"),
  mobileActionBar: $("mobile-action-bar"),
  magicSheetScrim: $("magic-sheet-scrim"),
  mobMusic: $("mob-music"),
  mobWrite: $("mob-write"),
  mobPray: $("mob-pray"),
  mobAlbum: $("mob-album"),
  mobMore: $("mob-more"),
  mobileEditDedication: $("mobile-edit-dedication"),
};

function isMobileViewport() {
  return window.innerWidth <= 768 || /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "");
}
function syncMobileIntroCopy() {
  if (!els.startLabel || !els.startCameraSub) return;
  if (isMobileViewport()) {
    if (!stream) els.startLabel.textContent = "开启摄像头手势";
    els.startCameraSub.textContent = "竖屏前置手势捕捉 · 隔空点亮这棵树";
  } else {
    if (!stream) els.startLabel.textContent = "开启摄像头";
    els.startCameraSub.textContent = "用手势点亮这棵树";
  }
}
// 延迟到顶层状态声明之后再首次调用 syncMobileIntroCopy，避免 TDZ
window.addEventListener("resize", syncMobileIntroCopy);

/* --------------------- 状态 --------------------- */
let handLandmarker = null;
let modelResolve;
const modelReady = new Promise((res) => { modelResolve = res; });
let modelOk = false;
let stream = null;
let loopRunning = false;
let lastVideoTime = -1;
let overlayCtx = els.overlay.getContext("2d");
let trailCtx = els.trail.getContext("2d");
const pinchStates = [false, false];
const pointStates = [false, false];   // 指向迟滞状态，防止边界抖动
// 迟滞「宽松保持」的最长时长：超过就强制过期清零。
const HYST_HOLD_MS = 140;
const pinchSince = [0, 0];
const pointSince = [0, 0];
let viewerState = { open: false, id: null, anim: null, capAnim: null, closeAnim: null };
let viewerAutoCloseTimer = null;

// 单手竖大拇指 👍 2.0 秒祈愿过渡 + 中央祝福语状态
const PRAYER_HOLD_MS = 280;           // 连续稳定竖大拇指 280ms 触发，防瞬间抬手误触
const PRAYER_TRANSITION_MS = 2000;    // 精准 2.0 秒过渡动画
const PRAYER_SHOW_MS = 4200;          // 祝福语展示时长
const PRAYER_COOLDOWN_MS = 2500;      // 整段祈愿结束后冷却 2500ms
let prayerHoldStart = 0;
let prayerCooldownUntil = 0;
let prayerTimerRaf = null;
let wishShowTimer = null;
let wishHideTimer = null;
let wishAnimating = false;
let lastWishIndex = -1;

// 反剪刀手飞旋转场（树态任意手进画布；画布态仅左手退回圣诞树，与右手二指写字零冲突）
const PEACE_HOLD_MS = 320;            // 反剪刀手保持 320ms 触发切场景
const PEACE_COOLDOWN_MS = 2200;       // 触发后冷却 2200ms
const TRANSITION_TO_CANVAS_MS = 1850; // 飞旋进入画布时长
const TRANSITION_TO_TREE_MS = 1150;   // 减速返回圣诞树时长
const TRANSITION_MAX_SPIN = 15.0;     // 最高附加自旋角速度 (~15 rad/s)
let peaceHoldStart = 0;
let peaceCooldownUntil = 0;
let sceneTransRaf = null;

// 手势平滑与低延迟追踪状态
let smoothOpenness = 0;
let smoothScale = 1;
let currentLandmarks = [];  // 当前帧手部关键点
let currentRealSides = [];  // 当前帧各手真实左右手标识：'Right' | 'Left'
let leadHandIdx = 0;        // 主导手索引
let previewMode = false;    // 净屏观赏模式（原 gesture-learn.js 移除后内聚到 app.js）

// 专属画布右手「捏合落墨 / 松开移动」状态机（Apple Vision Pro 式捏合控笔 + 起笔坐标锚定防抖）
const CANVAS_PINCH_ENTER = 0.43;          // 拇指尖与食指尖归一化距离 < 0.43 进入捏合落墨（同时兼容指腹轻捏与指尖紧捏）
const CANVAS_PINCH_EXIT = 0.57;           // > 0.57 松开抬笔（宽迟滞带防止书写抖动断笔）
const CANVAS_PINCH_RELEASE_MS = 105;      // 松开确认防抖 105ms（吸收单帧遮挡/抖动）
const CANVAS_PINCH_ANCHOR_MS = 65;        // 起笔瞬间坐标锚定窗口：抑制拇指凑向食指带来的 5~10px 起笔小钩
let canvasRightDrawActive = false;
let canvasRightLastDrawAt = 0;
let canvasRightDrawEnterAt = 0;
let canvasRightAnchorX = null;
let canvasRightAnchorY = null;
let canvasRightSmoothX = null;
let canvasRightSmoothY = null;

// 专属画布「双手食指交叉（✕）撤销上一步」状态机（放宽遮挡容差 + 160ms 掉帧宽容 + 防连撤锁）
const CROSS_UNDO_HOLD_MS = 120;
const CROSS_UNDO_GRACE_MS = 160;          // 交叉瞬间遮挡掉帧宽容窗口（不立刻把蓄力清零）
const CROSS_UNDO_COOLDOWN_MS = 720;
const CROSS_UNDO_SWIPE_GUARD_MS = 520;    // 交叉撤销后短暂屏蔽左手四向滑动，避免松手撤回误切颜色/二次撤销
let crossUndoHoldStart = 0;
let crossUndoLastSeenAt = 0;
let crossUndoCooldownUntil = 0;
let crossUndoSwipeGuardUntil = 0;
let crossUndoWaitRelease = false;

// 专属画布左手四向滑动状态机（一划一切换：左右滑切颜色，向上滑切笔触大小，向下滑撤销上一笔）
const LEFT_SWIPE_MIN_DX = 0.044;          // 镜像后水平位移阈值（极灵敏，轻划即触发）
const LEFT_SWIPE_MIN_DY = 0.042;          // 向上位移阈值（y 减小）
const LEFT_SWIPE_DOWN_MIN_DY = 0.068;     // 向下撤销位移阈值（比上滑略严格，防自然放手误撤销）
const LEFT_SWIPE_MIN_VEL = 0.24;          // 归一化速度阈值（屏幕宽/秒）
const LEFT_SWIPE_DOWN_MIN_VEL = 0.34;     // 向下撤销速度阈值（需要有意识一挥，防缓慢垂手误触发）
const LEFT_SWIPE_COOLDOWN_MS = 340;       // 单次切换冷却，防止一划连跳
const LEFT_SWIPE_UNDO_COOLDOWN_MS = 680;  // 下滑撤销专属冷却，避免回手连撤两笔
const LEFT_SWIPE_WINDOW_MS = 320;         // 滑动判定时间窗
let leftAnchorX = null;
let leftAnchorY = null;
let leftAnchorT = 0;
let leftCooldownUntil = 0;
let leftSwipeResetNeeded = false;
let leftPrevX = null;
let leftPrevY = null;
let leftPrevT = 0;
let leftFeedbackTimer = null;

// 树态双手手势短暂掉帧容忍（防止 MediaPipe 1~2 帧漏检导致巡游中断）
let lastBothOpenAt = 0;
const BOTH_OPEN_GRACE_MS = 180;
let lastTwoHandGrabAt = 0;
const TWO_HAND_GRAB_RELEASE_MS = 240;

// 圣诞树上方不绘制任何挡树的追踪骨架/圆点/拖尾（默认关闭，且树界面严禁绘制）
let trackingVisible = false;
syncMobileIntroCopy();

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const now = () => performance.now();

/**
 * 一键重置所有手势识别状态。
 * 快速切换手势时，迟滞状态 / 冷却 / 边沿检测可能卡在旧手势上，
 * 以前只能把手移出摄像头框再放进来触发「无手分支」来清零。
 * 现在按 R 直接瞬时清干净，下一帧立刻按新手势重新判定。
 */
function resetGestureState() {
  pinchStates[0] = pinchStates[1] = false;
  pointStates[0] = pointStates[1] = false;
  pinchSince[0] = pinchSince[1] = 0;
  pointSince[0] = pointSince[1] = 0;
  peaceHoldStart = 0;
  peaceCooldownUntil = 0;
  prayerHoldStart = 0;
  prayerCooldownUntil = 0;
  crossUndoHoldStart = 0;
  crossUndoLastSeenAt = 0;
  crossUndoCooldownUntil = 0;
  crossUndoSwipeGuardUntil = 0;
  crossUndoWaitRelease = false;
  gesture.bothOpen = false;
  gesture.bothOpenProgress = 0;
  gesture.twoHandGrab = false;
  gesture.peaceActive = false;
  gesture.peaceProgress = 0;
  gesture.prayerActive = false;
  gesture.canvasUndoActive = false;
  gesture.canvasUndoProgress = 0;
  gesture.spin = 0;
  // 释放状态机与容忍计时
  lastBothOpenAt = 0;
  lastTwoHandGrabAt = 0;
  resetCanvasRightState();
  resetCanvasLeftState();
  smoothOpenness = 0;
  showToast("识别状态已重置 · 请重新摆手势", 1500);
}

function setPreviewMode(on) {
  previewMode = !!on;
  root.classList.toggle("is-cinema", previewMode);
  if (els.cinemaBtn) {
    els.cinemaBtn.classList.toggle("is-active", previewMode);
    els.cinemaBtn.setAttribute("aria-pressed", String(previewMode));
  }
  return previewMode;
}
function togglePreviewMode() {
  return setPreviewMode(!previewMode);
}

/* --------------------- 手势调试面板（按 D 键显示/隐藏） --------------------- */
let debugOn = false;
let debugPanel = null;
function ensureDebugPanel() {
  if (debugPanel) return debugPanel;
  debugPanel = document.createElement("div");
  Object.assign(debugPanel.style, {
    position: "fixed", right: "14px", bottom: "14px", zIndex: "99999",
    background: "rgba(8,14,26,.9)", color: "#dfe9ff", padding: "11px 13px",
    borderRadius: "12px", font: "11.5px/1.65 ui-monospace, Menlo, Consolas, monospace",
    border: "1px solid rgba(160,200,255,.28)", backdropFilter: "blur(10px)",
    pointerEvents: "none", minWidth: "250px", whiteSpace: "pre-wrap",
    boxShadow: "0 10px 40px rgba(0,0,0,.45)",
  });
  document.body.appendChild(debugPanel);
  return debugPanel;
}
window.addEventListener("keydown", (e) => {
  if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
  if (e.key === "d" || e.key === "D") {
    debugOn = !debugOn;
    const p = ensureDebugPanel();
    p.style.display = debugOn ? "block" : "none";
    if (debugOn) showToast("手势调试面板已开启（再按 D 关闭）", 2200);
  }
  if (e.key === "r" || e.key === "R") {
    resetGestureState();
  }
  // 净屏模式下手势/照片交互保持流畅，但不强制打开其他面板
  // 键盘左右键在锁定 3D 照片态时快速切图
  if (gesture.grabbedPhotoId !== null && gesture.grabMode === "locked") {
    if (e.key === "ArrowLeft") { e.preventDefault(); stepGrabbedPhoto(-1); }
    if (e.key === "ArrowRight") { e.preventDefault(); stepGrabbedPhoto(1); }
  }
  if (e.key === "p" || e.key === "P") {
    const on = togglePreviewMode();
    showToast(on ? "净屏观赏 · 树仍随手而动（点右上「退出观赏」或按 P 返回）" : "已退出净屏观赏", 2000);
  }
});

// 保留 bus 事件兼容
bus.on("ui:reset-gesture", resetGestureState);
function renderDebug(text) {
  if (!debugOn) return;
  ensureDebugPanel().textContent = text;
}

/* ============================================================
   一、Toast
   ============================================================ */
let toastTimer = null;
function showToast(msg, dur = 2600) {
  els.toastText.textContent = msg;
  els.toast.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove("is-visible"), dur);
}
bus.on("ui:toast", ({ msg, dur }) => showToast(msg, dur));

/* ============================================================
   一·五、题字（To: xxx）—— 编辑 / 自适应字号 / 本地保存
   ============================================================ */
const DEDICATION_KEY = "xmas-dedication-v1";
let dedicationText = "三镖客";

// 依据字数与中文占比计算合适的字号，保证长文本不会撑破容器或遮挡圣诞树
function fitName(el, text) {
  const chars = [...(text || "")];
  const n = chars.length;
  // 中文/全角按 1 个宽字符计，英文数字按 0.58 计，得到「视觉宽度」
  const width = chars.reduce((s, c) => s + (/[\u2E80-\u9FFF\uFF00-\uFFEF]/.test(c) ? 1 : 0.58), 0) || 1;
  const isNarrow = window.innerWidth <= 720;
  const maxFont = isNarrow ? 28 : 44;
  const minFont = isNarrow ? 15 : 16;
  // 单行能容纳的视觉字符数（随屏宽变化）；超出后按行数与宽度综合缩小
  const maxLineWidth = isNarrow ? 7 : 9;
  let size = maxFont;
  if (width > maxLineWidth) {
    // 目标：控制在约 3 行内，同时字号不低于 minFont
    size = (maxFont * maxLineWidth * 3) / (width * 2.0);
  }
  size = Math.max(minFont, Math.min(maxFont, Math.round(size)));
  el.style.setProperty("--name-size", size + "px");
  // 长文本改为左对齐更整齐，短文本保持自然
  el.style.letterSpacing = n > 24 ? "0.01em" : "0.03em";
}

function applyDedication(text) {
  dedicationText = (text ?? "").trim();
  els.dedicationName.textContent = dedicationText;
  els.dedicationPreviewName.textContent = dedicationText;
  fitName(els.dedicationName, dedicationText);
  fitName(els.dedicationPreviewName, dedicationText);
}

function saveDedication() {
  const value = els.dedicationInput.value.trim();
  applyDedication(value);
  try { localStorage.setItem(DEDICATION_KEY, dedicationText); } catch (e) { /* 隐私模式下忽略 */ }
  closeDedicationEditor();
  showToast(value ? "这份心意，已刻上这棵树 ✦" : "已清空题字", 2600);
}

function openDedicationEditor() {
  els.dedicationInput.value = dedicationText;
  updateDedicationCount();
  fitName(els.dedicationPreviewName, dedicationText);
  els.dedicationEditor.classList.add("is-open");
  root.classList.add("panel-open");
  // 手机端收起底部魔法工坊抽屉，避免遮挡弹窗
  els.magicDock?.classList.remove("is-open");
  els.magicSheetScrim?.classList.remove("is-open");
  els.mobMore?.classList.remove("is-active");
  els.mobMore?.setAttribute("aria-expanded", "false");
  setTimeout(() => { els.dedicationInput.focus(); els.dedicationInput.setSelectionRange(999, 999); }, 260);
}
function closeDedicationEditor() {
  els.dedicationEditor.classList.remove("is-open");
  root.classList.remove("panel-open");
}
function updateDedicationCount() {
  const n = els.dedicationInput.value.length;
  els.dedicationCount.textContent = n + " 字";
}

els.dedicationEdit.addEventListener("click", (e) => { e.stopPropagation(); openDedicationEditor(); });
els.dedicationEditorClose.addEventListener("click", closeDedicationEditor);
els.dedicationEditorScrim.addEventListener("click", closeDedicationEditor);
els.dedicationEditorSave.addEventListener("click", saveDedication);
els.dedicationInput.addEventListener("input", () => {
  updateDedicationCount();
  fitName(els.dedicationPreviewName, els.dedicationInput.value);
  els.dedicationPreviewName.textContent = els.dedicationInput.value;
});
els.dedicationInput.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); saveDedication(); }
});
window.addEventListener("resize", () => {
  fitName(els.dedicationName, dedicationText);
  if (els.dedicationEditor.classList.contains("is-open")) fitName(els.dedicationPreviewName, els.dedicationInput.value);
});

// 初始化：读取本地保存的题字
(() => {
  let saved = "三镖客";
  try { saved = localStorage.getItem(DEDICATION_KEY) ?? "三镖客"; } catch (e) { /* 忽略 */ }
  applyDedication(saved);
})();

/* ============================================================
   二、加载手部模型
   ============================================================ */
function setStatus(text, kind = "") {
  els.loadStatusText.textContent = text;
  els.loadStatus.classList.toggle("is-ready", kind === "ready");
  els.loadStatus.classList.toggle("is-error", kind === "error");
}

async function loadHandModel() {
  setStatus("正在准备手势识别…");
  const opts = (delegate) => ({
    baseOptions: { modelAssetPath: "./hand_landmarker.task", delegate },
    numHands: 2,
    runningMode: "VIDEO",
    minHandDetectionConfidence: 0.45,
    minHandPresenceConfidence: 0.45,
    minTrackingConfidence: 0.42,
  });
  try {
    // 本地 WASM 目录；自动探测 SIMD 支持并加载对应文件
    const vision = await FilesetResolver.forVisionTasks("./vendor/mediapipe/wasm");
    try {
      handLandmarker = await HandLandmarker.createFromOptions(vision, opts("GPU"));
    } catch (e) {
      console.warn("GPU 推理不可用，回退 CPU", e);
      // GPU 失败后需要重新获取 wasm 文件集，否则 GPU 上下文可能已污染
      const visionCpu = await FilesetResolver.forVisionTasks("./vendor/mediapipe/wasm");
      handLandmarker = await HandLandmarker.createFromOptions(visionCpu, opts("CPU"));
    }
    modelOk = true;
    setStatus(
      isMobileViewport()
        ? "手势识别已就绪 · 点击开启手机前置手势捕捉"
        : "手势识别已就绪 · 点击开启摄像头",
      "ready"
    );
  } catch (err) {
    console.error("手势模型加载失败", err);
    modelOk = false;
    setStatus("手势模型加载失败 · 请刷新重试或使用漫游模式", "error");
    showToast("手势模型加载失败，请刷新页面重试", 4500);
  } finally {
    modelResolve?.(modelOk);
  }
}
loadHandModel();

/* ============================================================
   三、手势分类
   ============================================================ */
const CONNECTIONS = [
  [0,1],[1,2],[2,3],[3,4],
  [0,5],[5,6],[6,7],[7,8],
  [5,9],[9,10],[10,11],[11,12],
  [9,13],[13,14],[14,15],[15,16],
  [13,17],[17,18],[18,19],[19,20],[0,17],
];

function angleAt(a, b, c) {
  const v1x = a.x - b.x, v1y = a.y - b.y;
  const v2x = c.x - b.x, v2y = c.y - b.y;
  const m = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y) || 1e-6;
  return Math.acos(clamp((v1x * v2x + v1y * v2y) / m, -1, 1)) * 180 / Math.PI;
}

function classifyHand(lm, handIdx) {
  const wrist = lm[0];
  const scale = Math.max(dist2(wrist, lm[9]), 0.02);
  const fingers = [[5,6,8], [9,10,12], [13,14,16], [17,18,20]];
  let total = 0;
  const exts = [];
  for (const [mcp, pip, tip] of fingers) {
    // ① 角度法：mcp-pip-tip 夹角，越接近 180° 越直
    const deg = angleAt(lm[mcp], lm[pip], lm[tip]);
    const angleExt = clamp((deg - 60) / 82);            // 60°→0, 142°→1
    // ② 距离法：指尖到手腕 / 指根到手腕。伸直时比值明显 >1，弯曲时接近 1
    const mcpD = dist2(lm[mcp], wrist);
    const tipD = dist2(lm[tip], wrist);
    const distExt = clamp((tipD / (mcpD + 1e-6) - 1.08) / 0.55); // 1.08→0, 1.63→1
    // 融合：角度为主、距离为辅，互补两种失效姿态（侧对镜头 / 指向镜头）
    const e = clamp(angleExt * 0.7 + distExt * 0.3);
    exts.push(e);
    total += e;
  }
  const openness = total / 4;

  const idx = exts[0];
  const othersMax = Math.max(exts[1], exts[2], exts[3]);
  const othersAvg = (exts[1] + exts[2] + exts[3]) / 3;

  // 食指在 PIP 关节处的弯曲角：伸直约 165°
  const indexBend = angleAt(lm[5], lm[6], lm[8]);
  // 食指指尖相对其余三指尖的「伸出距离」——比 2D 角度更抗手掌侧转
  const tipD = [8, 12, 16, 20].map((i) => dist2(lm[i], wrist));
  const indexReach = tipD[0] / ((tipD[1] + tipD[2] + tipD[3]) / 3 + 1e-6);

  // —— 拇指状态：拇指尖(4)到小指根(17)的距离相对掌长，判断拇指是否张开 ——
  const thumbSpread = dist2(lm[4], lm[17]) / scale;
  const thumbOpen = thumbSpread > 0.95;

  // 捏合：拇指尖与食指尖贴近，**且其余手指不是全弯**（全弯=握拳，必须排除）
  // 这是修复「握拳被误判为捏合」的关键：握拳时拇指搭在食指上距离也很近，
  // 但握拳的三指 exts 都很低；真正的捏合/OK 其余三指是伸开的。
  const pinchRatio = dist2(lm[4], lm[8]) / scale;
  const fingersCurled = othersAvg < 0.34;   // 其余三指基本都弯着 → 视为握拳倾向
  const tHand = performance.now();
  const wasPinch = pinchStates[handIdx];
  // 严格进入 / 宽松保持；宽松保持超过 HYST_HOLD_MS 未再满足严格条件 → 强制过期
  const pinchStrict = pinchRatio < 0.38;
  let pinch = wasPinch ? pinchRatio < 0.55 : pinchStrict;
  if (pinchStrict) pinchSince[handIdx] = tHand;
  else if (wasPinch && tHand - pinchSince[handIdx] > HYST_HOLD_MS) pinch = false;
  if (fingersCurled) pinch = false;          // 握拳优先，绝不判为捏合
  pinchStates[handIdx] = pinch;

  // 指向（伸食指）：食指指尖明显比其余三指伸得更远，且食指关节够直。
  //   带迟滞防抖：进入严格、保持宽松。
  const wasPoint = pointStates[handIdx];
  const pointOk = indexBend > 145 && indexReach > 1.22 && idx > othersMax + 0.06;
  const pointKeep = indexBend > 132 && indexReach > 1.14 && idx > othersMax + 0.02;
  let point = wasPoint ? pointKeep : pointOk;
  if (pointOk) pointSince[handIdx] = tHand;
  else if (wasPoint && tHand - pointSince[handIdx] > HYST_HOLD_MS) point = false;
  pointStates[handIdx] = point;

  // 仅保留必要的手部特征，去掉已废弃的旋掌角计算以降低开销
  const cx = (lm[0].x + lm[5].x + lm[9].x + lm[13].x + lm[17].x) / 5;
  const cy = (lm[0].y + lm[5].y + lm[9].y + lm[13].y + lm[17].y) / 5;

  // —— 反剪刀手（食指+中指明显伸直且张开成 V，无名指+小指弯曲） ——
  const midBend = angleAt(lm[9], lm[10], lm[12]);
  const vTipSpread = dist2(lm[8], lm[12]) / scale;
  const ringPinkyCurled = exts[2] < 0.42 && exts[3] < 0.42;
  const peace =
    exts[0] > 0.64 &&
    exts[1] > 0.64 &&
    indexBend > 140 &&
    midBend > 140 &&
    ringPinkyCurled &&
    vTipSpread > 0.22 &&
    !pinch;

  // —— 单手竖大拇指 👍（许愿手势）：大拇指向上伸直为全手最高点，其余四指收拢弯曲 ——
  // 几何约束（全用 palm scale 归一化，同时兼容“标准横握拳 👍”与“正向竖掌 👍”）：
  // 1) 拇指 IP(3) 关节伸直，且方向偏竖直向上（抗 35°~45° 自然侧倾）
  // 2) 拇指尖(4) 显著高于食指根(5)/食指中关节(6)/四指尖与手腕(0)，即拇指明显突出于拳顶
  // 3) 其余四指均处于弯曲收拢态（排除五指张开、指向、反剪刀手）
  const thumbStraight = angleAt(lm[2], lm[3], lm[4]);
  const thumbUpDy = lm[2].y - lm[4].y; // y 向上减小，竖大拇指时 > 0
  const thumbUpDx = Math.abs(lm[4].x - lm[2].x);
  const highestOtherY = Math.min(lm[5].y, lm[6].y, lm[8].y, lm[12].y, lm[16].y, lm[20].y);
  const thumbAboveFist = (highestOtherY - lm[4].y) / scale;
  const thumbTipAboveWrist = (wrist.y - lm[4].y) / scale;
  const thumbLen = dist2(lm[4], lm[2]) / scale;
  const thumbAwayFromIndex = dist2(lm[4], lm[6]) / scale;
  const fourCurled =
    exts[0] < 0.46 &&
    exts[1] < 0.44 &&
    exts[2] < 0.44 &&
    exts[3] < 0.46 &&
    openness < 0.36;
  const thumbsUp =
    fourCurled &&
    !point &&
    !peace &&
    thumbStraight > 135 &&
    thumbLen > 0.42 &&
    thumbAwayFromIndex > 0.28 &&
    lm[4].y < lm[3].y &&
    thumbUpDy / scale > 0.34 &&
    thumbUpDy > thumbUpDx * 0.85 &&
    thumbAboveFist > 0.08 &&
    thumbTipAboveWrist > 0.45;

  // —— 抓取姿态（用于双手持续抓取放大照片）：五指收拢握抓或捏合，但排除竖大拇指 ——
  const grab = !thumbsUp && (pinch || openness < 0.44);

  return {
    openness, pinch, point, peace, thumbsUp, grab, indexBend, midBend, indexReach, exts, thumbOpen, pinchRatio, vTipSpread,
    palm: { x: cx, y: cy },
    pinchPoint: { x: (lm[4].x + lm[8].x) / 2, y: (lm[4].y + lm[8].y) / 2 },
    index: { x: lm[8].x, y: lm[8].y },
    midTip: { x: lm[12].x, y: lm[12].y },
    pip8: lm[6], mcp8: lm[5], dip8: lm[7], thumbTip: lm[4],
  };
}

/** 2D 线段相交/最近距离工具（用于判定双手食指是否交叉成 ✕） */
function segDist2D(a, b, c, d) {
  const cross = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const onSeg = (p, q, r) =>
    Math.min(p.x, r.x) - 1e-6 <= q.x && q.x <= Math.max(p.x, r.x) + 1e-6 &&
    Math.min(p.y, r.y) - 1e-6 <= q.y && q.y <= Math.max(p.y, r.y) + 1e-6;
  const d1 = cross(a, b, c), d2 = cross(a, b, d);
  const d3 = cross(c, d, a), d4 = cross(c, d, b);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
    return 0;
  }
  if (Math.abs(d1) < 1e-6 && onSeg(a, c, b)) return 0;
  if (Math.abs(d2) < 1e-6 && onSeg(a, d, b)) return 0;
  if (Math.abs(d3) < 1e-6 && onSeg(c, a, d)) return 0;
  if (Math.abs(d4) < 1e-6 && onSeg(c, b, d)) return 0;
  const ptSeg = (p, u, v) => {
    const vx = v.x - u.x, vy = v.y - u.y;
    const len2 = vx * vx + vy * vy || 1e-9;
    const t = clamp(((p.x - u.x) * vx + (p.y - u.y) * vy) / len2, 0, 1);
    return Math.hypot(p.x - (u.x + vx * t), p.y - (u.y + vy * t));
  };
  return Math.min(ptSeg(a, c, d), ptSeg(b, c, d), ptSeg(c, a, b), ptSeg(d, a, b));
}

/**
 * 专属画布「双手食指交叉（✕）」撤销手势几何判定（需 list.length === 2）：
 * 针对真实摄像头「前指遮挡后指」大幅放宽容错：
 * - 两手食指只需自然伸出即可（不再卡死中/无名/小指必须紧握成拳，仅排除双手完全五指摊开）
 * - 允许指节任意一处相交（使用 MCP lm[5] → TIP lm[8] 延长 15% 的指尖段），相交距离放宽至 0.42 * scale
 * - 两食指夹角放宽到 18° ~ 162°（包含正十字 90° 与自然斜叉 30°~60°）
 * - 任一指尖靠近另一食指中段（< 0.50 * scale）也视为有效交叉，解决 2D 透视下指尖微遮挡
 */
function isCrossedIndexUndo(list, hs) {
  if (list.length !== 2 || hs.length !== 2) return false;
  const lm0 = list[0], lm1 = list[1];
  const h0 = hs[0], h1 = hs[1];
  const scale = Math.max((dist2(lm0[0], lm0[9]) + dist2(lm1[0], lm1[9])) * 0.5, 0.025);

  // 排除两手都完全张开五指叠掌（但允许交叉时其余手指自然半弯/松弛）
  if (h0.openness > 0.72 && h1.openness > 0.72) return false;

  // 食指伸展判定（防遮挡折损：只要角度法或距离法达标，且中指未与食指同样高举）
  const indexReady = (lm, h) => {
    const idxLen = dist2(lm[5], lm[8]) / scale;
    const indexExtended = (h.exts[0] > 0.40 && h.indexBend > 108) || idxLen > 0.44;
    // 允许交叉瞬间其余三指略微松开，只排除整只手像打招呼一样全部摊直
    const othersNotAllFlat = (h.exts[1] + h.exts[2] + h.exts[3]) / 3 < 0.66;
    return indexExtended && othersNotAllFlat;
  };
  if (!indexReady(lm0, h0) || !indexReady(lm1, h1)) return false;

  // 把食指段略向指尖外延 15%，补偿遮挡时指尖略微内缩
  const a = lm0[5];
  const b = { x: lm0[8].x + (lm0[8].x - lm0[5].x) * 0.15, y: lm0[8].y + (lm0[8].y - lm0[5].y) * 0.15 };
  const c = lm1[5];
  const d = { x: lm1[8].x + (lm1[8].x - lm1[5].x) * 0.15, y: lm1[8].y + (lm1[8].y - lm1[5].y) * 0.15 };
  const v0x = lm0[8].x - a.x, v0y = lm0[8].y - a.y;
  const v1x = lm1[8].x - c.x, v1y = lm1[8].y - c.y;
  const len0 = Math.hypot(v0x, v0y);
  const len1 = Math.hypot(v1x, v1y);
  if (len0 < scale * 0.30 || len1 < scale * 0.30) return false;

  // 两根食指夹角在 18° ~ 162° 之间（排除平行并排举两根食指）
  const cosAng = Math.abs((v0x * v1x + v0y * v1y) / (len0 * len1));
  if (cosAng > Math.cos(18 * Math.PI / 180)) return false;

  // 线段直接相交（d=0）或 2D 透视略错开（<= 0.42 * scale）
  const segD = segDist2D(a, b, c, d);
  if (segD > scale * 0.42) return false;

  // 避免仅手背/指根凑近而指尖背向张开：食指中段（PIP~TIP）间距合理
  const mid0 = { x: (lm0[6].x + lm0[8].x) * 0.5, y: (lm0[6].y + lm0[8].y) * 0.5 };
  const mid1 = { x: (lm1[6].x + lm1[8].x) * 0.5, y: (lm1[6].y + lm1[8].y) * 0.5 };
  return dist2(mid0, mid1) < scale * 1.18;
}

/** 单手竖大拇指 👍 许愿手势判定（树态：至少一只手稳定竖大拇指，且未处于双手张开） */
function isThumbsUpWish(hs) {
  if (!hs || !hs.length) return false;
  // 若另一只手完全五指张开（准备做双手张开），不误触单手许愿
  if (hs.length === 2 && hs.some(h => h.openness > 0.65)) return false;
  return hs.some(h => h.thumbsUp);
}

/** 「双手张开」几何判定（树态：圣诞树打开旋转 + 照片依次环绕划过） */
function isBothHandsOpen(list, hs, prayerNow) {
  if (prayerNow || list.length !== 2 || hs.length !== 2) return false;
  const h0 = hs[0], h1 = hs[1];
  const open0 = h0.openness > 0.52 && !h0.peace;
  const open1 = h1.openness > 0.52 && !h1.peace;
  if (!open0 || !open1) return false;
  // 两掌心（landmark 9）间距 > 0.16
  const palmDist = dist2(list[0][9], list[1][9]);
  return palmDist > 0.16;
}

/** 「双手持续抓取」几何判定（树态：双手握抓或双捏合，持续拉近放大当前划过的照片） */
function isTwoHandsGrabbing(list, hs, prayerNow, bothOpenNow) {
  if (prayerNow || bothOpenNow || list.length !== 2 || hs.length !== 2) return false;
  const h0 = hs[0], h1 = hs[1];
  if (h0.peace || h1.peace) return false;
  return h0.grab && h1.grab;
}

function resetCanvasRightState() {
  canvasRightDrawActive = false;
  canvasRightLastDrawAt = 0;
  canvasRightDrawEnterAt = 0;
  canvasRightAnchorX = null;
  canvasRightAnchorY = null;
  canvasRightSmoothX = null;
  canvasRightSmoothY = null;
  gesture.canvasRightPresent = false;
  gesture.canvasRightMode = "none";
}

function resetCanvasLeftState() {
  leftAnchorX = null;
  leftAnchorY = null;
  leftAnchorT = 0;
  leftSwipeResetNeeded = false;
  leftPrevX = null;
  leftPrevY = null;
  leftPrevT = 0;
  gesture.canvasLeftPresent = false;
}

/**
 * 识别第 i 只手的「真实左右手」：
 * - MediaPipe HandLandmarker 在未水平翻转的前置摄像头原始帧中，对用户真实右手返回 "Right" 或 "Left"
 *   取决于 MediaPipe 内部镜像假设（Tasks Vision HandLandmarker 内部假设输入是镜像自拍视图，
 *   因此原始未镜像的前置视频中：用户举真实右手，画面在左侧 → MediaPipe 标为 "Right" 或 "Left"？
 *   注意！这是用户实测报错「摄像头是镜像的，所以我伸左手才能感应到」的根本原因！）。
 * - 第一性原理验证：
 *   MediaPipe HandLandmarker 文档明确说明：handedness assumes mirrored input (selfie camera)!
 *   当把未翻转的原始 <video> 直接送入 detectForVideo 时，前置摄像头原生帧其实是未翻转的：
 *   用户举真实右手 → 在未翻转视频中位于画面左侧(x < 0.5)，手掌朝镜头时拇指在右侧 → MediaPipe 按“镜像自拍假设”会把它识别为 "Right"！
 *   之前代码把 cat === "left" 映射成 "Right"、cat === "right" 映射成 "Left"，正好反了！所以用户伸左手（MediaPipe 判 "Left"）才被映射成 "Right" 才能感应到！
 * - 修正：
 *   1) 直接以 MediaPipe 对原始未翻转前置视频的真实物理映射为准：
 *      cat === "right" → 用户真实右手 ("Right")
 *      cat === "left"  → 用户真实左手 ("Left")
 *   2) 同时双保险校验：当两只手同时在画面中时，按镜像后屏幕坐标 mx = 1 - palmX，
 *      若两手都识别出相同类别或缺失，右侧(mx 更大)判为真实右手，左侧(mx 更小)判为真实左手。
 */
function resolveRealHandSides(results, list) {
  const rawHanded = results.handednesses || results.handedness || [];
  const sides = list.map((lm, i) => {
    const entry = Array.isArray(rawHanded[i]) ? rawHanded[i][0] : rawHanded[i];
    const cat = String(entry?.categoryName || entry?.displayName || "").toLowerCase();
    // MediaPipe HandLandmarker 假定输入已镜像；原始未翻转前置视频直接满足：
    // 真实右手 → categoryName === "Right"；真实左手 → categoryName === "Left"
    if (cat === "right") return "Right";
    if (cat === "left") return "Left";
    return "";
  });

  // 双手同侧冲突或缺失时，用镜像屏位置（mx = 1 - palmX，用户所见右侧为右手）纠偏
  const palmMx = list.map(lm => 1 - (lm[0].x + lm[5].x + lm[9].x + lm[13].x + lm[17].x) / 5);
  if (list.length === 2) {
    if (!sides[0] || !sides[1] || sides[0] === sides[1]) {
      const rightIdx = palmMx[0] >= palmMx[1] ? 0 : 1;
      sides[rightIdx] = "Right";
      sides[1 - rightIdx] = "Left";
    }
  } else if (list.length === 1 && !sides[0]) {
    // 单手缺失 handedness 时：按镜像屏水平位置判定（右侧为真实右手，左侧为真实左手）
    sides[0] = palmMx[0] >= 0.45 ? "Right" : "Left";
  }
  return sides;
}

/**
 * 专属画布左手四向滑动状态机：
 * 一划一切换（极低延迟、高灵敏度）：
 * - 向左滑：切上一个星光笔色
 * - 向右滑：切下一个星光笔色
 * - 向上滑：循环切换笔触大小（细 → 中 → 粗）
 * - 向下滑：快速撤销上一笔（与双手食指交叉 ✕ 共用撤销防连撤冷却）
 */
function updateCanvasLeftHandSwipe(list, hs, realSides, blocked, tNow) {
  if (gesture.sceneMode !== "canvas" || blocked || !list.length) {
    resetCanvasLeftState();
    return -1;
  }

  let leftIdx = -1;
  let bestMx = Infinity;
  for (let i = 0; i < list.length; i++) {
    if (realSides[i] !== "Left") continue;
    const mxPalm = 1 - hs[i].palm.x;
    if (mxPalm < bestMx) {
      bestMx = mxPalm;
      leftIdx = i;
    }
  }

  if (leftIdx < 0) {
    resetCanvasLeftState();
    return -1;
  }

  gesture.canvasLeftPresent = true;
  const h = hs[leftIdx];
  // 1) 左手正比反剪刀手准备退出画布时，不触发滑动
  // 2) 左手伸出食指并靠向右手（准备双手交叉 ✕ 撤销）或刚完成交叉撤销处于保护窗内时，不触发滑动
  const leftIndexLike =
    h.exts[0] > 0.44 && h.indexBend > 110 &&
    (h.exts[1] + h.exts[2] + h.exts[3]) / 3 < 0.62;
  const approachingCross =
    leftIndexLike &&
    list.length === 2 &&
    dist2(list[0][8], list[1][8]) < 0.30;
  if (h.peace || approachingCross || tNow < crossUndoSwipeGuardUntil) {
    leftAnchorX = null;
    leftAnchorY = null;
    leftAnchorT = 0;
    leftPrevX = null;
    leftPrevY = null;
    leftPrevT = 0;
    return leftIdx;
  }
  // 追踪左手掌心与食指根中点（比单指尖更稳，且摆动手掌/手指都能灵敏触发）
  const lm = list[leftIdx];
  const curX = 1 - (lm[9].x * 0.6 + lm[8].x * 0.4);
  const curY = lm[9].y * 0.6 + lm[8].y * 0.4;

  if (leftPrevX === null || leftPrevY === null) {
    leftPrevX = curX;
    leftPrevY = curY;
    leftPrevT = tNow;
    leftAnchorX = curX;
    leftAnchorY = curY;
    leftAnchorT = tNow;
    return leftIdx;
  }

  const dtStep = Math.max((tNow - leftPrevT) / 1000, 0.008);
  const vx = (curX - leftPrevX) / dtStep;
  const vy = (curY - leftPrevY) / dtStep;
  const instSpeed = Math.hypot(vx, vy);
  leftPrevX = curX;
  leftPrevY = curY;
  leftPrevT = tNow;

  // 刚触发完一次滑动：等待冷却结束且手部略微放慢/回停，保证真正「一划一切换」不连跳
  if (leftSwipeResetNeeded) {
    if (tNow >= leftCooldownUntil && instSpeed < 0.28) {
      leftSwipeResetNeeded = false;
      leftAnchorX = curX;
      leftAnchorY = curY;
      leftAnchorT = tNow;
    }
    return leftIdx;
  }

  if (tNow < leftCooldownUntil) {
    leftAnchorX = curX;
    leftAnchorY = curY;
    leftAnchorT = tNow;
    return leftIdx;
  }

  // 时间窗滑过或手部几乎静止时更新锚点，保证随时起手一划立刻触发
  if (leftAnchorX === null || instSpeed < 0.08) {
    leftAnchorX = curX;
    leftAnchorY = curY;
    leftAnchorT = tNow;
    return leftIdx;
  }
  if ((tNow - leftAnchorT) > LEFT_SWIPE_WINDOW_MS) {
    // 滑动窗口温和前移，保留当前起手势头而不直接吞掉快划位移
    leftAnchorX = lerp(leftAnchorX, curX, 0.5);
    leftAnchorY = lerp(leftAnchorY, curY, 0.5);
    leftAnchorT = tNow - LEFT_SWIPE_WINDOW_MS * 0.45;
  }

  const dx = curX - leftAnchorX;
  const dy = curY - leftAnchorY; // 向上滑时 dy < 0
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);
  const dtWin = Math.max((tNow - leftAnchorT) / 1000, 0.016);
  const avgVx = dx / dtWin;
  const avgVy = dy / dtWin;

  // 1) 向上滑动 → 切换笔触大小（一划一切换）
  if (dy <= -LEFT_SWIPE_MIN_DY && absDy > absDx * 1.15 && Math.abs(avgVy) >= LEFT_SWIPE_MIN_VEL) {
    const nextW = cycleWriteWidth(1);
    leftCooldownUntil = tNow + LEFT_SWIPE_COOLDOWN_MS;
    leftSwipeResetNeeded = true;
    gesture.canvasLeftSwipeDir = "up";
    gesture.canvasLeftSwipeAt = tNow;
    bus.emit("sfx:play", { type: "size-pick" });
    showToast(`左手上滑 · 笔触已切为「${nextW.name}」✦`, 1200);
    clearTimeout(leftFeedbackTimer);
    leftFeedbackTimer = setTimeout(() => { gesture.canvasLeftSwipeDir = ""; }, 750);
    return leftIdx;
  }

  // 2) 向下快滑 → 撤销上一笔（与双手食指交叉 ✕ 共享撤销冷却，防回手连撤；要求张手/半张手且非正在垂出画幅）
  //    安全锁：若右手正在捏合落墨写字，不响应左手下滑撤销（防左手顺手放下误撤当前正在写的笔画）
  if (
    dy >= LEFT_SWIPE_DOWN_MIN_DY &&
    absDy > absDx * 1.35 &&
    avgVy >= LEFT_SWIPE_DOWN_MIN_VEL &&
    curY < 0.88 &&
    h.openness > 0.30 &&
    !canvasRightDrawActive &&
    tNow >= crossUndoCooldownUntil
  ) {
    leftCooldownUntil = tNow + LEFT_SWIPE_UNDO_COOLDOWN_MS;
    crossUndoCooldownUntil = tNow + CROSS_UNDO_COOLDOWN_MS;
    leftSwipeResetNeeded = true;
    gesture.canvasLeftSwipeDir = "down";
    gesture.canvasLeftSwipeAt = tNow;
    gesture.canvasUndoAt = tNow;
    if (undoStroke()) {
      bus.emit("sfx:play", { type: "photo-release" });
      showToast("左手下滑 · 已撤销上一笔 ↺", 1250);
    } else {
      showToast("画布还没有可撤销的笔画", 1050);
    }
    clearTimeout(leftFeedbackTimer);
    leftFeedbackTimer = setTimeout(() => { gesture.canvasLeftSwipeDir = ""; }, 780);
    return leftIdx;
  }

  // 3) 左右滑动 → 切换星光笔色（一划一切换）
  if (absDx >= LEFT_SWIPE_MIN_DX && absDx > absDy * 1.15 && Math.abs(avgVx) >= LEFT_SWIPE_MIN_VEL) {
    const step = dx > 0 ? 1 : -1;
    const nextC = cycleWriteColor(step);
    leftCooldownUntil = tNow + LEFT_SWIPE_COOLDOWN_MS;
    leftSwipeResetNeeded = true;
    gesture.canvasLeftSwipeDir = dx > 0 ? "right" : "left";
    gesture.canvasLeftSwipeAt = tNow;
    bus.emit("sfx:play", { type: "color-pick" });
    showToast(`左手${dx > 0 ? "右" : "左"}滑 · 笔色已切为「${nextC.name}」✦`, 1200);
    clearTimeout(leftFeedbackTimer);
    leftFeedbackTimer = setTimeout(() => { gesture.canvasLeftSwipeDir = ""; }, 750);
    return leftIdx;
  }

  return leftIdx;
}

/**
 * 更新专属画布右手状态机（仅消费真实右手，彻底忽略真实左手）：
 * Apple Vision Pro 式「捏合落墨 / 松开移动」：
 * - 拇指+食指捏合（pinchRatio < 0.43，退出 > 0.57，且非握紧全拳）→ 'draw'（落墨写字）
 * - 松开捏合（无论伸 1 指、伸 2 指还是自然张手，只要未握紧全拳）→ 'move'（零死区平滑移动光标 + 悬停选色）
 * - 握紧全拳休息（四指全弯且非落墨态）→ 'none'（隐藏光标，避免放手休息乱飘）
 * - 起笔坐标锚定：捏合瞬间 65ms 内向松手前瞄准点柔和过渡，消除拇指靠向食指引起的起笔偏移小钩
 */
function updateCanvasRightHand(list, hs, realSides, twoHandSpecial, tNow) {
  if (gesture.sceneMode !== "canvas" || twoHandSpecial || !list.length) {
    resetCanvasRightState();
    return -1;
  }

  // 只查找真实右手（若有极罕见双右手误检，取更靠屏幕右侧的那只）
  let rightIdx = -1;
  let bestMx = -Infinity;
  for (let i = 0; i < list.length; i++) {
    if (realSides[i] !== "Right") continue;
    const mxPalm = 1 - hs[i].palm.x;
    if (mxPalm > bestMx) {
      bestMx = mxPalm;
      rightIdx = i;
    }
  }

  if (rightIdx < 0) {
    // 画面里只有真实左手 → 彻底忽略，不出光标、不落墨、不选色
    resetCanvasRightState();
    return -1;
  }

  const lm = list[rightIdx];
  const h = hs[rightIdx];
  const scale = Math.max(dist2(lm[0], lm[9]), 0.02);

  // 拇指尖(4)与食指尖(8)距离，及食指第一指节(7)到拇指尖(4)的辅助捏合距离（兼容指腹侧捏）
  const tipPinch = dist2(lm[4], lm[8]) / scale;
  const padPinch = dist2(lm[4], lm[7]) / scale;
  const pinchMetric = Math.min(tipPinch, padPinch * 1.12);

  // 区分「自然握笔捏合」与「握紧全拳休息」：
  // 握拳时食指 PIP 极度内折且中/无名/小指全部紧握；而真实捏合（不管是 OK 捏还是自然握笔半卷三指）
  // 只要满足「其余三指未全部紧握成实心拳」或「拇指与食指形成明显闭合环且食指尖未缩回掌心」即允许落墨。
  const othersAvg = (h.exts[1] + h.exts[2] + h.exts[3]) / 3;
  const indexTipToPalm = dist2(lm[8], lm[0]) / scale;
  const tightFist =
    h.exts[0] < 0.28 &&
    h.exts[1] < 0.26 &&
    h.exts[2] < 0.26 &&
    h.exts[3] < 0.26 &&
    indexTipToPalm < 1.15;

  // 捏合判定（宽迟滞带 + 105ms 释放防抖，彻底杜绝肌腱联动与中间死区）
  const pinchEnter = !tightFist && pinchMetric < CANVAS_PINCH_ENTER && (othersAvg > 0.20 || indexTipToPalm > 1.24);
  const pinchKeep = !tightFist && pinchMetric < CANVAS_PINCH_EXIT;

  if (!canvasRightDrawActive) {
    if (pinchEnter) {
      canvasRightDrawActive = true;
      canvasRightLastDrawAt = tNow;
      canvasRightDrawEnterAt = tNow;
      // 锁存落墨前一帧瞄准坐标，抑制捏合瞬间手指微收导致的起笔跳动
      canvasRightAnchorX = canvasRightSmoothX;
      canvasRightAnchorY = canvasRightSmoothY;
    }
  } else {
    if (pinchKeep) {
      canvasRightLastDrawAt = tNow;
    } else if (tightFist || tNow - canvasRightLastDrawAt >= CANVAS_PINCH_RELEASE_MS) {
      canvasRightDrawActive = false;
      canvasRightAnchorX = null;
      canvasRightAnchorY = null;
    }
  }

  // 握紧全拳且未处于落墨态 → 静默隐藏光标（方便休息或随时放手）
  if (!canvasRightDrawActive && tightFist) {
    canvasRightSmoothX = null;
    canvasRightSmoothY = null;
    canvasRightAnchorX = null;
    canvasRightAnchorY = null;
    gesture.canvasRightPresent = true;
    gesture.canvasRightMode = "none";
    return rightIdx;
  }

  // 笔尖坐标：
  // - 移动态用食指指尖 lm[8]（所指即所得）
  // - 落墨态用食指尖 75% + 拇指尖 25% 加权点（捏合时两指贴合，比单指尖更抗遮挡抖动，且几乎零跳变）
  const rawTrackX = canvasRightDrawActive
    ? clamp(1 - (lm[8].x * 0.75 + lm[4].x * 0.25), 0, 1)
    : clamp(1 - lm[8].x, 0, 1);
  const rawTrackY = canvasRightDrawActive
    ? clamp(lm[8].y * 0.75 + lm[4].y * 0.25, 0, 1)
    : clamp(lm[8].y, 0, 1);

  // 起笔 65ms 坐标锚定融合：只在小幅抖动（< 4% 屏宽）时贴合瞄准点；若用户一捏就快速划动，立刻放开跟手
  let targetX = rawTrackX;
  let targetY = rawTrackY;
  if (canvasRightDrawActive && canvasRightAnchorX !== null && canvasRightAnchorY !== null) {
    const dtEnter = tNow - canvasRightDrawEnterAt;
    const anchorShift = Math.hypot(rawTrackX - canvasRightAnchorX, rawTrackY - canvasRightAnchorY);
    if (dtEnter < CANVAS_PINCH_ANCHOR_MS && anchorShift < 0.042) {
      const blend = clamp(dtEnter / CANVAS_PINCH_ANCHOR_MS, 0, 1);
      targetX = lerp(canvasRightAnchorX, rawTrackX, blend * blend);
      targetY = lerp(canvasRightAnchorY, rawTrackY, blend * blend);
    } else {
      canvasRightAnchorX = null;
      canvasRightAnchorY = null;
    }
  }

  if (canvasRightSmoothX === null || canvasRightSmoothY === null) {
    canvasRightSmoothX = targetX;
    canvasRightSmoothY = targetY;
  } else {
    // 极低延迟自适应 EMA：静止微稳（0.48），一滑动立刻跟手（最高 0.88）
    const speed = Math.hypot(targetX - canvasRightSmoothX, targetY - canvasRightSmoothY);
    if (speed > 0.22) {
      canvasRightSmoothX = targetX;
      canvasRightSmoothY = targetY;
    } else {
      const alpha = clamp(0.48 + speed * 6.0, 0.48, 0.88);
      canvasRightSmoothX += (targetX - canvasRightSmoothX) * alpha;
      canvasRightSmoothY += (targetY - canvasRightSmoothY) * alpha;
    }
  }

  gesture.canvasRightPresent = true;
  gesture.canvasRightX = canvasRightSmoothX;
  gesture.canvasRightY = canvasRightSmoothY;
  gesture.canvasRightMode = canvasRightDrawActive ? "draw" : "move";
  return rightIdx;
}

function updateGesture(results) {
  const list = results.landmarks || [];
  currentLandmarks = list;
  currentRealSides = list.length ? resolveRealHandSides(results, list) : [];
  gesture.handCount = list.length;
  gesture.handPresent = list.length > 0;
  const tNow = now();

  if (list.length === 0) {
    smoothOpenness += (0 - smoothOpenness) * 0.34;
    smoothScale += (1 - smoothScale) * 0.24;
    gesture.openness = smoothOpenness;
    gesture.pinch = false;
    gesture.point = false;
    gesture.scale = smoothScale;
    gesture.spin = 0;
    gesture.bothOpen = false;
    gesture.bothOpenProgress = 0;
    gesture.twoHandGrab = false;
    gesture.peaceActive = false;
    gesture.peaceProgress = 0;
    gesture.prayerActive = false;
    gesture.canvasUndoActive = false;
    gesture.canvasUndoProgress = 0;
    peaceHoldStart = 0;
    prayerHoldStart = 0;
    crossUndoHoldStart = 0;
    crossUndoLastSeenAt = 0;
    crossUndoWaitRelease = false;
    pointStates[0] = pointStates[1] = false;
    pinchStates[0] = pinchStates[1] = false;
    pointSince[0] = pointSince[1] = 0;
    pinchSince[0] = pinchSince[1] = 0;
    gesture.pathActive = false;
    gesture.mode = "idle";
    resetCanvasRightState();
    resetCanvasLeftState();
    renderDebug("未检测到手\n把手伸到摄像头前试试");
    return list;
  }

  const hs = list.map((lm, i) => classifyHand(lm, i));
  for (let i = hs.length; i < 2; i++) { pinchStates[i] = false; pointStates[i] = false; }

  // 双手 & 特殊手势检测：
  // - 树态许愿：单手竖大拇指 👍（仅在圣诞树界面判定，防画布态误触发）
  // - 树态双手：双手张开 / 双手持续抓取
  // - 画布撤销：双手食指交叉（✕）
  // - 场景切换：树态任意手反剪刀手进画布；画布态仅左手反剪刀手返回圣诞树（与右手二指写字零冲突）
  const inCanvas = gesture.sceneMode === "canvas";
  const prayerGeom = gesture.sceneMode === "tree" && isThumbsUpWish(hs);
  const crossUndoRaw = inCanvas && isCrossedIndexUndo(list, hs);
  if (crossUndoRaw) crossUndoLastSeenAt = tNow;
  // 160ms 防遮挡掉帧宽容：交叉瞬间前指挡住后指造成 1~3 帧漏检时不立刻打断蓄力
  const crossUndoGeom =
    inCanvas &&
    (crossUndoRaw || (crossUndoLastSeenAt > 0 && (tNow - crossUndoLastSeenAt) < CROSS_UNDO_GRACE_MS));
  const bothOpenRaw = isBothHandsOpen(list, hs, prayerGeom);
  if (bothOpenRaw) lastBothOpenAt = tNow;
  const bothOpenGeom =
    bothOpenRaw ||
    (!prayerGeom && list.length >= 1 && hs.every(h => h.openness > 0.5 && !h.peace) && (tNow - lastBothOpenAt) < BOTH_OPEN_GRACE_MS);
  const twoHandGrabGeom = isTwoHandsGrabbing(list, hs, prayerGeom, bothOpenGeom);

  const peaceGeom = inCanvas
    ? (!crossUndoGeom && hs.some((h, i) => currentRealSides[i] === "Left" && h.peace))
    : (!prayerGeom && !bothOpenGeom && !twoHandGrabGeom && hs.some(h => h.peace));

  gesture.prayerActive = prayerGeom;
  gesture.bothOpen = bothOpenGeom;
  gesture.twoHandGrab = twoHandGrabGeom;
  gesture.peaceActive = peaceGeom;
  gesture.canvasUndoActive = crossUndoGeom;

  // 0) 画布双手食指交叉（✕）：保持 120ms（含 160ms 防遮挡掉帧宽容）撤销上一笔（解开交叉前不连撤）
  if (crossUndoGeom) {
    if (!crossUndoWaitRelease && tNow >= crossUndoCooldownUntil) {
      if (!crossUndoHoldStart) crossUndoHoldStart = tNow;
      const held = tNow - crossUndoHoldStart;
      gesture.canvasUndoProgress = clamp(held / CROSS_UNDO_HOLD_MS, 0, 1);
      if (held >= CROSS_UNDO_HOLD_MS) {
        crossUndoHoldStart = 0;
        gesture.canvasUndoProgress = 0;
        crossUndoWaitRelease = true;
        crossUndoCooldownUntil = tNow + CROSS_UNDO_COOLDOWN_MS;
        crossUndoSwipeGuardUntil = tNow + CROSS_UNDO_SWIPE_GUARD_MS;
        gesture.canvasUndoAt = tNow;
        if (undoStroke()) {
          bus.emit("sfx:play", { type: "photo-release" });
          showToast("双手食指交叉 ✕ · 已撤销上一笔 ↺", 1300);
        } else {
          showToast("画布还没有可撤销的笔画", 1100);
        }
      }
    } else {
      gesture.canvasUndoProgress = 0;
    }
  } else {
    crossUndoHoldStart = 0;
    crossUndoLastSeenAt = 0;
    crossUndoWaitRelease = false;
    gesture.canvasUndoProgress = 0;
  }

  // 1) 单手竖大拇指 👍：仅在圣诞树界面且未转场/未祈愿时检测，稳定 280ms 触发 2.0s 祈愿过渡
  if (
    prayerGeom &&
    gesture.sceneMode === "tree" &&
    gesture.wishPhase === "idle" &&
    tNow >= prayerCooldownUntil
  ) {
    if (!prayerHoldStart) prayerHoldStart = tNow;
    if (tNow - prayerHoldStart >= PRAYER_HOLD_MS) {
      prayerHoldStart = 0;
      startPrayerWishFlow();
    }
  } else {
    prayerHoldStart = 0;
  }

  // 2) 反剪刀手：保持 320ms 触发圣诞树 <-> 专属手势写字画布飞旋切换
  const canSwitchScene =
    (gesture.sceneMode === "tree" || gesture.sceneMode === "canvas") &&
    gesture.wishPhase === "idle" &&
    tNow >= peaceCooldownUntil;
  if (peaceGeom && canSwitchScene) {
    if (!peaceHoldStart) peaceHoldStart = tNow;
    const held = tNow - peaceHoldStart;
    gesture.peaceProgress = clamp(held / PEACE_HOLD_MS, 0, 1);
    if (held >= PEACE_HOLD_MS) {
      peaceHoldStart = 0;
      gesture.peaceProgress = 0;
      peaceCooldownUntil = tNow + PEACE_COOLDOWN_MS;
      if (gesture.sceneMode === "tree") {
        startTransitionToCanvas();
      } else if (gesture.sceneMode === "canvas") {
        startTransitionToTree();
      }
    }
  } else {
    peaceHoldStart = 0;
    gesture.peaceProgress = 0;
  }

  // 高响应张合度与缩放（降低延迟）
  const rawOpenness = hs.reduce((s, h) => s + h.openness, 0) / hs.length;
  smoothOpenness += (rawOpenness - smoothOpenness) * 0.56;
  gesture.openness = smoothOpenness;
  gesture.bothOpenProgress = bothOpenGeom ? 1 : 0;

  // 已彻底取消旋掌转动
  gesture.spin = 0;

  const specialLock = prayerGeom || peaceGeom;
  gesture.pinch = !specialLock && !bothOpenGeom && hs.some(h => h.pinch);
  gesture.point = !specialLock && !bothOpenGeom && !twoHandGrabGeom && hs.some(h => h.point);

  // 主导手：优先真实右手，其次正在指向或捏合的
  let pointerIdx = currentRealSides.indexOf("Right");
  if (pointerIdx < 0) pointerIdx = hs.findIndex(h => h.point);
  if (pointerIdx < 0) pointerIdx = hs.findIndex(h => h.pinch);
  if (pointerIdx < 0) pointerIdx = 0;
  leadHandIdx = pointerIdx;
  const pointer = hs[pointerIdx] || hs[0];
  const pincer = hs.find(h => h.pinch) || pointer;

  // 镜像到用户看到的画面
  const mx = (p) => 1 - p.x;
  gesture.indexX = mx(pointer.index);
  gesture.indexY = pointer.index.y;
  gesture.pointX = mx(pointer.index);
  gesture.pointY = pointer.index.y;
  gesture.pinchX = mx(pincer.pinchPoint);
  gesture.pinchY = pincer.pinchPoint.y;
  gesture.palmX = mx(pointer.palm);
  gesture.palmY = pointer.palm.y;

  if (twoHandGrabGeom) {
    gesture.twoHandGrabX = (mx(hs[0].palm) + mx(hs[1].palm)) * 0.5;
    gesture.twoHandGrabY = (hs[0].palm.y + hs[1].palm.y) * 0.5;
  }

  // 双手：手掌间距 → 整体缩放；单手：张合度 → 轻微缩放（高响应平滑）
  let rawScale;
  if (hs.length >= 2) {
    const span = dist2(hs[0].palm, hs[1].palm);
    rawScale = lerp(0.76, 1.56, smoothstep(0.14, 0.68, span));
  } else {
    rawScale = 0.85 + 0.32 * gesture.openness;
  }
  smoothScale += (rawScale - smoothScale) * 0.36;
  gesture.scale = smoothScale;

  // 保留数据结构但不向树上方绘制任何拖尾
  gesture.palmPath.length = 0;
  gesture.pathActive = false;

  // 专属画布双手分工更新：
  // - 真实右手：拇指+食指捏合（👌）落墨写字，松开平滑移动光标，握紧拳休息隐藏
  // - 真实左手：左右滑切颜色，上滑切笔触大小，下滑快速撤销；左手反剪刀手返回圣诞树
  // - 双手食指交叉（✕）：撤销上一笔（含 160ms 防遮挡掉帧宽容），期间屏蔽左右手画笔与切色防误触
  const canvasBlocked = prayerGeom || peaceGeom || crossUndoGeom;
  const canvasRightIdx = updateCanvasRightHand(list, hs, currentRealSides, canvasBlocked, tNow);
  const canvasLeftIdx = updateCanvasLeftHandSwipe(list, hs, currentRealSides, canvasBlocked, tNow);

  // 模式优先级：竖大拇指许愿 > 反剪刀手 > 双手持续抓取 > 双手张开 > 握拳/张开
  gesture.mode = prayerGeom ? "prayer"
    : peaceGeom ? "peace"
    : twoHandGrabGeom ? "two-hand-grab"
    : bothOpenGeom ? "both-open"
    : gesture.openness < 0.34 ? "fist"
    : "open";

  if (debugOn) {
    const fmt = (h, i) => `手${i}(${currentRealSides[i] === "Right" ? "真右" : "真左"}) 指[${h.exts.map(e => e.toFixed(2)).join(" ")}] ` +
      `👍${h.thumbsUp ? "✓" : "✗"} ✌${h.peace ? "✓" : "✗"} 抓${h.grab ? "✓" : "✗"} 张${h.openness.toFixed(2)}`;
    const lines = hs.map(fmt);
    const span9 = list.length === 2 ? dist2(list[0][9], list[1][9]).toFixed(2) : "-";
    lines.push(`→ 场景 ${gesture.sceneMode}  模式 ${gesture.mode}  祈愿 ${gesture.wishPhase}  交叉撤销 ${crossUndoGeom ? "✓" : "✗"}`);
    lines.push(`画布右手:${gesture.canvasRightPresent ? gesture.canvasRightMode : "none"}(idx=${canvasRightIdx})  左手:${gesture.canvasLeftPresent ? (gesture.canvasLeftSwipeDir || "ready") : "none"}(idx=${canvasLeftIdx})  双距${span9}`);
    renderDebug(lines.join("\n"));
  }

  return list;
}

/* ============================================================
   四、2D 绘制：手部骨架 + 手掌轨迹
   ============================================================ */
function drawOverlay(landmarksList) {
  const w = els.overlay.width, h = els.overlay.height;
  overlayCtx.clearRect(0, 0, w, h);
  const inCanvas = gesture.sceneMode === "canvas";
  const defaultAccent = gesture.twoHandGrab
    ? "#ffe6a8"
    : gesture.peaceActive
      ? "#9de6ff"
      : gesture.bothOpen
        ? "#bfe9d3"
        : "#f0d9a6";

  landmarksList.forEach((lm, hi) => {
    const isRealRight = currentRealSides[hi] === "Right";
    const isLeftInCanvas = inCanvas && !isRealRight;
    const leftSwiped = isLeftInCanvas && (now() - gesture.canvasLeftSwipeAt < 420);
    const strokeCol = isLeftInCanvas
      ? (leftSwiped ? "#88e2ff" : "rgba(155, 224, 255, 0.72)")
      : (inCanvas ? (gesture.canvasRightMode === "draw" ? "#ffe39c" : "#f7d996") : defaultAccent);
    const jointCol = isLeftInCanvas
      ? (leftSwiped ? "rgba(180, 240, 255, 0.98)" : "rgba(175, 228, 255, 0.78)")
      : (inCanvas ? "rgba(255, 236, 186, 0.96)" : "rgba(255,232,184,0.9)");

    overlayCtx.strokeStyle = strokeCol;
    overlayCtx.globalAlpha = isLeftInCanvas ? (leftSwiped ? 0.96 : 0.78) : 0.9;
    overlayCtx.lineWidth = Math.max(2, w / 420);
    overlayCtx.lineCap = "round";
    for (const [a, b] of CONNECTIONS) {
      overlayCtx.beginPath();
      overlayCtx.moveTo(lm[a].x * w, lm[a].y * h);
      overlayCtx.lineTo(lm[b].x * w, lm[b].y * h);
      overlayCtx.stroke();
    }
    for (const p of lm) {
      overlayCtx.beginPath();
      overlayCtx.arc(p.x * w, p.y * h, Math.max(2.4, w / 340), 0, Math.PI * 2);
      overlayCtx.fillStyle = jointCol;
      overlayCtx.fill();
    }
    // 落墨/撤销/抓图高亮圈（画布模式对右手捏合落墨或双手食指交叉画金/粉光环，树态对双手持续抓取画金环）
    const showDrawRing = inCanvas
      ? (gesture.canvasUndoActive || (isRealRight && gesture.canvasRightMode === "draw"))
      : gesture.twoHandGrab;
    if (showDrawRing) {
      const usePinchCenter = !gesture.canvasUndoActive;
      const x = (usePinchCenter ? (lm[4].x + lm[8].x) / 2 : lm[8].x) * w;
      const y = (usePinchCenter ? (lm[4].y + lm[8].y) / 2 : lm[8].y) * h;
      overlayCtx.beginPath();
      overlayCtx.arc(x, y, 18, 0, Math.PI * 2);
      overlayCtx.strokeStyle = gesture.canvasUndoActive ? "rgba(255,156,196,0.95)" : "rgba(255,226,160,0.95)";
      overlayCtx.lineWidth = 2.2;
      overlayCtx.stroke();
    }
    overlayCtx.globalAlpha = 1;
  });
}

function resizeTrail() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  els.trail.width = Math.floor(window.innerWidth * dpr);
  els.trail.height = Math.floor(window.innerHeight * dpr);
  els.trail.style.width = window.innerWidth + "px";
  els.trail.style.height = window.innerHeight + "px";
  trailCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener("resize", resizeTrail);
resizeTrail();

// 圣诞树上方绝不绘制挡树的手掌圆点、骨架连线、追踪框或全屏拖尾：#trail-canvas 保持完全清空与隐藏
function drawTrail() {
  const W = window.innerWidth, H = window.innerHeight;
  trailCtx.clearRect(0, 0, W, H);
}

/* ============================================================
   五、UI 状态更新
   ============================================================ */
function updateHUD() {
  const grabbedRec = gesture.grabbedPhotoId !== null ? photos.find(p => p.id === gesture.grabbedPhotoId) : null;
  let label;

  if (gesture.sceneMode === "transition-to-canvas") {
    label = ["飞旋 · 切换中", "星光圣诞树加速自旋，正步入写字画布…", clamp(gesture.transitionEnergy, 0.25, 1)];
  } else if (gesture.sceneMode === "transition-to-tree") {
    label = ["回旋 · 返回中", "画作已保留，圣诞树正凝聚归来…", clamp(1 - gesture.transitionEnergy, 0.25, 1)];
  } else if (gesture.sceneMode === "canvas") {
    if (gesture.peaceActive) {
      label = ["左手反剪刀手 · 返回圣诞树", "保持片刻，平滑回到圣诞树", clamp(0.2 + gesture.peaceProgress * 0.8, 0.2, 1)];
    } else if (gesture.canvasUndoActive) {
      label = ["双手食指交叉 ✕ · 撤销", "保持片刻即可撤销上一笔", clamp(0.25 + gesture.canvasUndoProgress * 0.75, 0.25, 1)];
    } else if (gesture.canvasLeftSwipeDir) {
      const dirText =
        gesture.canvasLeftSwipeDir === "up"
          ? "上滑切笔触大小"
          : gesture.canvasLeftSwipeDir === "down"
            ? "下滑已撤销上一笔"
            : gesture.canvasLeftSwipeDir === "right"
              ? "右滑切下一色"
              : "左滑切上一色";
      label = [`左手 · ${dirText}`, "一划即响应 · 右手随时捏合继续书写", 0.92];
    } else if (gesture.canvasRightPresent && gesture.canvasRightMode === "draw") {
      label = ["右手捏合 · 落墨中", "松开即抬笔 · 双指交叉或左手下滑撤销", 1];
    } else if (gesture.canvasRightPresent && gesture.canvasRightMode === "move") {
      label = ["右手松开 · 移动光标", "拇指+食指捏合落墨 · 双指交叉/左手下滑撤销 · 左手反剪刀返回", 0.58];
    } else {
      label = ["星光写字画布", "右手捏合写字 / 松开移位 · 双指交叉或左手下滑撤销 · 左手反剪刀返回", 0.3];
    }
  } else if (gesture.wishPhase === "charging") {
    label = ["竖大拇指 · 祈愿", "心愿凝聚中，2 秒后绽放祝福语…", clamp(gesture.prayerProgress, 0.1, 1)];
  } else if (gesture.wishPhase === "showing") {
    label = ["星光祝福", "愿这一句温柔，落在你的冬夜里", 1];
  } else {
    label = {
      idle: ["等待手势", "双手张开旋转划过照片 · 双手抓取放大 · 反剪刀手进画布 · 竖大拇指祈愿", 0.15],
      fist: ["等待手势", "双手张开旋转划过照片 · 双手抓取放大 · 反剪刀手进画布 · 竖大拇指祈愿", 0.18],
      open: ["单手张开 · 绽放", "双手同时张开，圣诞树将旋转并让照片依次划过眼前", gesture.openness],
      "both-open": ["双手张开 · 照片巡游", "圣诞树已打开旋转，照片依次划过 · 双手持续抓取即可放大眼前照片", 0.92],
      "two-hand-grab": grabbedRec
        ? ["双手抓取 · 赏图", `正放大「${grabbedRec.caption || "圣诞回忆"}」· 持续握持欣赏，松开回树`, 1]
        : ["双手抓取 · 放大照片", "保持双手抓取，立刻拉近放大眼前划过的照片", 0.95],
      peace: ["反剪刀手 · 进入画布", "保持片刻，圣诞树飞旋进入专属写字画布", clamp(0.2 + gesture.peaceProgress * 0.8, 0.2, 1)],
      prayer: ["竖大拇指 · 祈愿", "保持竖大拇指，2 秒光环汇聚后绽放祝福", 0.9],
    }[gesture.mode] || ["等待手势", "", 0.2];
  }

  els.gestureTitle.textContent = label[0];
  els.gestureSub.textContent = label[1];
  els.gestureMeter.style.transform = `scaleX(${clamp(label[2], 0.08, 1)})`;

  const dockMode = gesture.wishPhase !== "idle" ? "prayer" : gesture.mode;
  els.gestureDock.querySelectorAll(".gesture-item").forEach(item => {
    item.classList.toggle("is-active", item.dataset.gesture === dockMode);
  });

  // 右下角镜头捕捉小窗实时状态：视频流开启后隐藏等待占位，追踪状态随检测联动
  const handCountText = gesture.handCount + " / 2";
  if (els.handCount.textContent !== handCountText) els.handCount.textContent = handCountText;
  const trackingActive = gesture.sceneMode === "canvas"
    ? (gesture.canvasRightPresent || gesture.canvasLeftPresent)
    : gesture.handPresent;
  els.cameraPanel.classList.toggle("is-tracking", trackingActive);
  els.cameraPanel.classList.toggle("is-live", !!stream);
  els.videoPlaceholder.style.opacity = stream ? "0" : "1";
}

/* ============================================================
   六、照片查看器常量
   ============================================================ */
const VIEWER_SHOW_MS = 3000;   // 大图展示多久后自动关闭

/* ============================================================
   六·四、双场景飞旋转场（圣诞树 <-> 专属手势写字画布）
   ============================================================ */
function syncSceneClasses() {
  const m = gesture.sceneMode;
  const inCanvas = m === "canvas";
  const inTrans = m === "transition-to-canvas" || m === "transition-to-tree";
  root.classList.toggle("is-canvas-mode", inCanvas);
  root.classList.toggle("is-transitioning", inTrans);
  if (els.writeStage) {
    els.writeStage.setAttribute("aria-hidden", String(!inCanvas));
  }
  if (!inCanvas) {
    crossUndoHoldStart = 0;
    crossUndoLastSeenAt = 0;
    crossUndoWaitRelease = false;
    gesture.canvasUndoActive = false;
    gesture.canvasUndoProgress = 0;
    resetCanvasRightState();
    resetCanvasLeftState();
  }
}
bus.on("scene:mode-change", syncSceneClasses);

function cancelSceneTransition() {
  if (sceneTransRaf !== null) {
    cancelAnimationFrame(sceneTransRaf);
    sceneTransRaf = null;
  }
}

/** 圣诞树加速飞速旋转（三次缓入至 ~15 rad/s）→ 末尾 35% 平滑淡出 → 切入写字画布 */
function startTransitionToCanvas() {
  if (gesture.sceneMode !== "tree") return;
  if (gesture.wishPhase !== "idle") cancelPrayerFlow();
  if (gesture.grabbedPhotoId !== null) clearGrabbedPhoto();
  closeMemory();
  closeDedicationEditor();
  closeViewer(true);

  cancelSceneTransition();
  setSceneMode("transition-to-canvas");
  gesture.transitionSpinBoost = 0;
  gesture.transitionFade = 1;
  gesture.transitionEnergy = 0;
  bus.emit("sfx:play", { type: "spin-warp" });
  updateHUD();

  const t0 = performance.now();
  function step(t) {
    const p = clamp((t - t0) / TRANSITION_TO_CANVAS_MS, 0, 1);
    // 三次缓入飙升旋转速度至 ~15 rad/s
    const easeIn3 = p * p * p;
    gesture.transitionSpinBoost = TRANSITION_MAX_SPIN * easeIn3;
    gesture.transitionEnergy = smoothstep(0.08, 0.85, p);

    // 最后 35% 时段（p: 0.65 -> 1.0）树体平滑淡出
    if (p >= 0.65) {
      const fp = clamp((p - 0.65) / 0.35, 0, 1);
      gesture.transitionFade = 1 - fp * fp * (3 - 2 * fp);
    } else {
      gesture.transitionFade = 1;
    }

    if (p < 1) {
      sceneTransRaf = requestAnimationFrame(step);
    } else {
      sceneTransRaf = null;
      gesture.transitionSpinBoost = 0;
      gesture.transitionEnergy = 0;
      gesture.transitionFade = 0;
      setSceneMode("canvas");
      updateHUD();
      showToast("已进入星光写字画布 · 右手捏合写字/松开移位，双指交叉或左手下滑撤销，左手反剪刀返回 ✦", 3400);
    }
  }
  sceneTransRaf = requestAnimationFrame(step);
}

/** 写字画布平滑淡出（保留画作）→ 圣诞树从高速旋转平滑减速回归 */
function startTransitionToTree() {
  if (gesture.sceneMode !== "canvas") return;
  cancelSceneTransition();
  setSceneMode("transition-to-tree");
  gesture.transitionSpinBoost = TRANSITION_MAX_SPIN * 0.72;
  gesture.transitionFade = 0;
  gesture.transitionEnergy = 0.75;
  bus.emit("sfx:play", { type: "spin-return" });
  updateHUD();

  const t0 = performance.now();
  function step(t) {
    const p = clamp((t - t0) / TRANSITION_TO_TREE_MS, 0, 1);
    // 三次缓出：从高速旋转平滑减速归零
    const inv = 1 - p;
    const easeOut3 = inv * inv * inv;
    gesture.transitionSpinBoost = TRANSITION_MAX_SPIN * 0.72 * easeOut3;
    gesture.transitionEnergy = 0.75 * easeOut3;
    gesture.transitionFade = smoothstep(0.05, 0.85, p);

    if (p < 1) {
      sceneTransRaf = requestAnimationFrame(step);
    } else {
      sceneTransRaf = null;
      gesture.transitionSpinBoost = 0;
      gesture.transitionEnergy = 0;
      gesture.transitionFade = 1;
      setSceneMode("tree");
      updateHUD();
      showToast("已回到圣诞树 · 画布作品已保留 ✦", 2000);
    }
  }
  sceneTransRaf = requestAnimationFrame(step);
}

/* ============================================================
   六·五、单手竖大拇指 👍 祈愿 —— 精准 2.0 秒光环凝聚过渡 → 绽放祝福语
   ============================================================ */
// 小众、简洁、克制的高级短句（中文 + 一句英文落款）
const WISHES = [
  ["愿你所念，皆有回响", "may it echo back"],
  ["山高水长，后会有期", "until we meet again"],
  ["愿你被这世界温柔以待", "be gentle with you"],
  ["所爱隔山海，山海皆可平", "love can move mountains"],
  ["万物皆有裂痕，那是光照进来的地方", "the light gets in"],
  ["且将新火试新茶，诗酒趁年华", "while we still can"],
  ["愿你的孤独，都有星光作伴", "stars keep you company"],
  ["慢慢来，好戏都在烟火里", "good things take time"],
  ["你奔赴山海，我守着星光", "i keep the lights"],
  ["人间值得，你也值得", "you are worth it too"],
  ["愿风雪之后，皆是坦途", "smooth roads ahead"],
  ["把日子过成诗，把心事酿成酒", "live it like a poem"],
  ["星河滚烫，你是人间理想", "you are the ideal"],
  ["愿你历尽千帆，归来仍是少年", "stay young at heart"],
  ["所有相遇，都是久别重逢", "a long awaited reunion"],
  ["心有猛虎，细嗅蔷薇", "in the quiet, strength"],
  ["愿你手中有光，眼里有海", "light in hand, sea in eyes"],
  ["岁月悠长，星光为伴", "spanned by starlight"],
  ["若你决定灿烂，山无遮海无拦", "go, and be brilliant"],
  ["此去经年，愿你平安喜乐", "peace be with you"],
];

const PRAYER_ARC_LEN = 2 * Math.PI * 74; // r=74 圆周长约 465

function setPrayerOverlayProgress(p) {
  if (!els.prayerTransition) return;
  const clamped = clamp(p, 0, 1);
  els.prayerTransition.style.setProperty("--prayer-p", clamped.toFixed(4));
  if (els.prayerArc) {
    els.prayerArc.style.strokeDasharray = String(PRAYER_ARC_LEN);
    els.prayerArc.style.strokeDashoffset = String(PRAYER_ARC_LEN * (1 - clamped));
  }
  if (els.prayerLabel) {
    els.prayerLabel.textContent = clamped < 0.65 ? "心愿凝聚中…" : "星光绽放…";
  }
}

function cancelPrayerFlow() {
  if (prayerTimerRaf !== null) {
    cancelAnimationFrame(prayerTimerRaf);
    prayerTimerRaf = null;
  }
  if (wishShowTimer) { clearTimeout(wishShowTimer); wishShowTimer = null; }
  if (wishHideTimer) { clearTimeout(wishHideTimer); wishHideTimer = null; }
  els.prayerTransition?.classList.remove("is-active");
  els.wishQuote?.classList.remove("is-visible");
  wishAnimating = false;
  gesture.wishPhase = "idle";
  gesture.wishActive = false;
  gesture.prayerProgress = 0;
}

/** 触发「竖大拇指 👍」祈愿：0~2000ms 金色星芒汇聚 → 满 2000ms 绽放祝福语 */
function startPrayerWishFlow() {
  if (gesture.sceneMode !== "tree" || gesture.wishPhase !== "idle" || wishAnimating) return;
  if (gesture.grabbedPhotoId !== null) clearGrabbedPhoto();

  gesture.wishPhase = "charging";
  gesture.wishActive = false;
  gesture.prayerProgress = 0;
  setPrayerOverlayProgress(0);
  els.prayerTransition?.classList.add("is-active");
  bus.emit("sfx:play", { type: "prayer-charge" });
  updateHUD();

  const t0 = performance.now();
  function tickPrayer(t) {
    if (gesture.wishPhase !== "charging") return;
    const elapsed = t - t0;
    const p = clamp(elapsed / PRAYER_TRANSITION_MS, 0, 1);
    gesture.prayerProgress = p;
    setPrayerOverlayProgress(p);

    if (elapsed < PRAYER_TRANSITION_MS) {
      prayerTimerRaf = requestAnimationFrame(tickPrayer);
    } else {
      prayerTimerRaf = null;
      els.prayerTransition?.classList.remove("is-active");
      gesture.prayerProgress = 1;
      showWishQuote();
    }
  }
  prayerTimerRaf = requestAnimationFrame(tickPrayer);
}

function showWishQuote() {
  if (wishAnimating) return;
  let i = Math.floor(Math.random() * WISHES.length);
  if (i === lastWishIndex) i = (i + 1) % WISHES.length;  // 避免连续重复
  lastWishIndex = i;
  const [zh, en] = WISHES[i];
  els.wishQuoteText.textContent = zh;
  els.wishQuoteEn.textContent = en;
  wishAnimating = true;
  gesture.wishPhase = "showing";
  gesture.wishActive = true;         // 粒子隐去，让文案成为主角
  bus.emit("sfx:play", { type: "prayer-bloom" });
  updateHUD();

  const q = els.wishQuote;
  const text = els.wishQuoteText;
  const enEl = els.wishQuoteEn;
  const orn = q.querySelector(".wish-quote__ornament");
  [q, text, enEl, orn].forEach(el => { el.getAnimations().forEach(a => a.cancel()); });

  q.classList.add("is-visible");
  const ease = "cubic-bezier(0.16,1,0.3,1)";
  q.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, easing: ease, fill: "forwards" });
  orn.animate([
    { opacity: 0, transform: "scaleX(0.4)" },
    { opacity: 1, transform: "scaleX(1)" },
  ], { duration: 900, delay: 120, easing: ease, fill: "forwards" });
  text.animate([
    { opacity: 0, transform: "translateY(22px)", filter: "blur(12px)", letterSpacing: "0.32em" },
    { opacity: 1, transform: "translateY(0)", filter: "blur(0)", letterSpacing: "0.16em" },
  ], { duration: 1100, delay: 180, easing: ease, fill: "forwards" });
  enEl.animate([
    { opacity: 0, transform: "translateY(10px)" },
    { opacity: 1, transform: "translateY(0)" },
  ], { duration: 800, delay: 560, easing: ease, fill: "forwards" });

  wishShowTimer = setTimeout(() => {
    wishShowTimer = null;
    q.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 900, easing: "ease-in", fill: "forwards" });
    text.animate([
      { opacity: 1, transform: "translateY(0)", filter: "blur(0)" },
      { opacity: 0, transform: "translateY(-18px)", filter: "blur(10px)" },
    ], { duration: 900, easing: "ease-in", fill: "forwards" });
    wishHideTimer = setTimeout(() => {
      wishHideTimer = null;
      q.classList.remove("is-visible");
      wishAnimating = false;
      gesture.wishActive = false;    // 文案收起，粒子平滑恢复
      gesture.wishPhase = "idle";
      gesture.prayerProgress = 0;
      prayerCooldownUntil = performance.now() + PRAYER_COOLDOWN_MS;
      updateHUD();
    }, 900);
  }, PRAYER_SHOW_MS);
}

/* ============================================================
   七、大图查看器（每张照片不同的过渡动效）
   ============================================================ */
const VIEWER_ENTRANCES = [
  (el) => el.animate([
    { opacity: 0, transform: "translateY(60px) scale(0.6) rotate(-8deg)", filter: "blur(14px)" },
    { opacity: 1, transform: "translateY(0) scale(1) rotate(0)", filter: "blur(0)" },
  ], { duration: 900, easing: "cubic-bezier(0.16,1,0.3,1)", fill: "forwards" }),
  (el) => el.animate([
    { opacity: 0, transform: "perspective(1200px) rotateY(90deg) scale(0.8)" },
    { opacity: 1, transform: "perspective(1200px) rotateY(0) scale(1)" },
  ], { duration: 950, easing: "cubic-bezier(0.22,1,0.36,1)", fill: "forwards" }),
  (el) => el.animate([
    { opacity: 0, transform: "scale(0.2) rotate(180deg)", filter: "blur(8px)" },
    { opacity: 1, transform: "scale(1) rotate(0)", filter: "blur(0)" },
  ], { duration: 1000, easing: "cubic-bezier(0.34,1.56,0.64,1)", fill: "forwards" }),
  (el) => el.animate([
    { opacity: 0, transform: "translateX(-120px) rotate(-12deg)" },
    { opacity: 1, transform: "translateX(0) rotate(0)" },
  ], { duration: 850, easing: "cubic-bezier(0.16,1,0.3,1)", fill: "forwards" }),
  (el) => el.animate([
    { opacity: 0, transform: "translateY(-70px) scale(1.25)", filter: "blur(10px)" },
    { opacity: 1, transform: "translateY(0) scale(1)", filter: "blur(0)" },
  ], { duration: 880, easing: "cubic-bezier(0.16,1,0.3,1)", fill: "forwards" }),
  (el) => el.animate([
    { opacity: 0, transform: "perspective(1200px) rotateX(-85deg) scale(0.7)" },
    { opacity: 1, transform: "perspective(1200px) rotateX(0) scale(1)" },
  ], { duration: 980, easing: "cubic-bezier(0.22,1,0.36,1)", fill: "forwards" }),
];

function openViewer(rec) {
  if (!rec) return;
  if (viewerState.open && viewerState.id === rec.id) return;
  closeViewer(true);

  els.viewerImage.src = rec.src;
  els.viewerTitle.textContent = rec.caption || "圣诞回忆";
  els.viewerDesc.textContent = "有些光，只想与你一起收藏。";
  els.viewer.classList.add("is-open");
  root.classList.add("viewer-open");

  const style = rec.id % VIEWER_ENTRANCES.length;
  viewerState.closeAnim?.cancel?.();
  viewerState = { open: true, id: rec.id, anim: null, capAnim: null, closeAnim: null };
  viewerState.anim = VIEWER_ENTRANCES[style](els.viewerCard);
  viewerState.capAnim = els.viewerCard.parentElement.querySelector(".photo-viewer__caption").animate([
    { opacity: 0, transform: "translateY(16px)" },
    { opacity: 1, transform: "translateY(0)" },
  ], { duration: 800, delay: 260, easing: "cubic-bezier(0.16,1,0.3,1)", fill: "forwards" });

  highlightPhoto(rec.id, true);

  // 展示后自动关闭，无需手动点
  clearTimeout(viewerAutoCloseTimer);
  viewerAutoCloseTimer = setTimeout(() => {
    if (viewerState.open && viewerState.id === rec.id) closeViewer();
  }, VIEWER_SHOW_MS);
}

function closeViewer(silent = false) {
  clearTimeout(viewerAutoCloseTimer);
  if (viewerState.open && !silent) {
    viewerState.closeAnim = els.viewerCard.animate([
      { opacity: 1, transform: "scale(1)" },
      { opacity: 0, transform: "scale(0.86)", filter: "blur(6px)" },
    ], { duration: 420, easing: "cubic-bezier(0.4,0,1,1)", fill: "forwards" });
  }
  viewerState.anim?.cancel?.();
  viewerState.capAnim?.cancel?.();
  els.viewerCard.style.opacity = "";
  els.viewerCard.style.transform = "";
  if (viewerState.id !== null) highlightPhoto(viewerState.id, false);
  const keepCloseAnim = viewerState.closeAnim;
  viewerState = { open: false, id: null, anim: null, capAnim: null, closeAnim: keepCloseAnim };
  els.viewer.classList.remove("is-open");
  root.classList.remove("viewer-open");
}

// 手动关闭入口（键盘/无障碍），展示后也会自动关闭
els.viewerClose.addEventListener("click", () => closeViewer());
els.viewer.querySelector(".photo-viewer__backdrop").addEventListener("click", () => closeViewer());

/* ============================================================
   八、回忆面板（照片墙）
   ============================================================ */
function renderMemory() {
  els.memoryList.innerHTML = "";
  photos.forEach((rec, i) => {
    const card = document.createElement("div");
    card.className = "memory-card";
    card.tabIndex = 0;

    const img = document.createElement("img");
    img.src = rec.src;
    img.alt = rec.caption;
    card.appendChild(img);

    const idx = document.createElement("span");
    idx.className = "memory-card__index";
    idx.textContent = String(i + 1).padStart(2, "0");
    card.appendChild(idx);

    const title = document.createElement("span");
    title.className = "memory-card__title";
    title.textContent = rec.caption;
    card.appendChild(title);

    const del = document.createElement("button");
    del.className = "memory-card__remove";
    del.setAttribute("aria-label", "删除照片");
    del.textContent = "×";
    del.addEventListener("click", (e) => { e.stopPropagation(); removePhoto(rec.id); });
    card.appendChild(del);

    const open = () => {
      closeMemory();
      setGrabbedPhoto(rec.id, "locked");
      pulsePhoto(rec.id);
    };
    card.addEventListener("click", open);
    card.addEventListener("keydown", (e) => { if (e.key === "Enter") open(); });
    els.memoryList.appendChild(card);
  });
  els.memoryCount.textContent = String(photos.length).padStart(2, "0");
}
bus.on("photo:added", renderMemory);
bus.on("photo:removed", renderMemory);
renderMemory();

function openMemory() {
  els.memoryPanel.classList.add("is-open");
  els.memoryScrim.classList.add("is-open");
  root.classList.add("panel-open");
}
function closeMemory() {
  els.memoryPanel.classList.remove("is-open");
  els.memoryScrim.classList.remove("is-open");
  root.classList.remove("panel-open");
}
els.memoryBtn.addEventListener("click", openMemory);
els.memoryClose.addEventListener("click", closeMemory);
els.memoryScrim.addEventListener("click", closeMemory);

/** 批量添加图片文件 */
function addFiles(files) {
  let n = 0;
  for (const f of files) {
    if (!f.type.startsWith("image/")) continue;
    const reader = new FileReader();
    reader.onload = (e) => {
      addPhoto(e.target.result, f.name.replace(/\.[^.]+$/, ""));
      n++;
      if (n === 1) showToast("回忆已落在树上 ✦");
    };
    reader.readAsDataURL(f);
  }
  if (![...files].some(f => f.type.startsWith("image/"))) showToast("请选择图片文件");
}

els.dropzone.addEventListener("click", () => els.fileInput.click());
els.fileInput.addEventListener("change", (e) => { addFiles(e.target.files); e.target.value = ""; });
["dragenter", "dragover"].forEach(ev => els.dropzone.addEventListener(ev, (e) => {
  e.preventDefault(); els.dropzone.classList.add("is-dragging");
}));
["dragleave", "drop"].forEach(ev => els.dropzone.addEventListener(ev, (e) => {
  e.preventDefault(); els.dropzone.classList.remove("is-dragging");
}));
els.dropzone.addEventListener("drop", (e) => addFiles(e.dataTransfer.files));

/** 通过“文档”批量插入：每行一个图片链接 / data:image / 本地图片路径 */
els.textAdd.addEventListener("click", () => {
  const text = els.textInput.value.trim();
  if (!text) { showToast("先粘贴图片链接或路径"); return; }
  const tokens = text.split(/[\s,，、;；]+/).filter(Boolean);
  const valid = tokens.filter(t =>
    /^https?:\/\//i.test(t) || /^data:image\//i.test(t) || /\.(png|jpe?g|gif|webp|avif)(\?.*)?$/i.test(t)
  );
  if (!valid.length) { showToast("没识别到图片链接，请检查格式"); return; }
  valid.forEach((url, i) => {
    const name = decodeURIComponent(url.split("/").pop() || "").replace(/\?.*/, "").replace(/\.[^.]+$/, "") || `回忆 ${i + 1}`;
    addPhoto(url, name.slice(0, 12));
  });
  els.textInput.value = "";
  showToast(`已从文档插入 ${valid.length} 张照片 ✦`);
});

/* ============================================================
   九、开场 / 摄像头 / 全屏
   ============================================================ */
function hideIntro() { els.intro.classList.add("is-leaving"); }

// 自动加载照片（本地 Node /api/photos -> 纯静态 ./photos.json -> 兜底 ./preview.png）。
// 只加载一次；用 url 去重，避免和用户通过面板上传的同名图重复；静态部署下 404 绝不报错或中断启动。
let localPhotosLoaded = false;

function normalizePhotoUrl(rawUrl) {
  const u = String(rawUrl || "").trim();
  if (!u) return "";
  if (/^(https?:|data:|blob:|\.?\/)/i.test(u)) {
    // 兼容本地 server.js 返回的 "/filename.png"（在带子路径的静态站点下保持相对路径，本地根路径二者等价）
    if (u.startsWith("/") && !u.startsWith("//")) return "." + u;
    return u;
  }
  return "./" + u;
}

async function fetchJsonPhotoList(url) {
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    const ctype = (res.headers.get("content-type") || "").toLowerCase();
    if (!ctype.includes("application/json")) return null;
    const data = await res.json();
    const rawList = Array.isArray(data) ? data : (Array.isArray(data?.photos) ? data.photos : null);
    if (!rawList) return null;
    return rawList.map((item, idx) => {
      if (typeof item === "string") {
        const cleanUrl = normalizePhotoUrl(item);
        const name = decodeURIComponent(cleanUrl.split("/").pop() || "").replace(/\?.*/, "").replace(/\.[^.]+$/, "");
        return { url: cleanUrl, name: name || `回忆 ${String(idx + 1).padStart(2, "0")}` };
      }
      if (item && typeof item === "object" && (item.url || item.src)) {
        return {
          url: normalizePhotoUrl(item.url || item.src),
          name: item.name || item.caption || `回忆 ${String(idx + 1).padStart(2, "0")}`,
        };
      }
      return null;
    }).filter((x) => x && x.url);
  } catch (e) {
    return null;
  }
}

async function loadLocalPhotos() {
  if (localPhotosLoaded) return;
  localPhotosLoaded = true;
  try {
    // 1) 优先尝试本地 Node 服务器 ./api/photos
    let list = await fetchJsonPhotoList("./api/photos");

    // 2) 纯静态环境（如 GitHub Pages）：尝试可选静态清单 ./photos.json
    if (!list) {
      list = await fetchJsonPhotoList("./photos.json");
    }

    // 3) 若仍无清单且当前树上还没有照片，优雅回退挂载默认示例图 ./preview.png
    const usedFallback = !list;
    if (!list) {
      list = [{ url: "./preview.png", name: "圣诞星愿" }];
    }

    if (!list.length) return;
    const existing = new Set(photos.map((p) => p.src));
    let added = 0;
    for (const item of list) {
      if (!item.url || existing.has(item.url)) continue;
      const caption = item.name || `回忆 ${String(added + 1).padStart(2, "0")}`;
      addPhoto(item.url, caption);
      existing.add(item.url);
      added++;
    }
    if (added && !usedFallback) {
      setTimeout(() => showToast(`已把 ${added} 张照片挂上树 ✦`, 2600), 500);
    }
  } catch (e) {
    // 静态降级兜底：确保永不抛出未捕获异常打断初始化
    if (!photos.length) {
      addPhoto("./preview.png", "圣诞星愿");
    }
  }
}

/* ---- 首次进入引导卡：让新用户一眼学会核心手势 + 找到净屏观赏入口 ---- */
const WELCOME_SEEN_KEY = "xmas-welcome-seen-v1";
let welcomeTimer = null;
function showWelcomeOnce() {
  let seen = false;
  try { seen = localStorage.getItem(WELCOME_SEEN_KEY) === "1"; } catch (e) { /* 忽略 */ }
  if (seen || !els.welcomeCard) return;
  const reveal = () => {
    els.welcomeCard.classList.add("is-visible");
    // 14 秒后自动收起（用户仍可随时手动关）；看过一次就不再打扰
    welcomeTimer = setTimeout(dismissWelcome, 14000);
  };
  setTimeout(reveal, 1400);
}
function dismissWelcome() {
  if (welcomeTimer) { clearTimeout(welcomeTimer); welcomeTimer = null; }
  if (!els.welcomeCard) return;
  els.welcomeCard.classList.remove("is-visible");
  try { localStorage.setItem(WELCOME_SEEN_KEY, "1"); } catch (e) { /* 忽略 */ }
}
if (els.welcomeClose) els.welcomeClose.addEventListener("click", dismissWelcome);

function enterExperience(withCamera) {
  hideIntro();
  bootScene();
  loadLocalPhotos();          // 根目录图片自动上树（无需手动删默认图/上传）
  root.classList.toggle("is-live", withCamera);
  // 通过摄像头进入体验时，默认自动展开右下角镜头捕捉小窗（清晰展示镜像画面 + 21 点骨架），不遮挡中央圣诞树
  if (withCamera && stream) {
    els.cameraPanel.classList.add("is-live", "is-visible");
    els.cameraPanel.classList.remove("is-collapsed");
    els.cameraToggle?.classList.add("is-active");
  } else {
    els.cameraPanel.classList.remove("is-live", "is-visible");
    els.cameraPanel.classList.add("is-collapsed");
    els.cameraToggle?.classList.remove("is-active");
  }
  setTimeout(() => { els.intro.style.display = "none"; }, 1000);
  showWelcomeOnce();

  // 若开场界面勾选了「进入后自动录屏」，进入体验后自动开启全场景合成录制
  if (els.introRecordToggle?.checked) {
    setTimeout(() => {
      if (!getRecorderState().recording) startRecording();
    }, 260);
  }
}

function syncCameraAspectRatio() {
  const vw = els.webcam?.videoWidth || 0;
  const vh = els.webcam?.videoHeight || 0;
  if (!vw || !vh) return;
  if (els.overlay.width !== vw || els.overlay.height !== vh) {
    els.overlay.width = vw;
    els.overlay.height = vh;
  }
  if (els.videoWrap) {
    els.videoWrap.style.aspectRatio = `${vw} / ${vh}`;
  }
}

async function startCamera() {
  if (stream) { enterExperience(true); startLoop(); return; }

  const defaultCamLabel = isMobileViewport() ? "开启摄像头手势" : "开启摄像头";

  // 摄像头 HTTPS 安全上下文检测（手机端非 HTTPS 局域网 HTTP 友好降级到流畅触控模式）
  if (!window.isSecureContext || !navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
    enterExperience(false);
    showToast(
      "当前为非 HTTPS 链接，手机浏览器会拦截摄像头；已为你切入流畅触控模式，使用 HTTPS 链接即可开启手机前置手势",
      6200
    );
    els.startLabel.textContent = defaultCamLabel;
    return;
  }

  // 模型未就绪时先等待，而不是静默无响应
  if (!handLandmarker) {
    els.startLabel.textContent = "模型加载中…";
    setStatus("手势模型加载中，请稍候…");
    const ok = await modelReady;
    if (!ok || !handLandmarker) {
      els.startLabel.textContent = defaultCamLabel;
      showToast("手势模型加载失败，请刷新页面重试或使用触控漫游", 4500);
      return;
    }
  }

  els.startLabel.textContent = "正在开启…";
  const isPortrait = window.innerHeight > window.innerWidth;
  const primaryConstraints = {
    video: {
      facingMode: { ideal: "user" },
      width: { ideal: isPortrait ? 360 : 480 },
      height: { ideal: isPortrait ? 480 : 360 },
      frameRate: { ideal: 30, min: 15 },
    },
    audio: false,
  };
  try {
    try {
      stream = await navigator.mediaDevices.getUserMedia(primaryConstraints);
    } catch (firstErr) {
      // 某些手机浏览器/webview 对宽高质量或帧率约束较严格，降级用最简前置请求重试一次
      if (firstErr?.name === "OverconstrainedError" || firstErr?.name === "NotFoundError") {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
      } else {
        throw firstErr;
      }
    }
    els.webcam.setAttribute("playsinline", "");
    els.webcam.setAttribute("webkit-playsinline", "");
    els.webcam.muted = true;
    els.webcam.srcObject = stream;
    await els.webcam.play();
    syncCameraAspectRatio();
    els.webcam.addEventListener("loadedmetadata", syncCameraAspectRatio, { once: true });
    els.webcam.addEventListener("resize", syncCameraAspectRatio);
    els.webcam.classList.add("is-playing");
    lastVideoTime = -1;
    enterExperience(true);
    startLoop();
    showToast("摄像头已开启 · 双手张开旋转划过照片，反剪刀手进画布 ✦", 3600);
  } catch (e) {
    console.error(e);
    const isSecurityErr = e && (e.name === "NotAllowedError" || e.name === "SecurityError");
    if (isSecurityErr && !window.isSecureContext) {
      enterExperience(false);
      showToast(
        "当前为非 HTTPS 链接，手机浏览器会拦截摄像头；已为你切入流畅触控模式，使用 GitHub Pages 等 HTTPS 链接即可开启手机前置手势",
        6200
      );
    } else if (e && e.name === "NotAllowedError") {
      showToast("未获得摄像头权限 · 你可以点「直接触控畅玩」体验全部功能", 4600);
    } else {
      showToast("摄像头开启失败：" + (e.message || e.name), 4200);
    }
  }
  els.startLabel.textContent = defaultCamLabel;
}

els.startCamera.addEventListener("click", startCamera);
els.startDemo.addEventListener("click", () => {
  enterExperience(false);
  showToast(
    isMobileViewport()
      ? "触控模式 · 单指旋转，双指缩放，轻点树上照片放大 ✦"
      : "漫游模式 · 拖拽旋转，滚轮缩放，也可上传照片",
    4200
  );
});

els.cameraToggle.addEventListener("click", () => {
  if (stream) {
    const nextOpen = !els.cameraPanel.classList.contains("is-visible");
    els.cameraPanel.classList.toggle("is-visible", nextOpen);
    els.cameraPanel.classList.toggle("is-collapsed", !nextOpen);
    els.cameraToggle?.classList.toggle("is-active", nextOpen);
  } else {
    setStatus(handLandmarker ? "点击开启摄像头" : "手势模型加载中…", handLandmarker ? "ready" : "");
    startCamera();
  }
});
els.cameraClose.addEventListener("click", () => {
  els.cameraPanel.classList.remove("is-visible");
  els.cameraPanel.classList.add("is-collapsed");
  els.cameraToggle?.classList.remove("is-active");
});

// 点击摄像头画面可在标准/放大预览之间切换，方便手机端对齐手势
els.videoWrap?.addEventListener("click", () => {
  els.cameraPanel?.classList.toggle("is-expanded");
});

// ---- 全局录屏控制（开始界面预设 + 所有界面顶栏/画布/净屏浮标控制） ----
function formatRecTime(ms) {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

function syncRecorderUI(st = getRecorderState()) {
  const active = !!st.recording;
  const stopping = !!st.stopping;
  const timeStr = formatRecTime(st.elapsedMs || 0);
  root.classList.toggle("is-recording", active);

  if (els.recordBtn) {
    els.recordBtn.classList.toggle("is-recording", active);
    els.recordBtn.disabled = stopping;
  }
  if (els.recordBtnLabel) {
    els.recordBtnLabel.textContent = stopping ? "保存中…" : (active ? `停止 ${timeStr}` : "开始录屏");
  }
  if (els.canvasRecordBtn) {
    els.canvasRecordBtn.classList.toggle("is-recording", active);
    els.canvasRecordBtn.disabled = stopping;
    els.canvasRecordBtn.textContent = stopping ? "保存中…" : (active ? `■ 停止 ${timeStr}` : "● 开始录屏");
  }
  if (els.recordFloatBtn) {
    els.recordFloatBtn.classList.toggle("is-recording", active);
    els.recordFloatBtn.disabled = stopping;
  }
  if (els.recordFloatLabel) {
    els.recordFloatLabel.textContent = stopping
      ? "正在保存视频…"
      : (active ? `REC ${timeStr} · 点击停止保存` : "开始录屏");
  }
}

if (!isRecorderSupported()) {
  if (els.introRecordToggle) {
    els.introRecordToggle.disabled = true;
    els.introRecordToggle.closest(".intro-record-bar")?.classList.add("is-unsupported");
  }
  [els.recordBtn, els.recordFloatBtn, els.canvasRecordBtn].forEach((btn) => {
    if (!btn) return;
    btn.classList.add("is-unsupported");
    btn.title = "当前浏览器不支持网页录屏，建议使用 Chrome / Edge / Safari";
  });
}
bus.on("recorder:state", syncRecorderUI);
syncRecorderUI();

els.recordBtn?.addEventListener("click", () => { toggleRecording(); });
els.recordFloatBtn?.addEventListener("click", () => { toggleRecording(); });
els.canvasRecordBtn?.addEventListener("click", () => { toggleRecording(); });

// 净屏观赏：顶栏按钮 + 右上角退出按钮（看得见的入口，不必记快捷键）
function enterCinema() {
  dismissWelcome();           // 主动进净屏即视为已了解引导，收起并记住
  setPreviewMode(true);
  showToast("净屏观赏 · 树仍随手而动，点右上「退出观赏」返回", 2400);
}
function exitCinema() {
  setPreviewMode(false);
  showToast("已退出净屏观赏", 1400);
}
els.cinemaBtn.addEventListener("click", () => {
  if (previewMode) exitCinema(); else enterCinema();
});
els.cinemaExit.addEventListener("click", exitCinema);

els.fullscreen.addEventListener("click", async () => {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    else await document.exitFullscreen();
  } catch (e) { showToast("全屏切换失败"); }
});
document.addEventListener("fullscreenchange", () => {
  root.classList.toggle("is-fullscreen", !!document.fullscreenElement);
});

/* ============================================================
   十、检测循环
   ============================================================ */
function startLoop() {
  if (loopRunning) return;
  loopRunning = true;
  let lastDetectAt = 0;
  let detectCostMs = 0;

  function frame(t) {
    requestAnimationFrame(frame);
    if (!stream || !handLandmarker || els.webcam.readyState < 2) return;
    // 即使视频帧短暂卡顿，也持续驱动双手抓取的滞回释放判断
    if (els.webcam.currentTime === lastVideoTime) {
      if (gesture.grabMode === "gesture") updateGesturePhotoGrab(t);
      return;
    }

    // 移动端自适应推理间隔：若设备推理较慢（>34ms），自动降到约 18~20fps 推理，确保 3D 树与录屏丝滑不卡顿
    if (isMobileViewport() && detectCostMs > 34 && t - lastDetectAt < 50) {
      if (gesture.grabMode === "gesture") updateGesturePhotoGrab(t);
      return;
    }

    lastVideoTime = els.webcam.currentTime;
    syncCameraAspectRatio();

    let results;
    const t0 = performance.now();
    try {
      results = handLandmarker.detectForVideo(els.webcam, t);
    } catch (e) {
      console.error("detectForVideo", e);
      return;
    }
    detectCostMs = detectCostMs * 0.7 + (performance.now() - t0) * 0.3;
    lastDetectAt = t;

    const landmarks = updateGesture(results);
    drawOverlay(landmarks);
    drawTrail();
    updateGesturePhotoGrab(t);
    updateHUD();
  }
  requestAnimationFrame(frame);
}

/* ============================================================
   十·五、照片 3D 抓取放大（双手持续抓取放大当前划过照片 + 鼠标点击锁定）
   ============================================================ */
function findNearestScreenPhoto(nx, ny, radiusPx) {
  const list = getScreenPhotos();
  if (!list.length) return null;
  const W = window.innerWidth, H = window.innerHeight;
  const px = (Number.isFinite(nx) ? nx : 0.5) * W;
  const py = (Number.isFinite(ny) ? ny : 0.5) * H;
  let best = null;
  let bestDist = Infinity;
  for (const p of list) {
    const d = Math.hypot(p.x - px, p.y - py);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  if (!best) return null;
  if (bestDist <= radiusPx) return best;
  return null;
}

function updateGesturePhotoGrab(nowMs) {
  // 仅在圣诞树主界面且未祈愿时允许手势抓图
  if (gesture.sceneMode !== "tree" || gesture.wishPhase !== "idle") return;
  // 鼠标锁定态不被手势自动覆盖（除非用户手动放回）
  if (gesture.grabMode === "locked") return;

  const isGrabbing =
    gesture.handPresent &&
    gesture.twoHandGrab &&
    !gesture.prayerActive &&
    !gesture.peaceActive;

  if (isGrabbing) {
    lastTwoHandGrabAt = nowMs;
    // 已经抓中某张照片：持续握持期间稳定锁定该照片，松开双手才会放回树上
    if (gesture.grabMode === "gesture" && gesture.grabbedPhotoId !== null) {
      return;
    }
    // 1) 优先抓取「双手张开旋转巡游」时最靠近镜头正前方划过的照片（frontPhotoId）
    let targetId = null;
    if (gesture.frontPhotoId !== null && photos.some(p => p.id === gesture.frontPhotoId)) {
      targetId = gesture.frontPhotoId;
    }
    // 2) 其次抓取离双手中心或屏幕正中最近的照片
    if (targetId === null) {
      const radius = Math.max(180, Math.min(window.innerWidth, window.innerHeight) * 0.34);
      let hit = findNearestScreenPhoto(gesture.twoHandGrabX, gesture.twoHandGrabY, radius);
      if (!hit) hit = findNearestScreenPhoto(0.5, 0.5, radius * 1.4);
      if (hit) targetId = hit.id;
    }
    // 3) 最终兜底：若树上有照片但暂时在背面，抓第一张
    if (targetId === null && photos.length > 0) {
      targetId = photos[0].id;
    }
    if (targetId !== null) {
      setGrabbedPhoto(targetId, "gesture");
    }
  } else if (gesture.grabMode === "gesture" && gesture.grabbedPhotoId !== null) {
    // 轻度滞回防抖（240ms），防止 MediaPipe 掉帧导致放大照片闪烁回弹
    if (nowMs - lastTwoHandGrabAt >= TWO_HAND_GRAB_RELEASE_MS) {
      clearGrabbedPhoto();
    }
  }
}

/** 同步 3D 放大照片底部悬浮控制条 */
function syncGrabBar() {
  if (!els.grabBar) return;
  const active = gesture.grabbedPhotoId !== null && gesture.grabMode === "locked";
  els.grabBar.classList.toggle("is-visible", active);
  root.classList.toggle("photo-grabbed", gesture.grabbedPhotoId !== null);
  if (active) {
    const rec = photos.find(p => p.id === gesture.grabbedPhotoId);
    const idx = photos.findIndex(p => p.id === gesture.grabbedPhotoId);
    const title = rec ? (rec.caption || "圣诞回忆") : "圣诞回忆";
    const counter = idx >= 0 && photos.length > 1 ? ` · ${idx + 1}/${photos.length}` : "";
    els.grabBarTitle.textContent = title + counter;
    const multi = photos.length > 1;
    els.grabPrev.disabled = !multi;
    els.grabNext.disabled = !multi;
  }
}
bus.on("photo:grab-change", syncGrabBar);
bus.on("photo:added", syncGrabBar);
bus.on("photo:removed", syncGrabBar);

function stepGrabbedPhoto(delta) {
  if (!photos.length) return;
  const idx = photos.findIndex(p => p.id === gesture.grabbedPhotoId);
  const nextIdx = idx < 0 ? 0 : (idx + delta + photos.length) % photos.length;
  setGrabbedPhoto(photos[nextIdx].id, "locked");
}

if (els.grabPrev) els.grabPrev.addEventListener("click", () => stepGrabbedPhoto(-1));
if (els.grabNext) els.grabNext.addEventListener("click", () => stepGrabbedPhoto(1));
if (els.grabRelease) els.grabRelease.addEventListener("click", () => clearGrabbedPhoto());

// 鼠标 / 触摸点击 3D 画布拾取照片（区分拖拽 OrbitControls 与轻点 click）
let canvasDownPos = null;
if (els.sceneCanvas) {
  els.sceneCanvas.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "touch" && e.button !== 0) return;
    canvasDownPos = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, touch: e.pointerType === "touch" };
  });
  els.sceneCanvas.addEventListener("pointerup", (e) => {
    if (!canvasDownPos || e.pointerId !== canvasDownPos.id) return;
    if (e.pointerType !== "touch" && e.button !== 0) return;
    const dx = e.clientX - canvasDownPos.x;
    const dy = e.clientY - canvasDownPos.y;
    const dt = performance.now() - canvasDownPos.t;
    const moveTol = canvasDownPos.touch ? 12 : 6;
    canvasDownPos = null;
    // 仅在圣诞树主界面允许轻点拾取照片
    if (gesture.sceneMode !== "tree") return;
    // 拖拽超过阈值或长按超过 420ms 视为旋转视角，不触发照片抓取
    if (Math.hypot(dx, dy) > moveTol || dt > 420) return;

    const hitId = pickPhotoAtClient(e.clientX, e.clientY);
    if (hitId !== null) {
      if (gesture.grabbedPhotoId === hitId && gesture.grabMode === "locked") {
        clearGrabbedPhoto();
      } else {
        setGrabbedPhoto(hitId, "locked");
      }
    } else if (gesture.grabbedPhotoId !== null && gesture.grabMode === "locked") {
      clearGrabbedPhoto();
    }
  });
}

/* ============================================================
   十·六、魔法工坊 UI（音乐旋律 / 荧光手写 / 空中 3D 祝福语）
   ============================================================ */
function initMagicWorkshop() {
  initAirWrite(els.writeCanvas);

  // 折叠 / 展开抽屉（桌面左下角抽屉 + 手机底部 Bottom-Sheet 统一复用）
  let drawerOpen = false;
  function setDrawerOpen(open) {
    drawerOpen = !!open;
    els.magicDock?.classList.toggle("is-open", drawerOpen);
    els.magicToggle?.setAttribute("aria-expanded", String(drawerOpen));
    els.magicSheetScrim?.classList.toggle("is-open", drawerOpen && isMobileViewport());
    els.mobMore?.classList.toggle("is-active", drawerOpen);
    els.mobMore?.setAttribute("aria-expanded", String(drawerOpen));
  }
  els.magicToggle?.addEventListener("click", () => {
    unlockAudio();
    setDrawerOpen(!drawerOpen);
  });
  els.magicCollapse?.addEventListener("click", () => setDrawerOpen(false));
  els.magicSheetScrim?.addEventListener("click", () => setDrawerOpen(false));

  // 移动端单手拇指快捷胶囊栏（5 个高频按钮）
  els.mobMusic?.addEventListener("click", () => {
    unlockAudio();
    togglePlay();
  });
  els.mobWrite?.addEventListener("click", () => {
    unlockAudio();
    setDrawerOpen(false);
    startTransitionToCanvas();
  });
  els.mobPray?.addEventListener("click", () => {
    unlockAudio();
    if (gesture.sceneMode !== "tree") {
      showToast("请先返回圣诞树界面再祈愿", 1800);
      return;
    }
    if (gesture.wishPhase !== "idle") {
      showToast("心愿正在凝聚或展示中，请稍候 ✦", 1600);
      return;
    }
    setDrawerOpen(false);
    startPrayerWishFlow();
  });
  els.mobAlbum?.addEventListener("click", () => {
    setDrawerOpen(false);
    openMemory();
  });
  els.mobMore?.addEventListener("click", () => {
    unlockAudio();
    setDrawerOpen(!drawerOpen);
  });
  els.mobileEditDedication?.addEventListener("click", () => {
    setDrawerOpen(false);
    openDedicationEditor();
  });

  // 切换场景时确保手机抽屉与遮罩同步关闭
  bus.on("scene:mode-change", () => {
    if (drawerOpen) setDrawerOpen(false);
  });

  // Tab 切换
  const tabBtns = els.magicDock ? [...els.magicDock.querySelectorAll(".magic-tab")] : [];
  const panes = els.magicDock ? [...els.magicDock.querySelectorAll(".magic-pane")] : [];
  function selectTab(name) {
    tabBtns.forEach((b) => {
      const active = b.dataset.tab === name;
      b.classList.toggle("is-active", active);
      b.setAttribute("aria-selected", String(active));
    });
    panes.forEach((p) => p.classList.toggle("is-active", p.dataset.pane === name));
  }
  tabBtns.forEach((b) => b.addEventListener("click", () => selectTab(b.dataset.tab)));

  // ---- 1. 音乐旋律 ----
  function syncAudioUI(st) {
    if (!st) return;
    if (els.musicTrackTitle) els.musicTrackTitle.textContent = st.currentTitle;
    if (els.musicPlay) els.musicPlay.textContent = st.playing ? "❚❚ 暂停" : "▶ 播放";
    if (els.magicQuickIcon) els.magicQuickIcon.textContent = st.playing ? "❚❚" : "▶";
    if (els.magicQuickTitle) els.magicQuickTitle.textContent = st.shortTitle;
    els.magicQuickPlay?.classList.toggle("is-playing", st.playing);
    els.mobMusic?.classList.toggle("is-playing", st.playing);
    els.musicEq?.classList.toggle("is-playing", st.playing);

    if (els.musicStatusHint) {
      if (st.playing) {
        const bpmTag = gesture.beatBpm > 0 ? ` · ${gesture.beatBpm} BPM 节拍律动` : " · 树随节拍律动旋转";
        els.musicStatusHint.textContent = st.source === "local"
          ? `正在播放个人音频${bpmTag}`
          : `正在演奏圣诞八音盒${bpmTag}`;
      } else if (!st.unlocked) {
        els.musicStatusHint.textContent = "等待交互解锁音频 · 点击播放或导入个人音乐";
      } else {
        els.musicStatusHint.textContent = "已暂停 · 可播放内置旋律或导入本地音频随节奏转树";
      }
    }

    if (els.musicTrackChips) {
      els.musicTrackChips.querySelectorAll(".magic-chip").forEach((chip) => {
        const idx = Number(chip.dataset.track);
        chip.classList.toggle("is-active", st.source === "synth" && st.trackIndex === idx);
      });
    }
    if (els.musicVolume) els.musicVolume.value = String(Math.round(st.volume * 100));
    if (els.musicSfxToggle) els.musicSfxToggle.checked = !!st.sfxEnabled;
  }

  bus.on("audio:state", syncAudioUI);
  syncAudioUI(getAudioState());

  els.musicPlay?.addEventListener("click", () => togglePlay());
  els.magicQuickPlay?.addEventListener("click", () => togglePlay());
  els.musicPrev?.addEventListener("click", () => prevTrack());
  els.musicNext?.addEventListener("click", () => nextTrack());
  els.musicTrackChips?.addEventListener("click", (e) => {
    const btn = e.target.closest(".magic-chip");
    if (!btn) return;
    selectTrack(Number(btn.dataset.track), true);
  });
  els.musicVolume?.addEventListener("input", (e) => setVolume(Number(e.target.value) / 100));
  els.musicSfxToggle?.addEventListener("change", (e) => setSfxEnabled(e.target.checked));
  els.musicImport?.addEventListener("click", () => els.musicFile?.click());
  els.musicFile?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (file) loadLocalAudioFile(file);
    e.target.value = "";
  });

  // ---- 2. 专属手势写字画布（工坊 + 画布底栏双向同步） ----
  function syncWriteUI(st) {
    if (!st) return;
    if (els.writeGestureToggle) els.writeGestureToggle.checked = !!st.gestureEnabled;
    if (els.writeMouseToggle) els.writeMouseToggle.checked = !!st.mouseEnabled;
    if (els.canvasGestureToggle) els.canvasGestureToggle.checked = !!st.gestureEnabled;
    if (els.canvasMouseToggle) els.canvasMouseToggle.checked = !!st.mouseEnabled;

    const empty = st.strokeCount === 0;
    if (els.writeUndo) els.writeUndo.disabled = empty;
    if (els.writeClear) els.writeClear.disabled = empty;
    if (els.canvasUndo) els.canvasUndo.disabled = empty;
    if (els.canvasClear) els.canvasClear.disabled = empty;
    if (els.canvasSave) els.canvasSave.disabled = empty;

    [els.writeSwatches, els.canvasWriteSwatches].forEach((container) => {
      if (!container) return;
      container.querySelectorAll(".magic-swatch").forEach((sw) => {
        sw.classList.toggle("is-active", sw.dataset.color === st.colorKey);
      });
    });

    if (els.canvasWriteWidths) {
      els.canvasWriteWidths.querySelectorAll(".write-width-btn").forEach((btn) => {
        btn.classList.toggle("is-active", btn.dataset.width === st.widthKey);
      });
    }

    if (els.writeHint) {
      els.writeHint.textContent = st.strokeCount > 0
        ? `画布已保留 ${st.strokeCount} 笔作品 · 反剪刀手或点击上方按钮飞旋进入`
        : "圣诞树界面禁止误画；反剪刀手保持片刻或点上方按钮飞旋进入画布";
    }
  }
  bus.on("write:state", syncWriteUI);
  syncWriteUI(getWriteState());

  // 魔法工坊入口：点击同样播放完整飞旋转场进入画布
  els.enterWriteCanvas?.addEventListener("click", () => {
    unlockAudio();
    setDrawerOpen(false);
    startTransitionToCanvas();
  });
  els.canvasReturnTree?.addEventListener("click", () => {
    unlockAudio();
    startTransitionToTree();
  });

  const onGestureToggle = (e) => {
    setGestureWriteEnabled(e.target.checked);
    showToast(e.target.checked ? "画布右手隔空写字已开启 ✦" : "画布右手隔空写字已暂停", 1600);
  };
  const onMouseToggle = (e) => {
    setMouseWriteEnabled(e.target.checked);
    showToast(e.target.checked ? "画布鼠标/触屏直写已开启" : "画布鼠标直写已暂停", 1600);
  };
  els.writeGestureToggle?.addEventListener("change", onGestureToggle);
  els.canvasGestureToggle?.addEventListener("change", onGestureToggle);
  els.writeMouseToggle?.addEventListener("change", onMouseToggle);
  els.canvasMouseToggle?.addEventListener("change", onMouseToggle);

  const onColorPick = (e) => {
    const sw = e.target.closest(".magic-swatch");
    if (!sw) return;
    setWriteColor(sw.dataset.color);
  };
  els.writeSwatches?.addEventListener("click", onColorPick);
  els.canvasWriteSwatches?.addEventListener("click", onColorPick);

  els.canvasWriteWidths?.addEventListener("click", (e) => {
    const btn = e.target.closest(".write-width-btn");
    if (!btn) return;
    setWriteWidth(btn.dataset.width);
  });

  const onUndo = () => {
    if (undoStroke()) showToast("已撤销上一笔", 1200);
  };
  const onClear = () => {
    if (clearStrokes()) showToast("荧光笔迹已清空", 1400);
  };
  els.writeUndo?.addEventListener("click", onUndo);
  els.canvasUndo?.addEventListener("click", onUndo);
  els.writeClear?.addEventListener("click", onClear);
  els.canvasClear?.addEventListener("click", onClear);

  els.canvasSave?.addEventListener("click", () => {
    if (exportDrawingPNG()) {
      showToast("已保存星光手写作品为 PNG ✦", 2000);
    }
  });

  // 竖大拇指祈愿 2 秒过渡预览按钮（无摄像头也能完整预览）
  els.prayerPreviewBtn?.addEventListener("click", () => {
    unlockAudio();
    if (gesture.sceneMode !== "tree") {
      showToast("请先返回圣诞树界面再预览祈愿", 1800);
      return;
    }
    if (gesture.wishPhase !== "idle") {
      showToast("心愿正在凝聚或展示中，请稍候 ✦", 1600);
      return;
    }
    setDrawerOpen(false);
    startPrayerWishFlow();
  });

  // ---- 3. 空中 3D 祝福语 ----
  function syncWish3dUI(st) {
    if (!st) return;
    if (els.wish3dClear) els.wish3dClear.disabled = !st.visible;
    if (els.wish3dPalettes) {
      els.wish3dPalettes.querySelectorAll(".magic-swatch").forEach((sw) => {
        sw.classList.toggle("is-active", sw.dataset.palette === st.paletteKey);
      });
    }
    if (els.wish3dPresets) {
      els.wish3dPresets.querySelectorAll(".magic-chip").forEach((chip) => {
        chip.classList.toggle("is-active", st.visible && chip.dataset.preset === st.text);
      });
    }
  }
  bus.on("wish3d:state", syncWish3dUI);
  syncWish3dUI(getWishTextState());

  function triggerWish3d(val) {
    const text = (val ?? els.wish3dInput?.value ?? "").trim();
    if (!text) {
      showToast("先输入一句圣诞祝福吧 ✦", 1800);
      return;
    }
    if (els.wish3dInput) els.wish3dInput.value = text;
    if (setWishText(text)) {
      showToast(`3D 星尘祝福已凝聚：「${text}」`, 2000);
    }
  }

  els.wish3dApply?.addEventListener("click", () => triggerWish3d());
  els.wish3dInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      triggerWish3d();
    }
  });
  els.wish3dPresets?.addEventListener("click", (e) => {
    const chip = e.target.closest(".magic-chip");
    if (!chip) return;
    triggerWish3d(chip.dataset.preset);
  });
  els.wish3dPalettes?.addEventListener("click", (e) => {
    const sw = e.target.closest(".magic-swatch");
    if (!sw) return;
    setWishPalette(sw.dataset.palette);
  });
  els.wish3dClear?.addEventListener("click", () => {
    clearWishText();
    showToast("空中 3D 祝福语已散去", 1400);
  });

  // 实时音频节拍可视化（驱动 EQ 条高度与 BPM 状态更新）
  const eqBars = els.musicEq ? [...els.musicEq.querySelectorAll("i")] : [];
  let lastBpmText = "";
  requestAnimationFrame(function animateEq(nowT) {
    requestAnimationFrame(animateEq);
    if (!eqBars.length) return;
    const beat = getAudioBeatInfo();
    const e = beat.energy;
    const bands = [beat.bass, beat.mid, beat.high, Math.max(beat.pulse, e)];
    if (beat.playing && (e > 0.004 || beat.pulse > 0.01)) {
      eqBars.forEach((bar, i) => {
        const b = bands[i % bands.length] || e;
        const scaleY = clamp(0.18 + b * 0.92 + beat.pulse * 0.22, 0.16, 1);
        bar.style.transform = `scaleY(${scaleY.toFixed(2)})`;
      });
      if (els.musicStatusHint && beat.bpm > 0) {
        const nextText = beat.source === "local"
          ? `正在播放个人音频 · ${beat.bpm} BPM 树随节拍律动`
          : `正在演奏圣诞八音盒 · ${beat.bpm} BPM 树随节拍律动`;
        if (nextText !== lastBpmText) {
          lastBpmText = nextText;
          els.musicStatusHint.textContent = nextText;
        }
      }
    } else {
      lastBpmText = "";
      eqBars.forEach((bar) => { bar.style.transform = "scaleY(0.18)"; });
    }
  });
}
initMagicWorkshop();

// 无摄像头时也保持轨迹画布干净
requestAnimationFrame(function idleDraw() {
  if (!loopRunning) drawTrail();
  requestAnimationFrame(idleDraw);
});

// 键盘快捷：Esc 关闭放大照片 / 大图 / 面板 / 返回圣诞树 / 净屏观赏
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (els.dedicationEditor.classList.contains("is-open")) closeDedicationEditor();
  else if (gesture.sceneMode === "canvas") startTransitionToTree();
  else if (gesture.grabbedPhotoId !== null) clearGrabbedPhoto();
  else if (viewerState.open) closeViewer();
  else if (els.memoryPanel.classList.contains("is-open")) closeMemory();
  else if (previewMode) exitCinema();
});

console.log("✅ 全部交互已绑定");

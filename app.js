// ============================================================
// app.js — MediaPipe 手势识别 + 全部 UI 交互
// ============================================================
import { bootScene, addPhoto, removePhoto, getScreenPhotos, highlightPhoto, pulsePhoto, pickPhotoAtClient } from "./main.js";
import { HandLandmarker, FilesetResolver } from "./vendor/mediapipe/vision_bundle.mjs";
import { gesture, photos, bus, setGrabbedPhoto, clearGrabbedPhoto, setSceneMode } from "./store.js";
import { recognize, applyTakeover, updateTrainer, initTrainer, showTrainer, hideTrainer, isTrainerOpen, resetRecognition, setPreviewMode, togglePreviewMode, config as learnConfig } from "./gesture-learn.js";
import {
  togglePlay, nextTrack, prevTrack, selectTrack, loadLocalAudioFile,
  setVolume, setSfxEnabled, getAudioState, getAudioEnergy, unlockAudio,
} from "./audio.js";
import {
  initAirWrite, setGestureWriteEnabled, setMouseWriteEnabled,
  setWriteColor, setWriteWidth, undoStroke, clearStrokes, exportDrawingPNG, getWriteState,
} from "./air-write.js";
import {
  setWishText, setWishPalette, clearWishText, getWishTextState,
} from "./wish-text-3d.js";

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
  webcam: $("webcam"),
  overlay: $("hand-overlay"),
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
    if (!stream) els.startLabel.textContent = "架起手机开前置手势";
    els.startCameraSub.textContent = "HTTPS 链接下支持前置手势隔空点亮";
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

// 双手合十 2.0 秒祈愿过渡 + 中央祝福语状态
const PRAYER_HOLD_MS = 240;           // 连续稳定双手合十 240ms 触发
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

// 双手张开飞旋转场（圣诞树 <-> 专属手势写字画布）
const BOTH_OPEN_HOLD_MS = 400;        // 双手张开保持 400ms 触发
const BOTH_OPEN_COOLDOWN_MS = 2600;   // 触发后冷却 2600ms
const TRANSITION_TO_CANVAS_MS = 1850; // 飞旋进入画布时长
const TRANSITION_TO_TREE_MS = 1150;   // 减速返回圣诞树时长
const TRANSITION_MAX_SPIN = 15.0;     // 最高附加自旋角速度 (~15 rad/s)
let bothOpenHoldStart = 0;
let bothOpenCooldownUntil = 0;
let sceneTransRaf = null;

// 手势平滑 / 手掌旋转追踪
let smoothOpenness = 0;
let smoothScale = 1;
let lastPalmAngle = null;
let lastPalmAngleTime = 0;
let smoothSpin = 0;
let currentLandmarks = [];  // 当前帧手部关键点
let leadHandIdx = 0;        // 主导手索引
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
  bothOpenHoldStart = 0;
  bothOpenCooldownUntil = 0;
  prayerHoldStart = 0;
  prayerCooldownUntil = 0;
  gesture.bothOpen = false;
  gesture.bothOpenProgress = 0;
  gesture.prayerActive = false;
  lastPalmAngle = null;
  lastPalmAngleTime = 0;
  smoothSpin = 0;
  smoothOpenness = 0;
  resetRecognition();           // 清 ML 侧预测/保持
  showToast("识别状态已重置 · 请重新摆手势", 1500);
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

// 训练面板的「重置识别」按钮 → 清规则层迟滞状态（ML 侧已由面板清）
bus.on("ui:reset-gesture", () => {
  pinchStates[0] = pinchStates[1] = false;
  pointStates[0] = pointStates[1] = false;
  pinchSince[0] = pinchSince[1] = 0;
  pointSince[0] = pointSince[1] = 0;
  bothOpenHoldStart = 0;
  prayerHoldStart = 0;
  gesture.bothOpen = false;
  gesture.bothOpenProgress = 0;
  gesture.prayerActive = false;
  lastPalmAngle = null;
  lastPalmAngleTime = 0;
  smoothSpin = 0;
});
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
let dedicationText = "亲爱的";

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
  let saved = "亲爱的";
  try { saved = localStorage.getItem(DEDICATION_KEY) ?? "亲爱的"; } catch (e) { /* 忽略 */ }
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
    minHandDetectionConfidence: 0.55,
    minHandPresenceConfidence: 0.55,
    minTrackingConfidence: 0.5,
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
        ? "手势识别已就绪 · 推荐直接触控畅玩或开前置手势"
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

  const cx = (lm[0].x + lm[5].x + lm[9].x + lm[13].x + lm[17].x) / 5;
  const cy = (lm[0].y + lm[5].y + lm[9].y + lm[13].y + lm[17].y) / 5;

  // 手掌朝向角：融合「掌宽横轴(5→17)」与「掌长主轴(0→9)」，
  // 单用横轴在手腕翻转时角度变化不连续，融合后两个方向都稳定对称。
  const ax = lm[17].x - lm[5].x, ay = lm[17].y - lm[5].y;      // 横轴
  const bx = lm[9].x - lm[0].x, by = lm[9].y - lm[0].y;        // 主轴
  // 主轴绕横轴的关系：取主轴相对横轴旋转 90° 的朝向，取二者均值
  const angleH = Math.atan2(ay, ax);
  const angleL = Math.atan2(by, bx) - Math.PI / 2;
  // 处理角度环绕后求均值
  let diff = angleL - angleH;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const palmAngle = angleH + diff * 0.5;

  return {
    openness, pinch, point, indexBend, indexReach, palmAngle, exts, thumbOpen, pinchRatio,
    palm: { x: cx, y: cy },
    pinchPoint: { x: (lm[4].x + lm[8].x) / 2, y: (lm[4].y + lm[8].y) / 2 },
    index: { x: lm[8].x, y: lm[8].y },
    pip8: lm[6], mcp8: lm[5], dip8: lm[7], thumbTip: lm[4],
  };
}

/** 高精度「双手合十」几何判定（需 list.length === 2） */
function isPrayerHands(lm0, lm1) {
  if (!lm0 || !lm1 || lm0.length < 21 || lm1.length < 21) return false;
  const wristDist = dist2(lm0[0], lm1[0]);
  const midMcpDist = dist2(lm0[9], lm1[9]);
  const midTipDist = dist2(lm0[12], lm1[12]);
  if (wristDist >= 0.18 || midMcpDist >= 0.16 || midTipDist >= 0.18) return false;

  // 双手指尖均高于手腕（屏幕坐标 y 向上减小）
  const up0 = lm0[12].y < lm0[0].y - 0.06 && lm0[8].y < lm0[0].y - 0.05;
  const up1 = lm1[12].y < lm1[0].y - 0.06 && lm1[8].y < lm1[0].y - 0.05;
  if (!up0 || !up1) return false;

  // 非攥拳：中指尖到手腕距离 > 0.10
  if (dist2(lm0[12], lm0[0]) <= 0.10 || dist2(lm1[12], lm1[0]) <= 0.10) return false;
  return true;
}

/** 「双手张开」几何判定（需 list.length === 2，用于飞旋切换圣诞树 <-> 写字画布） */
function isBothHandsOpen(list, hs, prayerNow) {
  if (prayerNow || list.length !== 2 || hs.length !== 2) return false;
  const h0 = hs[0], h1 = hs[1];
  const open0 = h0.openness > 0.56 && !h0.pinch && !h0.point;
  const open1 = h1.openness > 0.56 && !h1.pinch && !h1.point;
  if (!open0 || !open1) return false;
  // 两掌心（landmark 9）间距 > 0.20
  const palmDist = dist2(list[0][9], list[1][9]);
  return palmDist > 0.20;
}

function updateGesture(results) {
  const list = results.landmarks || [];
  currentLandmarks = list;
  gesture.handCount = list.length;
  gesture.handPresent = list.length > 0;
  const tNow = now();

  if (list.length === 0) {
    smoothOpenness += (0 - smoothOpenness) * 0.2;
    smoothScale += (1 - smoothScale) * 0.15;
    smoothSpin += (0 - smoothSpin) * 0.2;
    gesture.openness = smoothOpenness;
    gesture.pinch = false;
    gesture.point = false;
    gesture.scale = smoothScale;
    gesture.spin = smoothSpin;
    gesture.spinActive = false;
    gesture.bothOpen = false;
    gesture.bothOpenProgress = 0;
    gesture.prayerActive = false;
    bothOpenHoldStart = 0;
    prayerHoldStart = 0;
    lastPalmAngle = null;
    pointStates[0] = pointStates[1] = false;
    pinchStates[0] = pinchStates[1] = false;
    pointSince[0] = pointSince[1] = 0;
    pinchSince[0] = pinchSince[1] = 0;
    gesture.pathActive = false;
    gesture.mode = "idle";
    renderDebug("未检测到手\n把手伸到摄像头前试试");
    return list;
  }

  const hs = list.map((lm, i) => classifyHand(lm, i));
  for (let i = hs.length; i < 2; i++) { pinchStates[i] = false; pointStates[i] = false; }

  // 双手专属手势检测：双手合十 & 双手张开
  const prayerGeom = list.length === 2 && isPrayerHands(list[0], list[1]);
  const bothOpenGeom = isBothHandsOpen(list, hs, prayerGeom);
  gesture.prayerActive = prayerGeom;
  gesture.bothOpen = bothOpenGeom;

  // 1) 双手合十：仅在圣诞树界面且未转场/未祈愿时检测，稳定 240ms 触发 2.0s 祈愿过渡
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

  // 2) 双手张开：保持 400ms 触发飞旋切换（冷却 2600ms）
  const canSwitchScene =
    (gesture.sceneMode === "tree" || gesture.sceneMode === "canvas") &&
    gesture.wishPhase === "idle" &&
    tNow >= bothOpenCooldownUntil;
  if (bothOpenGeom && canSwitchScene) {
    if (!bothOpenHoldStart) bothOpenHoldStart = tNow;
    const held = tNow - bothOpenHoldStart;
    gesture.bothOpenProgress = clamp(held / BOTH_OPEN_HOLD_MS, 0, 1);
    if (held >= BOTH_OPEN_HOLD_MS) {
      bothOpenHoldStart = 0;
      gesture.bothOpenProgress = 0;
      bothOpenCooldownUntil = tNow + BOTH_OPEN_COOLDOWN_MS;
      if (gesture.sceneMode === "tree") {
        startTransitionToCanvas();
      } else if (gesture.sceneMode === "canvas") {
        startTransitionToTree();
      }
    }
  } else {
    bothOpenHoldStart = 0;
    gesture.bothOpenProgress = 0;
  }

  // 平滑张合度与缩放，消除识别抖动
  const rawOpenness = hs.reduce((s, h) => s + h.openness, 0) / hs.length;
  smoothOpenness += (rawOpenness - smoothOpenness) * 0.32;
  gesture.openness = smoothOpenness;
  const twoHandSpecial = prayerGeom || bothOpenGeom;
  gesture.pinch = !twoHandSpecial && hs.some(h => h.pinch);
  gesture.point = !twoHandSpecial && hs.some(h => h.point);

  // 主导手：优先正在指向的，其次捏合的
  let pointerIdx = hs.findIndex(h => h.point);
  if (pointerIdx < 0) pointerIdx = hs.findIndex(h => h.pinch);
  if (pointerIdx < 0) pointerIdx = 0;
  leadHandIdx = pointerIdx;
  const pointer = hs[pointerIdx] || hs[0];
  const pincer = hs.find(h => h.pinch) || pointer;

  // —— 手掌顺/逆时针旋转 → 角速度 ——
  const pa = pointer.palmAngle;
  let spinActive = false;
  if (lastPalmAngle !== null && tNow - lastPalmAngleTime < 100) {
    let d = pa - lastPalmAngle;
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    if (Math.abs(d) > 0.014) {
      const dtSec = Math.max((tNow - lastPalmAngleTime) / 1000, 0.016);
      const SPIN_GAIN = 1.7;
      let rawSpin = clamp((d / dtSec) * SPIN_GAIN, -3.2, 3.2);
      if (Math.abs(rawSpin) < 0.28) rawSpin = 0;
      smoothSpin += (-rawSpin - smoothSpin) * 0.5;
      spinActive = Math.abs(rawSpin) > 0;
    } else {
      smoothSpin *= 0.82;
    }
  }
  const indexLeading = gesture.point || gesture.pinch || twoHandSpecial;
  if (indexLeading) { smoothSpin = 0; spinActive = false; }
  if (!spinActive) smoothSpin *= 0.94;
  lastPalmAngle = pa;
  lastPalmAngleTime = tNow;
  gesture.spin = smoothSpin;
  gesture.spinActive = Math.abs(smoothSpin) > 0.1 && !indexLeading;
  if (!gesture.spinActive) gesture.spin = 0;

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

  // 双手：手掌间距 → 整体缩放；单手：张合度 → 轻微缩放（均平滑）
  let rawScale;
  if (hs.length >= 2) {
    const span = dist2(hs[0].palm, hs[1].palm);
    rawScale = lerp(0.72, 1.62, smoothstep(0.12, 0.68, span));
  } else {
    rawScale = 0.82 + 0.36 * gesture.openness;
  }
  smoothScale += (rawScale - smoothScale) * 0.18;
  gesture.scale = smoothScale;

  // 保留数据结构但不向树上方绘制任何拖尾
  gesture.palmPath.length = 0;
  gesture.pathActive = false;

  // 模式优先级：双手合十 > 双手张开 > 指向(仅画布书写) > 捏合 > 旋转 > 握拳/张开
  gesture.mode = prayerGeom ? "prayer"
    : bothOpenGeom ? "both-open"
    : gesture.point ? "point"
    : gesture.pinch ? "pinch"
    : gesture.spinActive ? "spin"
    : gesture.openness < 0.32 ? "fist"
    : "open";

  if (debugOn) {
    const fmt = (h, i) => `手${i} 指[${h.exts.map(e => e.toFixed(2)).join(" ")}] ` +
      `弯${h.indexBend.toFixed(0)}° 伸距${(h.indexReach || 0).toFixed(2)} ` +
      `圈${h.pinchRatio.toFixed(2)} ` +
      `${h.point ? "●指" : "○"}${h.pinch ? "捏" : ""} 张${h.openness.toFixed(2)}`;
    const lines = hs.map(fmt);
    const span9 = list.length === 2 ? dist2(list[0][9], list[1][9]).toFixed(2) : "-";
    lines.push(`→ 场景 ${gesture.sceneMode}  模式 ${gesture.mode}  祈愿 ${gesture.wishPhase}`);
    lines.push(`双手张开:${bothOpenGeom ? "✓" : "✗"}(距${span9})  双手合十:${prayerGeom ? "✓" : "✗"}`);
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
  const accent = gesture.pinch ? "#ffe6a8" : gesture.point ? "#bfe9d3" : "#f0d9a6";

  landmarksList.forEach((lm, hi) => {
    overlayCtx.strokeStyle = accent;
    overlayCtx.globalAlpha = 0.85;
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
      overlayCtx.fillStyle = "rgba(255,232,184,0.9)";
      overlayCtx.fill();
    }
    // 捏合高亮圈
    if (pinchStates[hi]) {
      const x = (lm[4].x + lm[8].x) / 2 * w;
      const y = (lm[4].y + lm[8].y) / 2 * h;
      overlayCtx.beginPath();
      overlayCtx.arc(x, y, 18, 0, Math.PI * 2);
      overlayCtx.strokeStyle = "rgba(255,226,160,0.9)";
      overlayCtx.lineWidth = 2;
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
    if (gesture.bothOpen) {
      label = ["双手张开 · 返回", "保持片刻，平滑回到圣诞树", clamp(0.2 + gesture.bothOpenProgress * 0.8, 0.2, 1)];
    } else if (gesture.point) {
      label = ["画布 · 荧光落笔", "食指隔空挥毫，星尘随笔尖绽放", 1];
    } else {
      label = ["星光写字画布", "单指隔空写字 · 鼠标直写 · 双手张开返回树", 0.35];
    }
  } else if (gesture.wishPhase === "charging") {
    label = ["双手合十 · 祈愿", "心愿凝聚中，2 秒后绽放祝福语…", clamp(gesture.prayerProgress, 0.1, 1)];
  } else if (gesture.wishPhase === "showing") {
    label = ["星光祝福", "愿这一句温柔，落在你的冬夜里", 1];
  } else {
    label = {
      idle: ["等待手势", "握拳聚树 · 双手张开进画布 · 双手合十祈愿", 0.15],
      fist: ["握拳 · 聚合", "星光收拢，化作一棵圣诞树", 1 - gesture.openness],
      open: ["张开 · 绽放", "单手张合扩散 · 双手张开飞旋进画布", gesture.openness],
      pinch: grabbedRec
        ? ["捏合 · 赏图", `已抓取「${grabbedRec.caption || "圣诞回忆"}」· 松手放回`, 1]
        : ["捏合 · 抓图", "对准树上照片捏合，即可拉近放大", 0.9],
      spin: ["旋掌 · 转动", "顺 / 逆时针转动手掌，让树旋转", 0.7],
      point: ["单指姿态", "双手张开进入专属写字画布后即可隔空写字", 0.45],
      "both-open": ["双手张开 · 切画布", "保持 0.4 秒，圣诞树飞速旋转进入写字画布", clamp(0.2 + gesture.bothOpenProgress * 0.8, 0.2, 1)],
      prayer: ["双手合十 · 祈愿", "保持合十，2 秒光环汇聚后绽放祝福", 0.9],
    }[gesture.mode] || ["等待手势", "", 0.2];
  }

  els.gestureTitle.textContent = label[0];
  els.gestureSub.textContent = label[1];
  els.gestureMeter.style.transform = `scaleX(${clamp(label[2], 0.08, 1)})`;

  const dockMode = gesture.wishPhase !== "idle" ? "prayer" : gesture.mode;
  els.gestureDock.querySelectorAll(".gesture-item").forEach(item => {
    item.classList.toggle("is-active", item.dataset.gesture === dockMode);
  });

    // 摄像头预览小窗在已开启摄像头时可供随时切换，但绝不遮挡圣诞树主体
    const handCountText = gesture.handCount + " / 2";
    if (els.handCount.textContent !== handCountText) els.handCount.textContent = handCountText;
    els.cameraPanel.classList.toggle("is-tracking", gesture.handPresent);
    els.videoPlaceholder.style.opacity = gesture.handPresent ? "0" : "1";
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
      showToast("已进入星光写字画布 · 单指隔空或鼠标挥毫 ✦", 2400);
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
   六·五、双手合十祈愿 —— 精准 2.0 秒光环凝聚过渡 → 绽放祝福语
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

/** 触发「双手合十」祈愿：0~2000ms 金色星芒汇聚 → 满 2000ms 绽放祝福语 */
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
  // 摄像头预览小窗默认安静收起在右下角，用户想看时点顶栏摄像头按钮展开，不遮挡圣诞树
  els.cameraPanel.classList.remove("is-visible");
  els.cameraPanel.classList.add("is-collapsed");
  setTimeout(() => { els.intro.style.display = "none"; }, 1000);
  showWelcomeOnce();
}

async function startCamera() {
  if (stream) { enterExperience(true); startLoop(); return; }

  const defaultCamLabel = isMobileViewport() ? "架起手机开前置手势" : "开启摄像头";

  // 摄像头 HTTPS 安全上下文检测（手机端非 HTTPS 局域网 HTTP 友好降级到流畅触控模式）
  if (!window.isSecureContext || !navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
    enterExperience(false);
    showToast(
      "当前为非 HTTPS 链接，手机浏览器会拦截摄像头；已为你切入流畅触控模式，使用 GitHub Pages 等 HTTPS 链接即可开启手机前置手势",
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
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false,
    });
    els.webcam.srcObject = stream;
    await els.webcam.play();
    els.overlay.width = els.webcam.videoWidth || 1280;
    els.overlay.height = els.webcam.videoHeight || 720;
    els.webcam.classList.add("is-playing");
    lastVideoTime = -1;
    enterExperience(true);
    startLoop();
    showToast("摄像头已开启 · 试试握拳与张开 ✦", 3600);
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
  } else {
    setStatus(handLandmarker ? "点击开启摄像头" : "手势模型加载中…", handLandmarker ? "ready" : "");
    startCamera();
  }
});
els.cameraClose.addEventListener("click", () => {
  els.cameraPanel.classList.remove("is-visible");
  els.cameraPanel.classList.add("is-collapsed");
});

// 手势训练师：初始化面板 + 顶栏入口
initTrainer();
$("trainer-btn").addEventListener("click", showTrainer);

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
  if (learnConfig.previewMode) exitCinema(); else enterCinema();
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

  function frame(t) {
    requestAnimationFrame(frame);
    if (!stream || !handLandmarker || els.webcam.readyState < 2) return;
    // 即使视频帧短暂卡顿，也持续驱动手势抓取的 320ms 滞回释放判断
    if (els.webcam.currentTime === lastVideoTime) {
      if (gesture.grabMode === "gesture") updateGesturePhotoGrab(t);
      return;
    }
    lastVideoTime = els.webcam.currentTime;

    let results;
    try {
      results = handLandmarker.detectForVideo(els.webcam, t);
    } catch (e) {
      console.error("detectForVideo", e);
      return;
    }

    const landmarks = updateGesture(results);

    // —— 机器学习识别：对主导手提取特征 → 预测 → 可选接管 ——
    const learnLm = currentLandmarks[leadHandIdx] || currentLandmarks[0];
    recognize(learnLm || null);
    applyTakeover();

    drawOverlay(landmarks);
    drawTrail();
    updateGesturePhotoGrab(t);
    updateHUD();
    updateTrainer(t);
  }
  requestAnimationFrame(frame);
}

/* ============================================================
   十·五、照片 3D 抓取放大（手势 pinch 滞回防抖 + 鼠标点击锁定）
   ============================================================ */
const PINCH_RELEASE_DEBOUNCE_MS = 320;
let lastPinchActiveAt = 0;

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
  // 命中半径内优先抓最近的照片；若用户直接对着树捏合且距离在宽容范围内也友好捕获
  if (bestDist <= radiusPx) return best;
  return null;
}

function updateGesturePhotoGrab(nowMs) {
  // 仅在圣诞树主界面且未祈愿时允许手势抓图
  if (gesture.sceneMode !== "tree" || gesture.wishPhase !== "idle") return;
  // 鼠标锁定态不被手势自动覆盖（除非用户手动放回）
  if (gesture.grabMode === "locked") return;

  const isPinching = gesture.handPresent && gesture.pinch && !gesture.bothOpen && !gesture.prayerActive;
  if (isPinching) {
    lastPinchActiveAt = nowMs;
    // 已经抓中某张照片：锁定该照片，避免轻微抖动在两张之间反复跳切
    if (gesture.grabMode === "gesture" && gesture.grabbedPhotoId !== null) {
      return;
    }
    const radius = Math.max(135, Math.min(window.innerWidth, window.innerHeight) * 0.24);
    let hit = findNearestScreenPhoto(gesture.pinchX, gesture.pinchY, radius);
    // 兜底：若捏合点附近没直接扫到，但屏幕中心附近有照片，则兜底抓取离屏幕中心最近的
    if (!hit) hit = findNearestScreenPhoto(0.5, 0.5, radius * 1.15);
    if (hit) {
      setGrabbedPhoto(hit.id, "gesture");
    }
  } else if (gesture.grabMode === "gesture" && gesture.grabbedPhotoId !== null) {
    // 滞回防抖：等待 ~320ms 再释放飞回树上，防止 MediaPipe 掉帧闪烁
    if (nowMs - lastPinchActiveAt >= PINCH_RELEASE_DEBOUNCE_MS) {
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
        els.musicStatusHint.textContent = st.source === "local"
          ? "正在播放本地音频 · 星光随旋律律动"
          : "正在演奏圣诞八音盒 · 星光随旋律律动";
      } else if (!st.unlocked) {
        els.musicStatusHint.textContent = "等待交互解锁音频 · 点击播放开启圣诞旋律";
      } else {
        els.musicStatusHint.textContent = "已暂停 · 点击播放或切换圣诞曲目";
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
        ? `画布已保留 ${st.strokeCount} 笔作品 · 双手张开或点击上方按钮飞旋进入`
        : "圣诞树界面禁止误画；双手张开保持 0.4s 或点上方按钮飞旋进入画布";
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
    showToast(e.target.checked ? "画布单指隔空写字已开启 ✦" : "画布单指隔空写字已暂停", 1600);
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

  // 双手合十祈愿 2 秒过渡预览按钮（无摄像头也能完整预览）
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

  // 微弱音频能量可视化（驱动 EQ 条高度）
  const eqBars = els.musicEq ? [...els.musicEq.querySelectorAll("i")] : [];
  requestAnimationFrame(function animateEq(nowT) {
    requestAnimationFrame(animateEq);
    if (!eqBars.length) return;
    const e = getAudioEnergy();
    if (e > 0.004) {
      eqBars.forEach((bar, i) => {
        const wave = 0.55 + 0.45 * Math.sin(nowT * 0.012 + i * 1.45);
        const scaleY = clamp(0.18 + e * 0.95 * wave, 0.16, 1);
        bar.style.transform = `scaleY(${scaleY.toFixed(2)})`;
      });
    } else {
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

// 键盘快捷：Esc 关闭放大照片 / 大图 / 手势训练师 / 面板 / 返回圣诞树 / 净屏观赏
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (els.dedicationEditor.classList.contains("is-open")) closeDedicationEditor();
  else if (gesture.sceneMode === "canvas") startTransitionToTree();
  else if (gesture.grabbedPhotoId !== null) clearGrabbedPhoto();
  else if (viewerState.open) closeViewer();
  else if (isTrainerOpen()) hideTrainer();
  else if (els.memoryPanel.classList.contains("is-open")) closeMemory();
  else if (learnConfig.previewMode) exitCinema();
});

console.log("✅ 全部交互已绑定");

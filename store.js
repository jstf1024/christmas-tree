// ============================================================
// store.js — 单一数据源 + 极简事件总线
// 负责解耦「手势/UI 层(app.js)」与「3D 场景层(main.js)」
// ============================================================

/** 手势状态：由 app.js 每帧写入，main.js 每帧读取 */
export const gesture = {
  handPresent: false,   // 是否检测到手
  handCount: 0,         // 0 / 1 / 2
  openness: 0,          // 0=握拳 … 1=完全张开（取所有手的平均）
  spread: 0,            // 0=聚合成树 … 1=完全散开（平滑插值后的目标）
  scale: 1,             // 由双手间距 / 张合度推导的整体缩放
  spin: 0,              // 已停用旋掌转动，恒为 0（保留字段避免外部读取报错）
  palmAngle: null,      // 保留字段
  pinch: false,         // 保留字段
  point: false,         // 仅食指伸出
  pointX: 0,            // 食指指尖归一化屏幕坐标（已镜像，0..1）
  pointY: 0,
  pinchX: 0,            // 捏合/抓取中点归一化屏幕坐标
  pinchY: 0,
  indexX: 0,            // 食指尖原始位置（镜像后）
  indexY: 0,
  palmX: 0,             // 主手掌中心归一化屏幕坐标
  palmY: 0,
  palmPath: [],         // 手掌运动路径（保留结构，不在树上绘制）
  pathActive: false,
  // 双场景状态机：圣诞树 <-> 专属手势写字画布
  sceneMode: "tree",        // 'tree' | 'transition-to-canvas' | 'canvas' | 'transition-to-tree'
  transitionSpinBoost: 0,   // 转场附加自旋角速度（rad/s，最高约 ~15 rad/s）
  transitionFade: 1,        // 转场树体透明度（1=完整，0=淡出）
  transitionEnergy: 0,      // 0..1，驱动加速转场时树体粒子绽放与星辉爆发
  // 双手/手势专属状态
  bothOpen: false,          // 双手张开（树态：散开旋转 + 照片依次划过）
  bothOpenProgress: 0,      // 0..1
  twoHandGrab: false,       // 双手持续抓取（树态：保持放大眼前照片，松开回树）
  twoHandGrabX: 0.5,        // 双手抓取中心 X（镜像后 0..1）
  twoHandGrabY: 0.5,        // 双手抓取中心 Y（0..1）
  peaceActive: false,       // 反剪刀手（树态任意手进画布，画布态仅左手退回圣诞树）
  peaceProgress: 0,         // 0..1，反剪刀手触发蓄力进度
  prayerActive: false,      // 单手竖大拇指 👍 许愿手势（保留字段名以兼容 3D 祈愿过渡链路）
  prayerProgress: 0,        // 0..1，2.0 秒祈愿过渡进度
  wishPhase: "idle",        // 'idle' | 'charging' | 'showing'
  wishActive: false,        // 祝福文案展示中，粒子保持隐去
  mode: "idle",             // idle | fist | open | both-open | two-hand-grab | peace | prayer
  // 专属写字画布（sceneMode === 'canvas'）双手分工：
  //   - 右手：拇指+食指捏合（👌）落墨写字；松开捏合移动光标 + 悬停选色；握紧拳休息隐藏光标
  //   - 左手：左右滑切颜色，向上滑切笔触大小，向下滑撤销上一笔；左手反剪刀手返回圣诞树
  //   - 双手：双手食指交叉（✕）撤销上一笔（与左手下滑双通道互锁）
  canvasRightPresent: false,  // 当前是否检测到真实右手
  canvasRightX: 0.5,          // 镜像后的归一化屏幕坐标 X（0..1）
  canvasRightY: 0.5,          // 镜像后的归一化屏幕坐标 Y（0..1）
  canvasRightMode: "none",    // 'none' | 'move' | 'draw'
  canvasLeftPresent: false,   // 当前是否检测到真实左手（四向滑动切色/大小/撤销 + 反剪刀手返回）
  canvasLeftSwipeDir: "",     // 最近一次左手滑动方向提示（'left' | 'right' | 'up' | 'down' | ''）
  canvasLeftSwipeAt: 0,       // 最近一次左手滑动时间戳
  canvasUndoActive: false,    // 双手食指交叉（✕）撤销手势激活态
  canvasUndoProgress: 0,      // 0..1，双手食指交叉撤销蓄力进度
  canvasUndoAt: 0,            // 最近一次触发手势撤销的时间戳
  // 音频节拍律动（由 audio.js / main.js 同步）
  beatPulse: 0,               // 0..1，鼓点/重拍瞬态脉冲
  beatBpm: 0,                 // 估算或合成器 BPM
  // 照片 3D 抓取放大状态
  grabbedPhotoId: null,     // 当前被 3D 抓取放大的照片 ID（null 表示无）
  grabMode: "none",         // "none" | "gesture" | "locked"
  frontPhotoId: null,       // 双手张开环绕划过时当前最靠近镜头正前方的照片 ID
  // 手势识别：物理镜像下用户举右手/左手已做前置镜头镜像校正
  mirrorHands: true,        // 默认前置摄像头镜像校正（用户真实右手→画布主手，真实左手→滑动切色/大小）
};

/** 场景模式切换辅助（统一维护状态并派发事件） */
export function setSceneMode(nextMode) {
  const prev = gesture.sceneMode;
  if (prev === nextMode) return false;
  gesture.sceneMode = nextMode;
  bus.emit("scene:mode-change", { mode: nextMode, prev });
  return true;
}

/** 3D 照片抓取状态辅助（统一维护状态并派发事件） */
export function setGrabbedPhoto(id, mode = "none") {
  const nextId = id == null ? null : id;
  const nextMode = nextId == null ? "none" : (mode === "none" ? "locked" : mode);
  const prevId = gesture.grabbedPhotoId;
  const prevMode = gesture.grabMode;
  if (prevId === nextId && prevMode === nextMode) return false;

  gesture.grabbedPhotoId = nextId;
  gesture.grabMode = nextMode;
  bus.emit("photo:grab-change", {
    id: nextId,
    mode: nextMode,
    prevId,
    prevMode,
  });
  if (nextId !== null && prevId !== nextId) {
    bus.emit("sfx:play", { type: "photo-grab" });
  } else if (nextId === null && prevId !== null) {
    bus.emit("sfx:play", { type: "photo-release" });
  }
  return true;
}

export function clearGrabbedPhoto() {
  return setGrabbedPhoto(null, "none");
}

/** 照片数据：每张 {id, src, caption, ...运行态由 main.js 填充} */
export const photos = [];
let _photoId = 0;
export function nextPhotoId() { return ++_photoId; }

/** 极简事件总线 */
const _listeners = new Map();
export const bus = {
  on(name, fn) {
    if (!_listeners.has(name)) _listeners.set(name, new Set());
    _listeners.get(name).add(fn);
    return () => bus.off(name, fn);
  },
  off(name, fn) { _listeners.get(name)?.delete(fn); },
  emit(name, payload) {
    const set = _listeners.get(name);
    if (set) for (const fn of set) {
      try { fn(payload); } catch (e) { console.error(`[bus] ${name}`, e); }
    }
  },
};

/** UI 提示辅助（app.js 实现，main.js 可调用） */
export const ui = {
  toast: (msg, dur) => bus.emit("ui:toast", { msg, dur }),
};

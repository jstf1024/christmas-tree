// ============================================================
// wish-text-3d.js — 3D 发光粒子祝福语系统（模式 B）
// 离屏 Canvas 采样中英文文字像素 → THREE.Points 飞散汇聚成 3D 发光祝福语
// ============================================================

import * as THREE from "three";
import { gesture, bus } from "./store.js";

export const WISH_PALETTES = [
  { key: "gold", name: "香槟暖金", c1: 0xfff7e2, c2: 0xffd27a, c3: 0xf4aa4e },
  { key: "ice",  name: "极光冰蓝", c1: 0xf2fbff, c2: 0x9ce3ff, c3: 0x5ab8f5 },
  { key: "rose", name: "星雾玫瑰", c1: 0xfff3f8, c2: 0xffb3d4, c3: 0xff7eb3 },
  { key: "warm", name: "圣诞暖白", c1: 0xffffff, c2: 0xffe9c8, c3: 0xffb8a6 },
];

export const WISH_PRESETS = [
  "圣诞快乐 ✨",
  "Merry Christmas",
  "愿岁岁常欢愉",
  "和你一起看星光",
];

const PALETTE_MAP = Object.fromEntries(WISH_PALETTES.map((p) => [p.key, p]));

const VERT = `
  attribute vec3 aOrigin;
  attribute vec3 aTarget;
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;
  uniform float uProgress;
  uniform float uTime;
  uniform float uDpr;
  uniform float uOpacity;
  uniform float uEnergy;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    // 每颗粒子有轻微错峰，飞聚更具星尘感
    float delay = fract(aPhase * 0.15915) * 0.24;
    float p = clamp((uProgress - delay) / (1.0 - delay), 0.0, 1.0);
    // cubic easeOut
    float ease = 1.0 - pow(1.0 - p, 3.0);

    vec3 pos = mix(aOrigin, aTarget, ease);
    // 飞聚途中加一点螺旋飘移，落地后微幅呼吸
    float arc = (1.0 - ease) * 0.55;
    pos.x += cos(uTime * 1.4 + aPhase) * arc;
    pos.y += sin(uTime * 1.6 + aPhase * 1.3) * arc + sin(uTime * 1.2 + aPhase) * 0.018 * ease;
    pos.z += sin(uTime * 1.1 + aPhase * 0.7) * arc * 0.5;

    vColor = aColor;
    float twinkle = 0.74 + 0.26 * sin(uTime * 2.8 + aPhase * 2.4) + uEnergy * 0.24;
    vAlpha = clamp(twinkle, 0.0, 1.25) * uOpacity * (0.25 + 0.75 * ease);

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = aSize * uDpr * (68.0 / max(-mv.z, 0.2)) * (1.0 + uEnergy * 0.16);
    gl_Position = projectionMatrix * mv;
  }
`;

const FRAG = `
  precision mediump float;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    float core = smoothstep(0.20, 0.0, d);
    float halo = pow(smoothstep(0.5, 0.0, d), 1.45);
    float glow = core * 0.92 + halo * 0.56;
    vec3 lit = mix(vColor, vec3(1.0), core * 0.42);
    gl_FragColor = vec4(lit, glow * clamp(vAlpha, 0.0, 1.0));
  }
`;

let sceneRef = null;
let group = null;
let points = null;
let uniforms = null;

const state = {
  text: "",
  paletteKey: "gold",
  visible: false,
  pointCount: 0,
};

let progressCur = 0;
let progressTarget = 0;
let opacityCur = 0;
let opacityTarget = 0;
let photoAvoidCur = 0;
let pendingDispose = false;
let currentHalfSpanX = 3.6;

function isMobileViewport() {
  return window.innerWidth <= 768 || /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "");
}
function getWishDpr() {
  return Math.min(window.devicePixelRatio || 1, isMobileViewport() ? 1.75 : 2);
}

const _forward = new THREE.Vector3();
const _up = new THREE.Vector3();
const _targetPos = new THREE.Vector3();

function emitState() {
  bus.emit("wish3d:state", getWishTextState());
}

export function getWishTextState() {
  return {
    text: state.text,
    paletteKey: state.paletteKey,
    visible: state.visible,
    pointCount: state.pointCount,
    palettes: WISH_PALETTES,
    presets: WISH_PRESETS,
  };
}

/** 离屏 Canvas 渲染中英文祝福语并自适应采样 1200..2800 点 */
function sampleTextPoints(rawText) {
  const text = String(rawText || "").trim();
  if (!text) return [];

  const off = document.createElement("canvas");
  const W = 1200;
  const H = 300;
  off.width = W;
  off.height = H;
  const c = off.getContext("2d", { willReadFrequently: true });

  // 按视觉长度自适应字号
  const chars = [...text];
  const visualLen = chars.reduce((s, ch) => s + (/[\u2E80-\u9FFF\uFF00-\uFFEF]/.test(ch) ? 1.0 : 0.62), 0);
  let fontSize = 136;
  if (visualLen > 7) fontSize = Math.max(54, Math.floor((136 * 7.2) / visualLen));

  const fontStack = `"Microsoft YaHei", "PingFang SC", "Noto Serif SC", "Songti SC", "Segoe UI Emoji", sans-serif`;
  c.clearRect(0, 0, W, H);
  c.font = `600 ${fontSize}px ${fontStack}`;
  // 若仍超宽再二次缩放确保完整不裁切
  const measured = c.measureText(text).width;
  if (measured > W - 90) {
    fontSize = Math.max(42, Math.floor(fontSize * ((W - 90) / measured)));
    c.font = `600 ${fontSize}px ${fontStack}`;
  }

  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = "#ffffff";
  c.fillText(text, W / 2, H / 2);

  const img = c.getImageData(0, 0, W, H).data;

  // 先用较细步长扫描，再自适应抽稀到 1200..2800 点
  const rawPts = [];
  let minX = W, maxX = 0, minY = H, maxY = 0;
  const baseStep = 3;
  for (let y = 0; y < H; y += baseStep) {
    for (let x = 0; x < W; x += baseStep) {
      const a = img[(y * W + x) * 4 + 3];
      if (a > 90) {
        rawPts.push({ x, y, a: a / 255 });
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (!rawPts.length) return [];

  // 若点数不足 1200，补密采样（step=2）
  let pts = rawPts;
  if (pts.length < 1100) {
    pts = [];
    for (let y = Math.max(0, minY - 2); y <= Math.min(H - 1, maxY + 2); y += 2) {
      for (let x = Math.max(0, minX - 2); x <= Math.min(W - 1, maxX + 2); x += 2) {
        const a = img[(y * W + x) * 4 + 3];
        if (a > 80) pts.push({ x, y, a: a / 255 });
      }
    }
  }

  // 控制总点数上限 ~2600（均匀随机抽样）
  const MAX_PTS = 2600;
  if (pts.length > MAX_PTS) {
    const picked = [];
    const stride = pts.length / MAX_PTS;
    for (let i = 0; i < MAX_PTS; i++) {
      const idx = Math.min(pts.length - 1, Math.floor(i * stride + Math.random() * stride * 0.5));
      picked.push(pts[idx]);
    }
    pts = picked;
  }

  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);

  // 归一化映射到世界尺度：最大宽度约 7.2，最大高度约 1.95
  const scale = Math.min(7.2 / spanX, 1.95 / spanY, 0.0115);
  currentHalfSpanX = Math.max(0.8, (spanX * scale) * 0.5);

  return pts.map((p) => ({
    x: (p.x - cx) * scale + (Math.random() - 0.5) * 0.025,
    y: -(p.y - cy) * scale + (Math.random() - 0.5) * 0.025,
    z: (Math.random() - 0.5) * 0.14,
    nx: (p.x - minX) / spanX,
    a: p.a,
  }));
}

function disposePoints() {
  if (!points) return;
  group?.remove(points);
  points.geometry.dispose();
  points.material.dispose();
  points = null;
  uniforms = null;
  state.pointCount = 0;
}

function buildPointsGeometry(sampled, paletteKey) {
  const pal = PALETTE_MAP[paletteKey] || WISH_PALETTES[0];
  const c1 = new THREE.Color(pal.c1);
  const c2 = new THREE.Color(pal.c2);
  const c3 = new THREE.Color(pal.c3);
  const tmp = new THREE.Color();

  const N = sampled.length;
  const origins = new Float32Array(N * 3);
  const targets = new Float32Array(N * 3);
  const colors = new Float32Array(N * 3);
  const sizes = new Float32Array(N);
  const phases = new Float32Array(N);

  for (let i = 0; i < N; i++) {
    const p = sampled[i];
    // 起始位置：从圣诞树光晕周围（偏下、略宽散落）飞散汇聚成形
    const ang = Math.random() * Math.PI * 2;
    const rad = 1.2 + Math.random() * 4.4;
    origins[i * 3] = Math.cos(ang) * rad;
    origins[i * 3 + 1] = -3.8 + Math.random() * 4.2;
    origins[i * 3 + 2] = Math.sin(ang) * rad * 0.65 - 1.2;

    targets[i * 3] = p.x;
    targets[i * 3 + 1] = p.y;
    targets[i * 3 + 2] = p.z;

    // 渐变色 + 微亮点
    const t = p.nx;
    if (t < 0.5) tmp.copy(c1).lerp(c2, t * 2);
    else tmp.copy(c2).lerp(c3, (t - 0.5) * 2);
    tmp.offsetHSL((Math.random() - 0.5) * 0.02, 0, (Math.random() - 0.5) * 0.08);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;

    sizes[i] = Math.random() < 0.14 ? 1.85 + Math.random() * 0.85 : 1.05 + Math.random() * 0.65;
    phases[i] = Math.random() * Math.PI * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(targets, 3));
  geo.setAttribute("aOrigin", new THREE.BufferAttribute(origins, 3));
  geo.setAttribute("aTarget", new THREE.BufferAttribute(targets, 3));
  geo.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));

  uniforms = {
    uProgress: { value: 0 },
    uTime: { value: 0 },
    uDpr: { value: getWishDpr() },
    uOpacity: { value: 0 },
    uEnergy: { value: 0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 20;
  group.add(points);
  state.pointCount = N;
}

/* --------------------- 对外接口 --------------------- */
export function initWishText3D(scene) {
  sceneRef = scene;
  if (!group) {
    group = new THREE.Group();
    group.position.set(0, 4.9, 3.2);
    sceneRef.add(group);
  }
  emitState();
}

export function setWishText(text, paletteKey) {
  if (!group) return false;
  const clean = String(text || "").trim().slice(0, 28);
  if (!clean) {
    clearWishText();
    return false;
  }
  if (paletteKey && PALETTE_MAP[paletteKey]) {
    state.paletteKey = paletteKey;
  }

  const sampled = sampleTextPoints(clean);
  if (!sampled.length) {
    bus.emit("ui:toast", { msg: "未能识别有效文字，换一句试试", dur: 2000 });
    return false;
  }

  disposePoints();
  buildPointsGeometry(sampled, state.paletteKey);

  state.text = clean;
  state.visible = true;
  progressCur = 0;
  progressTarget = 1;
  opacityCur = 0.05;
  opacityTarget = 1;
  pendingDispose = false;
  bus.emit("sfx:play", { type: "tree-spread" });
  emitState();
  return true;
}

export function setWishPalette(paletteKey) {
  if (!PALETTE_MAP[paletteKey]) return;
  state.paletteKey = paletteKey;
  if (state.visible && state.text) {
    // 实时重着色，保持已凝聚状态
    const sampled = sampleTextPoints(state.text);
    if (sampled.length) {
      disposePoints();
      buildPointsGeometry(sampled, state.paletteKey);
      progressCur = 0.35;
      progressTarget = 1;
      opacityCur = 0.7;
      opacityTarget = 1;
    }
  }
  emitState();
}

export function clearWishText() {
  state.visible = false;
  progressTarget = 0;
  opacityTarget = 0;
  pendingDispose = true;
  emitState();
}

export function resizeWishText3D() {
  if (uniforms) {
    uniforms.uDpr.value = getWishDpr();
  }
}

/** 每帧在 main.js 中调用：保持在树上方/前方安全视野区并平稳面向相机（竖屏自动缩窄绝不溢出） */
export function updateWishText3D(dt, time, camera, audioEnergy = 0, sceneFade = 1) {
  if (!group || !points || !uniforms) return;

  progressCur += (progressTarget - progressCur) * (1 - Math.exp(-dt * 2.5));
  opacityCur += (opacityTarget - opacityCur) * (1 - Math.exp(-dt * 4.2));
  const photoAvoidTarget = gesture.grabbedPhotoId !== null ? 1 : 0;
  photoAvoidCur += (photoAvoidTarget - photoAvoidCur) * (1 - Math.exp(-dt * 7.5));

  if (pendingDispose && opacityCur < 0.015) {
    disposePoints();
    pendingDispose = false;
    return;
  }

  // 定位在相机视野安全区：圣诞树中上方偏前，既不被顶部 HUD 挡，也不挡树心主体
  // 照片抓取放大时平滑上抬并压低不透明度避让，放回后平滑恢复
  if (camera) {
    camera.getWorldDirection(_forward);
    _up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    const isPortrait = camera.aspect < 0.85;
    const camDist = camera.position.length();
    const distFromCam = THREE.MathUtils.clamp(camDist * (isPortrait ? 0.56 : 0.64), 6.6, 14.5);
    const upOffset = distFromCam * ((isPortrait ? 0.27 : 0.25) + photoAvoidCur * 0.14) + Math.sin(time * 0.85) * 0.08;
    _targetPos.copy(camera.position)
      .addScaledVector(_forward, distFromCam)
      .addScaledVector(_up, upOffset);
    group.position.lerp(_targetPos, 1 - Math.exp(-dt * 7));
    group.quaternion.slerp(camera.quaternion, 1 - Math.exp(-dt * 8));

    // 根据该距离处视口可见宽度，自动约束 3D 祝福语整体缩放（竖屏窄画面左右留 12% 安全边距，绝不裁边）
    const visH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * distFromCam;
    const visW = visH * camera.aspect;
    const fullWidth = Math.max(1.6, currentHalfSpanX * 2);
    const fitScale = Math.min(1, (visW * (isPortrait ? 0.84 : 0.9)) / fullWidth);
    const curScale = THREE.MathUtils.lerp(group.scale.x, fitScale, 1 - Math.exp(-dt * 8));
    group.scale.setScalar(curScale);
  }

  const avoidOpacity = 1 - photoAvoidCur * 0.82; // 1.0 -> 0.18
  uniforms.uProgress.value = progressCur;
  uniforms.uTime.value = time;
  uniforms.uOpacity.value = opacityCur * sceneFade * avoidOpacity;
  uniforms.uEnergy.value = audioEnergy;
}

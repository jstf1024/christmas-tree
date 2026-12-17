// ============================================================
// main.js — Three.js 螺旋发光粒子圣诞树
// 纯发光点粒子 + 自定义 shader（位置插值在 GPU 完成，极致丝滑）
// ============================================================
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { gesture, photos, bus, nextPhotoId, clearGrabbedPhoto } from "./store.js";
import { getAudioBeatInfo } from "./audio.js";
import { initWishText3D, updateWishText3D, resizeWishText3D } from "./wish-text-3d.js";

console.log("✅ main.js loaded (螺旋发光粒子版)");

export let scene, camera, renderer, controls;

let booted = false;
let clock;
let treeRoot;
let treePoints, treeUniforms;
let ringGroup;
let heartGroup, heartLight, heartGlow;
let photoObjects = [];

const _v = new THREE.Vector3();
const _camForward = new THREE.Vector3();
const _camUp = new THREE.Vector3();
const _targetWorldPos = new THREE.Vector3();
const _targetLocalPos = new THREE.Vector3();
const _treeWorldQuat = new THREE.Quaternion();
const _targetLocalQuat = new THREE.Quaternion();
const _restPos = new THREE.Vector3();
const _restQuat = new THREE.Quaternion();
const _lookMat = new THREE.Matrix4();
const _rotYQuat = new THREE.Quaternion();
const _rotZQuat = new THREE.Quaternion();
const _axisY = new THREE.Vector3(0, 1, 0);
const _axisZ = new THREE.Vector3(0, 0, 1);
const _upWorld = new THREE.Vector3(0, 1, 0);
const _camLocalPos = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _pointerNdc = new THREE.Vector2();
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const rand = (a, b) => a + Math.random() * (b - a);

/* ============================================================
   一、程序化贴图
   ============================================================ */
function radialTexture(inner = "rgba(255,255,255,0.95)", mid = "rgba(180,220,255,0.35)", outer = "rgba(120,180,255,0)") {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, inner);
  g.addColorStop(0.3, mid);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 带相框 + 标题的照片贴图；图片异步加载完成后刷新 */
function frameTexture(image, caption) {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 640;
  const ctx = c.getContext("2d");
  const drawFrame = (drawn) => {
    ctx.clearRect(0, 0, 512, 640);
    const g = ctx.createLinearGradient(0, 0, 512, 640);
    g.addColorStop(0, "#f6ead0"); g.addColorStop(0.5, "#d9bd8c"); g.addColorStop(1, "#9a7742");
    ctx.fillStyle = g; roundRect(ctx, 6, 6, 500, 628, 16); ctx.fill();
    ctx.strokeStyle = "rgba(70,44,16,0.5)"; ctx.lineWidth = 3; roundRect(ctx, 14, 14, 484, 612, 12); ctx.stroke();
    ctx.fillStyle = "#0b1610"; roundRect(ctx, 30, 30, 452, 500, 6); ctx.fill();
    if (drawn) {
      ctx.save(); roundRect(ctx, 30, 30, 452, 500, 6); ctx.clip();
      drawCover(ctx, drawn, 30, 30, 452, 500); ctx.restore();
    } else {
      ctx.fillStyle = "rgba(255,225,170,0.12)";
      ctx.font = '64px "Apple Color Emoji","Segoe UI Emoji",serif';
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("🎄", 256, 280);
    }
    ctx.fillStyle = "rgba(20,12,4,0.35)"; roundRect(ctx, 30, 546, 452, 62, 5); ctx.fill();
    ctx.fillStyle = "#fff3d4"; ctx.font = '500 27px "Songti SC","SimSun",serif';
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    let text = String(caption || "圣诞回忆");
    if (text.length > 12) text = text.slice(0, 11) + "…";
    ctx.fillText(text, 256, 578);
  };
  drawFrame(null);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (image) {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => { drawFrame(img); tex.needsUpdate = true; };
    img.onerror = () => {};
    img.src = image;
  }
  return tex;
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function drawCover(ctx, img, x, y, w, h) {
  const ir = img.width / img.height, br = w / h;
  let sw, sh, sx, sy;
  if (ir > br) { sh = img.height; sw = sh * br; sx = (img.width - sw) / 2; sy = 0; }
  else { sw = img.width; sh = sw / br; sx = 0; sy = (img.height - sh) / 2; }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}
function demoDataURL(title, sub, c1, c2) {
  const c = document.createElement("canvas"); c.width = 512; c.height = 640;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 512, 640);
  g.addColorStop(0, c1); g.addColorStop(1, c2);
  ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 640);
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.globalAlpha = Math.random() * 0.7 + 0.2;
    ctx.beginPath(); ctx.arc(Math.random() * 512, Math.random() * 640, Math.random() * 1.8 + 0.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1; ctx.textAlign = "center";
  ctx.fillStyle = "rgba(255,244,218,0.96)"; ctx.font = '300 62px "Songti SC","SimSun",serif'; ctx.fillText(title, 256, 330);
  ctx.fillStyle = "rgba(255,244,218,0.72)"; ctx.font = '300 24px "Songti SC","SimSun",serif'; ctx.fillText(sub, 256, 380);
  return c.toDataURL("image/jpeg", 0.9);
}

/* ============================================================
   二、树的形态：螺旋丝带 + 层叠环
   ============================================================ */
const TREE_H = 9.6;
const TREE_BOTTOM = -4.8;
const TREE_R = 4.5;

function coneRadius(t) { return TREE_R * Math.pow(1 - t, 0.86); }
function treePoint(t, angle, jitter = 0) {
  const r = coneRadius(t) + jitter;
  return { x: Math.cos(angle) * r, y: TREE_BOTTOM + t * TREE_H, z: Math.sin(angle) * r };
}
function scatterPoint() {
  const u = Math.random(), v = Math.random();
  const theta = u * Math.PI * 2, phi = Math.acos(2 * v - 1);
  const r = rand(5.5, 12);
  return {
    x: Math.sin(phi) * Math.cos(theta) * r,
    y: Math.cos(phi) * r * 0.7 + rand(-1, 1),
    z: Math.sin(phi) * Math.sin(theta) * r,
  };
}

/** 生成螺旋 + 层叠混合的树形坐标 */
function spiralTreePoint(i, total) {
  const rnd = Math.random();
  const t = Math.pow(Math.random(), 0.72);          // 底部更密
  const baseR = coneRadius(t);
  let angle, r;
  if (rnd < 0.68) {
    // 螺旋丝带：6 条主螺旋
    const strands = 6, turns = 7.5;
    const strand = i % strands;
    angle = t * turns * Math.PI * 2 + strand * (Math.PI * 2 / strands) + rand(-0.14, 0.14);
    r = baseR * (0.9 + 0.22 * Math.random());
  } else if (rnd < 0.9) {
    // 层叠圆环：13 个离散高度，每层一圈
    const layers = 13;
    const layer = Math.floor(t * layers) / (layers - 1);
    const lt = clamp(layer);
    angle = Math.random() * Math.PI * 2;
    r = coneRadius(lt) * (0.94 + 0.1 * Math.random());
    return { x: Math.cos(angle) * r, y: TREE_BOTTOM + lt * TREE_H + rand(-0.08, 0.08), z: Math.sin(angle) * r, t: lt };
  } else {
    // 飘散粒子：填充锥形内部
    angle = Math.random() * Math.PI * 2;
    r = baseR * Math.sqrt(Math.random());
  }
  return { x: Math.cos(angle) * r, y: TREE_BOTTOM + t * TREE_H + rand(-0.06, 0.06), z: Math.sin(angle) * r, t };
}

/* ============================================================
   三、发光粒子系统（GPU 插值，丝滑；移动端自动轻量分级）
   ============================================================ */
function isMobileDevice() {
  return window.innerWidth <= 768 || /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "");
}
function getTargetDpr() {
  return Math.min(window.devicePixelRatio || 1, isMobileDevice() ? 1.75 : 2);
}
const IS_MOBILE_BOOT = isMobileDevice();
const PARTICLE_COUNT = IS_MOBILE_BOOT ? 15000 : 28000;

const VERT = `
  attribute vec3 aTree;
  attribute vec3 aScatter;
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;
  uniform float uSpread;
  uniform float uTime;
  uniform float uDpr;
  uniform float uFade;
  uniform float uAudio;
  uniform float uBeat;
  uniform float uEnergy;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec3 pos = mix(aTree, aScatter, uSpread);
    // 散开时的漂浮扰动
    float w = uSpread * 0.5;
    pos.x += sin(uTime * 0.7 + aPhase) * w;
    pos.y += cos(uTime * 0.55 + aPhase) * w;
    pos.z += sin(uTime * 0.65 + aPhase * 1.4) * w;
    // 转场飞旋能量 + 音频节拍律动：鼓点脉冲驱动树体径向微扩与星辉跳动
    float beatWave = uBeat * (0.075 + 0.03 * sin(aPhase * 2.0 + uTime * 3.0));
    float radialBurst = 1.0 + uEnergy * 0.24 + beatWave;
    pos.x *= radialBurst;
    pos.z *= radialBurst;
    pos.y += sin(aPhase * 3.0 + uTime * 4.0) * uEnergy * 0.16 + uBeat * 0.14 * sin(aPhase + uTime * 2.6);
    vColor = mix(aColor, vec3(1.0, 0.94, 0.78), clamp(uEnergy * 0.38 + uBeat * 0.24, 0.0, 0.65));
    // 闪烁 × 整体淡出（祈愿/转场时粒子隐去）+ 音频节拍脉冲辉光与星辉爆发
    vAlpha = (0.55 + 0.45 * sin(uTime * 2.2 + aPhase * 2.0) + uAudio * 0.22 + uBeat * 0.34 + uEnergy * 0.42) * uFade;
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = aSize * uDpr * (72.0 / max(-mv.z, 0.1)) * (1.0 - 0.25 * uSpread) * (1.0 + uAudio * 0.14 + uBeat * 0.26 + uEnergy * 0.34);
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
    // 双层辉光：紧致亮核 + 柔和外晕，让粒子像真正的发光星点而非硬白点
    float core = smoothstep(0.17, 0.0, d);              // 中心亮点
    float halo = pow(smoothstep(0.5, 0.0, d), 1.35);    // 外围柔光
    float glow = core * 0.85 + halo * 0.6;
    // 亮核处微微提亮并偏白，边缘保留本色，层次更通透
    vec3 lit = mix(vColor, vec3(1.0), core * 0.35);
    gl_FragColor = vec4(lit, glow * clamp(vAlpha, 0.0, 1.0));
  }
`;

function treeColor(t) {
  // 深冰蓝 → 冰蓝 → 银白 → 暖粉 → 粉金，五段通透渐变（顶部更饱满梦幻）
  const deep = new THREE.Color(0x3d8fd6);
  const cold = new THREE.Color(0x8fd8ff);
  const white = new THREE.Color(0xf6faff);
  const warm = new THREE.Color(0xffc4e0);
  const gold = new THREE.Color(0xffe0c0);
  const c = new THREE.Color();
  if (t < 0.28) c.copy(deep).lerp(cold, smoothstep(0, 0.28, t));
  else if (t < 0.55) c.copy(cold).lerp(white, smoothstep(0.28, 0.55, t));
  else if (t < 0.82) c.copy(white).lerp(warm, smoothstep(0.55, 0.82, t));
  else c.copy(warm).lerp(gold, smoothstep(0.82, 1, t));
  c.offsetHSL(rand(-0.012, 0.012), rand(-0.035, 0.035), rand(-0.05, 0.07));
  return c;
}

function buildTreeParticles() {
  const geo = new THREE.BufferGeometry();
  const tree = new Float32Array(PARTICLE_COUNT * 3);
  const scatter = new Float32Array(PARTICLE_COUNT * 3);
  const colors = new Float32Array(PARTICLE_COUNT * 3);
  const sizes = new Float32Array(PARTICLE_COUNT);
  const phases = new Float32Array(PARTICLE_COUNT);

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const tp = spiralTreePoint(i, PARTICLE_COUNT);
    const sc = scatterPoint();
    tree[i * 3] = tp.x; tree[i * 3 + 1] = tp.y; tree[i * 3 + 2] = tp.z;
    scatter[i * 3] = sc.x; scatter[i * 3 + 1] = sc.y; scatter[i * 3 + 2] = sc.z;
    const c = treeColor(tp.t ?? clamp((tp.y - TREE_BOTTOM) / TREE_H));
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    // 大小分层：多数细密星点 + 少量较大亮点，制造闪烁层次
    sizes[i] = Math.random() < 0.08 ? rand(2.2, 3.4) : rand(0.7, 1.7);
    phases[i] = rand(0, Math.PI * 2);
  }

  geo.setAttribute("position", new THREE.BufferAttribute(tree, 3)); // 占位，实际用 aTree
  geo.setAttribute("aTree", new THREE.BufferAttribute(tree, 3));
  geo.setAttribute("aScatter", new THREE.BufferAttribute(scatter, 3));
  geo.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));

  treeUniforms = {
    uSpread: { value: 0 },
    uTime: { value: 0 },
    uDpr: { value: getTargetDpr() },
    uFade: { value: 1 },
    uAudio: { value: 0 },
    uBeat: { value: 0 },
    uEnergy: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: treeUniforms,
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  treePoints = new THREE.Points(geo, mat);
  treePoints.frustumCulled = false;
  treeRoot.add(treePoints);
}

/** 底部同心光环 */
function buildGroundRings() {
  ringGroup = new THREE.Group();
  const radii = [2.6, 3.4, 4.3, 5.4];
  const glowTex = radialTexture("rgba(255,255,255,0.95)", "rgba(150,210,255,0.35)", "rgba(120,170,255,0)");
  const ringScale = IS_MOBILE_BOOT ? 0.65 : 1;
  radii.forEach((radius, ri) => {
    const count = Math.round((900 + ri * 250) * ringScale);
    const pos = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rand(-0.01, 0.01);
      const r = radius + rand(-0.12, 0.12);
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = TREE_BOTTOM - 0.15 + rand(-0.05, 0.05);
      pos[i * 3 + 2] = Math.sin(a) * r;
      sizes[i] = rand(0.7, 1.5);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    const ringColors = [0xbfe6ff, 0xffd9e8, 0x9ed4ff, 0xffc9de];
    const mat = new THREE.PointsMaterial({
      color: ringColors[ri % ringColors.length],
      size: 0.16, map: glowTex, transparent: true, opacity: 0.7,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    });
    const ring = new THREE.Points(geo, mat);
    ring.userData.speed = (ri % 2 === 0 ? 1 : -1) * (0.03 + ri * 0.012);
    ringGroup.add(ring);
  });
  treeRoot.add(ringGroup);
}

/** 树顶发光心形（替代实心灯泡） */
function buildTopHeart() {
  heartGroup = new THREE.Group();
  const pts = [];
  const heartCount = IS_MOBILE_BOOT ? 900 : 1400;
  for (let i = 0; i < heartCount; i++) {
    const t = Math.random() * Math.PI * 2;
    const x = 16 * Math.pow(Math.sin(t), 3);
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    pts.push(x * 0.028 + rand(-0.02, 0.02), y * 0.028 + rand(-0.02, 0.02), rand(-0.06, 0.06));
  }
  const pos = new Float32Array(pts);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xff9fc4, size: 0.13, map: radialTexture("rgba(255,255,255,1)", "rgba(255,160,200,0.4)", "rgba(255,120,180,0)"),
    transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  heartGroup.add(new THREE.Points(geo, mat));
  heartGroup.position.set(0, TREE_BOTTOM + TREE_H + 0.55, 0);

  heartLight = new THREE.PointLight(0xffb0cf, 3.5, 22, 1.8);
  heartGroup.add(heartLight);

  heartGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTexture("rgba(255,225,240,0.95)", "rgba(255,150,195,0.4)", "rgba(255,120,180,0)"),
    color: 0xffc8de, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.85,
  }));
  heartGlow.scale.set(3.6, 3.6, 1);
  heartGroup.add(heartGlow);

  // 第二层更大更淡的外晕，营造柔和光雾
  const heartAura = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTexture("rgba(255,200,225,0.5)", "rgba(255,140,190,0.18)", "rgba(255,120,180,0)"),
    color: 0xffd0e2, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5,
  }));
  heartAura.scale.set(6.2, 6.2, 1);
  heartGroup.add(heartAura);

  treeRoot.add(heartGroup);
}

function buildStars() {
  const N = IS_MOBILE_BOOT ? 1000 : 1600;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  const warm = new THREE.Color(0xffd9b8), cool = new THREE.Color(0xbfe0ff), white = new THREE.Color(0xffffff);
  for (let i = 0; i < N; i++) {
    const r = rand(35, 100), th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
    pos[i * 3] = Math.sin(ph) * Math.cos(th) * r;
    pos[i * 3 + 1] = Math.cos(ph) * r;
    pos[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * r;
    // 冷暖色层次：多数冷白，少量暖金与淡蓝
    const roll = Math.random();
    const base = roll < 0.12 ? warm : roll < 0.3 ? cool : white;
    const w = rand(0.35, 1);
    col[i * 3] = base.r * w; col[i * 3 + 1] = base.g * w; col[i * 3 + 2] = base.b * w;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({
    size: 0.62, vertexColors: true, transparent: true, opacity: 0.78,
    sizeAttenuation: true, depthWrite: false, blending: THREE.AdditiveBlending,
    map: radialTexture("rgba(255,255,255,1)", "rgba(255,255,255,0.25)", "rgba(255,255,255,0)"),
  })));
}

/* ============================================================
   四、照片（相框 + 光晕 + 各自出场动效）
   ============================================================ */
const ENTRANCES = [
  (p) => ({ s: 0.25 + 0.75 * smoothstep(0, 1, p) + Math.sin(p * Math.PI) * 0.28, ry: 0, rz: 0, y: 0, o: smoothstep(0, 0.25, p) }),
  (p) => ({ s: smoothstep(0, 1, p), ry: (1 - p) * Math.PI, rz: 0, y: 0, o: smoothstep(0, 0.4, p) }),
  (p) => ({ s: smoothstep(0, 1, p), ry: 0, rz: (1 - p) * Math.PI * 2, y: (1 - p) * 5, o: smoothstep(0, 0.5, p) }),
  (p) => ({ s: 1, ry: p < 0.5 ? (0.5 - p) * Math.PI * 2 : 0, rz: 0, y: 0, o: smoothstep(0, 0.2, p) }),
  (p) => {
    const c = 1.70158, c3 = c + 1;
    const e = 1 + c3 * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2);
    return { s: clamp(e, 0, 1.45), ry: 0, rz: 0, y: (1 - p) * -2, o: smoothstep(0, 0.3, p) };
  },
  (p) => ({ s: smoothstep(0, 1, p) * (1 + Math.sin(p * Math.PI * 3) * 0.06), ry: 0, rz: (1 - p) * 0.5, y: (1 - p) * -3.5, o: smoothstep(0, 0.45, p) }),
];

function createPhotoObject(rec) {
  const glowTex = radialTexture("rgba(255,240,220,0.9)", "rgba(255,200,150,0.35)", "rgba(255,170,110,0)");
  const tex = frameTexture(rec.src, rec.caption);
  const group = new THREE.Group();
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.82, 1.02),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, toneMapped: false })
  );
  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 2.1),
    new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
  );
  halo.position.z = -0.05;
  plane.userData.photoId = rec.id;
  group.add(halo, plane);
  treeRoot.add(group);

  // 随机挂在树上（不同高度、不同角度）
  const t = rand(0.14, 0.88);
  const tree = treePoint(t, rand(0, Math.PI * 2), rand(0.15, 0.55));
  const sc = scatterPoint();
  const obj = {
    id: rec.id, group, plane, halo, tex,
    tx: tree.x, ty: tree.y, tz: tree.z,
    sx: sc.x, sy: sc.y, sz: sc.z,
    baseRotY: rand(-0.3, 0.3), phase: rand(0, 6.28),
    style: rec.id % ENTRANCES.length,
    enterStart: clock ? clock.getElapsedTime() : 0,
    enterDur: rand(0.85, 1.35),
    highlight: 0, highlightTarget: 0,
    grabBlend: 0,
  };
  group.position.set(tree.x, tree.y, tree.z);
  rec._obj = obj;
  photoObjects.push(obj);
  return obj;
}

export function addPhoto(src, caption) {
  const rec = { id: nextPhotoId(), src, caption: caption || "圣诞回忆" };
  photos.push(rec);
  if (booted) createPhotoObject(rec);
  bus.emit("photo:added", rec);
  return rec;
}
export function removePhoto(id) {
  if (gesture.grabbedPhotoId === id) clearGrabbedPhoto();
  const i = photos.findIndex(p => p.id === id);
  if (i >= 0) photos.splice(i, 1);
  const oi = photoObjects.findIndex(o => o.id === id);
  if (oi >= 0) {
    const o = photoObjects[oi];
    treeRoot.remove(o.group);
    o.plane.geometry.dispose(); o.plane.material.dispose();
    o.halo.geometry.dispose(); o.halo.material.map?.dispose(); o.halo.material.dispose();
    o.tex.dispose();
    photoObjects.splice(oi, 1);
  }
  bus.emit("photo:removed", id);
}

/** 鼠标屏幕坐标 3D 射线拾取树上照片，返回命中照片 ID 或 null */
export function pickPhotoAtClient(clientX, clientY) {
  if (!booted || !photoObjects.length) return null;
  const rect = renderer.domElement.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  _pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  _pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  treeRoot.updateMatrixWorld(true);
  _raycaster.setFromCamera(_pointerNdc, camera);
  const meshes = photoObjects.map(o => o.plane);
  const hits = _raycaster.intersectObjects(meshes, false);
  if (!hits.length) return null;
  // 若当前有放大照片被点到，优先返回该照片
  if (gesture.grabbedPhotoId !== null) {
    const grabbedHit = hits.find(h => h.object.userData.photoId === gesture.grabbedPhotoId);
    if (grabbedHit) return grabbedHit.object.userData.photoId;
  }
  return hits[0].object.userData.photoId ?? null;
}
export function getScreenPhotos() {
  if (!booted) return [];
  treeRoot.updateMatrixWorld(true);
  const W = window.innerWidth, H = window.innerHeight;
  return photoObjects.map(o => {
    _v.copy(o.group.position); treeRoot.localToWorld(_v);
    const ndc = _v.clone().project(camera);
    return {
      id: o.id,
      x: (ndc.x * 0.5 + 0.5) * W, y: (-ndc.y * 0.5 + 0.5) * H,
      nx: ndc.x * 0.5 + 0.5, ny: -ndc.y * 0.5 + 0.5,
      visible: ndc.z < 1,
    };
  }).filter(p => p.visible);
}
export function highlightPhoto(id, on) {
  const o = photoObjects.find(x => x.id === id);
  if (o) o.highlightTarget = on ? 1 : 0;
}
export function pulsePhoto(id) {
  const o = photoObjects.find(x => x.id === id);
  if (o) o.highlightTarget = 1;
}

/* ============================================================
   五、主循环
   ============================================================ */
let spreadCur = 0;
let scaleCur = 1;
let fadeCur = 1;   // 整体淡出：1=完整显示，≈0=隐去（祈愿文案/转场时）
let carouselBlend = 0;  // 0=树上挂饰，1=双手张开时的环绕巡游轨道
let carouselPhase = 0;  // 照片依次环绕划过的相位角
let frontPhotoFocus = 0; // 0..1，有照片正经过镜头正前方时的磁吸慢停权重（给用户留足双手抓取反应时间）
let spreadAudioState = "gathered"; // 追踪散开/聚合边沿以触发星尘琶音

function updatePhotos(dt, time, fade = 1, audioEnergy = 0, beatPulse = 0) {
  treeRoot.updateMatrixWorld(true);
  camera.updateMatrixWorld(true);

  const grabbedId = gesture.grabbedPhotoId;
  const invTreeScale = 1 / Math.max(treeRoot.scale.x, 0.25);

  // 相机局部位置与世界朝向（用于计算正前方划过照片及非抓取照片朝向）
  _camLocalPos.copy(camera.position);
  treeRoot.worldToLocal(_camLocalPos);
  camera.getWorldDirection(_camForward);

  // 预先计算抓取照片在 treeRoot 局部空间的目标位置 / 朝向 / 缩放
  let grabLocalScale = 2.4;
  if (grabbedId !== null || photoObjects.some(o => o.grabBlend > 0.004)) {
    _camUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
    const isPortrait = camera.aspect < 0.85;
    const targetDist = isPortrait ? 3.85 : 3.5;
    // 稍微上移避开底部悬浮控制条 / 手机端单手快捷栏
    _targetWorldPos.copy(camera.position)
      .addScaledVector(_camForward, targetDist)
      .addScaledVector(_camUp, isPortrait ? 0.22 : 0.14);
    _targetLocalPos.copy(_targetWorldPos);
    treeRoot.worldToLocal(_targetLocalPos);

    treeRoot.getWorldQuaternion(_treeWorldQuat);
    _targetLocalQuat.copy(_treeWorldQuat).invert().multiply(camera.quaternion);

    // 根据视口高度与宽高比自适应目标世界缩放（竖屏保守缩放左右留优雅边距绝不裁边）
    const visH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * targetDist;
    const visW = visH * camera.aspect;
    // 照片原始几何 0.82 x 1.02；竖屏限制占宽度 ≤ 64%、高度 ≤ 52%，桌面端保持 ≤ 62% x 72%
    const maxScaleH = (visH * (isPortrait ? 0.52 : 0.62)) / 1.02;
    const maxScaleW = (visW * (isPortrait ? 0.64 : 0.72)) / 0.82;
    const capScale = isPortrait ? 2.15 : 2.42;
    const desiredWorldScale = clamp(Math.min(capScale, maxScaleH, maxScaleW), 0.95, 2.5);
    grabLocalScale = desiredWorldScale * invTreeScale;
  }

  const posDamp = 1 - Math.exp(-dt * 11.5);
  const quatDamp = 1 - Math.exp(-dt * 12.5);
  const blendDamp = 1 - Math.exp(-dt * 10.5);
  const totalPhotos = Math.max(photoObjects.length, 1);
  const isPortrait = camera.aspect < 0.85;
  const orbitR = isPortrait ? 5.2 : 6.1;

  // 实时追踪最靠近镜头正前方划过的照片（供「双手持续抓取」精准秒抓）
  let bestFrontId = null;
  let bestFrontScore = -Infinity;
  let bestPassFocus = 0;

  for (let idx = 0; idx < photoObjects.length; idx++) {
    const o = photoObjects[idx];
    let s = 1, ry = 0, rz = 0, oy = 0, opa = 1;
    if (o.enterStart >= 0) {
      const p = clamp((time - o.enterStart) / o.enterDur);
      const st = ENTRANCES[o.style](p);
      s = st.s; ry = st.ry; rz = st.rz; oy = st.y; opa = st.o;
      if (p >= 1) o.enterStart = -1;
    }
    o.highlight += (o.highlightTarget - o.highlight) * 0.16;
    const k = clamp(spreadCur, 0, 1);
    const bob = Math.sin(time * 0.9 + o.phase) * 0.12;

    // 树上静止/散开目标位置
    const treeX = lerp(o.tx, o.sx, k);
    const treeY = lerp(o.ty, o.sy, k) + oy + bob;
    const treeZ = lerp(o.tz, o.sz, k);

    // 双手张开环绕巡游轨道：照片等间距展开成环形画廊，随旋转依次从镜头前划过
    const angle = (idx / totalPhotos) * Math.PI * 2 + carouselPhase;
    const orbitX = Math.cos(angle) * orbitR;
    const orbitY = 0.25 + Math.sin(angle * 2 + time * 0.9) * 0.42 + beatPulse * 0.12;
    const orbitZ = Math.sin(angle) * orbitR;

    _restPos.set(
      lerp(treeX, orbitX, carouselBlend),
      lerp(treeY, orbitY, carouselBlend),
      lerp(treeZ, orbitZ, carouselBlend)
    );

    // 计算当前照片在世界空间中距离镜头正前方的贴近度
    _v.copy(_restPos);
    treeRoot.localToWorld(_v);
    const distToCam = _v.distanceTo(camera.position);
    const toPhotoX = _v.x - camera.position.x;
    const toPhotoY = _v.y - camera.position.y;
    const toPhotoZ = _v.z - camera.position.z;
    const len = Math.hypot(toPhotoX, toPhotoY, toPhotoZ) || 1;
    const forwardDot = (toPhotoX * _camForward.x + toPhotoY * _camForward.y + toPhotoZ * _camForward.z) / len;
    const frontScore = forwardDot * 3.0 - distToCam * 0.08;
    if (forwardDot > 0.35 && frontScore > bestFrontScore) {
      bestFrontScore = frontScore;
      bestFrontId = o.id;
    }

    // 划过正前方时轻柔聚焦放大（让用户清晰感知哪张正在划过眼前，并触发磁吸慢停反应窗口）
    const passFocus = carouselBlend * smoothstep(0.84, 0.992, forwardDot);
    if (passFocus > bestPassFocus) bestPassFocus = passFocus;

    // 树上目标朝向（正对相机 + 轻微偏角与入场旋转；环绕巡游时更端正面朝镜头）
    _lookMat.lookAt(_camLocalPos, _restPos, _upWorld);
    _restQuat.setFromRotationMatrix(_lookMat);
    const rotYAmount = o.baseRotY * (1 - carouselBlend * 0.85) + ry;
    if (rotYAmount !== 0) {
      _rotYQuat.setFromAxisAngle(_axisY, rotYAmount);
      _restQuat.multiply(_rotYQuat);
    }
    if (rz !== 0) {
      _rotZQuat.setFromAxisAngle(_axisZ, rz);
      _restQuat.multiply(_rotZQuat);
    }

    const isGrabbed = grabbedId === o.id;
    const targetBlend = isGrabbed ? 1 : 0;
    o.grabBlend += (targetBlend - o.grabBlend) * blendDamp;
    if (!isGrabbed && o.grabBlend < 0.004) o.grabBlend = 0;

    const restScale = s * (1 + 0.35 * o.highlight + carouselBlend * 0.24 + passFocus * 0.42 + beatPulse * 0.06);

    if (o.grabBlend > 0.001) {
      const g = o.grabBlend;
      // 目标位置/朝向/缩放：被抓取时直奔镜头正前方；释放时平滑飞回树上/轨道
      if (isGrabbed) {
        o.group.position.lerp(_targetLocalPos, posDamp);
        o.group.quaternion.slerp(_targetLocalQuat, quatDamp);
        const curS = lerp(o.group.scale.x, grabLocalScale, posDamp);
        o.group.scale.setScalar(curS);
      } else {
        o.group.position.lerp(_restPos, posDamp);
        o.group.quaternion.slerp(_restQuat, quatDamp);
        const curS = lerp(o.group.scale.x, restScale, posDamp);
        o.group.scale.setScalar(curS);
      }

      // 防止被树体粒子遮挡：显著飞离或处于抓取态时置于最前并增强香槟金光晕
      const front = isGrabbed || g > 0.12;
      o.plane.renderOrder = front ? 999 : 0;
      o.halo.renderOrder = front ? 998 : 0;
      o.plane.material.depthTest = !front;
      o.halo.material.depthTest = !front;

      const haloPulse = 0.28 + 0.14 * Math.sin(time * 1.8 + o.phase);
      const grabbedHalo = (0.82 + 0.16 * Math.sin(time * 3.0) + audioEnergy * 0.18 + beatPulse * 0.14);
      o.halo.scale.setScalar(1 + g * 0.42);
      o.plane.material.opacity = lerp(opa * fade, 1.0, g);
      o.halo.material.opacity = clamp(lerp((haloPulse * opa + o.highlight * 0.45) * fade, grabbedHalo, g), 0, 1);
    } else {
      // 完全归位：恢复默认深度测试与渲染顺序
      if (
        o.plane.renderOrder !== 0 ||
        o.halo.renderOrder !== 0 ||
        !o.plane.material.depthTest ||
        !o.halo.material.depthTest
      ) {
        o.plane.renderOrder = 0;
        o.halo.renderOrder = 0;
        o.plane.material.depthTest = true;
        o.halo.material.depthTest = true;
        o.halo.scale.setScalar(1);
      }
      o.group.position.copy(_restPos);
      o.group.quaternion.copy(_restQuat);
      o.group.scale.setScalar(restScale);
      o.plane.material.opacity = opa * fade;
      o.halo.material.opacity = clamp(((0.28 + 0.14 * Math.sin(time * 1.8 + o.phase)) * opa + o.highlight * 0.45 + passFocus * 0.36 + beatPulse * 0.14) * fade, 0, 1);
    }
  }

  gesture.frontPhotoId = bestFrontId;
  frontPhotoFocus = bestPassFocus;
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const time = clock.getElapsedTime();
  const beat = getAudioBeatInfo();
  const audioEnergy = beat.energy;
  const beatPulse = beat.pulse;
  gesture.beatPulse = beatPulse;
  gesture.beatBpm = beat.bpm;

  const isTreeInteractive = gesture.sceneMode === "tree";
  const isTransitioning = gesture.sceneMode === "transition-to-canvas" || gesture.sceneMode === "transition-to-tree";
  const wishCharging = gesture.wishPhase === "charging";
  const wishShowing = gesture.wishPhase === "showing" || gesture.wishActive;
  const pProg = clamp(gesture.prayerProgress || 0, 0, 1);

  const bothOpenActive = isTreeInteractive && gesture.bothOpen && gesture.wishPhase === "idle";
  const twoHandGrabActive = isTreeInteractive && gesture.twoHandGrab && gesture.wishPhase === "idle";

  // 双手张开：圣诞树打开 + 照片进入环绕巡游轨道；双手持续抓取时维持树体打开方便赏图
  const carouselTarget = bothOpenActive ? 1 : (twoHandGrabActive && carouselBlend > 0.2 ? 0.85 : 0);
  carouselBlend += (carouselTarget - carouselBlend) * (1 - Math.exp(-dt * 6.5));

  // 手势 → 形态（写字画布态与转场态不响应散开）
  let target = isTreeInteractive ? smoothstep(0.16, 0.82, gesture.openness) : 0;
  if (!gesture.handPresent || gesture.prayerActive || gesture.peaceActive) target = 0;
  if (bothOpenActive) {
    // 双手张开：圣诞树明显绽放打开，让照片环绕在星尘四周依次划过
    target = Math.max(target, 0.82);
  } else if (twoHandGrabActive) {
    // 双手持续抓取：保持舒展的背景星尘，不突然收拢挡住放大照片
    target = Math.max(spreadCur * 0.92, 0.65);
  }
  if (isTransitioning) {
    // 飞旋切画布时粒子轻度绽放，切回时收拢成树
    target = clamp(gesture.transitionEnergy * 0.36, 0, 0.42);
  } else if (wishCharging) {
    // 祈愿 2.0s 过渡：前 1.2s 轻盈凝聚，后 0.8s 柔和散开隐去
    target = pProg < 0.6 ? 0.08 * (pProg / 0.6) : lerp(0.08, 0.72, (pProg - 0.6) / 0.4);
  } else if (wishShowing) {
    target = 0.85;
  }
  spreadCur += (target - spreadCur) * (1 - Math.exp(-dt * 6.5));

  // 散开 / 聚合状态边沿音效（仅圣诞树交互态）
  if (isTreeInteractive && gesture.wishPhase === "idle") {
    if (spreadAudioState === "gathered" && spreadCur > 0.62) {
      spreadAudioState = "spread";
      bus.emit("sfx:play", { type: "tree-spread" });
    } else if (spreadAudioState === "spread" && spreadCur < 0.24) {
      spreadAudioState = "gathered";
      bus.emit("sfx:play", { type: "tree-gather" });
    }
  }

  // 整体淡出：融合场景转场淡出（transitionFade）与双手合十祈愿 2s 淡隐
  let wishFade = 1;
  if (wishShowing) {
    wishFade = 0.06;
  } else if (wishCharging) {
    // 前 1.2s (0..0.6) 保持满亮度聚焦蓄力，后 0.8s (0.6..1.0) 平滑淡隐至 0.06
    const k = clamp((pProg - 0.6) / 0.4, 0, 1);
    const eased = k * k * (3 - 2 * k);
    wishFade = lerp(1, 0.06, eased);
  }
  const sceneFade = clamp(gesture.transitionFade ?? 1, 0, 1);
  const fadeTarget = Math.min(sceneFade, wishFade);
  const fadeRate = isTransitioning ? 12.0 : (wishCharging || wishShowing ? 6.5 : 3.4);
  fadeCur += (fadeTarget - fadeCur) * (1 - Math.exp(-dt * fadeRate));

  const sTarget = isTreeInteractive && gesture.handPresent && !gesture.prayerActive && !gesture.peaceActive
    ? clamp(gesture.scale, 0.6, 1.65)
    : 1;
  scaleCur += (sTarget - scaleCur) * (1 - Math.exp(-dt * 5.8));
  // 音频鼓点轻柔弹跳缩放（树体整体呼吸感）
  const beatScaleBoost = beat.playing ? (1 + beatPulse * 0.032 + beat.bass * 0.018) : 1;
  treeRoot.scale.setScalar(scaleCur * beatScaleBoost);

  // 旋转驱动：
  // - 提升平时静置与双手张开巡游的灵动感，让树体与照片更有节奏感
  // - 当有照片划过镜头正前方时自动触发「磁吸微减速」（降至巡游速的 ~46%），既显快又留足 1.0~1.3s 抓取反应窗口
  // - 双手持续抓取赏图时自动放缓背景旋转，专注看图
  const transitionSpin = gesture.transitionSpinBoost || 0;
  const prayerSpin = wishCharging ? (0.35 + Math.sin(pProg * Math.PI) * 1.15) : (wishShowing ? 0.16 : 0);
  const grabbingSlow = gesture.grabbedPhotoId !== null ? 0.25 : 1.0;
  const frontBrake = 1 - frontPhotoFocus * 0.54; // 照片经过正前方时平缓减速，确保看得清、抓得住
  const audioSpinBoost = beat.playing
    ? (beat.bass * 0.62 + beat.mid * 0.28 + beatPulse * 1.35) * grabbingSlow
    : 0;
  const openTourSpin = bothOpenActive ? (0.92 + beatPulse * 0.55) * frontBrake : 0;

  treeRoot.rotation.y += dt * (
    (0.16 + spreadCur * 0.18) * grabbingSlow +
    audioSpinBoost +
    openTourSpin +
    transitionSpin +
    prayerSpin
  );
  // 双手张开时同步推动照片环绕相位：加速巡游并在正前方磁吸微停，兼顾流畅感与可抓取反应窗口
  if (carouselBlend > 0.05 && gesture.grabbedPhotoId === null) {
    carouselPhase += dt * (0.76 + beatPulse * 0.42) * frontBrake * carouselBlend;
  }
  treeRoot.position.y = Math.sin(time * 0.7) * 0.1 + (beat.playing ? beatPulse * 0.09 : 0);

  // 转场/祈愿统一能量值：驱动 shader 粒子绽放与提亮
  const prayerGlow = wishCharging ? Math.sin(clamp(pProg / 0.65, 0, 1) * Math.PI) * 0.78 : 0;
  const visualEnergy = clamp(Math.max(gesture.transitionEnergy || 0, prayerGlow), 0, 1);

  // 更新 shader uniform（位置插值全在 GPU）
  treeUniforms.uSpread.value = spreadCur;
  treeUniforms.uTime.value = time;
  treeUniforms.uFade.value = fadeCur;
  treeUniforms.uAudio.value = audioEnergy;
  treeUniforms.uBeat.value = beat.playing ? beatPulse : 0;
  treeUniforms.uEnergy.value = visualEnergy;

  // 光环随散开淡入并反向旋转（叠加音频节拍脉冲与飞旋能量律动）
  ringGroup.children.forEach((r, ri) => {
    r.rotation.y += dt * r.userData.speed * (1 + spreadCur + audioEnergy * 0.9 + beatPulse * 3.4 + visualEnergy * 6.5);
    r.material.opacity = clamp((0.35 + spreadCur * 0.4 + audioEnergy * 0.22 + beatPulse * 0.28 + visualEnergy * 0.35) * fadeCur, 0, 1);
    const rs = 1 + audioEnergy * (0.03 + ri * 0.01) + beatPulse * (0.055 + ri * 0.012) + visualEnergy * 0.12;
    r.scale.set(rs, 1, rs);
  });

  // 心形呼吸（含音频低频节拍律动 + 祈愿 0..1.2s 金色提亮 + 转场爆发）
  const pulse = 0.85 + 0.15 * Math.sin(time * 2.1);
  const heartBoost = prayerGlow * 2.4 + (gesture.transitionEnergy || 0) * 1.6 + beatPulse * 1.85;
  heartLight.intensity = (2.8 + pulse * 1.2 + audioEnergy * 1.8 + heartBoost) * fadeCur;
  heartGlow.material.opacity = clamp((0.6 + pulse * 0.3 + audioEnergy * 0.2 + beatPulse * 0.26 + prayerGlow * 0.35) * fadeCur, 0, 1);
  heartGlow.scale.setScalar(3.0 + pulse * 0.5 + audioEnergy * 0.85 + heartBoost * 0.75);
  heartGroup.rotation.z = Math.sin(time * 0.5) * 0.06;

  // 非圣诞树态停用 OrbitControls 抢占事件
  if (controls) controls.enabled = isTreeInteractive;

  // 先更新相机再更新照片与 3D 祝福语，确保抓取照片紧贴本帧最新相机姿态无 1 帧滞后
  controls.update();
  updatePhotos(dt, time, fadeCur, audioEnergy, beat.playing ? beatPulse : 0);
  updateWishText3D(dt, time, camera, audioEnergy + beatPulse * 0.45, fadeCur);
  renderer.render(scene, camera);
  bus.emit("scene:rendered");
}

/* ============================================================
   六、启动与竖屏黄金构图自适应
   ============================================================ */
function computePortraitFraming(aspect) {
  if (aspect < 0.85) {
    // 手机竖屏（常见 0.44 ~ 0.75）：按宽高比平滑拉远，保证圣诞树底部光环与顶部心形完整落在安全区内
    const z = clamp(19 + (0.85 - aspect) * 21.5, 20.5, 28.5);
    const y = lerp(1.05, 0.65, clamp((0.85 - aspect) / 0.4, 0, 1));
    const targetY = 0.08;
    return { x: 0, y, z, targetY, maxDist: Math.max(36, z + 10) };
  }
  return { x: 0, y: 1.2, z: 19, targetY: 0.4, maxDist: 34 };
}

let lastWasPortrait = null;
function applyResponsiveCamera(force = false) {
  if (!camera || !controls) return;
  const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
  const isPortrait = aspect < 0.85;
  const framing = computePortraitFraming(aspect);
  controls.maxDistance = framing.maxDist;

  if (force || lastWasPortrait !== isPortrait) {
    camera.position.set(framing.x, framing.y, framing.z);
    controls.target.set(0, framing.targetY, 0);
    controls.update();
    lastWasPortrait = isPortrait;
  } else if (isPortrait) {
    // 竖屏下窗口高度轻微变化（如浏览器地址栏收放）保持距离贴合
    const curDir = camera.position.clone().sub(controls.target);
    if (curDir.lengthSq() > 0.001) {
      const targetLen = Math.hypot(framing.y - framing.targetY, framing.z);
      if (Math.abs(curDir.length() - targetLen) > 2.2) {
        curDir.setLength(targetLen);
        camera.position.copy(controls.target).add(curDir);
      }
    }
  }
}

export function bootScene() {
  if (booted) return;
  booted = true;

  const canvas = document.getElementById("scene-canvas");
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !IS_MOBILE_BOOT,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(getTargetDpr());
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x030a10);
  scene.fog = new THREE.FogExp2(0x030a10, 0.006);

  const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
  camera = new THREE.PerspectiveCamera(55, aspect, 0.1, 400);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.minDistance = 8;
  controls.maxDistance = 36;
  controls.maxPolarAngle = Math.PI * 0.88;
  applyResponsiveCamera(true);

  clock = new THREE.Clock();

  treeRoot = new THREE.Group();
  scene.add(treeRoot);

  buildStars();
  buildTreeParticles();
  buildGroundRings();
  buildTopHeart();
  initWishText3D(scene);

  // 照片由 app.js 在启动时自动加载（本地 Node /api/photos 或静态降级 ./photos.json / ./preview.png）。
  // 若调用方已提前 addPhoto（如 localStorage 恢复），则正常创建其 3D 对象。
  photos.forEach(createPhotoObject);

  window.addEventListener("resize", () => {
    const w = window.innerWidth;
    const h = Math.max(window.innerHeight, 1);
    const dpr = getTargetDpr();
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    if (treeUniforms) treeUniforms.uDpr.value = dpr;
    applyResponsiveCamera(false);
    resizeWishText3D();
  });

  animate();
  bus.emit("scene:ready");
  console.log(`✅ 螺旋发光粒子场景就绪 (${PARTICLE_COUNT} 粒子, mobile=${IS_MOBILE_BOOT})`);
}

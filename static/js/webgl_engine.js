/**
 * Learn Alone — Pure GLSL WebGL Real-Time 3D Engine (0 KB external libraries)
 * Includes full Canvas 2D perspective fallback when WebGL is unavailable.
 *
 * Scenes:
 *   - home            : z = sin(r)/r contour surface (left) + deforming A(t) eigen-lattice (right)
 *   - subject         : flies close (650ms) to subject monument + glowing 3D Portal Rings along arc
 *   - lesson-limit    : 3D limit curve + hole + jump step + sin(1/x) funnel with dual particle streams
 *   - lesson-eigen    : 3D eigenspace lattice stretched/flipped live by lambda (-2.0 .. 3.0)
 *   - lesson-calculus : 3D paraboloid surface + tangent plane + revolution rings
 */

import { getScrollProgress, registerMotionTask, unregisterMotionTask } from "./motion_clock.js";
import { getEffectsLock } from "./ui_engine.js";

const BG_VERT = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const BG_FRAG = `
precision mediump float;
varying vec2 v_uv;
uniform vec2 u_res;
uniform float u_time;
uniform float u_yaw;
uniform float u_pitch;
uniform float u_warp;
uniform float u_lambda;
uniform float u_modeTint; // 0 = mixed, 1 = cyan/emerald (calc), 2 = violet/blue (algebra)

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec2 uv = (v_uv - 0.5) * vec2(u_res.x / max(u_res.y, 1.0), 1.0);

  // Camera basis derived from yaw / pitch
  float cy = cos(u_yaw);
  float sy = sin(u_yaw);
  float cp = cos(u_pitch);
  float sp = sin(u_pitch);

  vec3 rd = normalize(vec3(uv.x, uv.y, 1.25));
  // Pitch rotate
  float y1 = rd.y * cp - rd.z * sp;
  float z1 = rd.y * sp + rd.z * cp;
  rd.y = y1;
  rd.z = z1;
  // Yaw rotate
  float x2 = rd.x * cy + rd.z * sy;
  float z2 = -rd.x * sy + rd.z * cy;
  rd.x = x2;
  rd.z = z2;

  // Deep obsidian sky #04060C
  vec3 col = vec3(0.015, 0.023, 0.047);

  // Volumetric ambient shafts (cyan #22D3EE, cobalt #3B82F6, violet #7C3AED)
  vec3 cyan = vec3(0.133, 0.827, 0.933);
  vec3 blue = vec3(0.231, 0.510, 0.965);
  vec3 violet = vec3(0.486, 0.227, 0.929);

  float t = u_time * 0.22;
  vec2 shaftA = vec2(sin(t * 0.7) * 0.35 - 0.38, 0.28 + cos(t * 0.5) * 0.08);
  vec2 shaftB = vec2(cos(t * 0.6) * 0.32 + 0.42, 0.24 + sin(t * 0.8) * 0.08);
  vec2 shaftC = vec2(sin(t * 0.45 + 1.5) * 0.25, -0.05);

  float gA = exp(-dot(uv - shaftA, uv - shaftA) * 3.8);
  float gB = exp(-dot(uv - shaftB, uv - shaftB) * 3.6);
  float gC = exp(-dot(uv - shaftC, uv - shaftC) * 4.5);

  float calcBoost = (u_modeTint > 0.5 && u_modeTint < 1.5) ? 1.25 : 0.85;
  float algBoost = (u_modeTint > 1.5) ? 1.25 : 0.85;

  col += cyan * gA * 0.22 * calcBoost;
  col += violet * gB * 0.22 * algBoost;
  col += blue * gC * (0.14 + 0.04 * clamp(abs(u_lambda) / 3.0, 0.0, 1.0));

  // Diagonal light beams
  float beam1 = pow(max(0.0, 1.0 - abs(uv.x * 0.75 + uv.y * 0.65 + 0.15 + sin(t) * 0.06)), 6.0);
  float beam2 = pow(max(0.0, 1.0 - abs(uv.x * 0.65 - uv.y * 0.72 - 0.22 + cos(t * 0.8) * 0.06)), 7.0);
  col += mix(cyan, blue, 0.5) * beam1 * 0.05;
  col += mix(blue, violet, 0.6) * beam2 * 0.05;

  // Infinite perspective energy floor plane y = -2.2
  vec3 ro = vec3(0.0, 0.4, -7.2 + u_warp * 3.5);
  if (rd.y < -0.015) {
    float dist = (-2.2 - ro.y) / rd.y;
    if (dist > 0.0 && dist < 85.0) {
      vec3 hit = ro + rd * dist;
      vec2 gridUv = hit.xz * 0.68;
      gridUv.y += u_time * 0.18 + u_warp * 2.5;
      vec2 f = abs(fract(gridUv - 0.5) - 0.5);
      float line = min(f.x, f.y);
      float majorUv = min(abs(fract(gridUv.x * 0.25 - 0.5) - 0.5), abs(fract(gridUv.y * 0.25 - 0.5) - 0.5));

      float thinGrid = smoothstep(0.035, 0.0, line);
      float majorGrid = smoothstep(0.025, 0.0, majorUv);
      float fog = exp(-dist * 0.062);
      float fresnel = pow(1.0 - clamp(-rd.y, 0.0, 1.0), 3.0);

      vec3 floorCol = mix(blue, cyan, 0.45 + 0.35 * sin(hit.x * 0.15 + u_time * 0.3));
      col += floorCol * (thinGrid * 0.34 + majorGrid * 0.56) * fog;
      col += mix(cyan, violet, 0.5 + 0.5 * sin(hit.x * 0.1)) * fresnel * fog * 0.24;
    }
  }

  // Horizon atmospheric glow
  float horizon = exp(-abs(rd.y + 0.06) * 9.0);
  col += mix(blue, violet, 0.45) * horizon * 0.18;

  // Portal warp radial speed flash
  if (u_warp > 0.001) {
    float r = length(uv);
    float ring = exp(-abs(r - (1.0 - u_warp) * 0.9) * 14.0);
    col += mix(cyan, violet, 0.4) * ring * u_warp * 0.38;
  }

  // Subtle film grain anti-banding
  float grain = (hash21(gl_FragCoord.xy + fract(u_time)) - 0.5) * 0.02;
  col += grain;

  // Gentle vignette
  float vig = 1.0 - smoothstep(0.48, 1.28, length(uv));
  col *= mix(0.76, 1.0, vig);

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

const GEO_VERT = `
attribute vec3 a_pos;
attribute vec4 a_color;
attribute float a_size;
uniform mat4 u_mvp;
varying vec4 v_color;
void main() {
  v_color = a_color;
  vec4 p = u_mvp * vec4(a_pos, 1.0);
  gl_Position = p;
  float dist = max(p.w, 1.0);
  gl_PointSize = clamp(a_size * (12.0 / dist), 1.5, 16.0);
}
`;

const GEO_FRAG = `
precision mediump float;
varying vec4 v_color;
uniform float u_isPoint;
void main() {
  if (u_isPoint > 0.5) {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c) * 2.0;
    if (d > 1.0) discard;
    float glow = pow(1.0 - d, 1.8);
    gl_FragColor = vec4(v_color.rgb, v_color.a * glow);
  } else {
    gl_FragColor = v_color;
  }
}
`;

function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh) || "Shader compile error";
    gl.deleteShader(sh);
    throw new Error(log);
  }
  return sh;
}

function linkProgram(gl, vsSrc, fsSrc) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog) || "Program link error";
    gl.deleteProgram(prog);
    throw new Error(log);
  }
  return prog;
}

function mat4Perspective(fovRad, aspect, near, far) {
  const f = 1.0 / Math.tan(fovRad / 2);
  const nf = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0,
  ]);
}

function mat4Mul(a, b) {
  const o = new Float32Array(16);
  for (let i = 0; i < 4; i++) {
    const b0 = b[i * 4], b1 = b[i * 4 + 1], b2 = b[i * 4 + 2], b3 = b[i * 4 + 3];
    o[i * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    o[i * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    o[i * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    o[i * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return o;
}

function mat4View(yaw, pitch, dist, tx = 0, ty = 0, tz = 0) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const eyeX = tx + Math.sin(yaw) * cp * dist;
  const eyeY = ty + sp * dist;
  const eyeZ = tz + Math.cos(yaw) * cp * dist;

  let zx = eyeX - tx, zy = eyeY - ty, zz = eyeZ - tz;
  const zLen = Math.hypot(zx, zy, zz) || 1;
  zx /= zLen; zy /= zLen; zz /= zLen;

  let xx = zz, xy = 0, xz = -zx;
  const xLen = Math.hypot(xx, xy, xz) || 1;
  xx /= xLen; xz /= xLen;

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  return new Float32Array([
    xx, yx, zx, 0,
    xy, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx * eyeX + xy * eyeY + xz * eyeZ),
    -(yx * eyeX + yy * eyeY + yz * eyeZ),
    -(zx * eyeX + zy * eyeY + zz * eyeZ),
    1,
  ]);
}

// Engine state
const state = {
  initialized: false,
  backend: "none", // "webgl" | "canvas2d"
  mode: "home", // home | subject | lesson-limit | lesson-eigen | lesson-calculus
  subjectSlug: "",
  portalCount: 4,
  lambda: 2.0,
  targetLambda: 2.0,
  time: 0,
  lastTs: 0,
  // Camera damped spring
  yaw: 0.0,
  pitch: 0.16,
  dist: 8.6,
  tx: 0,
  ty: 0.15,
  targetYaw: 0.0,
  targetPitch: 0.16,
  targetDist: 8.6,
  targetTx: 0,
  targetTy: 0.15,
  // Portal fly-through warp
  warp: 0,
  // Orbit drag
  dragging: false,
  dragX: 0,
  dragY: 0,
  dragPtrId: null,
  reducedMotion: false,
  isMobile: false,
};

let canvasEl = null;
let splineCanvasEl = null;
let splineApp = null;
let splineLoadedKey = "";
let stageInViewport = true;
let needsStaticRender = true;
let engineAbortCtrl = null;
let stageObserver = null;
let splineScenes = {
  "giai-tich-1": "",
  "dai-so-tuyen-tinh": "",
};

// WebGL handles
let gl = null;
let bgProg = null;
let geoProg = null;
let quadBuf = null;
let lineBuf = null;
let pointBuf = null;
const MAX_LINE_VERTS = 18000;
const MAX_POINT_VERTS = 1400;
const lineData = new Float32Array(MAX_LINE_VERTS * 8); // x,y,z, r,g,b,a, size
const pointData = new Float32Array(MAX_POINT_VERTS * 8);
let lineVertCount = 0;
let pointVertCount = 0;

// Canvas 2D fallback handle
let ctx2d = null;

function pushLine(x1, y1, z1, x2, y2, z2, r, g, b, a = 0.7) {
  if (lineVertCount + 2 > MAX_LINE_VERTS) return;
  let o = lineVertCount * 8;
  lineData[o] = x1; lineData[o + 1] = y1; lineData[o + 2] = z1;
  lineData[o + 3] = r; lineData[o + 4] = g; lineData[o + 5] = b; lineData[o + 6] = a; lineData[o + 7] = 1;
  o += 8;
  lineData[o] = x2; lineData[o + 1] = y2; lineData[o + 2] = z2;
  lineData[o + 3] = r; lineData[o + 4] = g; lineData[o + 5] = b; lineData[o + 6] = a; lineData[o + 7] = 1;
  lineVertCount += 2;
}

function pushPoint(x, y, z, r, g, b, a = 0.9, size = 3.2) {
  if (pointVertCount + 1 > MAX_POINT_VERTS) return;
  const o = pointVertCount * 8;
  pointData[o] = x; pointData[o + 1] = y; pointData[o + 2] = z;
  pointData[o + 3] = r; pointData[o + 4] = g; pointData[o + 5] = b; pointData[o + 6] = a; pointData[o + 7] = size;
  pointVertCount += 1;
}

function buildSincMonument(ox, oy, oz, scale, t, segs) {
  const step = 2.0 / segs;
  const wave = (x, z) => {
    const r = Math.hypot(x, z) * 4.4 + 0.001;
    return (Math.sin(r - t * 0.95) / r) * 1.45;
  };
  for (let i = 0; i <= segs; i++) {
    const u = -1.0 + i * step;
    for (let j = 0; j < segs; j++) {
      const v0 = -1.0 + j * step;
      const v1 = v0 + step;
      const y0 = wave(u, v0);
      const y1 = wave(u, v1);
      const c = Math.max(0, Math.min(1, y0 * 0.55 + 0.45));
      pushLine(
        ox + u * scale, oy + y0 * scale * 0.72, oz + v0 * scale,
        ox + u * scale, oy + y1 * scale * 0.72, oz + v1 * scale,
        0.13 + c * 0.14, 0.58 + c * 0.3, 0.95, Math.min(0.98, 0.44 + c * 0.48)
      );
      if (j % 1 === 0) {
        const x0 = v0, x1 = v1;
        const wy0 = wave(x0, u);
        const wy1 = wave(x1, u);
        const cw = Math.max(0, Math.min(1, wy0 * 0.55 + 0.45));
        pushLine(
          ox + x0 * scale, oy + wy0 * scale * 0.72, oz + u * scale,
          ox + x1 * scale, oy + wy1 * scale * 0.72, oz + u * scale,
          0.13 + cw * 0.35, 0.78 - cw * 0.1, 0.96, Math.min(0.98, 0.36 + cw * 0.42)
        );
      }
    }
  }
  // Contour glowing ring crests
  for (let k = 0; k < 28; k++) {
    const ang = (k / 28) * Math.PI * 2 + t * 0.3;
    const rad = 0.72 + Math.sin(t + k) * 0.08;
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    pushPoint(ox + x * scale, oy + wave(x, z) * scale * 0.72 + 0.04, oz + z * scale, 0.14, 0.85, 0.96, 0.85, 3.6);
  }
}

function buildEigenLattice(ox, oy, oz, scale, lam, t, dims = 2) {
  const breathe = Math.sin(t * 0.85) * 0.12;
  const effLam = lam + (state.mode === "home" ? breathe * 2.2 : 0);
  // 3x3 linear map transforming base coordinates along dominant eigen-axis (1, 0.35, 0.2)
  const ex = 0.9, ey = 0.32, ez = 0.22;
  const transform = (x, y, z) => {
    const dot = x * ex + y * ey + z * ez;
    const stretch = effLam - 1.0;
    const sx = x + ex * dot * stretch * 0.65;
    const sy = y + ey * dot * stretch * 0.65;
    const sz = z + ez * dot * stretch * 0.65;
    // gentle rotation for life
    const rot = t * 0.18 * (state.mode === "home" ? 1 : 0.35);
    const cr = Math.cos(rot), sr = Math.sin(rot);
    return [
      ox + (sx * cr + sz * sr) * scale,
      oy + sy * scale,
      oz + (-sx * sr + sz * cr) * scale,
    ];
  };

  for (let a = -dims; a <= dims; a++) {
    for (let b = -dims; b <= dims; b++) {
      const u = a / dims;
      const v = b / dims;
      const p1 = transform(-1, u, v), p2 = transform(1, u, v);
      const q1 = transform(u, -1, v), q2 = transform(u, 1, v);
      const w1 = transform(u, v, -1), w2 = transform(u, v, 1);
      const alpha = a === 0 && b === 0 ? 0.71 : 0.35;
      pushLine(p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], 0.38, 0.45, 0.98, alpha);
      pushLine(q1[0], q1[1], q1[2], q2[0], q2[1], q2[2], 0.48, 0.28, 0.95, alpha);
      pushLine(w1[0], w1[1], w1[2], w2[0], w2[1], w2[2], 0.22, 0.65, 0.96, alpha);
    }
  }

  // 3 luminous eigenvector axes (primary emerald, secondary cyan, tertiary amber)
  const o0 = transform(0, 0, 0);
  const vEigen = transform(ex * 1.45, ey * 1.45, ez * 1.45);
  const vUnit = [ox + ex * 0.95 * scale, oy + ey * 0.95 * scale, oz + ez * 0.95 * scale];
  const v2 = transform(-0.4, 1.1, 0.2);
  const v3 = transform(0.25, -0.35, 1.15);

  pushLine(o0[0], o0[1], o0[2], vUnit[0], vUnit[1], vUnit[2], 0.20, 0.85, 0.60, 0.98);
  pushLine(o0[0], o0[1], o0[2], vEigen[0], vEigen[1], vEigen[2], 0.14, 0.83, 0.94, 0.98);
  pushPoint(vEigen[0], vEigen[1], vEigen[2], 0.14, 0.92, 0.98, 1.0, 5.5);

  pushLine(o0[0], o0[1], o0[2], v2[0], v2[1], v2[2], 0.98, 0.72, 0.18, 0.98);
  pushPoint(v2[0], v2[1], v2[2], 0.98, 0.8, 0.28, 0.95, 4.4);

  pushLine(o0[0], o0[1], o0[2], v3[0], v3[1], v3[2], 0.76, 0.42, 0.98, 0.98);
  pushPoint(v3[0], v3[1], v3[2], 0.82, 0.52, 1.0, 0.95, 4.4);
}

function buildPortalRings(count, t) {
  const n = Math.max(2, Math.min(8, count));
  for (let i = 0; i < n; i++) {
    const frac = n === 1 ? 0.5 : i / (n - 1);
    const angle = (frac - 0.5) * Math.PI * 0.9;
    const cx = Math.sin(angle) * 3.8;
    const cy = 0.2 + Math.cos(angle * 2) * 0.42 + Math.sin(t * 1.1 + i) * 0.08;
    const cz = -Math.cos(angle) * 1.4 + 0.6;
    const rad = 0.46;
    const segs = 28;
    for (let s = 0; s < segs; s++) {
      const a0 = (s / segs) * Math.PI * 2 + t * 0.45;
      const a1 = ((s + 1) / segs) * Math.PI * 2 + t * 0.45;
      pushLine(
        cx + Math.cos(a0) * rad, cy + Math.sin(a0) * rad, cz,
        cx + Math.cos(a1) * rad, cy + Math.sin(a1) * rad, cz,
        0.14 + frac * 0.45, 0.82 - frac * 0.25, 0.96, 0.94
      );
    }
    pushPoint(cx, cy, cz, 0.25, 0.9, 1.0, 0.9, 4.8);
  }
}

function buildLimitFunnel(t, lam) {
  const targetA = Math.max(-2, Math.min(2, lam * 0.25));
  const segs = state.isMobile ? 48 : 80;
  // Curve y = sin(1/x) funnel tapering into height L = 0.75
  for (let i = 0; i < segs; i++) {
    const u0 = -3.4 + (i / segs) * 6.8;
    const u1 = -3.4 + ((i + 1) / segs) * 6.8;
    if (Math.abs(u0) < 0.16 || Math.abs(u1) < 0.16) continue;
    const fn = (u) => {
      const d = Math.abs(u);
      return 0.75 + Math.sin(3.4 / d) * Math.min(0.95, d * 0.34);
    };
    pushLine(u0 + targetA * 0.25, fn(u0), 0, u1 + targetA * 0.25, fn(u1), 0, 0.15, 0.82, 0.95, 0.98);
  }
  // 3D Funnel rings around the removable hole
  for (let rIdx = 0; rIdx < 10; rIdx++) {
    const rad = 0.18 + rIdx * 0.24;
    const y = 0.75 - Math.exp(-rad * 1.4) * 1.0;
    const ringSegs = 28;
    for (let s = 0; s < ringSegs; s++) {
      const a0 = (s / ringSegs) * Math.PI * 2;
      const a1 = ((s + 1) / ringSegs) * Math.PI * 2;
      pushLine(
        Math.cos(a0) * rad, y, Math.sin(a0) * rad,
        Math.cos(a1) * rad, y, Math.sin(a1) * rad,
        0.25, 0.55, 0.98, Math.min(0.98, 0.38 + (1 - rIdx / 10) * 0.42)
      );
    }
  }
  // Dual glowing particle streams racing from x -> a^- (amber) and x -> a^+ (emerald)
  for (let p = 0; p < 24; p++) {
    const prog = ((t * 0.45 + p / 24) % 1.0);
    const leftX = -3.2 * (1 - prog) - 0.14;
    const rightX = 3.2 * (1 - prog) + 0.14;
    const leftY = 0.75 + Math.sin(3.4 / Math.abs(leftX)) * Math.min(0.95, Math.abs(leftX) * 0.34);
    const rightY = 0.75 + Math.sin(3.4 / Math.abs(rightX)) * Math.min(0.95, Math.abs(rightX) * 0.34);
    pushPoint(leftX, leftY, Math.sin(p + t) * 0.12, 0.98, 0.72, 0.18, 0.95, 4.4);
    pushPoint(rightX, rightY, Math.cos(p + t) * 0.12, 0.16, 0.88, 0.62, 0.95, 4.4);
  }
  // Glowing removable hole ring at (0, 0.75, 0)
  for (let s = 0; s < 24; s++) {
    const a0 = (s / 24) * Math.PI * 2 + t;
    const a1 = ((s + 1) / 24) * Math.PI * 2 + t;
    pushLine(
      Math.cos(a0) * 0.22, 0.75 + Math.sin(a0) * 0.22, 0,
      Math.cos(a1) * 0.22, 0.75 + Math.sin(a1) * 0.22, 0,
      0.98, 0.98, 1.0, 0.98
    );
  }
}

function buildCalculusParaboloid(t, lam) {
  const segs = state.isMobile ? 12 : 18;
  const k = 0.45 + 0.18 * Math.max(-2, Math.min(3, lam));
  const step = 2.0 / segs;
  const f = (x, z) => k * (x * x - z * z * 0.35) * 0.65;
  for (let i = 0; i <= segs; i++) {
    const u = -1.0 + i * step;
    for (let j = 0; j < segs; j++) {
      const v0 = -1.0 + j * step;
      const v1 = v0 + step;
      pushLine(u * 2.2, f(u, v0), v0 * 2.2, u * 2.2, f(u, v1), v1 * 2.2, 0.14, 0.78, 0.96, 0.50);
      pushLine(v0 * 2.2, f(v0, u), u * 2.2, v1 * 2.2, f(v1, u), u * 2.2, 0.38, 0.56, 0.98, 0.44);
    }
  }
  // Floating tangent plane gliding across surface
  const tx = Math.sin(t * 0.55) * 0.75;
  const tz = Math.cos(t * 0.4) * 0.45;
  const ty = f(tx, tz);
  const s = 0.75;
  const corners = [
    [tx - s, tz - s], [tx + s, tz - s], [tx + s, tz + s], [tx - s, tz + s],
  ].map(([cx, cz]) => [
    cx * 2.2,
    ty + k * 0.65 * (2 * tx * (cx - tx) - 0.7 * tz * (cz - tz)) + 0.05,
    cz * 2.2,
  ]);
  for (let c = 0; c < 4; c++) {
    const a = corners[c];
    const b = corners[(c + 1) % 4];
    pushLine(a[0], a[1], a[2], b[0], b[1], b[2], 0.98, 0.76, 0.22, 0.98);
  }
  pushPoint(tx * 2.2, ty + 0.06, tz * 2.2, 0.98, 0.85, 0.3, 1.0, 6.0);
}

function buildAmbientParticles(t) {
  const count = state.isMobile ? 75 : 150;
  for (let i = 0; i < count; i++) {
    const seed = i * 1.6180339;
    const x = Math.sin(seed * 5.3 + t * 0.09) * 5.8;
    const y = Math.cos(seed * 3.1 + t * 0.07) * 2.6 + 0.2;
    const z = Math.sin(seed * 2.7 - t * 0.08) * 4.5 - 0.5;
    const isCyan = i % 2 === 0;
    pushPoint(x, y, z, isCyan ? 0.16 : 0.55, isCyan ? 0.83 : 0.42, 0.98, 0.42, 2.8);
  }
}

function populateSceneGeometry(t) {
  lineVertCount = 0;
  pointVertCount = 0;
  const segs = state.isMobile ? 12 : 20;

  if (state.mode === "home") {
    buildSincMonument(-2.55, 0.15, 0.0, 1.95, t, segs);
    buildEigenLattice(2.75, 0.18, 0.0, 1.45, state.lambda, t, state.isMobile ? 1 : 2);
  } else if (state.mode === "subject") {
    if (state.subjectSlug.includes("dai-so")) {
      buildEigenLattice(0.0, 0.12, 0.0, 1.75, state.lambda, t, 2);
    } else {
      buildSincMonument(0.0, 0.12, 0.0, 2.3, t, segs);
    }
    buildPortalRings(state.portalCount, t);
  } else if (state.mode === "lesson-limit") {
    buildLimitFunnel(t, state.lambda);
  } else if (state.mode === "lesson-eigen") {
    buildEigenLattice(0.0, 0.15, 0.0, 1.85, state.lambda, t, 2);
  } else {
    buildCalculusParaboloid(t, state.lambda);
  }
  buildAmbientParticles(t);
}

function resizeCanvas() {
  if (!canvasEl) return;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (vw <= 0 || vh <= 0) return;
  state.isMobile = vw < 768;
  const isLowPower =
    state.isMobile ||
    Boolean(window.matchMedia?.("(pointer: coarse)")?.matches) ||
    (typeof navigator.hardwareConcurrency === "number" && navigator.hardwareConcurrency <= 4) ||
    (typeof navigator.deviceMemory === "number" && navigator.deviceMemory <= 4);
  const maxDpr = isLowPower ? 1.5 : 2.0;
  const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  const w = Math.floor(vw * dpr);
  const h = Math.floor(vh * dpr);
  if (w <= 0 || h <= 0) return;
  if (canvasEl.width !== w || canvasEl.height !== h) {
    canvasEl.width = w;
    canvasEl.height = h;
    if (gl) gl.viewport(0, 0, w, h);
    needsStaticRender = true;
  }
}

function drawCanvas2DFallback(mvp) {
  if (!ctx2d || !canvasEl) return;
  const w = canvasEl.width;
  const h = canvasEl.height;

  // Deep obsidian volumetric backdrop
  const bg = ctx2d.createRadialGradient(w * 0.25, h * 0.25, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.85);
  bg.addColorStop(0, "#0b1933");
  bg.addColorStop(0.55, "#050914");
  bg.addColorStop(1, "#04060c");
  ctx2d.fillStyle = bg;
  ctx2d.fillRect(0, 0, w, h);

  const proj = (x, y, z) => {
    const cx = mvp[0] * x + mvp[4] * y + mvp[8] * z + mvp[12];
    const cy = mvp[1] * x + mvp[5] * y + mvp[9] * z + mvp[13];
    const cw = mvp[3] * x + mvp[7] * y + mvp[11] * z + mvp[15];
    if (cw <= 0.1) return null;
    return [((cx / cw) * 0.5 + 0.5) * w, (0.5 - (cy / cw) * 0.5) * h];
  };

  ctx2d.lineWidth = 1.1;
  for (let i = 0; i < lineVertCount; i += 2) {
    const o1 = i * 8, o2 = (i + 1) * 8;
    const p1 = proj(lineData[o1], lineData[o1 + 1], lineData[o1 + 2]);
    const p2 = proj(lineData[o2], lineData[o2 + 1], lineData[o2 + 2]);
    if (!p1 || !p2) continue;
    ctx2d.strokeStyle = `rgba(${Math.round(lineData[o1 + 3] * 255)}, ${Math.round(lineData[o1 + 4] * 255)}, ${Math.round(lineData[o1 + 5] * 255)}, ${lineData[o1 + 6]})`;
    ctx2d.beginPath();
    ctx2d.moveTo(p1[0], p1[1]);
    ctx2d.lineTo(p2[0], p2[1]);
    ctx2d.stroke();
  }

  for (let i = 0; i < pointVertCount; i++) {
    const o = i * 8;
    const p = proj(pointData[o], pointData[o + 1], pointData[o + 2]);
    if (!p) continue;
    ctx2d.fillStyle = `rgba(${Math.round(pointData[o + 3] * 255)}, ${Math.round(pointData[o + 4] * 255)}, ${Math.round(pointData[o + 5] * 255)}, ${pointData[o + 6]})`;
    ctx2d.beginPath();
    ctx2d.arc(p[0], p[1], Math.max(1.5, pointData[o + 7] * 0.8), 0, Math.PI * 2);
    ctx2d.fill();
  }
}

function tick(ts, extDt) {
  if (document.hidden || !stageInViewport) return;
  const dt = Number.isFinite(extDt)
    ? Math.min(0.05, Math.max(0.001, extDt))
    : Math.min(0.05, Math.max(0.001, (ts - (state.lastTs || ts)) / 1000));
  state.lastTs = ts;

  const locked = getEffectsLock() || state.reducedMotion;
  if (locked && !needsStaticRender) {
    return;
  }
  if (!locked) {
    state.time += dt;
  }
  needsStaticRender = false;

  // Damped spring physics + subtle scroll parallax from single motion clock
  const scrollOffset = locked ? 0 : getScrollProgress() * 0.14;
  const k = Math.min(1, dt * (locked ? 10 : 5.2));
  const ty = locked ? 0 : state.targetYaw;
  const tp = locked ? 0.14 : state.targetPitch + scrollOffset;
  state.yaw += (ty - state.yaw) * k;
  state.pitch += (tp - state.pitch) * k;
  state.dist += (state.targetDist - state.dist) * k;
  state.tx += (state.targetTx - state.tx) * k;
  state.ty += (state.targetTy - state.ty) * k;
  state.lambda += (state.targetLambda - state.lambda) * Math.min(1, dt * 8.5);
  state.warp = Math.max(0, state.warp - dt * 1.9);

  if (splineApp && typeof splineApp.setVariable === "function") {
    try {
      splineApp.setVariable("lambda", state.lambda);
      splineApp.setVariable("scrollProgress", getScrollProgress());
    } catch {
      // ignore if scene has no matching variable
    }
  }

  if (canvasEl && (canvasEl.width === 0 || canvasEl.height === 0)) resizeCanvas();
  if (!canvasEl || canvasEl.width <= 0 || canvasEl.height <= 0) return;
  const aspect = canvasEl.width / canvasEl.height;
  const proj = mat4Perspective(Math.PI / 3.2, aspect, 0.2, 120.0);
  const view = mat4View(state.yaw, state.pitch, state.dist - state.warp * 3.0, state.tx, state.ty, 0);
  const mvp = mat4Mul(proj, view);

  populateSceneGeometry(state.time);

  if (state.backend === "webgl" && gl) {
    try {
      gl.viewport(0, 0, canvasEl.width, canvasEl.height);
      gl.clearColor(0.015, 0.023, 0.047, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      // Pass 1: Volumetric atmosphere + Fresnel grid floor
      gl.disable(gl.BLEND);
      gl.useProgram(bgProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
      const aPosBg = gl.getAttribLocation(bgProg, "a_pos");
      gl.enableVertexAttribArray(aPosBg);
      gl.vertexAttribPointer(aPosBg, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(gl.getUniformLocation(bgProg, "u_res"), canvasEl.width, canvasEl.height);
      gl.uniform1f(gl.getUniformLocation(bgProg, "u_time"), state.time);
      gl.uniform1f(gl.getUniformLocation(bgProg, "u_yaw"), state.yaw);
      gl.uniform1f(gl.getUniformLocation(bgProg, "u_pitch"), state.pitch);
      gl.uniform1f(gl.getUniformLocation(bgProg, "u_warp"), state.warp);
      gl.uniform1f(gl.getUniformLocation(bgProg, "u_lambda"), state.lambda);
      const modeTint =
        state.mode === "home" ? 0.0 : state.mode === "lesson-eigen" || state.subjectSlug.includes("dai-so") ? 2.0 : 1.0;
      gl.uniform1f(gl.getUniformLocation(bgProg, "u_modeTint"), modeTint);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // Pass 2: Additive 3D monuments & particles (slightly softer on lesson reading views)
      const isLessonView = state.mode.startsWith("lesson-");
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, isLessonView ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE);
      gl.useProgram(geoProg);
      gl.uniformMatrix4fv(gl.getUniformLocation(geoProg, "u_mvp"), false, mvp);

      const aPos = gl.getAttribLocation(geoProg, "a_pos");
      const aCol = gl.getAttribLocation(geoProg, "a_color");
      const aSize = gl.getAttribLocation(geoProg, "a_size");
      const uIsPoint = gl.getUniformLocation(geoProg, "u_isPoint");

      const bindAttribs = () => {
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 32, 0);
        gl.enableVertexAttribArray(aCol);
        gl.vertexAttribPointer(aCol, 4, gl.FLOAT, false, 32, 12);
        gl.enableVertexAttribArray(aSize);
        gl.vertexAttribPointer(aSize, 1, gl.FLOAT, false, 32, 28);
      };

      if (lineVertCount > 0) {
        gl.uniform1f(uIsPoint, 0.0);
        gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, lineData.subarray(0, lineVertCount * 8));
        bindAttribs();
        gl.drawArrays(gl.LINES, 0, lineVertCount);
      }

      if (pointVertCount > 0) {
        gl.uniform1f(uIsPoint, 1.0);
        gl.bindBuffer(gl.ARRAY_BUFFER, pointBuf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, pointData.subarray(0, pointVertCount * 8));
        bindAttribs();
        gl.drawArrays(gl.POINTS, 0, pointVertCount);
      }
    } catch {
      fallbackToCanvas2D(mvp);
    }
  } else {
    drawCanvas2DFallback(mvp);
  }
}

export function configureSplineScenes(urlMap = {}) {
  splineScenes = { ...splineScenes, ...(urlMap && typeof urlMap === "object" ? urlMap : {}) };
  maybeLoadSplineForSubject(state.subjectSlug);
}

function disposeSplineApp() {
  if (splineApp && typeof splineApp.dispose === "function") {
    try {
      splineApp.dispose();
    } catch {
      // ignore dispose error
    }
  }
  splineApp = null;
  splineLoadedKey = "";
  if (splineCanvasEl) splineCanvasEl.classList.remove("is-loaded");
}

function maybeLoadSplineForSubject(subjectSlug) {
  const configured = { ...splineScenes, ...(window.__LEARN_ALONE_SPLINE_SCENES__ || {}) };
  const key = subjectSlug && configured[subjectSlug] ? subjectSlug : "";
  const url = key ? String(configured[key] || "").trim() : "";
  if (!url || !navigator.onLine || typeof window.SplineRuntime?.Application !== "function") {
    if (splineApp) disposeSplineApp();
    return;
  }
  if (splineLoadedKey === url && splineApp) {
    splineCanvasEl?.classList.add("is-loaded");
    return;
  }
  disposeSplineApp();
  if (!splineCanvasEl) {
    splineCanvasEl = document.createElement("canvas");
    splineCanvasEl.id = "spline-stage-canvas";
    splineCanvasEl.className = "spline-stage-canvas";
    splineCanvasEl.setAttribute("aria-hidden", "true");
    canvasEl?.after(splineCanvasEl);
  }
  try {
    splineApp = new window.SplineRuntime.Application(splineCanvasEl);
    splineApp
      .load(url)
      .then(() => {
        splineLoadedKey = url;
        splineCanvasEl?.classList.add("is-loaded");
      })
      .catch(() => {
        disposeSplineApp();
      });
  } catch {
    disposeSplineApp();
  }
}

export function setWebGLScene(opts = {}) {
  if (opts.mode) state.mode = opts.mode;
  if (canvasEl) canvasEl.dataset.mode = state.mode;
  if (typeof opts.subjectSlug === "string") {
    state.subjectSlug = opts.subjectSlug;
    maybeLoadSplineForSubject(opts.subjectSlug);
  }
  if (typeof opts.portalCount === "number") state.portalCount = opts.portalCount;
  if (typeof opts.lambda === "number" && Number.isFinite(opts.lambda)) {
    state.targetLambda = Math.max(-2, Math.min(3, opts.lambda));
  }
  needsStaticRender = true;

  // Smooth spherical camera choreography (650ms spring settle)
  if (state.mode === "home") {
    state.targetYaw = 0.0;
    state.targetPitch = 0.16;
    state.targetDist = state.isMobile ? 10.6 : 8.6;
    state.targetTx = 0.0;
    state.targetTy = 0.15;
  } else if (state.mode === "subject") {
    state.targetYaw = state.subjectSlug.includes("dai-so") ? -0.25 : 0.25;
    state.targetPitch = 0.2;
    state.targetDist = state.isMobile ? 8.2 : 6.4;
    state.targetTx = 0.0;
    state.targetTy = 0.18;
  } else {
    state.targetYaw = state.mode === "lesson-eigen" ? 0.35 : 0.18;
    state.targetPitch = 0.22;
    state.targetDist = state.isMobile ? 8.4 : 6.9;
    state.targetTx = 0.0;
    state.targetTy = 0.22;
  }
}

export function setWebGLParam(key, value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return;
  if (key === "lambda" || key === "lam" || key === "l1") {
    state.targetLambda = Math.max(-2.0, Math.min(3.0, num));
    needsStaticRender = true;
  }
}

export function triggerPortalWarp() {
  if (getEffectsLock() || state.reducedMotion) return;
  state.warp = 1.0;
}

export function getWebGLStatus() {
  return {
    initialized: state.initialized,
    backend: state.backend,
    mode: state.mode,
    lambda: state.lambda,
  };
}

function initGlResources() {
  if (!canvasEl) return false;
  try {
    gl =
      canvasEl.getContext("webgl", { alpha: false, antialias: true, powerPreference: "high-performance" }) ||
      canvasEl.getContext("experimental-webgl", { alpha: false, antialias: true });
    if (!gl) return false;
    bgProg = linkProgram(gl, BG_VERT, BG_FRAG);
    geoProg = linkProgram(gl, GEO_VERT, GEO_FRAG);
    quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    lineBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
    gl.bufferData(gl.ARRAY_BUFFER, lineData.byteLength, gl.DYNAMIC_DRAW);

    pointBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, pointBuf);
    gl.bufferData(gl.ARRAY_BUFFER, pointData.byteLength, gl.DYNAMIC_DRAW);

    state.backend = "webgl";
    gl.viewport(0, 0, canvasEl.width, canvasEl.height);
    return true;
  } catch (err) {
    console.warn("[Learn Alone] WebGL fallback to Canvas 2D:", err?.message || err);
    gl = null;
    return false;
  }
}

function fallbackToCanvas2D(mvp = null) {
  releaseGlResources();
  if (!ctx2d && canvasEl) {
    try {
      ctx2d = canvasEl.getContext("2d");
    } catch {
      ctx2d = null;
    }
  }
  state.backend = ctx2d ? "canvas2d" : "none";
  if (canvasEl) canvasEl.dataset.engine = state.backend;
  if (mvp && ctx2d) drawCanvas2DFallback(mvp);
}

function releaseGlResources() {
  if (gl) {
    try {
      if (quadBuf) gl.deleteBuffer(quadBuf);
      if (lineBuf) gl.deleteBuffer(lineBuf);
      if (pointBuf) gl.deleteBuffer(pointBuf);
      if (bgProg) gl.deleteProgram(bgProg);
      if (geoProg) gl.deleteProgram(geoProg);
    } catch {
      // ignore lost-context delete errors
    }
  }
  quadBuf = null;
  lineBuf = null;
  pointBuf = null;
  bgProg = null;
  geoProg = null;
  gl = null;
}

export function disposeWebGLEngine() {
  unregisterMotionTask("webgl-stage");
  if (engineAbortCtrl) {
    engineAbortCtrl.abort();
    engineAbortCtrl = null;
  }
  if (stageObserver) {
    stageObserver.disconnect();
    stageObserver = null;
  }
  disposeSplineApp();
  releaseGlResources();
  ctx2d = null;
  state.backend = "none";
  state.initialized = false;
}

export function initWebGLEngine() {
  if (state.initialized) return getWebGLStatus();
  canvasEl = document.getElementById("webgl-stage-canvas");
  if (!canvasEl) {
    canvasEl = document.createElement("canvas");
    canvasEl.id = "webgl-stage-canvas";
    canvasEl.className = "webgl-stage-canvas";
    canvasEl.setAttribute("aria-hidden", "true");
    document.body.prepend(canvasEl);
  }

  engineAbortCtrl = new AbortController();
  const { signal } = engineAbortCtrl;

  state.reducedMotion = Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
  resizeCanvas();
  window.addEventListener("resize", resizeCanvas, { passive: true, signal });

  canvasEl.addEventListener(
    "webglcontextlost",
    (e) => {
      e.preventDefault();
      fallbackToCanvas2D();
      needsStaticRender = true;
    },
    { signal }
  );
  canvasEl.addEventListener(
    "webglcontextrestored",
    () => {
      if (initGlResources()) {
        needsStaticRender = true;
        registerMotionTask("webgl-stage", tick);
      }
    },
    { signal }
  );

  // Attempt pure WebGL1 context first
  if (!initGlResources()) {
    ctx2d = canvasEl.getContext("2d");
    state.backend = ctx2d ? "canvas2d" : "none";
  }

  // Orbit controls on open stage background (never steals card clicks/text selection)
  const isOrbitTarget = (el) =>
    el === canvasEl || el === document.body || el === document.documentElement ||
    el?.classList?.contains("app-shell") || el?.classList?.contains("page-enter") ||
    el?.closest?.(".webgl-orbit-zone");

  window.addEventListener(
    "pointerdown",
    (e) => {
      if (getEffectsLock() || e.button !== 0 || !isOrbitTarget(e.target)) return;
      state.dragging = true;
      state.dragPtrId = e.pointerId;
      state.dragX = e.clientX;
      state.dragY = e.clientY;
    },
    { signal }
  );
  window.addEventListener(
    "pointermove",
    (e) => {
      if (!state.dragging || e.pointerId !== state.dragPtrId || getEffectsLock()) return;
      const dx = e.clientX - state.dragX;
      const dy = e.clientY - state.dragY;
      state.dragX = e.clientX;
      state.dragY = e.clientY;
      state.targetYaw -= dx * 0.0065;
      state.targetPitch = Math.max(-0.25, Math.min(0.95, state.targetPitch + dy * 0.005));
    },
    { signal }
  );
  const endDrag = () => {
    state.dragging = false;
    state.dragPtrId = null;
  };
  window.addEventListener("pointerup", endDrag, { signal });
  window.addEventListener("pointercancel", endDrag, { signal });

  window.addEventListener(
    "wheel",
    (e) => {
      if (getEffectsLock() || !e.altKey) return;
      e.preventDefault();
      state.targetDist = Math.max(4.4, Math.min(14.0, state.targetDist + e.deltaY * 0.006));
    },
    { passive: false, signal }
  );

  // Sync live with Scrubbable Numbers & Effects Lock
  window.addEventListener(
    "la:scrubchange",
    (ev) => {
      const d = ev?.detail || {};
      if (d.paramKey === "lam" || d.paramKey === "l1") {
        setWebGLParam("lambda", d.value);
      }
    },
    { signal }
  );
  window.addEventListener(
    "la:statechange",
    (ev) => {
      if (ev?.detail?.type === "effectsLock") {
        if (ev.detail.effectsLock) {
          state.targetYaw = 0;
          state.targetPitch = 0.14;
        }
        needsStaticRender = true;
      }
    },
    { signal }
  );
  window.addEventListener("pagehide", disposeWebGLEngine, { signal });

  if ("IntersectionObserver" in window && canvasEl) {
    try {
      stageObserver = new IntersectionObserver((entries) => {
        stageInViewport = Boolean(entries[0]?.isIntersecting ?? true);
      });
      stageObserver.observe(canvasEl);
    } catch {
      stageInViewport = true;
    }
  }

  state.initialized = true;
  needsStaticRender = true;
  if (canvasEl) {
    canvasEl.dataset.engine = state.backend;
    canvasEl.dataset.mode = state.mode;
  }
  registerMotionTask("webgl-stage", tick);
  return getWebGLStatus();
}

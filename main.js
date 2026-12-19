// ==================== Seasons ====================
const SEASONS = [
  { name: 'بهار', ground: '#5a8f4a', groundDot: [90, 143, 74], sky: ['#2b5eb8', '#6cb3e0', '#cfe9f5'], grass: [0.35, 0.63, 0.29], leaf: [0.23, 0.48, 0.23], fog: [0.77, 0.88, 0.93], particles: null },
  { name: 'تابستان', ground: '#6a9a4a', groundDot: [110, 160, 80], sky: ['#1a4ab8', '#4aa8e0', '#d0e8f5'], grass: [0.42, 0.69, 0.29], leaf: [0.29, 0.54, 0.23], fog: [0.78, 0.88, 0.93], particles: null },
  { name: 'پاییز', ground: '#8a6a3a', groundDot: [150, 110, 60], sky: ['#8a5a3a', '#d0985a', '#f0d8a8'], grass: [0.78, 0.53, 0.23], leaf: [0.82, 0.44, 0.13], fog: [0.88, 0.72, 0.50], particles: null },
  { name: 'زمستان', ground: '#dce6f0', groundDot: [200, 210, 220], sky: ['#4a6a9a', '#8aa8c8', '#dfe8f0'], grass: [0.88, 0.91, 0.94], leaf: [0.29, 0.42, 0.35], fog: [0.82, 0.86, 0.91], particles: 'snow' }
];
const SEASON_LENGTH = 1500;

const RAINBOW_LENGTH = 35;
const RAINBOW_MAX_HEIGHT = 5;
const RAINBOW_WIDTH = 8;
const RAINBOW_COLORS = [
  [1.0, 0.20, 0.20], [1.0, 0.53, 0.20], [1.0, 0.87, 0.20],
  [0.20, 0.80, 0.20], [0.20, 0.67, 1.0], [0.40, 0.20, 0.80], [0.67, 0.20, 0.80]
];

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

// ==================== Minimal 3D Math ====================
function mat4Identity() {
  return new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
}
function mat4Mul(a, b) {
  const o = new Float32Array(16);
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      o[i * 4 + j] =
        a[0 * 4 + j] * b[i * 4 + 0] +
        a[1 * 4 + j] * b[i * 4 + 1] +
        a[2 * 4 + j] * b[i * 4 + 2] +
        a[3 * 4 + j] * b[i * 4 + 3];
    }
  }
  return o;
}
function mat4Perspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2);
  const nf = 1 / (near - far);
  const o = new Float32Array(16);
  o[0] = f / aspect;
  o[5] = f;
  o[10] = (far + near) * nf;
  o[11] = -1;
  o[14] = 2 * far * near * nf;
  return o;
}
function mat4LookAt(eye, target, up) {
  let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len; zy /= len; zz /= len;

  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  len = Math.hypot(xx, xy, xz) || 1;
  xx /= len; xy /= len; xz /= len;

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  return new Float32Array([
    xx, yx, zx, 0,
    xy, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
    -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
    -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
    1
  ]);
}
function mat4Compose(pos, rot, scale) {
  const cx = Math.cos(rot[0]), sx = Math.sin(rot[0]);
  const cy = Math.cos(rot[1]), sy = Math.sin(rot[1]);
  const cz = Math.cos(rot[2]), sz = Math.sin(rot[2]);

  // R = Rz * Ry * Rx
  const r00 = cz * cy;
  const r01 = cz * sy * sx - sz * cx;
  const r02 = cz * sy * cx + sz * sx;
  const r10 = sz * cy;
  const r11 = sz * sy * sx + cz * cx;
  const r12 = sz * sy * cx - cz * sx;
  const r20 = -sy;
  const r21 = cy * sx;
  const r22 = cy * cx;

  return new Float32Array([
    r00 * scale[0], r10 * scale[0], r20 * scale[0], 0,
    r01 * scale[1], r11 * scale[1], r21 * scale[1], 0,
    r02 * scale[2], r12 * scale[2], r22 * scale[2], 0,
    pos[0], pos[1], pos[2], 1
  ]);
}

// ==================== Scene Node ====================
class Node {
  constructor(mesh = null) {
    this.mesh = mesh;
    this.position = [0, 0, 0];
    this.rotation = [0, 0, 0];
    this.scale = [1, 1, 1];
    this.children = [];
  }
  add(c) { this.children.push(c); return c; }
  remove(c) {
    const i = this.children.indexOf(c);
    if (i >= 0) this.children.splice(i, 1);
  }
}

// ==================== Geometry Builders ====================
function createBox(w, h, d) {
  const x = w / 2, y = h / 2, z = d / 2;
  const pos = [
    -x,-y, z,  x,-y, z,  x, y, z, -x, y, z, // front
    -x,-y,-z, -x, y,-z,  x, y,-z,  x,-y,-z, // back
    -x,-y, z, -x, y, z, -x, y,-z, -x,-y,-z, // left
     x,-y, z,  x,-y,-z,  x, y,-z,  x, y, z, // right
    -x, y, z,  x, y, z,  x, y,-z, -x, y,-z, // top
    -x,-y, z, -x,-y,-z,  x,-y,-z,  x,-y, z  // bottom
  ];
  const norm = [
    0,0,1, 0,0,1, 0,0,1, 0,0,1,
    0,0,-1, 0,0,-1, 0,0,-1, 0,0,-1,
    -1,0,0, -1,0,0, -1,0,0, -1,0,0,
    1,0,0, 1,0,0, 1,0,0, 1,0,0,
    0,1,0, 0,1,0, 0,1,0, 0,1,0,
    0,-1,0, 0,-1,0, 0,-1,0, 0,-1,0
  ];
  const uv = new Float32Array(24 * 2);
  const idx = [];
  for (let f = 0; f < 6; f++) {
    const b = f * 4;
    idx.push(b, b+1, b+2, b, b+2, b+3);
  }
  return { pos: new Float32Array(pos), norm: new Float32Array(norm), uv, idx: new Uint16Array(idx) };
}

function createSphere(r, segW = 8, segH = 6) {
  const pos = [], norm = [], uv = [], idx = [];
  for (let j = 0; j <= segH; j++) {
    const v = j / segH;
    const phi = v * Math.PI;
    const sp = Math.sin(phi), cp = Math.cos(phi);
    for (let i = 0; i <= segW; i++) {
      const u = i / segW;
      const theta = u * Math.PI * 2;
      const st = Math.sin(theta), ct = Math.cos(theta);
      const x = sp * ct, y = cp, z = sp * st;
      pos.push(x * r, y * r, z * r);
      norm.push(x, y, z);
      uv.push(u, v);
    }
  }
  for (let j = 0; j < segH; j++) {
    for (let i = 0; i < segW; i++) {
      const a = j * (segW + 1) + i;
      const b = a + segW + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  return { pos: new Float32Array(pos), norm: new Float32Array(norm), uv: new Float32Array(uv), idx: new Uint16Array(idx) };
}

function createCylinder(rTop, rBot, h, seg = 6) {
  const pos = [], norm = [], uv = [], idx = [];
  const y0 = -h / 2, y1 = h / 2;
  for (let i = 0; i <= seg; i++) {
    const u = i / seg;
    const a = u * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    // side
    pos.push(ca * rBot, y0, sa * rBot);
    norm.push(ca, 0.2, sa);
    uv.push(u, 1);

    pos.push(ca * rTop, y1, sa * rTop);
    norm.push(ca, 0.2, sa);
    uv.push(u, 0);
  }
  for (let i = 0; i < seg; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  // caps if radius > 0
  if (rTop > 0.001) {
    const base = pos.length / 3;
    pos.push(0, y1, 0); norm.push(0, 1, 0); uv.push(0.5, 0.5);
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      pos.push(Math.cos(a) * rTop, y1, Math.sin(a) * rTop);
      norm.push(0, 1, 0); uv.push(0.5, 0.5);
    }
    for (let i = 0; i < seg; i++) idx.push(base, base + 1 + i, base + 2 + i);
  }
  if (rBot > 0.001) {
    const base = pos.length / 3;
    pos.push(0, y0, 0); norm.push(0, -1, 0); uv.push(0.5, 0.5);
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      pos.push(Math.cos(a) * rBot, y0, Math.sin(a) * rBot);
      norm.push(0, -1, 0); uv.push(0.5, 0.5);
    }
    for (let i = 0; i < seg; i++) idx.push(base, base + 2 + i, base + 1 + i);
  }
  return { pos: new Float32Array(pos), norm: new Float32Array(norm), uv: new Float32Array(uv), idx: new Uint16Array(idx) };
}

function createCone(r, h, seg = 6) {
  return createCylinder(0, r, h, seg);
}

function createCapsule(r, len, seg = 6) {
  const cyl = createCylinder(r, r, len, seg);
  const sTop = createSphere(r, seg, 4);
  const sBot = createSphere(r, seg, 4);

  // Merge manually into one buffer
  const pos = [], norm = [], uv = [], idx = [];
  let offset = 0;

  function append(geo, oy) {
    for (let i = 0; i < geo.pos.length; i += 3) {
      pos.push(geo.pos[i], geo.pos[i + 1] + oy, geo.pos[i + 2]);
      norm.push(geo.norm[i], geo.norm[i + 1], geo.norm[i + 2]);
      uv.push(geo.uv[i / 3 * 2], geo.uv[i / 3 * 2 + 1]);
    }
    for (let i = 0; i < geo.idx.length; i++) idx.push(geo.idx[i] + offset);
    offset += geo.pos.length / 3;
  }

  append(cyl, 0);
  // top hemisphere: keep only upper half of top sphere
  appendSphereHalf(sTop, len / 2, 1);
  appendSphereHalf(sBot, -len / 2, -1);

  function appendSphereHalf(geo, oy, sign) {
    const map = new Int32Array(geo.pos.length / 3).fill(-1);
    for (let i = 0; i < geo.pos.length; i += 3) {
      if (geo.pos[i + 1] * sign < -0.0001) continue;
      map[i / 3] = pos.length / 3;
      pos.push(geo.pos[i], geo.pos[i + 1] + oy, geo.pos[i + 2]);
      norm.push(geo.norm[i], geo.norm[i + 1], geo.norm[i + 2]);
      uv.push(geo.uv[i / 3 * 2], geo.uv[i / 3 * 2 + 1]);
    }
    for (let i = 0; i < geo.idx.length; i += 3) {
      const a = map[geo.idx[i]], b = map[geo.idx[i + 1]], c = map[geo.idx[i + 2]];
      if (a >= 0 && b >= 0 && c >= 0) idx.push(a, b, c);
    }
  }

  return { pos: new Float32Array(pos), norm: new Float32Array(norm), uv: new Float32Array(uv), idx: new Uint16Array(idx) };
}

function createCircle(r, seg = 12) {
  const pos = [0, 0, 0];
  const norm = [0, 1, 0];
  const uv = [0.5, 0.5];
  const idx = [];
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    pos.push(Math.cos(a) * r, 0, Math.sin(a) * r);
    norm.push(0, 1, 0);
    uv.push(0.5, 0.5);
  }
  for (let i = 0; i < seg; i++) idx.push(0, i + 2, i + 1);
  return { pos: new Float32Array(pos), norm: new Float32Array(norm), uv: new Float32Array(uv), idx: new Uint16Array(idx) };
}

function createPlane(w, h, uRep, vRep) {
  const x = w / 2, z = h / 2;
  const pos = [
    -x, 0, -z,  x, 0, -z,  x, 0,  z, -x, 0,  z
  ];
  const norm = [
    0,1,0, 0,1,0, 0,1,0, 0,1,0
  ];
  const uv = [
    0, 0,  uRep, 0,  uRep, vRep,  0, vRep
  ];
  const idx = [0, 2, 1, 0, 3, 2]; // ensure top face
  // double check winding for plane lying XZ: looking down from +Y
  // (-x,-z) -> (-x,+z) -> (+x,+z) is clockwise?
  // Let's just disable cull face, so winding doesn't matter!
  return { pos: new Float32Array(pos), norm: new Float32Array(norm), uv: new Float32Array(uv), idx: new Uint16Array(idx) };
}

// ==================== WebGL Setup ====================
const canvas = document.createElement('canvas');
document.body.appendChild(canvas);
canvas.style.touchAction = 'none';
const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' })
        || canvas.getContext('experimental-webgl');

if (!gl) {
  alert('مرورگر شما از WebGL پشتیبانی نمی‌کند.');
  throw new Error('No WebGL');
}

function compile(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    console.error(gl.getShaderInfoLog(s));
  }
  return s;
}

// Sky shader
const skyVS = compile(gl.VERTEX_SHADER, `
  attribute vec2 aPos;
  varying float vY;
  void main() {
    vY = aPos.y * 0.5 + 0.5;
    gl_Position = vec4(aPos, 0.999, 1.0);
  }
`);
const skyFS = compile(gl.FRAGMENT_SHADER, `
  precision mediump float;
  varying float vY;
  uniform vec3 uC0, uC1, uC2;
  void main() {
    vec3 c = vY > 0.55
      ? mix(uC1, uC0, (vY - 0.55) / 0.45)
      : mix(uC2, uC1, vY / 0.55);
    gl_FragColor = vec4(c, 1.0);
  }
`);
const skyProg = gl.createProgram();
gl.attachShader(skyProg, skyVS);
gl.attachShader(skyProg, skyFS);
gl.linkProgram(skyProg);

// Main 3D shader
const mainVS = compile(gl.VERTEX_SHADER, `
  attribute vec3 aPos;
  attribute vec3 aNorm;
  attribute vec2 aUv;
  uniform mat4 uProj, uView, uModel;
  varying vec3 vNorm;
  varying float vDist;
  varying vec2 vUv;
  void main() {
    vec4 world = uModel * vec4(aPos, 1.0);
    vec4 view = uView * world;
    vNorm = mat3(uModel) * aNorm;
    vDist = length(view.xyz);
    vUv = aUv;
    gl_Position = uProj * view;
  }
`);
const mainFS = compile(gl.FRAGMENT_SHADER, `
  precision mediump float;
  varying vec3 vNorm;
  varying float vDist;
  varying vec2 vUv;
  uniform vec3 uColor;
  uniform vec3 uEmissive;
  uniform float uOpacity;
  uniform vec3 uFogColor;
  uniform float uFogNear, uFogFar;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uSkyColor;
  uniform vec3 uGroundColor;
  uniform float uUseTex;
  uniform sampler2D uTex;
  void main() {
    vec3 n = normalize(vNorm);
    float diff = max(dot(n, uSunDir), 0.0);
    float hemi = n.y * 0.5 + 0.5;
    vec3 amb = mix(uGroundColor, uSkyColor, hemi);
    vec3 base = uColor;
    if (uUseTex > 0.5) {
      base *= texture2D(uTex, vUv).rgb;
    }
    vec3 col = base * (amb + uSunColor * diff) + uEmissive;
    float fogFactor = clamp((vDist - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
    col = mix(col, uFogColor, fogFactor);
    gl_FragColor = vec4(col, uOpacity);
  }
`);
const mainProg = gl.createProgram();
gl.attachShader(mainProg, mainVS);
gl.attachShader(mainProg, mainFS);
gl.linkProgram(mainProg);

// Sky quad buffer
const skyBuf = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
const skyLocPos = gl.getAttribLocation(skyProg, 'aPos');
const skyU = {
  C0: gl.getUniformLocation(skyProg, 'uC0'),
  C1: gl.getUniformLocation(skyProg, 'uC1'),
  C2: gl.getUniformLocation(skyProg, 'uC2')
};

// Main attrib/uniform locations
const A = {
  pos: gl.getAttribLocation(mainProg, 'aPos'),
  norm: gl.getAttribLocation(mainProg, 'aNorm'),
  uv: gl.getAttribLocation(mainProg, 'aUv')
};
const U = {};
for (const k of ['uProj','uView','uModel','uColor','uEmissive','uOpacity','uFogColor','uFogNear','uFogFar','uSunDir','uSunColor','uSkyColor','uGroundColor','uUseTex','uTex']) {
  U[k] = gl.getUniformLocation(mainProg, k);
}

// Upload geometry to GPU
function uploadGeom(geo) {
  const posBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
  gl.bufferData(gl.ARRAY_BUFFER, geo.pos, gl.STATIC_DRAW);

  const normBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
  gl.bufferData(gl.ARRAY_BUFFER, geo.norm, gl.STATIC_DRAW);

  const uvBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
  gl.bufferData(gl.ARRAY_BUFFER, geo.uv, gl.STATIC_DRAW);

  const idxBuf = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geo.idx, gl.STATIC_DRAW);

  return { posBuf, normBuf, uvBuf, idxBuf, count: geo.idx.length };
}

function makeMesh(geo, color, opts = {}) {
  return {
    gpu: uploadGeom(geo),
    color: color || [1, 1, 1],
    emissive: opts.emissive || [0, 0, 0],
    opacity: opts.opacity !== undefined ? opts.opacity : 1,
    useTex: !!opts.tex,
    tex: opts.tex || null,
    doubleSided: false
  };
}

// ==================== Scene & Sky ====================
const root = new Node();
const scene = root;

let currentSeasonIndex = 0;

const skyColors = SEASONS[0].sky.map(hexToRgb);
let fogColor = SEASONS[0].fog;
const ambientSky = [0.75, 0.89, 1.0];
const ambientGround = [0.35, 0.48, 0.23];
const sunDir = (() => {
  const x = 0.4, y = 0.75, z = 0.5;
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
})();
const sunColor = [1.0, 0.95, 0.84];

// ==================== Ground Texture ====================
function makeGroundTexture(season) {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d');
  ctx.fillStyle = season.ground;
  ctx.fillRect(0, 0, s, s);
  const [r, g, b] = season.groundDot;
  for (let i = 0; i < 2000; i++) {
    const x = Math.random() * s, y = Math.random() * s;
    const rad = 1 + Math.random() * 2;
    const sh = (Math.random() - 0.5) * 40;
    ctx.fillStyle = `rgb(${Math.max(0, r + sh)}, ${Math.max(0, g + sh)}, ${Math.max(0, b + sh)})`;
    ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
  }
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return tex;
}

let groundTex = makeGroundTexture(SEASONS[0]);

const GROUND_LENGTH = 20000;
const groundGeo = createPlane(140, GROUND_LENGTH, 8, 900);
const groundNode = new Node(makeMesh(groundGeo, [1,1,1], { tex: groundTex }));
groundNode.position = [0, 0, -GROUND_LENGTH / 2 + 100];
scene.add(groundNode);

// ==================== Grass (Instanced / Batched) ====================
const GRASS_N = 300;
const GRASS_SPAN = 200;
const grassPos = [];

const baseGrassGeo = createCone(0.09, 0.5, 3);
const grassVertsPerBlade = baseGrassGeo.pos.length / 3;
const grassBatchPos = new Float32Array(GRASS_N * grassVertsPerBlade * 3);
const grassBatchNorm = new Float32Array(GRASS_N * grassVertsPerBlade * 3);
const grassBatchUv = new Float32Array(GRASS_N * grassVertsPerBlade * 2);
const grassBatchIdx = new Uint16Array(GRASS_N * baseGrassGeo.idx.length);

for (let b = 0; b < GRASS_N; b++) {
  const idxOff = b * baseGrassGeo.idx.length;
  const vertOff = b * grassVertsPerBlade;
  for (let i = 0; i < baseGrassGeo.idx.length; i++) {
    grassBatchIdx[idxOff + i] = baseGrassGeo.idx[i] + vertOff;
  }
}

const grassGpu = {
  posBuf: gl.createBuffer(),
  normBuf: gl.createBuffer(),
  uvBuf: gl.createBuffer(),
  idxBuf: gl.createBuffer(),
  count: grassBatchIdx.length
};
gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, grassGpu.idxBuf);
gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, grassBatchIdx, gl.STATIC_DRAW);

const grassMesh = {
  gpu: grassGpu,
  color: SEASONS[0].grass,
  emissive: [0,0,0],
  opacity: 1,
  useTex: false,
  tex: null
};
const grassNode = new Node(grassMesh);
scene.add(grassNode);

{
  for (let i = 0; i < GRASS_N; i++) {
    const x = (Math.random() - 0.5) * 80;
    const z = 15 - Math.random() * GRASS_SPAN;
    const ry = Math.random() * Math.PI;
    const rz = (Math.random() - 0.5) * 0.4;
    const s = Math.abs(x) < 4 ? 0 : (0.6 + Math.random() * 0.9);
    grassPos.push({ x, z, ry, rz, s });
  }
}

const _mTmp = mat4Identity();
function updateGrassBatch() {
  const dz = dino.position[2];
  for (let i = 0; i < grassPos.length; i++) {
    const g = grassPos[i];
    while (g.z > dz + 25) g.z -= GRASS_SPAN;
    while (g.z < dz - GRASS_SPAN - 25) g.z += GRASS_SPAN;
  }

  for (let i = 0; i < GRASS_N; i++) {
    const g = grassPos[i];
    const m = mat4Compose([g.x, 0.25, g.z], [0, g.ry, g.rz], [g.s, g.s, g.s]);
    const vOff = i * grassVertsPerBlade;
    for (let v = 0; v < grassVertsPerBlade; v++) {
      const px = baseGrassGeo.pos[v * 3];
      const py = baseGrassGeo.pos[v * 3 + 1];
      const pz = baseGrassGeo.pos[v * 3 + 2];
      grassBatchPos[(vOff + v) * 3]     = m[0]*px + m[4]*py + m[8]*pz + m[12];
      grassBatchPos[(vOff + v) * 3 + 1] = m[1]*px + m[5]*py + m[9]*pz + m[13];
      grassBatchPos[(vOff + v) * 3 + 2] = m[2]*px + m[6]*py + m[10]*pz + m[14];

      const nx = baseGrassGeo.norm[v * 3];
      const ny = baseGrassGeo.norm[v * 3 + 1];
      const nz = baseGrassGeo.norm[v * 3 + 2];
      grassBatchNorm[(vOff + v) * 3]     = m[0]*nx + m[4]*ny + m[8]*nz;
      grassBatchNorm[(vOff + v) * 3 + 1] = m[1]*nx + m[5]*ny + m[9]*nz;
      grassBatchNorm[(vOff + v) * 3 + 2] = m[2]*nx + m[6]*ny + m[10]*nz;

      grassBatchUv[(vOff + v) * 2]     = baseGrassGeo.uv[v * 2];
      grassBatchUv[(vOff + v) * 2 + 1] = baseGrassGeo.uv[v * 2 + 1];
    }
  }

  gl.bindBuffer(gl.ARRAY_BUFFER, grassGpu.posBuf);
  gl.bufferData(gl.ARRAY_BUFFER, grassBatchPos, gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, grassGpu.normBuf);
  gl.bufferData(gl.ARRAY_BUFFER, grassBatchNorm, gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, grassGpu.uvBuf);
  gl.bufferData(gl.ARRAY_BUFFER, grassBatchUv, gl.DYNAMIC_DRAW);
}
updateGrassBatch();

// ==================== Trees ====================
const trees = [];
const trunkMesh = makeMesh(createCylinder(0.15, 0.28, 2.8, 5), [0.42, 0.27, 0.14]);
let leafMesh = makeMesh(createCone(1.3, 1.3, 5), SEASONS[0].leaf);

function makeTree(x, z, s = 1) {
  const g = new Node();
  const trunk = new Node(trunkMesh);
  trunk.position = [0, 1.4, 0];
  g.add(trunk);

  for (let i = 0; i < 2; i++) {
    const leaf = new Node(leafMesh);
    leaf.position = [0, 2.6 + i * 0.85, 0];
    const sc = (1.0 - i * 0.27);
    leaf.scale = [sc, sc, sc];
    g.add(leaf);
  }

  g.position = [x, 0, z];
  g.scale = [s, s, s];
  g.rotation = [0, Math.random() * Math.PI * 2, 0];
  g.userData = { span: 200 };
  return g;
}
for (let i = 0; i < 10; i++) {
  const side = Math.random() > 0.5 ? 1 : -1;
  const t = makeTree(side * (12 + Math.random() * 28), -10 - Math.random() * 180, 0.8 + Math.random() * 0.7);
  scene.add(t);
  trees.push(t);
}

// ==================== Clouds ====================
const clouds = [];
const cloudPuffGeo = createSphere(0.9, 5, 5);
const cloudMat = { color: [1,1,1], emissive: [0,0,0], opacity: 0.85 };

function makeCloud(x, y, z, s) {
  const g = new Node();
  for (let i = 0; i < 3; i++) {
    const puff = new Node(makeMesh(cloudPuffGeo, [1,1,1], { opacity: 0.85 }));
    const r = 0.75 + Math.random() * 0.5;
    puff.scale = [r, r * 0.65, r];
    puff.position = [(Math.random() - 0.5) * 3, Math.random() * 0.4, (Math.random() - 0.5) * 2];
    g.add(puff);
  }
  g.position = [x, y, z];
  g.scale = [s, s, s];
  g.userData = { span: 120 };
  return g;
}
for (let i = 0; i < 7; i++) {
  const c = makeCloud((Math.random() - 0.5) * 100, 25 + Math.random() * 10, -40 - Math.random() * 100, 1.6 + Math.random() * 1.2);
  scene.add(c);
  clouds.push(c);
}

// ==================== Hills ====================
const hills = [];
const hillGeo = (() => {
  const s = createSphere(1, 10, 6);
  // keep only upper hemisphere
  const pos = [], norm = [], uv = [], idx = [];
  const map = new Int32Array(s.pos.length / 3).fill(-1);
  for (let i = 0; i < s.pos.length; i += 3) {
    if (s.pos[i + 1] < -0.001) continue;
    map[i / 3] = pos.length / 3;
    pos.push(s.pos[i], s.pos[i + 1], s.pos[i + 2]);
    norm.push(s.norm[i], s.norm[i + 1], s.norm[i + 2]);
    uv.push(s.uv[i / 3 * 2], s.uv[i / 3 * 2 + 1]);
  }
  for (let i = 0; i < s.idx.length; i += 3) {
    const a = map[s.idx[i]], b = map[s.idx[i+1]], c = map[s.idx[i+2]];
    if (a >= 0 && b >= 0 && c >= 0) idx.push(a, b, c);
  }
  return { pos: new Float32Array(pos), norm: new Float32Array(norm), uv: new Float32Array(uv), idx: new Uint16Array(idx) };
})();

function makeHill(x, z, r, h, color) {
  const m = new Node(makeMesh(hillGeo, color));
  m.position = [x, 0, z];
  m.scale = [r, h, r];
  m.userData = { span: 100 };
  return m;
}
for (let i = 0; i < 6; i++) {
  const side = Math.random() > 0.5 ? 1 : -1;
  const h = makeHill(side * (40 + Math.random() * 28), -140 - Math.random() * 70, 20 + Math.random() * 12, 8 + Math.random() * 8, [0.29, 0.49, 0.25]);
  scene.add(h);
  hills.push(h);
}

// ==================== Shared Geometries ====================
const GEO = {
  body: createCapsule(0.6, 1.3, 6),
  belly: createSphere(0.5, 8, 6),
  neck: createCapsule(0.32, 0.65, 5),
  head: createSphere(0.45, 8, 8),
  eye: createSphere(0.1, 6, 6),
  arm: createCapsule(0.07, 0.25, 4),
  tail: createSphere(1, 6, 6),
  leg: createCapsule(0.22, 0.4, 5),
  shin: createCapsule(0.15, 0.35, 5),
  foot: createBox(0.32, 0.14, 0.55),
  shadow: createCircle(1.0, 12),
  cactusMain: createCylinder(0.28, 0.32, 1, 6),
  cactusTop: createSphere(0.28, 5, 5),
  birdBody: createSphere(0.35, 5, 5),
  birdWing: createBox(0.9, 0.06, 0.4),
  rainbowBox: createBox(1, 1, 1),
  dust: createSphere(0.12, 4, 4),
  snow: createSphere(0.06, 3, 3)
};

const MAT = {
  skin:  makeMesh(GEO.body, [0.35, 0.60, 0.29]),
  skinBelly: makeMesh(GEO.belly, [0.66, 0.79, 0.48]),
  skinNeck: makeMesh(GEO.neck, [0.35, 0.60, 0.29]),
  skinHead: makeMesh(GEO.head, [0.35, 0.60, 0.29]),
  skinTail: makeMesh(GEO.tail, [0.35, 0.60, 0.29]),
  skinArm: makeMesh(GEO.arm, [0.35, 0.60, 0.29]),
  skinLeg: makeMesh(GEO.leg, [0.35, 0.60, 0.29]),
  skinShin: makeMesh(GEO.shin, [0.35, 0.60, 0.29]),
  dark: makeMesh(GEO.foot, [0.18, 0.35, 0.16]),
  eye:  makeMesh(GEO.eye, [0.04, 0.04, 0.04], { emissive: [0.05,0.05,0.05] }),
  shadow: makeMesh(GEO.shadow, [0,0,0], { opacity: 0.28 })
};

// ==================== Dino ====================
const dino = new Node();
scene.add(dino);

const bodyNode = new Node(MAT.skin);
bodyNode.position = [0, 1.5, 0];
bodyNode.rotation = [0, 0, Math.PI / 2];
dino.add(bodyNode);

const bellyNode = new Node(MAT.skinBelly);
bellyNode.position = [0, 1.28, 0];
bellyNode.scale = [1.65, 0.7, 0.95];
dino.add(bellyNode);

const neckNode = new Node(MAT.skinNeck);
neckNode.position = [0, 1.95, -1.05];
neckNode.rotation = [-0.45, 0, 0];
dino.add(neckNode);

const headNode = new Node(MAT.skinHead);
headNode.position = [0, 2.45, -1.6];
headNode.scale = [1.05, 0.85, 1.3];
dino.add(headNode);

for (const s of [-1, 1]) {
  const eye = new Node(MAT.eye);
  eye.position = [s * 0.28, 2.52, -1.85];
  dino.add(eye);
}

const arms = [];
for (const s of [-1, 1]) {
  const pivot = new Node();
  pivot.position = [s * 0.55, 1.65, -0.75];
  pivot.rotation = [0.5, 0, s * 0.15];
  const arm = new Node(MAT.skinArm);
  arm.position = [0, -0.15, 0];
  pivot.add(arm);
  dino.add(pivot);
  arms.push(pivot);
}

const tailRefs = [];
const tailSegs = [
  { y: 1.55, z: 1.05, s: 0.42 },
  { y: 1.62, z: 1.55, s: 0.32 },
  { y: 1.66, z: 2.00, s: 0.23 },
  { y: 1.68, z: 2.40, s: 0.16 }
];
tailSegs.forEach(seg => {
  const t = new Node(MAT.skinTail);
  t.position = [0, seg.y, seg.z];
  t.scale = [seg.s, seg.s * 0.9, seg.s * 1.25];
  dino.add(t);
  tailRefs.push({ mesh: t, baseZ: seg.z });
});

const legs = [];
for (const s of [-1, 1]) {
  const pivot = new Node();
  pivot.position = [s * 0.4, 1.15, 0.15];

  const thigh = new Node(MAT.skinLeg);
  thigh.position = [0, -0.32, 0];
  pivot.add(thigh);

  const shin = new Node(MAT.skinShin);
  shin.position = [0, -0.77, 0.05];
  pivot.add(shin);

  const foot = new Node(MAT.dark);
  foot.position = [0, -1.05, -0.08];
  pivot.add(foot);

  dino.add(pivot);
  legs.push(pivot);
}

const fakeShadow = new Node(MAT.shadow);
fakeShadow.position = [0, 0.03, 0];
scene.add(fakeShadow);

// ==================== Obstacles ====================
const obstacles = [];

function makeCactus(x, z, size = 'narrow') {
  const g = new Node();
  const mat = makeMesh(GEO.cactusMain, [0.23, 0.54, 0.29]);

  if (size === 'medium') {
    const h = 1.8 + Math.random() * 0.4;
    for (let i = 0; i < 2; i++) {
      const main = new Node(mat);
      main.position = [(i - 0.5) * 0.6, h / 2, 0];
      main.scale = [1, h, 1];
      g.add(main);
    }
    g.position = [x, 0, z];
    scene.add(g);
    return { node: g, halfX: 0.65, halfY: h / 2, halfZ: 0.35, centerY: h / 2, type: 'cactus' };
  }

  const h = 1.6 + Math.random() * 0.8;
  const main = new Node(mat);
  main.position = [0, h / 2, 0];
  main.scale = [1, h, 1];
  g.add(main);

  const top = new Node(makeMesh(GEO.cactusTop, [0.23, 0.54, 0.29]));
  top.position = [0, h, 0];
  top.scale = [1, 0.6, 1];
  g.add(top);

  g.position = [x, 0, z];
  scene.add(g);
  return { node: g, halfX: 0.4, halfY: h / 2, halfZ: 0.35, centerY: h / 2, type: 'cactus' };
}

function makeBird(x, z) {
  const g = new Node();
  const mat  = makeMesh(GEO.birdBody, [0.55, 0.23, 0.23]);
  const dark = makeMesh(GEO.birdWing, [0.29, 0.12, 0.12]);

  const body = new Node(mat);
  body.scale = [1.2, 0.7, 0.8];
  g.add(body);

  const wings = [];
  for (const s of [-1, 1]) {
    const w = new Node(dark);
    w.position = [s * 0.5, 0.15, 0];
    w.rotation = [0, 0, s * -0.3];
    g.add(w);
    wings.push({ node: w, side: s });
  }

  g.position = [x, 2.4, z];
  scene.add(g);
  return { node: g, halfX: 0.6, halfY: 0.4, halfZ: 0.4, centerY: 0, type: 'bird', wings };
}

// ==================== Rainbows ====================
const rainbows = [];
let rainbowSpawnTimer = 3;

function makeRainbow(worldStartZ) {
  const g = new Node();
  const segCount = 30;
  const segLen = RAINBOW_LENGTH / segCount;

  const bandGeos = [];
  for (let b = 0; b < 7; b++) bandGeos.push({ pos: [], norm: [], uv: [], idx: [], count: 0 });

  const baseBox = GEO.rainbowBox;

  for (let band = 0; band < 7; band++) {
    const bg = bandGeos[band];
    for (let i = 0; i < segCount; i++) {
      const t = (i + 0.5) / segCount;
      const y = Math.sin(t * Math.PI) * RAINBOW_MAX_HEIGHT;
      const bandY = y - band * 0.25;
      if (bandY < -0.5) continue;

      const m = mat4Compose([0, bandY, -t * RAINBOW_LENGTH], [0, 0, 0], [RAINBOW_WIDTH, 0.28, segLen * 1.15]);
      const vOff = bg.pos.length / 3;
      for (let v = 0; v < baseBox.pos.length / 3; v++) {
        const px = baseBox.pos[v * 3], py = baseBox.pos[v * 3 + 1], pz = baseBox.pos[v * 3 + 2];
        bg.pos.push(m[0]*px + m[4]*py + m[8]*pz + m[12], m[1]*px + m[5]*py + m[9]*pz + m[13], m[2]*px + m[6]*py + m[10]*pz + m[14]);
        const nx = baseBox.norm[v * 3], ny = baseBox.norm[v * 3 + 1], nz = baseBox.norm[v * 3 + 2];
        bg.norm.push(m[0]*nx + m[4]*ny + m[8]*nz, m[1]*nx + m[5]*ny + m[9]*nz, m[2]*nx + m[6]*ny + m[10]*nz);
        bg.uv.push(0, 0);
      }
      for (let k = 0; k < baseBox.idx.length; k++) bg.idx.push(baseBox.idx[k] + vOff);
    }

    const geo = {
      pos: new Float32Array(bg.pos),
      norm: new Float32Array(bg.norm),
      uv: new Float32Array(bg.uv),
      idx: new Uint16Array(bg.idx)
    };
    const c = RAINBOW_COLORS[band];
    const bandNode = new Node(makeMesh(geo, c, { emissive: [c[0] * 0.35, c[1] * 0.35, c[2] * 0.35] }));
    g.add(bandNode);
  }

  g.position = [0, 0, worldStartZ];
  scene.add(g);
  return { node: g, zStart: worldStartZ, totalLength: RAINBOW_LENGTH, maxHeight: RAINBOW_MAX_HEIGHT, width: RAINBOW_WIDTH };
}

function getRainbowHeight(dinoZ, dinoX) {
  for (const rb of rainbows) {
    const localZ = rb.zStart - dinoZ;
    if (localZ < 0 || localZ > rb.totalLength) continue;
    if (Math.abs(dinoX) > rb.width / 2) continue;
    return Math.sin(localZ / rb.totalLength * Math.PI) * rb.maxHeight;
  }
  return null;
}

function checkRainbowSpawn(dt) {
  if (SEASONS[currentSeasonIndex].name !== 'بهار') {
    rainbowSpawnTimer = 3;
    return;
  }
  rainbowSpawnTimer -= dt;
  if (rainbowSpawnTimer <= 0) {
    rainbows.push(makeRainbow(dino.position[2] - 50));
    rainbowSpawnTimer = 5 + Math.random() * 3;
  }
}

// ==================== Dust & Snow ====================
const dustParticles = [];
function spawnDust(x, y, z) {
  if (dustParticles.length > 30) return;
  const mat = makeMesh(GEO.dust, [0.85, 0.78, 0.66], { opacity: 0.5 });
  const node = new Node(mat);
  node.position = [x, y, z];
  scene.add(node);
  dustParticles.push({
    node, life: 0.5, maxLife: 0.5,
    vel: [(Math.random() - 0.5) * 0.5, 0.5 + Math.random() * 0.4, (Math.random() - 0.5) * 0.5]
  });
}

const snowParticles = [];
const snowMat = makeMesh(GEO.snow, [1, 1, 1], { emissive: [0.3, 0.3, 0.3] });
function spawnSnow() {
  if (snowParticles.length >= 40) return;
  const node = new Node(snowMat);
  node.position = [(Math.random() - 0.5) * 25, 14 + Math.random() * 4, dino.position[2] - 5 - Math.random() * 30];
  scene.add(node);
  snowParticles.push({ node, vy: -4 - Math.random() * 2, vx: (Math.random() - 0.5) * 1.5 });
}

// ==================== Track & State ====================
const TRACK_HALF = 3.5;
const MOVE_SPEED = 9;

let dinoX = 0;
let kbLeft = false;
let kbRight = false;

let touchActive = false;
let touchStartX = 0, touchStartY = 0;
let touchCurrentX = 0, touchCurrentY = 0;
let wasInUpZone = false;
const SWIPE_THRESHOLD = 35;

let lastDuckKeyTime = -10000;
const DUCK_HOLD_MS = 400;

let running = true;
let distance = 0;
let speed = 18;
let vy = 0;
let dinoPhysicsY = 0;
let onGround = true;
let wasOnGround = true;
let ducking = false;
let spawnTimer = 0.5;
let runCycle = 0;

let highScore = parseInt(localStorage.getItem('dino-high-score') || '0', 10);

// ==================== UI ====================
const scoreEl = document.getElementById('score');
const levelEl = document.getElementById('level');
const seasonEl = document.getElementById('season');
const highScoreEl = document.getElementById('highScore');
const overlay = document.getElementById('overlay');
const finalScore = document.getElementById('finalScore');
const finalHighScore = document.getElementById('finalHighScore');
const seasonToastEl = document.getElementById('seasonToast');
const hintEl = document.getElementById('hint');

highScoreEl.textContent = highScore;
seasonEl.textContent = SEASONS[0].name;

(function setupHint() {
  const isTV = /TV|Android TV|Google TV|BRAVIA|SMART-TV|SmartTV/i.test(navigator.userAgent);
  if (isTV) {
    hintEl.innerHTML = '🎮 ریموت:<br>← چپ • راست → • ↑ پرش • ↓ خم شدن';
  } else {
    hintEl.innerHTML = '👆 انگشتت رو بکش:<br>← چپ • راست → • ↑ پرش • ↓ خم شدن';
  }
})();
setTimeout(() => { if (hintEl) hintEl.classList.add('hidden'); }, 6000);

// ==================== Season Logic ====================
function showSeasonToast(name) {
  seasonToastEl.textContent = '🌸 فصل جدید: ' + name;
  seasonToastEl.classList.add('show');
  setTimeout(() => seasonToastEl.classList.remove('show'), 2000);
}

function applySeason(index) {
  const s = SEASONS[index];
  for (let i = 0; i < 3; i++) skyColors[i] = hexToRgb(s.sky[i]);
  fogColor = s.fog;
  grassMesh.color = s.grass;
  leafMesh.color = s.leaf;

  if (groundTex) gl.deleteTexture(groundTex);
  groundTex = makeGroundTexture(s);
  groundNode.mesh.tex = groundTex;

  seasonEl.textContent = s.name;

  if (s.particles !== 'snow') {
    for (let i = snowParticles.length - 1; i >= 0; i--) scene.remove(snowParticles[i].node);
    snowParticles.length = 0;
  }
  showSeasonToast(s.name);
}

function checkSeasonChange() {
  const newIndex = Math.floor(distance / SEASON_LENGTH) % SEASONS.length;
  if (newIndex !== currentSeasonIndex) {
    currentSeasonIndex = newIndex;
    applySeason(newIndex);
    if (SEASONS[newIndex].name === 'بهار') rainbowSpawnTimer = 3;
  }
}

// ==================== Game Logic ====================
function getDifficulty() {
  return Math.min(1, Math.max(0, (distance - 500) / 1500));
}

function levelName(d) {
  if (distance < 500) return 'مبتدی';
  if (d < 0.35) return 'آسان';
  if (d < 0.7) return 'متوسط';
  return 'متوسط رو به بالا';
}

function jump() {
  if (!running || !onGround) return;
  vy = 15.5;
  onGround = false;
  if (navigator.vibrate) navigator.vibrate(15);
}

function nextGap() {
  const d = getDifficulty();
  const minGap = 54 - d * 6;
  const maxGap = 74 - d * 12;
  const gap = minGap + Math.random() * (maxGap - minGap);
  return gap / speed;
}

function spawnObstacle(distanceAhead = 45) {
  const d = getDifficulty();
  const z = dino.position[2] - distanceAhead;
  const rand = Math.random();
  const birdChance = 0.20 + d * 0.05;
  const mediumChance = 0.28;
  if (rand < birdChance) {
    obstacles.push(makeBird((Math.random() - 0.5) * (TRACK_HALF * 1.8), z));
  } else if (rand < birdChance + mediumChance) {
    obstacles.push(makeCactus((Math.random() - 0.5) * (TRACK_HALF * 1.6), z, 'medium'));
  } else {
    obstacles.push(makeCactus((Math.random() - 0.5) * (TRACK_HALF * 1.8), z, 'narrow'));
  }
}

function resetGame() {
  rainbowSpawnTimer = 3;
  lastDuckKeyTime = -10000;

  touchActive = false;
  touchStartX = touchCurrentX = 0;
  touchStartY = touchCurrentY = 0;
  wasInUpZone = false;

  obstacles.forEach(o => scene.remove(o.node));
  obstacles.length = 0;
  dustParticles.forEach(p => scene.remove(p.node));
  dustParticles.length = 0;
  snowParticles.forEach(p => scene.remove(p.node));
  snowParticles.length = 0;
  rainbows.forEach(rb => scene.remove(rb.node));
  rainbows.length = 0;

  distance = 0; speed = 18; vy = 0; dinoPhysicsY = 0;
  onGround = true; wasOnGround = true; ducking = false;
  runCycle = 0;
  dinoX = 0;
  kbLeft = false;
  kbRight = false;

  dino.position = [0, 0, 0];
  dino.rotation = [0, 0, 0];
  dino.scale = [1, 1, 1];

  if (currentSeasonIndex !== 0) {
    currentSeasonIndex = 0;
    applySeason(0);
  }

  running = true;
  overlay.classList.add('hidden');
  scoreEl.textContent = '0';
  levelEl.textContent = 'مبتدی';

  spawnObstacle(45);
  spawnTimer = nextGap();
}

function gameOver() {
  running = false;
  if (navigator.vibrate) navigator.vibrate([60, 40, 60]);
  const score = Math.floor(distance);
  if (score > highScore) {
    highScore = score;
    localStorage.setItem('dino-high-score', highScore.toString());
    highScoreEl.textContent = highScore;
  }
  finalScore.textContent = score;
  finalHighScore.textContent = highScore;
  overlay.classList.remove('hidden');
  try { document.getElementById('restart').focus(); } catch (e) {}
}

// ==================== Input ====================
canvas.addEventListener('touchstart', (e) => {
  e.preventDefault();
  const t = e.touches[0];
  touchActive = true;
  touchStartX = touchCurrentX = t.clientX;
  touchStartY = touchCurrentY = t.clientY;
  wasInUpZone = false;
}, { passive: false });

canvas.addEventListener('touchmove', (e) => {
  e.preventDefault();
  if (!touchActive) return;
  const t = e.touches[0];
  touchCurrentX = t.clientX;
  touchCurrentY = t.clientY;
}, { passive: false });

canvas.addEventListener('touchend', (e) => {
  e.preventDefault();
  touchActive = false;
  wasInUpZone = false;
}, { passive: false });

canvas.addEventListener('touchcancel', () => {
  touchActive = false;
  wasInUpZone = false;
});

window.addEventListener('keydown', e => {
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'Enter' || e.code === 'NumpadEnter') {
    e.preventDefault();
    if (!running) { resetGame(); return; }
    jump();
  }
  if (e.code === 'ArrowDown' || e.code === 'KeyS') {
    e.preventDefault();
    lastDuckKeyTime = performance.now();
  }
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
    e.preventDefault();
    kbLeft = true;
  }
  if (e.code === 'ArrowRight' || e.code === 'KeyD') {
    e.preventDefault();
    kbRight = true;
  }
  if (e.code === 'KeyR') {
    e.preventDefault();
    resetGame();
  }
});

window.addEventListener('keyup', e => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') kbLeft = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') kbRight = false;
});

document.getElementById('restart').addEventListener('click', resetGame);

// ==================== Environment Recycling ====================
let lastGrassUpdateZ = 999999;
function recycleEnvironment() {
  const dz = dino.position[2];

  if (Math.abs(dz - lastGrassUpdateZ) > 15) {
    lastGrassUpdateZ = dz;
    updateGrassBatch();
  }

  function recList(list, margin) {
    for (let i = 0; i < list.length; i++) {
      const obj = list[i];
      const span = obj.userData.span;
      let pz = obj.position[2];
      while (pz > dz + margin) pz -= span;
      while (pz < dz - span - margin) pz += span;
      obj.position[2] = pz;
    }
  }
  recList(trees, 30);
  recList(clouds, 50);
  recList(hills, 30);
}

// ==================== Render ====================
let projMat = mat4Perspective(55 * Math.PI / 180, innerWidth / innerHeight, 0.1, 250);
let viewMat = mat4Identity();

function resize() {
  const w = innerWidth, h = innerHeight;
  canvas.width = w;
  canvas.height = h;
  gl.viewport(0, 0, w, h);
  projMat = mat4Perspective(55 * Math.PI / 180, w / h, 0.1, 250);
}
window.addEventListener('resize', resize);
resize();

function drawNode(node, parentMat) {
  const local = mat4Compose(node.position, node.rotation, node.scale);
  const world = mat4Mul(parentMat, local);

  if (node.mesh) {
    const m = node.mesh;
    const g = m.gpu;

    gl.uniformMatrix4fv(U.uModel, false, world);
    gl.uniform3fv(U.uColor, m.color);
    gl.uniform3fv(U.uEmissive, m.emissive);
    gl.uniform1f(U.uOpacity, m.opacity);
    gl.uniform1f(U.uUseTex, m.useTex ? 1 : 0);
    if (m.useTex && m.tex) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, m.tex);
      gl.uniform1i(U.uTex, 0);
    }

    if (m.opacity < 1) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
    } else {
      gl.disable(gl.BLEND);
      gl.depthMask(true);
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, g.posBuf);
    gl.enableVertexAttribArray(A.pos);
    gl.vertexAttribPointer(A.pos, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, g.normBuf);
    gl.enableVertexAttribArray(A.norm);
    gl.vertexAttribPointer(A.norm, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, g.uvBuf);
    gl.enableVertexAttribArray(A.uv);
    gl.vertexAttribPointer(A.uv, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.idxBuf);
    gl.drawElements(gl.TRIANGLES, g.count, gl.UNSIGNED_SHORT, 0);
  }

  for (let i = 0; i < node.children.length; i++) {
    drawNode(node.children[i], world);
  }
}

function renderScene() {
  gl.clearColor(0, 0, 0, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.disable(gl.CULL_FACE);
  gl.enable(gl.DEPTH_TEST);

  // 1. Draw Sky
  gl.disable(gl.DEPTH_TEST);
  gl.useProgram(skyProg);
  gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
  gl.enableVertexAttribArray(skyLocPos);
  gl.vertexAttribPointer(skyLocPos, 2, gl.FLOAT, false, 0, 0);
  gl.uniform3fv(skyU.C0, skyColors[0]);
  gl.uniform3fv(skyU.C1, skyColors[1]);
  gl.uniform3fv(skyU.C2, skyColors[2]);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.enable(gl.DEPTH_TEST);

  // 2. Draw 3D Scene
  gl.useProgram(mainProg);
  gl.uniformMatrix4fv(U.uProj, false, projMat);
  gl.uniformMatrix4fv(U.uView, false, viewMat);
  gl.uniform3fv(U.uFogColor, fogColor);
  gl.uniform1f(U.uFogNear, 35);
  gl.uniform1f(U.uFogFar, 110);
  gl.uniform3fv(U.uSunDir, sunDir);
  gl.uniform3fv(U.uSunColor, sunColor);
  gl.uniform3fv(U.uSkyColor, ambientSky);
  gl.uniform3fv(U.uGroundColor, ambientGround);

  drawNode(scene, mat4Identity());
}

// ==================== Main Loop ====================
let lastT = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - lastT) / 1000, 0.05);
  lastT = now;

  if (running) {
    const step = speed * dt;
    distance += step;
    dino.position[2] = -distance;
    speed = 18 + Math.min(distance * 0.015, 20);

    const currentScore = Math.floor(distance);
    scoreEl.textContent = currentScore;
    levelEl.textContent = levelName(getDifficulty());
    highScoreEl.textContent = Math.max(highScore, currentScore);

    checkSeasonChange();
    runCycle += dt * speed * 0.35;

    // Touch analysis
    let touchLeft = false, touchRight = false;
    let touchInUpZone = false, touchInDownZone = false;

    if (touchActive) {
      const tdx = touchCurrentX - touchStartX;
      const tdy = touchCurrentY - touchStartY;
      const tadx = Math.abs(tdx);
      const tady = Math.abs(tdy);
      if (tadx > tady) {
        touchLeft = tdx < -SWIPE_THRESHOLD;
        touchRight = tdx > SWIPE_THRESHOLD;
      } else {
        touchInUpZone = tdy < -SWIPE_THRESHOLD;
        touchInDownZone = tdy > SWIPE_THRESHOLD;
      }
    }

    if (touchInUpZone && !wasInUpZone && onGround) jump();
    wasInUpZone = touchInUpZone;

    const leftPressed = kbLeft || touchLeft;
    const rightPressed = kbRight || touchRight;

    const keyboardDuck = (now - lastDuckKeyTime) < DUCK_HOLD_MS;
    ducking = (keyboardDuck || touchInDownZone) && onGround;

    const dx = (rightPressed ? 1 : 0) - (leftPressed ? 1 : 0);
    if (dx !== 0) {
      dinoX += dx * MOVE_SPEED * dt;
      dinoX = Math.max(-TRACK_HALF, Math.min(TRACK_HALF, dinoX));
    }
    dino.position[0] = dinoX;

    let groundY = 0;
    const rbH = getRainbowHeight(dino.position[2], dinoX);
    if (rbH !== null) groundY = rbH;

    if (!onGround) {
      vy -= 34 * dt;
      dinoPhysicsY += vy * dt;
      if (dinoPhysicsY <= groundY) {
        dinoPhysicsY = groundY;
        vy = 0;
        onGround = true;
      }
    } else {
      const drop = dinoPhysicsY - groundY;
      if (drop > 1.0) {
        onGround = false;
        vy = 0;
      } else {
        dinoPhysicsY = groundY;
      }
    }

    if (onGround && !wasOnGround) {
      for (let i = 0; i < 3; i++) {
        spawnDust(dino.position[0] + (Math.random() - 0.5) * 1.2, 0.1 + groundY, dino.position[2] + (Math.random() - 0.5) * 0.8);
      }
    }
    wasOnGround = onGround;

    const targetScaleY = (ducking && onGround) ? 0.55 : 1;
    dino.scale[1] += (targetScaleY - dino.scale[1]) * Math.min(1, dt * 14);
    dino.rotation[0] += ((onGround ? 0 : -0.15) - dino.rotation[0]) * Math.min(1, dt * 8);

    const targetTiltY = -dx * 0.3;
    dino.rotation[1] += (targetTiltY - dino.rotation[1]) * Math.min(1, dt * 10);

    if (onGround && !ducking) {
      legs.forEach((leg, i) => {
        leg.rotation[0] = Math.sin(runCycle + (i === 0 ? 0 : Math.PI)) * 0.7;
      });
      arms.forEach((arm, i) => {
        arm.rotation[0] = 0.5 + Math.sin(runCycle + i * Math.PI) * 0.15;
      });
      tailRefs.forEach((t, i) => {
        t.mesh.position[2] = t.baseZ + Math.sin(runCycle * 0.5 + i * 0.4) * 0.06;
      });
      dino.rotation[2] = Math.sin(runCycle * 0.5) * 0.025;
      if (Math.random() < dt * 4) {
        spawnDust(dino.position[0] + (Math.random() - 0.5) * 0.6, 0.05 + groundY, dino.position[2] + 0.2 + Math.random() * 0.3);
      }
    } else if (!onGround) {
      legs.forEach(leg => {
        leg.rotation[0] += (0.4 - leg.rotation[0]) * Math.min(1, dt * 10);
      });
      dino.rotation[2] *= 0.9;
    }

    const bob = (onGround && !ducking) ? Math.abs(Math.sin(runCycle)) * 0.05 : 0;
    dino.position[1] = dinoPhysicsY + bob;

    // Fake shadow
    fakeShadow.position[0] = dino.position[0];
    fakeShadow.position[2] = dino.position[2];
    fakeShadow.position[1] = groundY + 0.03;
    const heightAboveGround = Math.max(0, dinoPhysicsY - groundY);
    const shadowScale = Math.max(0.3, 1 - heightAboveGround * 0.15);
    fakeShadow.scale = [shadowScale, 1, shadowScale];
    fakeShadow.mesh.opacity = 0.28 * shadowScale;

    // Obstacles
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnObstacle(45);
      spawnTimer = nextGap();
    }

    checkRainbowSpawn(dt);
    for (let i = rainbows.length - 1; i >= 0; i--) {
      if (rainbows[i].zStart > dino.position[2] + 15) {
        scene.remove(rainbows[i].node);
        rainbows.splice(i, 1);
      }
    }

    // Snow
    if (SEASONS[currentSeasonIndex].particles === 'snow') {
      if (Math.random() < dt * 30) spawnSnow();
      for (let i = snowParticles.length - 1; i >= 0; i--) {
        const p = snowParticles[i];
        p.node.position[1] += p.vy * dt;
        p.node.position[0] += p.vx * dt;
        if (p.node.position[1] < 0 || p.node.position[2] > dino.position[2] + 15) {
          scene.remove(p.node);
          snowParticles.splice(i, 1);
        }
      }
    }

    // Collision
    for (let i = obstacles.length - 1; i >= 0; i--) {
      const o = obstacles[i];
      if (o.type === 'bird' && o.wings) {
        o.wings.forEach((w, j) => {
          w.node.rotation[2] = w.side * (-0.3 + Math.sin(now / 1000 * 8 + j) * 0.5);
        });
      }
      const oz = o.node.position[2];
      if (oz > dino.position[2] + 12) {
        scene.remove(o.node);
        obstacles.splice(i, 1);
        continue;
      }
      const pY = dinoPhysicsY + (ducking ? 0.6 : 1.25);
      const pH = ducking ? 0.7 : 1.1;
      const pHX = 0.5, pHZ = 0.55;
      const oY = o.node.position[1] + o.centerY;
      if (
        Math.abs(o.node.position[0] - dino.position[0]) < pHX + o.halfX &&
        Math.abs(oz - dino.position[2]) < pHZ + o.halfZ &&
        Math.abs(pY - oY) < pH + o.halfY
      ) {
        gameOver();
        break;
      }
    }

    // Camera
    const aspect = innerWidth / innerHeight;
    const camFollow = aspect < 1 ? 0.4 : 0.25;
    const eye = [dinoX * camFollow, 4.6 + dinoPhysicsY * 0.6, dino.position[2] + 9.5];
    const target = [dinoX * camFollow, dinoPhysicsY + 1.5, dino.position[2] - 8];
    viewMat = mat4LookAt(eye, target, [0, 1, 0]);

    recycleEnvironment();
  }

  // Dust particles update
  for (let i = dustParticles.length - 1; i >= 0; i--) {
    const p = dustParticles[i];
    p.life -= dt;
    if (p.life <= 0) {
      scene.remove(p.node);
      dustParticles.splice(i, 1);
      continue;
    }
    p.node.position[0] += p.vel[0] * dt;
    p.node.position[1] += p.vel[1] * dt;
    p.node.position[2] += p.vel[2] * dt;
    p.node.mesh.opacity = (p.life / p.maxLife) * 0.5;
    const sc = 1 + (1 - p.life / p.maxLife) * 2;
    p.node.scale = [sc, sc, sc];
  }

  renderScene();
}

resetGame();
requestAnimationFrame(animate);

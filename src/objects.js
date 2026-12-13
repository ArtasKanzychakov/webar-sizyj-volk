// Программная геометрия: деревья (InstancedMesh), юрта, постройки, лошади, камни, волк, костёр, реки, облака, птицы.
// Все статичные предметы запекаются в ОДИН меш с цветами вершин — минимум draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PROPS, FORESTS, RIVERS } from './config.js';
import { W, H, toWorldX, toWorldZ, mulberry32, scatter } from './layout.js';

const UP = new THREE.Vector3(0, 1, 0);

export class Builder {
  constructor() { this.parts = []; this.stack = [new THREE.Matrix4()]; }
  get top() { return this.stack[this.stack.length - 1]; }
  push(x = 0, y = 0, z = 0, ry = 0, s = 1) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, ry), new THREE.Vector3(s, s, s));
    this.stack.push(this.top.clone().multiply(m));
    return this;
  }
  pop() { this.stack.pop(); return this; }
  _put(geo, x, y, z, o, color) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')),
      new THREE.Vector3(o.sx || 1, o.sy || 1, o.sz || 1),
    );
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv');
    g.applyMatrix4(this.top.clone().multiply(m));
    const c = new THREE.Color(color), cnt = g.attributes.position.count, arr = new Float32Array(cnt * 3);
    for (let i = 0; i < cnt; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    this.parts.push(g);
    return this;
  }
  // y — уровень основания; для box/cyl/cone объект стоит на y.
  box(w, h, d, x, y, z, color, o = {}) { return this._put(new THREE.BoxGeometry(w, h, d), x, y + h / 2, z, o, color); }
  cyl(rt, rb, h, seg, x, y, z, color, o = {}) { return this._put(new THREE.CylinderGeometry(rt, rb, h, seg, 1), x, y + h / 2, z, o, color); }
  cone(r, h, seg, x, y, z, color, o = {}) { return this._put(new THREE.ConeGeometry(r, h, seg, 1), x, y + h / 2, z, o, color); }
  ico(r, x, y, z, color, o = {}) { return this._put(new THREE.IcosahedronGeometry(r, 0), x, y, z, o, color); }
  build() {
    const g = mergeGeometries(this.parts, false);
    this.parts.forEach((p) => p.dispose());
    return g;
  }
}

// ---------- Деревья и трава (InstancedMesh + покачивание в вершинном шейдере) ----------
function makeSwayMaterial(uniforms) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      vec3 transformed = vec3( position );
      #ifdef USE_INSTANCING
        float ph = instanceMatrix[3].x * 53.0 + instanceMatrix[3].z * 37.0;
      #else
        float ph = 0.0;
      #endif
      float sw = max( position.y, 0.0 );
      transformed.x += sin( uTime * 1.7 + ph ) * 0.09 * sw * sw;
      transformed.z += cos( uTime * 1.3 + ph * 1.3 ) * 0.06 * sw * sw;
    `);
  };
  return m;
}

const pineGeo = () => new Builder()
  .cyl(0.05, 0.07, 0.22, 5, 0, 0, 0, '#5b4330')
  .cone(0.32, 0.42, 6, 0, 0.16, 0, '#3f6240')
  .cone(0.25, 0.38, 6, 0, 0.36, 0, '#4a7048')
  .cone(0.17, 0.34, 6, 0, 0.54, 0, '#58794f')
  .build();
const treeGeo = () => new Builder()
  .cyl(0.04, 0.06, 0.4, 5, 0, 0, 0, '#6b5640')
  .ico(0.27, 0, 0.58, '#8f8a4f', { sy: 0.85 })
  .ico(0.17, 0.14, 0.42, '#9a9556')
  .build();
const tuftGeo = () => new Builder()
  .cone(0.07, 1, 3, 0, 0, 0, '#b09a55')
  .cone(0.06, 0.8, 3, 0.1, 0, 0.04, '#9c8645', { rz: -0.3 })
  .cone(0.06, 0.8, 3, -0.1, 0, -0.03, '#a68f4c', { rz: 0.3 })
  .build();
const BASE_H = { pine: 0.88, tree: 0.8, tuft: 1 };

export function createForests(heightAt, q, uniforms) {
  const rng = mulberry32(1337);
  const mat = makeSwayMaterial(uniforms);
  const buckets = { pine: [], tree: [], tuft: [] };
  for (const f of FORESTS) {
    const count = Math.max(1, Math.round(f.count * (f.kind === 'tuft' ? q.grass : q.trees)));
    for (const [x, z] of scatter({ ...f, count }, rng, heightAt)) {
      buckets[f.kind].push({ x, z, y: heightAt(x, z), h: f.height[0] + rng() * (f.height[1] - f.height[0]), r: rng() * 6.283, v: 0.85 + rng() * 0.3, w: 0.8 + rng() * 0.4 });
    }
  }
  const geos = { pine: pineGeo(), tree: treeGeo(), tuft: tuftGeo() };
  const meshes = [];
  let total = 0;
  const d = new THREE.Object3D(), c = new THREE.Color();
  for (const kind of Object.keys(buckets)) {
    const items = buckets[kind];
    if (!items.length) { geos[kind].dispose(); continue; }
    const im = new THREE.InstancedMesh(geos[kind], mat, items.length);
    items.forEach((t, i) => {
      const s = t.h / BASE_H[kind];
      d.position.set(t.x, t.y - 0.002, t.z);
      d.rotation.set(0, t.r, 0);
      d.scale.set(s * t.w, s, s * t.w);
      d.updateMatrix();
      im.setMatrixAt(i, d.matrix);
      im.setColorAt(i, c.setRGB(t.v, t.v, t.v));
    });
    im.castShadow = kind !== 'tuft';
    im.frustumCulled = false;
    im.name = `forest-${kind}`;
    meshes.push(im);
    total += items.length;
  }
  return { meshes, total };
}

// ---------- Отдельные предметы ----------
function horse(b, x, y, z, rot, s = 1) {
  b.push(x, y, z, rot, s);
  for (const lx of [0.012, -0.012]) for (const lz of [0.004, -0.004]) b.box(0.004, 0.016, 0.004, lx, 0, lz, '#3b2f27');
  b.box(0.034, 0.013, 0.011, 0, 0.016, 0, '#6a513b');
  b.box(0.008, 0.014, 0.007, 0.018, 0.024, 0, '#6a513b', { rz: -0.6 });
  b.box(0.014, 0.006, 0.006, 0.029, 0.036, 0, '#4e3b2c', { rz: -0.25 });
  b.box(0.003, 0.012, 0.004, -0.019, 0.017, 0, '#2f2520', { rz: 0.5 });
  b.pop();
}

function wolf(b, s = 1) {
  const body = '#6f84a3', light = '#c9d3e0', dark = '#3e4a5e';
  b.push(0, 0, 0, 0, s);
  for (const lx of [0.012, -0.013]) for (const lz of [0.004, -0.004]) b.box(0.005, 0.02, 0.005, lx, 0, lz, dark);
  b.box(0.04, 0.017, 0.014, 0, 0.019, 0, body, { rz: 0.2 });
  b.box(0.012, 0.014, 0.012, 0.016, 0.025, 0, light, { rz: 0.2 });
  b.box(0.009, 0.022, 0.011, 0.023, 0.034, 0, body, { rz: -0.45 });
  b.box(0.016, 0.009, 0.01, 0.031, 0.054, 0, body, { rz: -1.0 });
  b.cone(0.0045, 0.012, 4, 0.036, 0.056, 0, light, { rz: -1.1 });
  b.cone(0.003, 0.007, 3, 0.027, 0.062, 0.003, dark);
  b.cone(0.003, 0.007, 3, 0.027, 0.062, -0.003, dark);
  b.box(0.005, 0.024, 0.007, -0.026, 0.022, 0, body, { rz: 0.95 });
  b.pop();
}

function yurt(b, r) {
  b.cyl(r, r, 0.02, 10, 0, 0, 0, '#efe6d2');
  b.cyl(r * 1.02, r * 1.02, 0.004, 10, 0, 0.012, 0, '#8a5a3c');
  b.cone(r * 1.12, 0.024, 10, 0, 0.02, 0, '#d8cdb4');
  b.cyl(0.005, 0.005, 0.012, 5, 0, 0.042, 0, '#6b5640');
  b.box(r * 0.34, 0.014, 0.004, 0, 0, r * 1.0, '#4a3626');
}

function cabin(b, s) {
  b.box(s, s * 0.55, s * 0.8, 0, 0, 0, '#9b7650');
  b.cone(s * 0.76, s * 0.4, 4, 0, s * 0.55, 0, '#7a4c36', { ry: Math.PI / 4 });
  b.box(s * 0.18, s * 0.3, 0.003, 0, 0, s * 0.4, '#4a3626');
}

function fence(b, pts, height, gy) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 0.02)), ang = -Math.atan2(bz - az, bx - ax);
    const my = gy((ax + bx) / 2, (az + bz) / 2);
    for (let k = 0; k <= n; k++) {
      const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n;
      b.box(0.003, height, 0.003, x, gy(x, z), z, '#7a5a3a');
    }
    for (const hy of [0.45, 0.8]) b.box(L, 0.002, 0.002, (ax + bx) / 2, my + height * hy, (az + bz) / 2, '#8a6a46', { ry: ang });
  }
}

function anvil(b) {
  b.box(0.014, 0.008, 0.01, 0, 0, 0, '#3b3f47');
  b.box(0.022, 0.005, 0.008, 0, 0.008, 0, '#4a4f58');
  b.cone(0.003, 0.012, 4, 0.016, 0.0105, 0, '#4a4f58', { rz: -Math.PI / 2 });
  b.box(0.002, 0.016, 0.002, -0.004, 0.0135, 0.006, '#7a5a3a', { rz: 1.2 });
  b.box(0.008, 0.004, 0.004, 0.004, 0.0135, 0.006, '#2f333a');
}
function khomys(b) {
  b.ico(0.008, 0, 0.012, 0, '#a0693a', { sy: 0.7, sz: 0.8 });
  b.box(0.004, 0.03, 0.004, 0.004, 0.012, 0, '#6b4a2c', { rz: -0.9 });
  b.box(0.0055, 0.005, 0.005, 0.021, 0.03, 0, '#6b4a2c');
}
function stoneRelief(b) {
  b.box(0.04, 0.006, 0.026, 0, 0, 0, '#8a8681');
  b.box(0.034, 0.006, 0.022, 0, 0.006, 0, '#948f8a');
  b.box(0.026, 0.006, 0.018, 0, 0.012, 0, '#9d9892');
  b.ico(0.006, 0, 0.022, 0, '#7d7a77');
}

// Условный олень (петроглиф): отрезки в координатах плиты 0..1.
const DEER = [
  [[.28, .46], [.62, .46]], [[.30, .36], [.60, .36]], [[.28, .46], [.30, .36]], [[.62, .46], [.60, .36]],
  [[.32, .36], [.31, .22]], [[.38, .36], [.39, .22]], [[.54, .36], [.55, .22]], [[.60, .36], [.61, .22]],
  [[.62, .46], [.72, .60]], [[.72, .60], [.80, .58]], [[.80, .58], [.78, .54]], [[.28, .46], [.24, .44]],
  [[.72, .60], [.70, .74]], [[.70, .74], [.64, .80]], [[.70, .74], [.74, .82]], [[.70, .68], [.64, .70]], [[.70, .70], [.76, .74]],
];
function deerStone(b, def) {
  const { width: w, height: h } = def;
  b.box(w * 0.9, h, w * 0.28, 0, 0, 0, '#6e6a68');
  b.box(w * 0.7, h * 0.1, w * 0.24, 0, h, 0, '#7a7673');
  for (const [[ax, ay], [bx, by]] of DEER) {
    const dx = (bx - ax) * w * 0.8, dy = (by - ay) * h * 0.8;
    const cx = (ax + (bx - ax) / 2 - 0.5) * w * 0.8, cy = (ay + (by - ay) / 2) * h * 0.85 + h * 0.08;
    b.box(Math.hypot(dx, dy) + 0.002, 0.0032, 0.0016, cx, cy - 0.0016, w * 0.14 + 0.0008, '#e8dcc0', { rz: Math.atan2(dy, dx) });
  }
}
function standingStone(b, h) {
  b.cyl(0.006, 0.01, h, 4, 0, 0, 0, '#8d8a86', { ry: 0.5 });
  b.ico(0.0075, 0, h + 0.003, 0, '#9a968f');
}
function dolmen(b) {
  b.box(0.006, 0.016, 0.014, -0.011, 0, 0, '#8d8a86');
  b.box(0.006, 0.016, 0.014, 0.011, 0, 0, '#8d8a86');
  b.box(0.034, 0.005, 0.018, 0, 0.016, 0, '#9a968f', { rz: 0.04 });
}

export function createStaticProps(heightAt) {
  const b = new Builder();
  const g = (nx, ny) => heightAt(toWorldX(nx), toWorldZ(ny));
  const at = (nx, ny, ry, fn) => { b.push(toWorldX(nx), g(nx, ny), toWorldZ(ny), ry || 0); fn(); b.pop(); };

  PROPS.horses.forEach((h) => {
    for (let i = 0; i < h.n; i++) {
      const x = toWorldX(h.x) + i * 0.03, z = toWorldZ(h.y) + i * 0.008;
      horse(b, x, heightAt(x, z), z, h.rot + i * 0.2, 1);
    }
  });
  const y = PROPS.yurt;
  at(y.x, y.y, 0.3, () => yurt(b, y.radius));
  PROPS.cabins.forEach((c) => at(c.x, c.y, c.rot, () => cabin(b, c.size)));
  fence(b, PROPS.fence.points.map(([nx, ny]) => [toWorldX(nx), toWorldZ(ny)]), PROPS.fence.height, heightAt);
  const craftFn = { anvil, khomys, relief: stoneRelief };
  PROPS.crafts.forEach((c) => at(c.x, c.y, c.rot, () => craftFn[c.type](b)));
  const d = PROPS.deerStone;
  at(d.x, d.y, d.rot, () => deerStone(b, d));
  PROPS.standingStones.forEach((s) => at(s.x, s.y, s.rot, () => standingStone(b, s.h)));
  PROPS.boulders.forEach((s) => at(s.x, s.y, 0, () => b.ico(s.r, 0, s.r * 0.4, 0, '#807c78', { sy: 0.7 })));
  at(PROPS.dolmen.x, PROPS.dolmen.y, 0.15, () => dolmen(b));

  // Финал: скала с волком, пещера, кострище.
  const f = PROPS.finale, rk = f.rock;
  at(rk.x, rk.y, 0, () => {
    const r = rk.radius, h = rk.height;
    b.cyl(r * 0.55, r, h * 0.45, 7, 0, 0, 0, '#59627a');
    b.cyl(r * 0.36, r * 0.55, h * 0.3, 6, 0, h * 0.45, 0, '#667088', { ry: 0.4 });
    b.cyl(r * 0.24, r * 0.36, h * 0.25, 5, 0, h * 0.75, 0, '#7a8499', { ry: 0.2 });
    b.ico(r * 0.28, r * 0.5, 0.01, r * 0.45, '#6a7389', { sy: 0.6 });
    b.push(0, h, 0, -0.4);
    wolf(b, 1.0);
    b.pop();
  });
  at(f.cave.x, f.cave.y, 0, () => {
    const r = f.cave.radius;
    b.ico(r, 0, 0, 0, '#6b6f7a', { sy: 0.8, ry: 0.4 });
    b.box(r * 0.7, r * 0.45, r * 0.18, 0, 0, r * 0.82, '#1d1a19');
    b.cyl(r * 0.35, r * 0.35, r * 0.18, 8, 0, r * 0.4, r * 0.82, '#1d1a19', { rx: Math.PI / 2 });
    b.ico(r * 0.3, r * 0.85, 0.004, r * 0.6, '#807c78', { sy: 0.7 });
  });
  at(f.fire.x, f.fire.y, 0, () => {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * 6.283;
      b.ico(0.0042, Math.cos(a) * 0.009, 0.002, Math.sin(a) * 0.009, '#6b6b6b', { sy: 0.7 });
    }
    b.box(0.016, 0.003, 0.003, 0, 0.001, 0, '#4b3424', { ry: 0.5 });
    b.box(0.016, 0.003, 0.003, 0, 0.004, 0, '#3d2a1c', { ry: -0.6 });
  });

  const mesh = new THREE.Mesh(b.build(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  mesh.name = 'props';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// ---------- Реки ----------
export function createRivers() {
  const c1 = new THREE.Color('#5f91b5'), c2 = new THREE.Color('#8dbad3'), tmp = new THREE.Color();
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
  return RIVERS.map((def) => {
    const curve = new THREE.CatmullRomCurve3(def.points.map(([nx, ny]) => new THREE.Vector3(toWorldX(nx), 0, toWorldZ(ny))));
    const N = 48, pos = new Float32Array((N + 1) * 6), col = new Float32Array((N + 1) * 6), idx = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, p = curve.getPoint(t), tg = curve.getTangent(t);
      const w = def.width * (0.8 + 0.35 * Math.sin(t * 9)), nx = -tg.z, nz = tg.x;
      pos.set([p.x + nx * w, 0.0035, p.z + nz * w, p.x - nx * w, 0.0035, p.z - nz * w], i * 6);
      if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `river-${def.id}`;
    const update = (t) => {
      for (let k = 0; k < (N + 1) * 2; k++) {
        tmp.lerpColors(c1, c2, 0.5 + 0.5 * Math.sin(t * 1.4 + Math.floor(k / 2) * 0.55 + (k % 2) * 0.6));
        col[k * 3] = tmp.r; col[k * 3 + 1] = tmp.g; col[k * 3 + 2] = tmp.b;
      }
      geo.attributes.color.needsUpdate = true;
    };
    update(0);
    return { mesh, update };
  });
}

// ---------- Облака, дым, птицы, костёр, солнце ----------
export function createClouds(q) {
  const b = new Builder();
  [[0, 0, 0, 0.035], [0.04, 0.004, 0.005, 0.028], [-0.04, 0.002, -0.004, 0.026], [0.012, 0.012, 0, 0.026]].forEach(([x, y, z, r]) => b.ico(r, x, y, z, '#ffffff', { sy: 0.7 }));
  const geo = b.build(), rng = mulberry32(77), zs = [0.05, 0.965, 0.03, 0.93], out = [];
  for (let i = 0; i < q.clouds; i++) {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 0.9, depthWrite: false });
    const mesh = new THREE.Mesh(geo, mat), z = toWorldZ(zs[i % zs.length]);
    mesh.position.set(0, 0.2 + 0.03 * i, z);
    mesh.scale.setScalar(0.9 + rng() * 0.7);
    out.push({ mesh, x: -W / 2 + rng() * W, z, speed: 0.012 + rng() * 0.01 });
  }
  return out;
}

export function createSmoke(q) {
  const y = PROPS.yurt, geo = new THREE.IcosahedronGeometry(0.006, 0);
  const origin = new THREE.Vector3(toWorldX(y.x), 0.058, toWorldZ(y.y));
  const puffs = [];
  for (let i = 0; i < q.smoke; i++) {
    puffs.push(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#f2efe9', transparent: true, opacity: 0, depthWrite: false })));
  }
  return { puffs, origin };
}

export function createBirds(q) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
    0, 0, 0.012, -0.02, 0.006, -0.004, 0, 0, -0.006,
    0, 0, 0.012, 0, 0, -0.006, 0.02, 0.006, -0.004,
  ]), 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshBasicMaterial({ color: '#34302d', side: THREE.DoubleSide });
  const rng = mulberry32(5), out = [];
  for (let i = 0; i < q.birds; i++) {
    out.push({ mesh: new THREE.Mesh(geo, mat), cx: (rng() - 0.5) * 0.4, cz: (rng() - 0.5) * 0.3, rx: 0.5 + rng() * 0.15, rz: 0.3 + rng() * 0.12, h: 0.13 + rng() * 0.05, speed: (i % 2 ? 1 : -1) * (0.12 + rng() * 0.06), phase: rng() * 6.283 });
  }
  return out;
}

export function createFire() {
  const f = PROPS.finale.fire, root = new THREE.Group();
  root.position.set(toWorldX(f.x), 0.003, toWorldZ(f.y));
  const flames = [['#f08a24', 0.0065, 0.02], ['#f5b53a', 0.0045, 0.016], ['#ffe08a', 0.003, 0.011]].map(([color, r, h], i) => {
    const geo = new THREE.ConeGeometry(r, h, 5);
    geo.translate(0, h / 2, 0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92 }));
    m.position.set(i === 1 ? 0.002 : 0, 0.002, i === 2 ? -0.002 : 0);
    root.add(m);
    return m;
  });
  const glow = new THREE.Mesh(new THREE.CircleGeometry(0.018, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff9a3c', transparent: true, opacity: 0.2, depthWrite: false }));
  glow.position.y = 0.0015;
  root.add(glow);
  return { root, flames, glow };
}

export function createSun() {
  const s = PROPS.finale.sun, root = new THREE.Group();
  root.position.set(toWorldX(s.x), s.lift, toWorldZ(s.y));
  const disc = new THREE.Mesh(new THREE.CircleGeometry(s.radius, 24), new THREE.MeshBasicMaterial({ color: '#efc46a', side: THREE.DoubleSide }));
  const halo = new THREE.Mesh(new THREE.RingGeometry(s.radius * 1.04, s.radius * 1.28, 24), new THREE.MeshBasicMaterial({ color: '#f6dd9a', transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }));
  root.add(disc, halo);
  return { root, halo };
}

// Калибровочные столбики по углам карты (?calib): красный — верх-лево, зелёный — верх-право, синий — низ-лево, жёлтый — низ-право.
export function createCalibration() {
  const root = new THREE.Group();
  [['#ff2d2d', -1, -1], ['#2dff4a', 1, -1], ['#2d6bff', -1, 1], ['#ffd22d', 1, 1]].forEach(([c, sx, sz]) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.14, 4), new THREE.MeshBasicMaterial({ color: c }));
    m.position.set(sx * (W / 2 - 0.04), 0.07, sz * (H / 2 - 0.04));
    root.add(m);
  });
  return root;
}

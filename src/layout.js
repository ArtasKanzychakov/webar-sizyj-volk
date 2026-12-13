// Чистая математика раскладки (без Three.js): координаты, зоны запрета, шум, ГПСЧ.
import { MAP, ROUTES, NODES, SUN_NODES, KEEP_RADIUS, KEEP_RECTS, RIVERS, PADS } from './config.js';

export const W = MAP.width;
export const H = MAP.width * MAP.imageHeight / MAP.imageWidth;

// Нормализованные (0..1, Y вниз) → мировые координаты сцены (центр карты = 0,0; Y сцены — вверх, карта лежит в XZ).
export const toWorldX = (nx) => (nx - 0.5) * W;
export const toWorldZ = (ny) => (ny - 0.5) * H;

export const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2(ix, iz) {
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iz | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

export function distSeg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz;
  let t = l2 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return { d: Math.hypot(px - (ax + dx * t), pz - (az + dz * t)), t };
}

// ---- Зоны запрета (в мировых координатах) ----
// Капсулы вдоль маршрутов + круги вокруг «солнц» + прямоугольники печатных надписей/иллюстраций.
export const SEGMENTS = [];
for (const r of ROUTES) {
  for (let i = 0; i < r.points.length - 1; i++) {
    const [ax, ay] = r.points[i], [bx, by] = r.points[i + 1];
    SEGMENTS.push({ ax: toWorldX(ax), az: toWorldZ(ay), bx: toWorldX(bx), bz: toWorldZ(by), r: KEEP_RADIUS.line });
  }
}
for (const id of SUN_NODES) {
  const x = toWorldX(NODES[id][0]), z = toWorldZ(NODES[id][1]);
  SEGMENTS.push({ ax: x, az: z, bx: x, bz: z, r: KEEP_RADIUS.sun });
}
export const RECTS = KEEP_RECTS.map(([name, [x0, x1, y0, y1]]) => ({
  name, cx: toWorldX((x0 + x1) / 2), cz: toWorldZ((y0 + y1) / 2), hx: ((x1 - x0) / 2) * W, hz: ((y1 - y0) / 2) * H,
}));

// Расстояние до ближайшей зоны запрета: < 0 — внутри зоны.
export function keepOutDistance(x, z) {
  let d = Infinity;
  for (const s of SEGMENTS) d = Math.min(d, distSeg(x, z, s.ax, s.az, s.bx, s.bz).d - s.r);
  for (const r of RECTS) {
    const qx = Math.abs(x - r.cx) - r.hx, qz = Math.abs(z - r.cz) - r.hz;
    d = Math.min(d, Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0));
  }
  return d;
}

// ---- Реки и площадки ----
const riversW = RIVERS.map((r) => ({ w: r.width, pts: r.points.map(([nx, ny]) => [toWorldX(nx), toWorldZ(ny)]) }));
export function riverDistance(x, z) {
  let d = Infinity;
  for (const r of riversW) for (let i = 0; i < r.pts.length - 1; i++) {
    d = Math.min(d, distSeg(x, z, r.pts[i][0], r.pts[i][1], r.pts[i + 1][0], r.pts[i + 1][1]).d - r.w);
  }
  return d;
}

const padsW = PADS.map(([nx, ny, r]) => ({ x: toWorldX(nx), z: toWorldZ(ny), r }));
export function padDistance(x, z) {
  let d = Infinity;
  for (const p of padsW) d = Math.min(d, Math.hypot(x - p.x, z - p.z) - p.r);
  return d;
}
// 0 внутри площадки → 1 вдали от неё.
export function padFactor(x, z) {
  let f = 1;
  for (const p of padsW) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.r * 2.2) f *= smoothstep(p.r, p.r * 2.2, d);
  }
  return f;
}

// Случайные точки в эллипсе леса с отбраковкой по зонам запрета, рекам и площадкам.
export function scatter(spec, rng, heightAt = () => 0, maxH = 0.06) {
  const pts = [];
  const cx = toWorldX(spec.x), cz = toWorldZ(spec.y);
  for (let tries = 0; pts.length < spec.count && tries < spec.count * 30; tries++) {
    const a = rng() * Math.PI * 2, r = Math.sqrt(rng());
    const x = cx + Math.cos(a) * r * spec.rx, z = cz + Math.sin(a) * r * spec.rz;
    if (Math.abs(x) > W / 2 - 0.02 || Math.abs(z) > H / 2 - 0.02) continue;
    if (keepOutDistance(x, z) < 0.022 || riverDistance(x, z) < 0.03 || padDistance(x, z) < 0.012) continue;
    if (heightAt(x, z) > maxH) continue;
    pts.push([x, z]);
  }
  return pts;
}

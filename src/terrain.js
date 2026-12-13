// Рельеф: low-poly сетка с плоскими гранями. Над игровыми маршрутами и печатными надписями
// в сетке нет треугольников («окна»): там виден бумажный оригинал, а рельеф поднимается вокруг.
import * as THREE from 'three';
import { RANGES, HILLS, RIVERS, PALETTE } from './config.js';
import { W, H, toWorldX, toWorldZ, keepOutDistance, riverDistance, padFactor, smoothstep, hash2, vnoise, distSeg } from './layout.js';

const col = (hex) => new THREE.Color(hex);
const PAL = {
  steppe: PALETTE.steppe.map(col), steppeDark: col(PALETTE.steppeDark),
  tan: PALETTE.tan.map(col), tanPale: col(PALETTE.tanPale),
  blue: PALETTE.blue.map(col), snow: PALETTE.snow.map(col),
};
const pick = (arr, r) => arr[Math.floor(r * arr.length) % arr.length];

function makeField() {
  const ranges = RANGES.map((r) => ({ kind: r.kind, w: r.w, pts: r.points.map(([nx, ny, h]) => ({ x: toWorldX(nx), z: toWorldZ(ny), h })) }));
  const hills = HILLS.map((s) => ({ x: toWorldX(s.x), z: toWorldZ(s.y), rx: s.rx, rz: s.rz, h: s.h }));
  return function sample(x, z) {
    let hB = 0, hT = 0, hS = 0;
    for (const r of ranges) {
      for (let i = 0; i < r.pts.length - 1; i++) {
        const a = r.pts[i], b = r.pts[i + 1];
        const { d, t } = distSeg(x, z, a.x, a.z, b.x, b.z);
        if (d >= r.w) continue;
        const v = (a.h + (b.h - a.h) * t) * Math.pow(1 - d / r.w, 1.25) * 1.15 * (0.8 + 0.4 * vnoise(x * 16, z * 16));
        if (r.kind === 'blue') hB = Math.max(hB, v); else hT = Math.max(hT, v);
      }
    }
    for (const s of hills) {
      const dx = (x - s.x) / s.rx, dz = (z - s.z) / s.rz;
      hS = Math.max(hS, s.h * Math.exp(-(dx * dx + dz * dz) * 1.6) * (0.85 + 0.3 * vnoise(x * 9, z * 9)));
    }
    hS += 0.004 * vnoise(x * 7, z * 7);
    const k = hB >= hT && hB >= hS ? 1 : hT >= hS ? 2 : 0; // 0 степь, 1 синие горы, 2 песчаные
    let h = Math.max(hB, hT, hS);
    const kd = keepOutDistance(x, z);
    h *= smoothstep(0.004, 0.09, kd);                                         // плавный подъём от маршрутов
    h *= smoothstep(0, 0.03, Math.min(W / 2 - Math.abs(x), H / 2 - Math.abs(z))); // край макета
    h *= smoothstep(0.004, 0.05, riverDistance(x, z));                          // русла рек
    h *= padFactor(x, z);                                                       // площадки под объекты
    return { h, k, kd };
  };
}

function faceColor(k, h, r1, r2) {
  let c;
  if (k === 1) {
    if (h > 0.065) c = pick(PAL.snow, r1).clone();
    else if (h > 0.042) c = pick(PAL.blue, r1).clone().lerp(pick(PAL.snow, r2), (h - 0.042) / 0.023);
    else c = pick(PAL.blue, r1).clone();
  } else if (k === 2) {
    c = pick(PAL.tan, r1).clone();
    if (h > 0.055) c.lerp(PAL.tanPale, 0.6);
  } else {
    c = pick(PAL.steppe, r1).clone().lerp(PAL.steppeDark, Math.min(1, h / 0.07) * 0.5);
  }
  return c.multiplyScalar(0.94 + r2 * 0.12);
}

export function createTerrain({ cell }) {
  const sample = makeField();
  const nx = Math.round(W / cell), nz = Math.round(H / cell);
  const dx = W / nx, dz = H / nz;
  const stride = nx + 1;
  const V = stride * (nz + 1);
  const vx = new Float32Array(V), vz = new Float32Array(V), vh = new Float32Array(V), vk = new Uint8Array(V), vd = new Float32Array(V);

  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      let x = -W / 2 + i * dx, z = -H / 2 + j * dz;
      if (i > 0 && i < nx && j > 0 && j < nz) { // лёгкое дрожание сетки — «рваные» low-poly грани
        x += (hash2(i, j) - 0.5) * dx * 0.6;
        z += (hash2(i + 977, j + 31) - 0.5) * dz * 0.6;
      }
      const s = sample(x, z), idx = j * stride + i;
      vx[idx] = x; vz[idx] = z; vh[idx] = s.h; vk[idx] = s.k; vd[idx] = s.kd;
    }
  }

  const pos = new Float32Array(nx * nz * 2 * 9), colr = new Float32Array(nx * nz * 2 * 9);
  let n = 0, tri = 0;
  const addTri = (a, b, c) => {
    if ((vd[a] + vd[b] + vd[c]) / 3 < 0.006) return; // «окно»: здесь виден оригинал карты
    const hs = (vh[a] + vh[b] + vh[c]) / 3;
    const top = vh[a] >= vh[b] && vh[a] >= vh[c] ? a : vh[b] >= vh[c] ? b : c;
    const col3 = faceColor(vk[top], hs, hash2(tri, 7), hash2(tri, 13));
    for (const v of [a, b, c]) {
      pos[n] = vx[v]; pos[n + 1] = vh[v]; pos[n + 2] = vz[v];
      colr[n] = col3.r; colr[n + 1] = col3.g; colr[n + 2] = col3.b;
      n += 3;
    }
    tri++;
  };
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * stride + i, b = a + 1, c = a + stride, d = c + 1;
      if ((i + j) % 2) { addTri(a, c, b); addTri(b, c, d); } else { addTri(a, c, d); addTri(a, d, b); }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos.slice(0, n), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colr.slice(0, n), 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  mesh.name = 'terrain';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return { mesh, heightAt: (x, z) => sample(x, z).h, triangles: tri };
}

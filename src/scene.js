// Сборка 3D-мира. Режимы:
//  'preview' — обычный браузер: карта-подложка + OrbitControls (в main.js);
//  'ar'      — сцена кладётся в anchor MindAR. Якорь MindAR: изображение лежит в плоскости XY шириной 1,
//              X вправо, Y вверх по картинке, Z — к зрителю. Наша сцена лежит в XZ (Y вверх, Z вниз по карте),
//              поэтому поворот на +90° вокруг X (x,y,z → x,−z,y) и масштаб 1/1.5 (ширина карты 1.5 → 1).
import * as THREE from 'three';
import { MAP, QUALITY } from './config.js';
import { W, H, SEGMENTS, RECTS } from './layout.js';
import { NODES, PROP_FOOTPRINTS } from './config.js';
import { createTerrain } from './terrain.js';
import { createStaticProps, createForests, createRivers, createClouds, createSmoke, createBirds, createFire, createSun, createCalibration } from './objects.js';
import { createAnimator } from './animations.js';

function createDebugOverlay() {
  const cw = 2048, ch = Math.round((2048 * H) / W), c = document.createElement('canvas');
  c.width = cw; c.height = ch;
  const g = c.getContext('2d'), sx = cw / W, sy = ch / H;
  const px = (x) => (x + W / 2) * sx, pz = (z) => (z + H / 2) * sy;
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(255,40,40,0.3)';
  for (const s of SEGMENTS) { g.lineWidth = s.r * 2 * sx; g.beginPath(); g.moveTo(px(s.ax), pz(s.az)); g.lineTo(px(s.bx) + 0.01, pz(s.bz)); g.stroke(); }
  g.fillStyle = 'rgba(0,90,255,0.25)';
  for (const r of RECTS) g.fillRect(px(r.cx - r.hx), pz(r.cz - r.hz), r.hx * 2 * sx, r.hz * 2 * sy);
  g.fillStyle = '#ff00ff';
  for (const [nx, ny] of Object.values(NODES)) { g.beginPath(); g.arc(nx * cw, ny * ch, 6, 0, 6.283); g.fill(); }
  g.strokeStyle = '#00b000'; g.lineWidth = 4;
  for (const [, nx, ny, r] of PROP_FOOTPRINTS) { g.beginPath(); g.arc(nx * cw, ny * ch, r * sx, 0, 6.283); g.stroke(); }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
  m.position.y = 0.003;
  m.renderOrder = 10;
  m.visible = false;
  return m;
}

export function createWorld({ quality = 'standard', mode = 'preview', texture = null, calibration = false } = {}) {
  const q = QUALITY[quality];
  const unit = mode === 'ar' ? 1 / MAP.width : 1;
  const wrapper = new THREE.Group();
  wrapper.name = 'map-wrapper';
  if (mode === 'ar') wrapper.rotation.x = Math.PI / 2;
  const root = new THREE.Group();
  root.scale.setScalar(unit);
  wrapper.add(root);
  const uniforms = { uTime: { value: 0 } };

  // Рельеф и объекты
  const terrain = createTerrain({ cell: q.cell });
  root.add(terrain.mesh);
  root.add(createStaticProps(terrain.heightAt));
  const forests = createForests(terrain.heightAt, q, uniforms);
  forests.meshes.forEach((m) => root.add(m));
  const rivers = createRivers();
  rivers.forEach((r) => root.add(r.mesh));
  const clouds = createClouds(q);
  clouds.forEach((c) => root.add(c.mesh));
  const smoke = createSmoke(q);
  smoke.puffs.forEach((p) => root.add(p));
  const birds = createBirds(q);
  birds.forEach((b) => root.add(b.mesh));
  const fire = createFire();
  root.add(fire.root);
  const sun = createSun();
  root.add(sun.root);
  if (calibration) root.add(createCalibration());

  // Свет
  root.add(new THREE.HemisphereLight(0xfff4de, 0x8a7a62, 0.9));
  const dir = new THREE.DirectionalLight(0xfff0d8, 1.6);
  dir.position.set(-0.6, 1.1, 0.8);
  root.add(dir, dir.target);
  if (q.shadows) {
    dir.castShadow = true;
    dir.shadow.mapSize.set(q.shadowMap, q.shadowMap);
    const c = dir.shadow.camera, e = 0.95 * unit;
    c.left = -e; c.right = e; c.top = e; c.bottom = -e; c.near = 0.1 * unit; c.far = 3.2 * unit;
    dir.shadow.bias = -0.0006;
    dir.shadow.normalBias = 0.004 * unit;
    // «Ловушка» теней: тени от 3D-объектов падают и на бумагу.
    const catcher = new THREE.Mesh(new THREE.PlaneGeometry(W, H).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.2 }));
    catcher.position.y = 0.0006;
    catcher.receiveShadow = true;
    root.add(catcher);
  }
  [clouds.map((c) => c.mesh), birds.map((b) => b.mesh), smoke.puffs].flat().forEach((m) => { m.castShadow = false; });

  // Только предпросмотр: оригинал карты и отладочные зоны
  let mapPlane = null, debug = null;
  if (mode === 'preview') {
    if (texture) {
      mapPlane = new THREE.Mesh(new THREE.PlaneGeometry(W, H).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: texture }));
      mapPlane.position.y = -0.002;
      root.add(mapPlane);
    }
    debug = createDebugOverlay();
    root.add(debug);
  }

  const animator = createAnimator({ uniforms, clouds, smoke, birds, rivers, fire, sun });
  animator.update(0.0001); // первичная расстановка облаков, дыма и птиц
  const stats = { triangles: terrain.triangles, trees: forests.total };

  return {
    wrapper, animator, stats, unit,
    setMapVisible: (v) => { if (mapPlane) mapPlane.visible = v; },
    setDebug: (v) => { if (debug) debug.visible = v; },
    dispose() {
      wrapper.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
        mats.forEach((m) => { if (m.map && m.map !== texture) m.map.dispose(); m.dispose(); });
      });
    },
  };
}

// Проверка раскладки без браузера: node scripts/validate-layout.mjs [--json]
import { NODES, ROUTES, PROP_FOOTPRINTS, FORESTS, KEEP_RECTS } from '../src/config.js';
import { keepOutDistance, toWorldX, toWorldZ, scatter, mulberry32, SEGMENTS, W, H } from '../src/layout.js';

const bad = [];
if (Object.keys(NODES).length !== 45) bad.push(`ожидалось 45 игровых точек, найдено ${Object.keys(NODES).length}`);

const report = PROP_FOOTPRINTS.map(([name, nx, ny, r]) => {
  const clearance = keepOutDistance(toWorldX(nx), toWorldZ(ny)) - r;
  if (clearance < -0.002) bad.push(`${name}: заходит в зону запрета на ${(-clearance).toFixed(3)}`);
  return { name, nx, ny, r, clearance: +clearance.toFixed(3) };
});

const rng = mulberry32(1337);
const trees = FORESTS.map((f) => ({ kind: f.kind, pts: scatter(f, rng) }));

if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ W, H, nodes: NODES, routes: ROUTES, rects: KEEP_RECTS, segments: SEGMENTS, props: report, trees }));
} else {
  console.log(`Карта: ${W} × ${H.toFixed(3)} ед.; игровых точек: ${Object.keys(NODES).length}; маршрутов: ${ROUTES.length}; зон-прямоугольников: ${KEEP_RECTS.length}`);
  console.log('Объектов проверено:', report.length, '| деревьев/травы:', trees.reduce((s, t) => s + t.pts.length, 0));
  report.filter((r) => r.clearance < 0.01).forEach((r) => console.log(`  близко к надписям/линиям: ${r.name} (зазор ${r.clearance})`));
  if (bad.length) { console.error('\nОШИБКИ:\n - ' + bad.join('\n - ')); process.exit(1); }
  console.log('OK: объекты не заходят в зоны запрета.');
}

// Единая конфигурация сцены «По следу Сизого Волка».
// Координаты — нормализованные относительно map-original.png:
//   X: 0..1 слева направо, Y: 0..1 сверху вниз.
// Размеры и высоты — в условных единицах (ширина карты = MAP.width = 1.5).
// Файл содержит только данные (без импортов), чтобы его мог читать и Node-скрипт проверки.

export const MAP = {
  width: 1.5,
  imageWidth: 2048,
  imageHeight: 1366,
  imageUrl: 'assets/map-original.png',
  targetUrl: 'assets/targets.mind',
};

// ---------- Качество ----------
export const QUALITY = {
  standard: { label: 'станд.', cell: 0.016, trees: 1, grass: 1, shadows: true, shadowMap: 1024, pixelRatio: 1.5, clouds: 4, birds: 6, smoke: 7 },
  low:      { label: 'низкое', cell: 0.026, trees: 0.45, grass: 0.3, shadows: false, shadowMap: 512, pixelRatio: 1, clouds: 2, birds: 3, smoke: 4 },
};

// ---------- Палитра (охристая степь, синие горы, снег) ----------
export const PALETTE = {
  steppe: ['#d3b36f', '#c8a25c', '#dcc287', '#bf9650'],
  steppeDark: '#9c7a42',
  tan: ['#b9945c', '#a88454', '#c9a972'],
  tanPale: '#dccdaa',
  blue: ['#60799b', '#6e88a8', '#51698a'],
  snow: ['#f1f3f5', '#e0e7ee'],
};

// ---------- Игровые точки (px в системе 2350×1568, как нарисовано на карте) ----------
// Используются ТОЛЬКО для зон запрета: 3D-ландшафт не должен их закрывать. Сами точки не рисуются.
const REF = { w: 2350, h: 1568 };
const P = ([x, y]) => [x / REF.w, y / REF.h];
const RP = (x0, y0, x1, y1) => [x0 / REF.w, x1 / REF.w, y0 / REF.h, y1 / REF.h];

const NODE_PX = {
  1: [678, 335], 2: [857, 338], 3: [1110, 240], 4: [1347, 242], 5: [1103, 323], 6: [1366, 323], 7: [1106, 405], 8: [1362, 405], 9: [1607, 335],
  10: [715, 593], 11: [864, 583], 12: [1097, 500], 13: [1362, 500], 14: [1092, 580], 15: [1377, 580], 16: [1106, 660], 17: [1368, 660], 18: [1608, 590],
  19: [775, 828], 20: [917, 830], 21: [1105, 748], 22: [1367, 748], 23: [1104, 824], 24: [1379, 823], 25: [1124, 898], 26: [1366, 897], 27: [1607, 833],
  28: [770, 1060], 29: [900, 1060], 30: [1103, 982], 31: [1353, 980], 32: [1095, 1060], 33: [1383, 1060], 34: [1114, 1135], 35: [1370, 1135], 36: [1607, 1067],
  37: [770, 1303], 38: [916, 1303], 39: [1110, 1222], 40: [1358, 1222], 41: [1115, 1305], 42: [1392, 1303], 43: [1137, 1388], 44: [1378, 1388], 45: [1610, 1315],
};
export const NODES = Object.fromEntries(Object.entries(NODE_PX).map(([k, v]) => [k, P(v)]));
export const SUN_NODES = [9, 18, 27, 36, 45];
const LEAD_IN_PX = { 1: [510, 350], 10: [580, 585], 19: [695, 830], 28: [695, 1060], 37: [668, 1303] };

// Маршруты: в каждой главе подводящая линия и три полосы (оранжевая — степь, синяя — горы, зелёная — посёлки).
export const ROUTES = [];
for (let c = 0; c < 5; c++) {
  const b = c * 9;
  ROUTES.push({ id: `ch${c + 1}-start`, color: 'orange', points: [P(LEAD_IN_PX[b + 1]), NODES[b + 1], NODES[b + 2]] });
  [['steppe', 'orange', 3, 4], ['mountain', 'blue', 5, 6], ['village', 'green', 7, 8]].forEach(([name, color, a, d]) =>
    ROUTES.push({ id: `ch${c + 1}-${name}`, color, points: [NODES[b + 2], NODES[b + a], NODES[b + d], NODES[b + 9]] }));
}
// Радиус зоны запрета вокруг линий и «солнц» (в единицах сцены).
export const KEEP_RADIUS = { line: 0.033, sun: 0.05 };

// Прямоугольные зоны запрета: заголовки, легенда, подписи глав, портрет, флаги, врезка Хакасии.
export const KEEP_RECTS = [
  ['title', RP(40, 15, 670, 300)],
  ['legend', RP(1965, 0, 2350, 1420)],
  ['wolf-art', RP(1010, 0, 1930, 212)],
  ['label-I', RP(165, 314, 423, 447)],
  ['label-II', RP(150, 520, 460, 665)],
  ['label-III', RP(120, 745, 475, 890)],
  ['label-IV', RP(135, 975, 475, 1135)],
  ['label-V', RP(365, 1205, 610, 1375)],
  ['start-flag', RP(458, 255, 615, 348)],
  ['woman-portrait', RP(440, 730, 722, 985)],
  ['khakassia-compass', RP(0, 1150, 360, 1465)],
  ['finish-ribbon', RP(1648, 1322, 1880, 1432)],
];

// ---------- Рельеф ----------
// Хребты: ломаная [x, y, высота]; w — полуширина основания. kind: 'blue' (синие, со снегом) | 'tan' (песочные).
export const RANGES = [
  { id: 'top-left', kind: 'blue', w: 0.075, points: [[0.29, 0.118, 0.03], [0.325, 0.078, 0.12], [0.362, 0.102, 0.05], [0.40, 0.062, 0.135], [0.43, 0.112, 0.03]] },
  { id: 'east-upper', kind: 'tan', w: 0.07, points: [[0.725, 0.30, 0.03], [0.76, 0.272, 0.10], [0.795, 0.298, 0.06], [0.822, 0.275, 0.09], [0.832, 0.31, 0.02]] },
  { id: 'east-mid', kind: 'blue', w: 0.07, points: [[0.725, 0.70, 0.03], [0.76, 0.665, 0.105], [0.795, 0.70, 0.06], [0.826, 0.675, 0.085]] },
  { id: 'south-east', kind: 'blue', w: 0.08, points: [[0.60, 0.975, 0.05], [0.665, 0.945, 0.11], [0.73, 0.965, 0.07], [0.785, 0.94, 0.13], [0.845, 0.965, 0.08], [0.92, 0.975, 0.05]] },
  { id: 'south-mid', kind: 'blue', w: 0.075, points: [[0.26, 0.975, 0.05], [0.31, 0.945, 0.10], [0.37, 0.968, 0.06], [0.47, 0.95, 0.115], [0.54, 0.972, 0.07], [0.58, 0.94, 0.10]] },
  { id: 'south-west', kind: 'tan', w: 0.07, points: [[0.0, 0.975, 0.04], [0.06, 0.955, 0.09], [0.13, 0.978, 0.05], [0.2, 0.955, 0.085]] },
  { id: 'iv-crags', kind: 'tan', w: 0.035, points: [[0.17, 0.748, 0.03], [0.215, 0.737, 0.07], [0.262, 0.752, 0.05]] },
];

// Степные холмы (гауссовы): rx, rz — радиусы в единицах сцены.
export const HILLS = [
  { x: 0.085, y: 0.25, rx: 0.13, rz: 0.09, h: 0.05 },
  { x: 0.07, y: 0.42, rx: 0.10, rz: 0.07, h: 0.035 },
  { x: 0.10, y: 0.55, rx: 0.11, rz: 0.07, h: 0.035 },
  { x: 0.12, y: 0.69, rx: 0.10, rz: 0.06, h: 0.04 },
  { x: 0.30, y: 0.27, rx: 0.09, rz: 0.04, h: 0.035 },
  { x: 0.345, y: 0.165, rx: 0.12, rz: 0.05, h: 0.04 },
  { x: 0.74, y: 0.40, rx: 0.05, rz: 0.05, h: 0.03 },
  { x: 0.12, y: 0.90, rx: 0.12, rz: 0.05, h: 0.045 },
  { x: 0.36, y: 0.935, rx: 0.10, rz: 0.03, h: 0.03 },
];

// Реки: width — полуширина (ед. сцены).
export const RIVERS = [
  { id: 'east', width: 0.014, points: [[0.69, 0.47], [0.72, 0.455], [0.75, 0.466], [0.78, 0.445], [0.805, 0.432], [0.83, 0.42]] },
  { id: 'south', width: 0.014, points: [[0.44, 0.915], [0.415, 0.94], [0.385, 0.955], [0.36, 0.975], [0.35, 1.0]] },
];

// Леса: height — диапазон высоты дерева (ед. сцены). kind: pine | tree | tuft (сухая трава).
export const FORESTS = [
  { x: 0.03, y: 0.26, rx: 0.05, rz: 0.10, count: 12, kind: 'pine', height: [0.04, 0.06] },
  { x: 0.345, y: 0.155, rx: 0.07, rz: 0.035, count: 10, kind: 'pine', height: [0.04, 0.06] },
  { x: 0.735, y: 0.33, rx: 0.03, rz: 0.08, count: 9, kind: 'pine', height: [0.045, 0.065] },
  { x: 0.77, y: 0.53, rx: 0.06, rz: 0.07, count: 14, kind: 'pine', height: [0.045, 0.07] },
  { x: 0.745, y: 0.63, rx: 0.05, rz: 0.05, count: 8, kind: 'pine', height: [0.04, 0.06] },
  { x: 0.36, y: 0.595, rx: 0.04, rz: 0.02, count: 6, kind: 'pine', height: [0.035, 0.05] },
  { x: 0.035, y: 0.60, rx: 0.03, rz: 0.03, count: 6, kind: 'pine', height: [0.035, 0.05] },
  { x: 0.17, y: 0.945, rx: 0.05, rz: 0.04, count: 9, kind: 'pine', height: [0.04, 0.06] },
  { x: 0.55, y: 0.94, rx: 0.08, rz: 0.03, count: 8, kind: 'pine', height: [0.035, 0.055] },
  { x: 0.64, y: 0.935, rx: 0.04, rz: 0.025, count: 6, kind: 'pine', height: [0.035, 0.05] },
  { x: 0.205, y: 0.335, rx: 0.02, rz: 0.03, count: 3, kind: 'tree', height: [0.035, 0.045] },
  { x: 0.05, y: 0.30, rx: 0.03, rz: 0.04, count: 14, kind: 'tuft', height: [0.012, 0.02] },
  { x: 0.25, y: 0.33, rx: 0.05, rz: 0.05, count: 10, kind: 'tuft', height: [0.012, 0.02] },
  { x: 0.12, y: 0.78, rx: 0.06, rz: 0.04, count: 10, kind: 'tuft', height: [0.012, 0.02] },
  { x: 0.5, y: 0.30, rx: 0.04, rz: 0.03, count: 6, kind: 'tuft', height: [0.012, 0.02] },
];

// ---------- Объекты (позиции — нормализованные) ----------
export const PROPS = {
  yurt: { x: 0.226, y: 0.431, radius: 0.03 },
  cabins: [{ x: 0.335, y: 0.452, size: 0.026, rot: 0.25 }, { x: 0.362, y: 0.458, size: 0.022, rot: -0.35 }],
  fence: { points: [[0.28, 0.44], [0.31, 0.445], [0.34, 0.442]], height: 0.016 },
  horses: [{ x: 0.232, y: 0.288, rot: 0.2, n: 1 }, { x: 0.275, y: 0.283, rot: -0.15, n: 2 }],
  crafts: [{ type: 'anvil', x: 0.335, y: 0.592, rot: 0.4 }, { type: 'khomys', x: 0.368, y: 0.605, rot: -0.5 }, { type: 'relief', x: 0.335, y: 0.622, rot: 0.1 }],
  deerStone: { x: 0.245, y: 0.69, width: 0.065, height: 0.08, rot: 0.15 },
  standingStones: [
    { x: 0.31, y: 0.76, h: 0.05, rot: 0.2 }, { x: 0.335, y: 0.768, h: 0.042, rot: -0.1 },
    { x: 0.36, y: 0.758, h: 0.055, rot: 0.35 }, { x: 0.385, y: 0.765, h: 0.04, rot: 0 },
  ],
  boulders: [{ x: 0.295, y: 0.772, r: 0.009 }, { x: 0.348, y: 0.775, r: 0.008 }, { x: 0.4, y: 0.76, r: 0.01 }],
  dolmen: { x: 0.42, y: 0.757 },
  finale: {
    rock: { x: 0.79, y: 0.782, radius: 0.05, height: 0.085 },
    sun: { x: 0.78, y: 0.735, radius: 0.06, lift: 0.1 },
    cave: { x: 0.735, y: 0.79, radius: 0.026 },
    fire: { x: 0.752, y: 0.828 },
  },
};

// Круги-«следы» объектов (имя, x, y, радиус в ед. сцены) — для проверки зон запрета и выравнивания площадок.
export const PROP_FOOTPRINTS = [
  ['yurt', PROPS.yurt.x, PROPS.yurt.y, PROPS.yurt.radius],
  ...PROPS.cabins.map((c, i) => [`cabin${i}`, c.x, c.y, c.size * 0.75]),
  ...PROPS.fence.points.map((p, i) => [`fence${i}`, p[0], p[1], 0.008]),
  ...PROPS.horses.map((h, i) => [`horses${i}`, h.x, h.y, 0.02]),
  ...PROPS.crafts.map((c) => [c.type, c.x, c.y, 0.016]),
  ['deerStone', PROPS.deerStone.x, PROPS.deerStone.y, PROPS.deerStone.width * 0.5],
  ...PROPS.standingStones.map((s, i) => [`stone${i}`, s.x, s.y, 0.01]),
  ...PROPS.boulders.map((s, i) => [`boulder${i}`, s.x, s.y, s.r]),
  ['dolmen', PROPS.dolmen.x, PROPS.dolmen.y, 0.017],
  ['finale-rock', PROPS.finale.rock.x, PROPS.finale.rock.y, PROPS.finale.rock.radius],
  ['finale-cave', PROPS.finale.cave.x, PROPS.finale.cave.y, PROPS.finale.cave.radius],
  ['finale-fire', PROPS.finale.fire.x, PROPS.finale.fire.y, 0.012],
  ['finale-sun-base', PROPS.finale.sun.x, PROPS.finale.sun.y, 0.01],
];

// Ровные площадки под объектами: [x, y, радиус]. Рельеф внутри радиуса плоский.
export const PADS = PROP_FOOTPRINTS.filter(([n]) => !n.startsWith('horses') && n !== 'finale-sun-base').map(([, x, y, r]) => [x, y, r * 1.3 + 0.006]);

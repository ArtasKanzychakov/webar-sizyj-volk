// Точка входа: стартовый экран, режим предпросмотра (без камеры) и режим AR (MindAR).
import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { MAP, QUALITY } from './config.js';
import { createWorld } from './scene.js';
import { ARSession, checkTarget } from './ar-tracking.js';

const $ = (id) => document.getElementById(id);
const assetUrl = (p) => import.meta.env.BASE_URL + p;
const params = new URLSearchParams(location.search);
const calibration = params.has('calib');

function loadQuality() {
  try { const q = localStorage.getItem('sv-quality'); if (q && q in QUALITY) return q; } catch { /* приватный режим */ }
  const weak = (navigator.hardwareConcurrency || 8) <= 4 && /Mobi|Android|iPhone/i.test(navigator.userAgent);
  return weak ? 'low' : 'standard';
}
const state = { mode: 'start', quality: loadQuality(), anim: true, world: null, session: null, pv: null, mapVisible: true, debug: false };

function show(screen) {
  $('start').hidden = screen !== 'start';
  $('hud-ar').hidden = screen !== 'ar';
  $('hud-preview').hidden = screen !== 'preview';
  $('ar-container').style.display = screen === 'ar' ? 'block' : 'none';
  $('stage').style.display = screen === 'preview' ? 'block' : 'none';
  state.mode = screen;
}
function refreshLabels() {
  const q = `Качество: ${QUALITY[state.quality].label}`, a = `Анимация: ${state.anim ? 'вкл' : 'выкл'}`;
  $('ar-quality').textContent = q; $('pv-quality').textContent = q;
  $('ar-anim').textContent = a; $('pv-anim').textContent = a;
  $('pv-map').textContent = `Оригинал: ${state.mapVisible ? 'вкл' : 'выкл'}`;
  $('pv-debug').textContent = `Зоны: ${state.debug ? 'вкл' : 'выкл'}`;
}
function setStatus(kind, text) {
  const chip = $('status');
  chip.className = `chip ${kind}`;
  $('status-text').textContent = text;
}
function showError(msg) { const n = $('start-error'); n.textContent = msg; n.hidden = !msg; }
function toggleAnim() { state.anim = !state.anim; if (state.world) state.world.animator.enabled = state.anim; refreshLabels(); }
function nextQuality() {
  state.quality = state.quality === 'standard' ? 'low' : 'standard';
  try { localStorage.setItem('sv-quality', state.quality); } catch { /* ignore */ }
}

function friendlyError(e) {
  const name = e?.name || '', msg = String(e?.message || e);
  if (name === 'NotAllowedError' || /permission|denied/i.test(msg)) return 'Нет доступа к камере. Разрешите камеру для этого сайта в настройках браузера и попробуйте снова.';
  if (name === 'NotFoundError') return 'Камера не найдена на этом устройстве.';
  if (name === 'NotReadableError') return 'Камера занята другим приложением. Закройте его и повторите.';
  return `Не удалось запустить AR: ${msg}`;
}

// ---------------- Предпросмотр (обычный 3D-вид, это НЕ AR) ----------------
async function startPreview() {
  show('preview');
  const pv = {};
  state.pv = pv;
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  $('stage').replaceChildren(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#cfc3a6');
  const camera = new THREE.PerspectiveCamera(45, 1, 0.02, 20);
  camera.position.set(0, 1.5, 1.3);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minDistance = 0.3; controls.maxDistance = 4;
  let texture = null;
  try { texture = await new THREE.TextureLoader().loadAsync(assetUrl(MAP.imageUrl)); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = renderer.capabilities.getMaxAnisotropy(); }
  catch { console.warn('map-original.png не загружен — предпросмотр без подложки'); }

  const mount = () => {
    if (state.world) { scene.remove(state.world.wrapper); state.world.dispose(); }
    const q = QUALITY[state.quality];
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pixelRatio));
    renderer.shadowMap.enabled = q.shadows;
    state.world = createWorld({ quality: state.quality, mode: 'preview', texture, calibration });
    state.world.animator.enabled = state.anim;
    state.world.setMapVisible(state.mapVisible);
    state.world.setDebug(state.debug);
    scene.add(state.world.wrapper);
    $('pv-stats').textContent = `Треугольников рельефа: ${state.world.stats.triangles} · деревьев: ${state.world.stats.trees}`;
  };
  const resize = () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
  resize();
  mount();
  addEventListener('resize', resize);
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => { controls.update(); state.world.animator.update(Math.min(clock.getDelta(), 0.1)); renderer.render(scene, camera); });
  Object.assign(pv, { renderer, mount, resize, texture });
  refreshLabels();
}

function stopPreview() {
  const pv = state.pv;
  if (!pv) return;
  pv.renderer.setAnimationLoop(null);
  removeEventListener('resize', pv.resize);
  state.world?.dispose(); state.world = null;
  pv.renderer.dispose(); pv.renderer.forceContextLoss();
  pv.texture?.dispose();
  $('stage').replaceChildren();
  state.pv = null;
}

// ---------------- AR ----------------
async function startAR() {
  showError('');
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    showError('Камера доступна только на защищённых страницах (https). Откройте опубликованный адрес сайта или dev-сервер с https.');
    return;
  }
  if (!(await checkTarget(assetUrl(MAP.targetUrl)))) {
    showError('Не найден файл assets/targets.mind — без него карта не распознаётся. Создайте его в MindAR Image Targets Compiler (шаги в README) и положите в public/assets/. Пока можно открыть «Предпросмотр».');
    return;
  }
  show('ar');
  setStatus('search', 'Запуск камеры…');
  try {
    state.world = createWorld({ quality: state.quality, mode: 'ar', calibration });
    state.world.animator.enabled = state.anim;
    state.session = new ARSession({
      container: $('ar-container'), targetUrl: assetUrl(MAP.targetUrl),
      onFound: () => setStatus('found', 'Карта обнаружена'),
      onLost: () => setStatus('search', 'Ищу карту… наведите камеру'),
    });
    await state.session.start(state.world.wrapper, (dt) => state.world.animator.update(dt), QUALITY[state.quality]);
    setStatus('search', 'Ищу карту… наведите камеру');
    refreshLabels();
  } catch (e) {
    console.error(e);
    await stopAR();
    showError(friendlyError(e));
  }
}
async function stopAR() {
  try { await state.session?.stop(); } catch (e) { console.warn(e); }
  state.session = null;
  state.world?.dispose(); state.world = null;
  show('start');
}

// ---------------- События ----------------
$('btn-start').onclick = startAR;
$('btn-preview').onclick = startPreview;
$('ar-stop').onclick = stopAR;
$('ar-anim').onclick = toggleAnim;
$('ar-quality').onclick = () => {
  nextQuality();
  state.world.dispose();
  state.world = createWorld({ quality: state.quality, mode: 'ar', calibration });
  state.world.animator.enabled = state.anim;
  state.session.setContent(state.world.wrapper, QUALITY[state.quality]);
  refreshLabels();
};
$('ar-restart').onclick = async () => { await stopAR(); await startAR(); };
$('pv-back').onclick = () => { stopPreview(); show('start'); };
$('pv-anim').onclick = toggleAnim;
$('pv-quality').onclick = () => { nextQuality(); state.pv.mount(); refreshLabels(); };
$('pv-map').onclick = () => { state.mapVisible = !state.mapVisible; state.world.setMapVisible(state.mapVisible); refreshLabels(); };
$('pv-debug').onclick = () => { state.debug = !state.debug; state.world.setDebug(state.debug); refreshLabels(); };

show('start');
refreshLabels();
if (params.has('preview')) startPreview();

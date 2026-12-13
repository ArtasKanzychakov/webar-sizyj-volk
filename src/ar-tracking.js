// Обёртка над MindAR Image Tracking (интеграция с Three.js). Один Image Target — вся карта.
import * as THREE from 'three';
import { MindARThree } from 'mind-ar/dist/mindar-image-three.prod.js';

// На dev-сервере Vite отсутствующий файл отдаётся как index.html (200), поэтому смотрим ещё и тип.
export async function checkTarget(url) {
  try {
    const r = await fetch(url, { method: 'HEAD', cache: 'no-store' });
    return r.ok && !(r.headers.get('content-type') || '').includes('text/html');
  } catch {
    return false;
  }
}

export class ARSession {
  constructor({ container, targetUrl, onFound, onLost }) {
    Object.assign(this, { container, targetUrl, onFound, onLost, mindar: null, anchor: null, content: null });
  }

  applyQuality(q) {
    const r = this.mindar.renderer;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pixelRatio));
    r.shadowMap.enabled = q.shadows;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    window.dispatchEvent(new Event('resize')); // MindAR пересчитает размер буфера
  }

  async start(content, onFrame, quality) {
    this.mindar = new MindARThree({
      container: this.container,
      imageTargetSrc: this.targetUrl,
      uiLoading: 'no', uiScanning: 'no', uiError: 'no', // свой интерфейс
      maxTrack: 1, warmupTolerance: 5, missTolerance: 8,
    });
    const { renderer, scene, camera } = this.mindar;
    this.applyQuality(quality);
    this.anchor = this.mindar.addAnchor(0);
    this.anchor.onTargetFound = () => this.onFound?.();
    this.anchor.onTargetLost = () => this.onLost?.();
    this.content = content;
    this.anchor.group.add(content);
    await this.mindar.start();
    const clock = new THREE.Clock();
    renderer.setAnimationLoop(() => {
      onFrame(Math.min(clock.getDelta(), 0.1));
      renderer.render(scene, camera);
    });
  }

  setContent(content, quality) {
    this.anchor.group.remove(this.content);
    this.content = content;
    this.anchor.group.add(content);
    this.applyQuality(quality);
  }

  async stop() {
    const m = this.mindar;
    if (!m) return;
    this.mindar = null;
    try { m.renderer.setAnimationLoop(null); } catch { /* уже остановлен */ }
    try { await m.stop(); } catch (e) { console.warn('MindAR stop:', e); }
    try { m.renderer.dispose(); m.renderer.forceContextLoss(); } catch { /* контекст уже потерян */ }
    this.container.replaceChildren();
  }
}

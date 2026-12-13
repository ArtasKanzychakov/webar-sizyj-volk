// Все анимации обновляются из одного цикла рендеринга: animator.update(dt).
import { W, H, keepOutDistance, smoothstep } from './layout.js';

export function createAnimator({ uniforms, clouds = [], smoke = null, birds = [], rivers = [], fire = null, sun = null }) {
  let time = 0;
  const api = {
    enabled: true,
    update(dt) {
      if (!api.enabled) return;
      time += dt;
      uniforms.uTime.value = time;

      // Облака: плывут вдоль карты и тают над печатными надписями/маршрутами.
      for (const c of clouds) {
        c.x += c.speed * dt;
        if (c.x > W / 2 + 0.25) c.x = -W / 2 - 0.25;
        c.mesh.position.x = c.x;
        c.mesh.material.opacity = 0.1 + 0.8 * smoothstep(-0.03, 0.05, keepOutDistance(c.x, c.z));
      }

      // Дым из юрты.
      if (smoke) {
        smoke.puffs.forEach((p, i) => {
          const life = (time * 0.2 + i / smoke.puffs.length) % 1;
          p.position.set(smoke.origin.x + life * 0.02 + Math.sin(time + i) * 0.004, smoke.origin.y + life * 0.09, smoke.origin.z - life * 0.012);
          p.scale.setScalar(0.6 + life * 1.7);
          p.material.opacity = 0.55 * (1 - life) * smoothstep(0, 0.12, life);
        });
      }

      // Птицы летят по эллипсам; взмах — через масштаб по Y.
      for (const b of birds) {
        const a = b.phase + time * b.speed;
        const x = b.cx + Math.cos(a) * b.rx, z = b.cz + Math.sin(a) * b.rz;
        b.mesh.position.set(x, b.h + 0.012 * Math.sin(time * 0.8 + b.phase), z);
        const dir = Math.sign(b.speed);
        b.mesh.rotation.y = Math.atan2(-Math.sin(a) * b.rx * dir, Math.cos(a) * b.rz * dir);
        b.mesh.scale.y = Math.sin(time * 9 + b.phase * 3) * 0.9;
      }

      // Река: «переливается» цветом вершин.
      for (const r of rivers) r.update(time);

      // Костёр: мерцание языков пламени.
      if (fire) {
        fire.flames.forEach((f, i) => {
          const s = 1 + 0.18 * Math.sin(time * 11 + i * 1.7) + 0.1 * Math.sin(time * 23 + i);
          f.scale.set(1 + 0.08 * Math.sin(time * 9 + i), s, 1 + 0.08 * Math.cos(time * 8 + i));
          f.rotation.z = 0.08 * Math.sin(time * 7 + i * 2);
        });
        fire.glow.material.opacity = 0.18 + 0.08 * Math.sin(time * 13);
      }

      // Финальное солнце: медленная пульсация ореола.
      if (sun) sun.halo.material.opacity = 0.3 + 0.1 * Math.sin(time * 1.2);
    },
  };
  return api;
}

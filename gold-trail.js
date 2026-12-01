/* ============================================================
   성주희 · 반도체 FAB 33년 — 금빛 포인터 트레일
   2D 캔버스 오버레이(pointer-events:none) · 마우스/터치 이동 시
   금빛 미세 입자가 잔잔히 따라오며 서서히 사라집니다.
   prefers-reduced-motion: reduce 에서는 동작하지 않습니다.
   ============================================================ */
(function () {
  'use strict';

  const canvas = document.getElementById('gold-trail');
  if (!canvas) return;

  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) { canvas.remove(); return; }
  if (mq.matches) { canvas.remove(); return; }

  const COLORS = ['#f3c96b', '#ffe4a3', '#d4a24c'];

  let w = 0, h = 0, dpr = 1;
  let maxParts = 90;
  let parts = [];
  let raf = 0;
  let last = null;
  let lastMoveAt = 0;
  const sprites = [];

  function rgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  /* 금빛 입자 스프라이트를 한 번만 그려 두고 drawImage로 재사용 */
  function buildSprites() {
    COLORS.forEach(function (color) {
      const s = document.createElement('canvas');
      const S = 64;
      s.width = S; s.height = S;
      const c = s.getContext('2d');
      const g = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
      g.addColorStop(0, 'rgba(255,253,244,1)');
      g.addColorStop(0.2, rgba(color, 0.95));
      g.addColorStop(0.46, rgba(color, 0.4));
      g.addColorStop(0.75, rgba(color, 0.09));
      g.addColorStop(1, rgba(color, 0));
      c.fillStyle = g;
      c.beginPath();
      c.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2);
      c.fill();
      sprites.push(s);
    });
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    maxParts = w < 760 ? 56 : 110;
  }

  function addParticle(x, y, vx, vy) {
    if (parts.length >= maxParts) parts.shift();
    const angle = Math.random() * Math.PI * 2;
    const spread = 0.10 + Math.random() * 0.42;
    parts.push({
      x: x + (Math.random() - 0.5) * 7,
      y: y + (Math.random() - 0.5) * 7,
      vx: vx * 0.12 + Math.cos(angle) * spread,
      vy: vy * 0.12 + Math.sin(angle) * spread - 0.15,
      r: 1.1 + Math.random() * 2.2,
      life: 1,
      decay: 0.0056 + Math.random() * 0.0064,
      sprite: sprites[(Math.random() * sprites.length) | 0],
      tw: 0.7 + Math.random() * 1.1,
      phase: Math.random() * Math.PI * 2
    });
  }

  function tick(t) {
    raf = 0;
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';

    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy -= 0.005;
      p.vx *= 0.982;
      p.vy *= 0.982;
      p.life -= p.decay;

      if (p.life <= 0) { parts.splice(i, 1); continue; }

      const shimmer = 0.72 + 0.28 * Math.sin(t * 0.0016 * p.tw + p.phase);
      const alpha = Math.pow(p.life, 1.25) * shimmer * 1.05;
      const size = p.r * (1 + (1 - p.life) * 1.8) * 5.6;

      ctx.globalAlpha = alpha > 1 ? 1 : alpha;
      ctx.drawImage(p.sprite, p.x - size / 2, p.y - size / 2, size, size);
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    if (parts.length) {
      raf = requestAnimationFrame(tick);
    } else {
      ctx.clearRect(0, 0, w, h);
      last = null;
    }
  }

  function move(x, y) {
    const now = performance.now();
    if (now - lastMoveAt < 10 && last) return;   // 프레임당 생성량 제한
    lastMoveAt = now;

    if (last) {
      const dx = x - last.x;
      const dy = y - last.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 1.5) return;
      /* 빠르게 움직여도 끊기지 않게 경로를 나눠 배치 */
      const steps = Math.min(9, Math.max(1, Math.ceil(dist / 9)));
      for (let i = 1; i <= steps; i++) {
        addParticle(last.x + (dx * i) / steps, last.y + (dy * i) / steps, dx / steps, dy / steps);
      }
    } else {
      addParticle(x, y, 0, 0);
    }

    last = { x: x, y: y };
    if (!raf) raf = requestAnimationFrame(tick);
  }

  function onPointerMove(e) {
    if (e.pointerType === 'touch' && e.buttons === 0 && e.isPrimary === false) return;
    move(e.clientX, e.clientY);
  }

  function onLeave() { last = null; }

  function start() {
    resize();
    buildSprites();
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onLeave, { passive: true });
    window.addEventListener('blur', onLeave, { passive: true });
    window.addEventListener('resize', resize, { passive: true });
  }

  function stop() {
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerdown', onPointerMove);
    window.removeEventListener('pointerleave', onLeave);
    window.removeEventListener('blur', onLeave);
    window.removeEventListener('resize', resize);
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    parts = [];
    last = null;
    ctx.clearRect(0, 0, w, h);
  }

  start();

  /* 사용자가 도중에 동작 줄이기를 켜면 바로 정리 */
  const onMotionChange = function () {
    if (mq.matches) { stop(); canvas.remove(); }
  };
  if (mq.addEventListener) mq.addEventListener('change', onMotionChange);
  else if (mq.addListener) mq.addListener(onMotionChange);
})();

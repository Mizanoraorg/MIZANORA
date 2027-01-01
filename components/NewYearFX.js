'use client';
import { useEffect, useRef, useState } from 'react';
import { newYearState } from '@/lib/newyear';

// v62 — Happy New Year fireworks.
// ONE canvas, GPU-friendly 2D particles, NO libraries, NO network, NO DOM churn.
// Only mounts during 30 Dec – 3 Jan PKT; respects the visitor's FX switch, reduced motion,
// data-saver and weak devices; pauses when the tab is hidden or the page is being scrolled fast.
const COLORS = ['#F2C766', '#F29F05', '#FFFFFF', '#36D399', '#FF7A90', '#FFE9A8'];
const CELEBRATE = 'mz-newyear-celebrate';

export function celebrateNewYear() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CELEBRATE));
}

function allowed() {
  try {
    if (localStorage.getItem('mz_fx') === 'off') return false;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    const n = navigator;
    if (n.connection && (n.connection.saveData || /(^|-)2g$/.test(n.connection.effectiveType || ''))) return false;
    if ((n.hardwareConcurrency || 4) <= 2 || (n.deviceMemory || 4) <= 1) return false;
    return true;
  } catch { return true; }
}

export default function NewYearFX() {
  const canvas = useRef(null);
  const [on, setOn] = useState(false);

  useEffect(() => {
    const st = newYearState();
    if (!st.active || !allowed()) return undefined;
    setOn(true);
    const el = canvas.current;
    if (!el) return undefined;
    const ctx = el.getContext('2d', { alpha: true });
    if (!ctx) return undefined;

    let w = 0, h = 0, dpr = 1;
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = window.innerWidth;
      h = window.innerHeight;
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const mobile = w < 640;
    const particles = [];
    let raf = 0, timer = 0, hidden = false, scrolling = false, phase = st.phase;
    let lastFrame = 0;

    function burst(x, y, count) {
      const n = count || (mobile ? 22 : 36);
      const color = COLORS[(Math.random() * COLORS.length) | 0];
      for (let i = 0; i < n; i++) {
        const a = (Math.PI * 2 * i) / n + Math.random() * 0.25;
        const speed = (mobile ? 1.5 : 2.1) + Math.random() * (mobile ? 2.4 : 3.4);
        particles.push({
          x, y,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed - 0.5,
          life: 0,
          max: 48 + Math.random() * 34,
          size: 1.3 + Math.random() * 1.8,
          color: Math.random() < 0.78 ? color : COLORS[(Math.random() * COLORS.length) | 0],
        });
      }
      if (particles.length > (mobile ? 180 : 320)) particles.splice(0, particles.length - (mobile ? 180 : 320));
      start();
    }

    function firework() {
      if (hidden || scrolling || !newYearState().active) return;
      burst(w * (0.15 + Math.random() * 0.7), h * (0.12 + Math.random() * 0.42));
    }

    function tick(ts) {
      raf = 0;
      if (!lastFrame) lastFrame = ts;
      // Normalise to ~60fps so high-refresh phones don't burn extra CPU.
      if (ts - lastFrame < 14) { raf = requestAnimationFrame(tick); return; }
      lastFrame = ts;
      ctx.clearRect(0, 0, w, h);
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += 1;
        if (p.life >= p.max) { particles.splice(i, 1); continue; }
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.045; // gentle gravity
        p.vx *= 0.988;
        p.vy *= 0.988;
        const alpha = Math.max(0, 1 - p.life / p.max);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (particles.length) raf = requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, w, h);
    }

    function start() { if (!raf && !hidden) raf = requestAnimationFrame(tick); }

    function schedule() {
      clearTimeout(timer);
      if (hidden || !allowed()) return;
      const st2 = newYearState();
      if (!st2.active) { setOn(false); return; }
      if (phase === 'countdown' && st2.phase === 'celebrate') {
        phase = 'celebrate';
        // Midnight! A short celebratory volley (no continuous loop).
        for (let i = 0; i < (mobile ? 3 : 5); i++) setTimeout(() => burst(w * (0.18 + Math.random() * 0.64), h * (0.15 + Math.random() * 0.38), mobile ? 26 : 44), i * 420);
      }
      timer = setTimeout(() => { firework(); schedule(); }, phase === 'celebrate' ? 3400 + Math.random() * 2200 : 5200 + Math.random() * 3000);
    }

    const onCelebrate = () => {
      if (!allowed()) return;
      burst(w * 0.3, h * 0.28, mobile ? 26 : 46);
      setTimeout(() => burst(w * 0.72, h * 0.24, mobile ? 24 : 42), 260);
    };
    const onVis = () => {
      hidden = document.hidden;
      if (hidden) { clearTimeout(timer); if (raf) cancelAnimationFrame(raf); raf = 0; ctx.clearRect(0, 0, w, h); }
      else { lastFrame = 0; schedule(); }
    };
    const onScroll = () => {
      scrolling = true;
      clearTimeout(onScroll.t);
      onScroll.t = setTimeout(() => { scrolling = false; }, 220);
    };
    const onFx = (e) => {
      if (e.detail && e.detail.off === true) { setOn(false); clearTimeout(timer); if (raf) cancelAnimationFrame(raf); }
      else if (allowed()) { setOn(true); schedule(); }
    };

    window.addEventListener(CELEBRATE, onCelebrate);
    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('mz-fx', onFx);
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('visibilitychange', onVis);

    timer = setTimeout(() => { firework(); schedule(); }, phase === 'celebrate' ? 700 : 2200);

    return () => {
      clearTimeout(timer);
      if (raf) cancelAnimationFrame(raf);
      clearTimeout(onScroll.t);
      window.removeEventListener(CELEBRATE, onCelebrate);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mz-fx', onFx);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  if (!on) return null;
  return <canvas ref={canvas} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[38] h-full w-full" style={{ contain: 'strict' }} />;
}

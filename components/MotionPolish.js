'use client';
import { useEffect } from 'react';

// v66: smooth motion that stays fast on every device.
// 1) Adaptive performance: on reduced-motion, low-memory/low-core phones, slow connections or when
//    the visitor turned seasonal animation off, set <html data-mz-perf="lite"> so CSS switches off
//    decorative glows, shimmers and floating particles. Content and navigation are never hidden.
// 2) ONE global IntersectionObserver for [data-mz-stagger] rows (shelves, grids): reveals children
//    with a tiny 45ms stagger. Everything is visible without JavaScript — this is enhancement only.
export default function MotionPolish() {
  useEffect(() => {
    const root = document.documentElement;
    const reduced = () => Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const conn = typeof navigator !== 'undefined' ? (navigator.connection || {}) : {};
    const weak = (typeof navigator !== 'undefined')
      && ((navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2)
        || (navigator.deviceMemory && navigator.deviceMemory <= 2)
        || conn.saveData === true
        || /^(slow-2g|2g|3g)$/.test(String(conn.effectiveType || '')));
    const fxOff = () => { try { return localStorage.getItem('mz_fx') === 'off'; } catch (_) { return false; } };
    const apply = () => { if (reduced() || weak() || fxOff()) root.dataset.mzPerf = 'lite'; else delete root.dataset.mzPerf; };
    apply();
    window.addEventListener('mz-fx', apply);
    const mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    if (mq && mq.addEventListener) mq.addEventListener('change', apply);

    let io = null;
    if (typeof IntersectionObserver !== 'undefined' && !reduced() && root.dataset.mzPerf !== 'lite') {
      const rows = [];
      for (const el of document.querySelectorAll('[data-mz-stagger]:not([data-mz-in])')) {
        // Already on screen: leave it visible on first paint. Only arm below-the-fold rows.
        if (el.getBoundingClientRect().top > window.innerHeight * 0.95) {
          el.dataset.mzArm = '1';
          rows.push(el);
        }
      }
      if (rows.length) {
        io = new IntersectionObserver((entries) => {
          for (const e of entries) {
            if (!e.isIntersecting) continue;
            e.target.dataset.mzIn = '1';
            io.unobserve(e.target);
          }
        }, { threshold: 0.06, rootMargin: '0px 0px -4% 0px' });
        rows.forEach((el) => io.observe(el));
      }
    }
    return () => {
      window.removeEventListener('mz-fx', apply);
      if (mq && mq.removeEventListener) mq.removeEventListener('change', apply);
      if (io) io.disconnect();
    };
  }, []);
  return null;
}

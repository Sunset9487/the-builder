/* =====================================================================
 * RainFX — 輕量雨景（Canvas 2D）
 * ---------------------------------------------------------------------
 * 只畫細斜線，密度可調；關閉時淡出後停止繪製，不佔用效能。
 * 使用者若開啟「減少動態效果」，雨景不會啟動。
 * ===================================================================== */
(function () {
  'use strict';

  const reduceMotion = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  class RainFX {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.drops = [];
      this.alpha = 0;        // 目前透明度（用於淡入淡出）
      this.target = 0;       // 目標透明度
      this.intensity = 1;
      this.raf = 0;
      this.last = 0;
      this.ro = new ResizeObserver(() => this.resize());
      this.ro.observe(canvas);
    }

    resize() {
      const r = this.canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      this.w = Math.max(1, Math.round(r.width * dpr));
      this.h = Math.max(1, Math.round(r.height * dpr));
      this.canvas.width = this.w;
      this.canvas.height = this.h;
      this.seed();
    }

    seed() {
      const count = Math.round(260 * this.intensity * (this.w / 1600 + 0.2));
      this.drops = Array.from({ length: count }, () => this.makeDrop(true));
    }

    makeDrop(anywhere) {
      const depth = Math.random();               // 0 遠 ~ 1 近
      return {
        x: Math.random() * this.w * 1.2 - this.w * 0.1,
        y: anywhere ? Math.random() * this.h : -Math.random() * this.h * 0.3,
        len: (10 + depth * 26) * (this.h / 900),
        speed: (900 + depth * 1300) * (this.h / 900),
        a: 0.12 + depth * 0.28
      };
    }

    /** 開關雨景 */
    set(on, intensity = 1, instant = false) {
      if (reduceMotion) on = false;
      if (on && intensity !== this.intensity) {
        this.intensity = intensity;
        if (this.w) this.seed();
      }
      this.target = on ? 1 : 0;
      if (instant) this.alpha = this.target;
      if (this.target > 0 || this.alpha > 0) this.start();
      if (instant && !on) this.clear();
    }

    start() {
      if (this.raf) return;
      if (!this.w) this.resize();
      this.last = performance.now();
      const loop = (t) => {
        const dt = Math.min(0.05, (t - this.last) / 1000);
        this.last = t;
        this.alpha += (this.target - this.alpha) * Math.min(1, dt * 2.2);
        if (this.target === 0 && this.alpha < 0.01) {
          this.alpha = 0;
          this.clear();
          this.raf = 0;
          return;
        }
        this.draw(dt);
        this.raf = requestAnimationFrame(loop);
      };
      this.raf = requestAnimationFrame(loop);
    }

    clear() { this.ctx.clearRect(0, 0, this.w || 0, this.h || 0); }

    draw(dt) {
      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.w, this.h);
      ctx.lineWidth = Math.max(1, this.h / 900);
      ctx.lineCap = 'round';
      const slant = 0.16;
      for (const d of this.drops) {
        d.y += d.speed * dt;
        d.x -= d.speed * slant * dt;
        if (d.y - d.len > this.h || d.x < -40) Object.assign(d, this.makeDrop(false));
        ctx.strokeStyle = `rgba(196,190,255,${(d.a * this.alpha).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x + d.len * slant, d.y - d.len);
        ctx.stroke();
      }
    }
  }

  window.RainFX = RainFX;
})();

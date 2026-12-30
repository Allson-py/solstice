/* SOLSTICE — Juice & FX : trauma shake (temps réel), hit-stop unique, particules, ondes, textes, traces */
(function (global) {
  'use strict';

  const S = global.SOLSTICE;

  class FXManager {
    constructor() {
      this.trauma = 0;
      this.shakeStrength = 1.0; // option d'accessibilité 0 / 0.5 / 1
      this.reduceFlash = false;
      this.shakeTime = 0;
      this.shakeX = 0;
      this.shakeY = 0;
      this.shakeRot = 0;

      // Propriétaire unique du hit-stop (sécurisé sur chevauchement)
      this.hitStopTimer = 0;
      this.timeScale = 1.0;
      this.slowMoTimer = 0;

      // Flash plein écran (respecte WCAG 2.3.1 & reduceFlash)
      this.flashAlpha = 0;
      this.flashColor = '#fff6e5';
      this.flashCooldown = 0;

      // Zoom impulsionnel
      this.zoomImpulse = 0;

      // Pools
      this.particles = [];
      this.rings = [];
      this.texts = [];
      this.ghosts = [];
      this.bolts = [];

      // Calque persistant des traces de combat (cratères, brûlures, pétales)
      this.decalCanvas = null;
      this.decalCtx = null;
      this.decalSize = 1120;
    }

    initDecalLayer() {
      if (typeof document === 'undefined') return;
      if (!this.decalCanvas) {
        this.decalCanvas = document.createElement('canvas');
        this.decalCanvas.width = this.decalSize;
        this.decalCanvas.height = this.decalSize;
        this.decalCtx = this.decalCanvas.getContext('2d');
      }
      this.clearDecals();
    }

    clearDecals() {
      if (this.decalCtx) {
        this.decalCtx.clearRect(0, 0, this.decalSize, this.decalSize);
      }
    }

    reset() {
      this.trauma = 0;
      this.shakeX = 0;
      this.shakeY = 0;
      this.shakeRot = 0;
      this.hitStopTimer = 0;
      this.slowMoTimer = 0;
      this.timeScale = 1.0;
      this.flashAlpha = 0;
      this.flashCooldown = 0;
      this.zoomImpulse = 0;
      this.particles.length = 0;
      this.rings.length = 0;
      this.texts.length = 0;
      this.ghosts.length = 0;
      this.bolts.length = 0;
      this.clearDecals();
    }

    addTrauma(amount) {
      this.trauma = S.Math.clamp(this.trauma + Math.max(0, amount), 0, 1);
    }

    hitStop(duration) {
      if (duration <= 0) return;
      this.hitStopTimer = Math.max(this.hitStopTimer, duration);
    }

    slowMo(duration, scale = 0.35) {
      if (duration <= 0) return;
      this.slowMoTimer = Math.max(this.slowMoTimer, duration);
      this.timeScale = Math.min(this.timeScale, S.Math.clamp(scale, 0.1, 1.0));
    }

    flash(color, alpha = 0.25) {
      if (this.reduceFlash || this.flashCooldown > 0) return;
      this.flashColor = color;
      this.flashAlpha = Math.max(this.flashAlpha, Math.min(alpha, 0.42));
      this.flashCooldown = 0.34; // max ~3 flashs/s (WCAG 2.3.1)
    }

    pulseZoom(amount) {
      this.zoomImpulse = S.Math.clamp(this.zoomImpulse + amount, 0, 0.08);
    }

    // Renvoie le dt de simulation (mis à l'échelle par hit-stop / slow-mo)
    stepTime(realDt) {
      this.flashCooldown = Math.max(0, this.flashCooldown - realDt);
      this.flashAlpha = Math.max(0, this.flashAlpha - realDt * 2.2);
      this.zoomImpulse = Math.max(0, this.zoomImpulse - realDt * 0.28);

      // Tremblement toujours décroissant en TEMPS RÉEL (ne gèle jamais pendant le hit-stop)
      if (this.trauma > 0) {
        this.trauma = Math.max(0, this.trauma - realDt * 2.1);
        const s = this.trauma * this.trauma * this.shakeStrength;
        this.shakeTime += realDt * 38;
        this.shakeX = (Math.sin(this.shakeTime * 1.7) * 0.7 + Math.sin(this.shakeTime * 3.1) * 0.3) * 14 * s;
        this.shakeY = (Math.cos(this.shakeTime * 2.3) * 0.7 + Math.sin(this.shakeTime * 2.9) * 0.3) * 11 * s;
        this.shakeRot = Math.sin(this.shakeTime * 1.3) * 0.014 * s;
      } else {
        this.shakeX = 0;
        this.shakeY = 0;
        this.shakeRot = 0;
      }

      if (this.hitStopTimer > 0) {
        this.hitStopTimer = Math.max(0, this.hitStopTimer - realDt);
        return realDt * 0.04;
      }

      if (this.slowMoTimer > 0) {
        this.slowMoTimer = Math.max(0, this.slowMoTimer - realDt);
        if (this.slowMoTimer === 0) {
          this.timeScale = 1.0;
        }
        return realDt * this.timeScale;
      }

      this.timeScale = 1.0;
      return realDt;
    }

    burst(x, y, count, opts = {}) {
      const {
        color = '#ffbe4f',
        speedMin = 70,
        speedMax = 260,
        sizeMin = 2,
        sizeMax = 5,
        lifeMin = 0.18,
        lifeMax = 0.55,
        angle = 0,
        spread = Math.PI * 2,
        drag = 3.5,
        glow = true,
        shape = 'circle',
      } = opts;
      for (let i = 0; i < count; i++) {
        if (this.particles.length > 360) this.particles.shift();
        const a = angle + (Math.random() - 0.5) * spread;
        const spd = speedMin + Math.random() * (speedMax - speedMin);
        const life = lifeMin + Math.random() * (lifeMax - lifeMin);
        this.particles.push({
          x, y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          size: sizeMin + Math.random() * (sizeMax - sizeMin),
          life,
          maxLife: life,
          color,
          drag,
          glow,
          shape,
          rot: a,
        });
      }
    }

    ring(x, y, radiusStart, radiusEnd, color, lineWidth = 4, life = 0.3) {
      if (this.rings.length > 40) this.rings.shift();
      this.rings.push({
        x, y, r0: radiusStart, r1: radiusEnd, color, lw: lineWidth, life, maxLife: life,
      });
    }

    text(x, y, str, color = '#fff6e5', size = 16, life = 0.72) {
      if (this.texts.length > 48) this.texts.shift();
      this.texts.push({
        x: x + (Math.random() - 0.5) * 14,
        y: y - 10,
        vy: -56 - Math.random() * 20,
        str,
        color,
        size,
        life,
        maxLife: life,
      });
    }

    ghost(x, y, angle, color = '#ffbe4f', radius = 16, life = 0.22) {
      if (this.ghosts.length > 30) this.ghosts.shift();
      this.ghosts.push({ x, y, angle, color, radius, life, maxLife: life });
    }

    lightning(x1, y1, x2, y2, color = '#ffe08a', life = 0.22) {
      const pts = [{ x: x1, y: y1 }];
      const segs = 6;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      for (let i = 1; i < segs; i++) {
        const t = i / segs;
        const off = (Math.random() - 0.5) * 32;
        pts.push({ x: x1 + dx * t + nx * off, y: y1 + dy * t + ny * off });
      }
      pts.push({ x: x2, y: y2 });
      this.bolts.push({ pts, color, life, maxLife: life });
    }

    stampScorch(x, y, radius, color = 'rgba(20, 14, 18, 0.26)') {
      if (!this.decalCtx) return;
      const cx = this.decalSize / 2 + x;
      const cy = this.decalSize / 2 + y;
      const g = this.decalCtx.createRadialGradient(cx, cy, radius * 0.1, cx, cy, radius);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(20, 14, 18, 0)');
      this.decalCtx.fillStyle = g;
      this.decalCtx.beginPath();
      this.decalCtx.arc(cx, cy, radius, 0, Math.PI * 2);
      this.decalCtx.fill();
    }

    stampSlashMark(x, y, angle, len = 44) {
      if (!this.decalCtx) return;
      const cx = this.decalSize / 2 + x;
      const cy = this.decalSize / 2 + y;
      const ctx = this.decalCtx;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.strokeStyle = 'rgba(32, 22, 18, 0.18)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-len * 0.5, 0);
      ctx.lineTo(len * 0.5, 0);
      ctx.stroke();
      ctx.restore();
    }

    update(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        const damp = Math.exp(-p.drag * dt);
        p.vx *= damp;
        p.vy *= damp;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }

      for (let i = this.rings.length - 1; i >= 0; i--) {
        this.rings[i].life -= dt;
        if (this.rings[i].life <= 0) this.rings.splice(i, 1);
      }

      for (let i = this.texts.length - 1; i >= 0; i--) {
        const t = this.texts[i];
        t.life -= dt;
        if (t.life <= 0) {
          this.texts.splice(i, 1);
          continue;
        }
        t.y += t.vy * dt;
        t.vy *= Math.exp(-2.8 * dt);
      }

      for (let i = this.ghosts.length - 1; i >= 0; i--) {
        this.ghosts[i].life -= dt;
        if (this.ghosts[i].life <= 0) this.ghosts.splice(i, 1);
      }

      for (let i = this.bolts.length - 1; i >= 0; i--) {
        this.bolts[i].life -= dt;
        if (this.bolts[i].life <= 0) this.bolts.splice(i, 1);
      }
    }
  }

  S.FX = new FXManager();
})(typeof window !== 'undefined' ? window : globalThis);

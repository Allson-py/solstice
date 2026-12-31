/* SOLSTICE — Rendu 2D haute lisibilité (Observatoire crépusculaire, ombres portées, boss articulé) */
(function (global) {
  'use strict';

  const S = global.SOLSTICE;

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.width = 1280;
      this.height = 720;
      this.dpr = 1;
      this.camX = 0;
      this.camY = 0;
      this.baseScale = 1;
      this.resize();
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      this.width = Math.max(320, rect.width || global.innerWidth);
      this.height = Math.max(240, rect.height || global.innerHeight);
      this.dpr = Math.min(2, global.devicePixelRatio || 1);
      this.canvas.width = Math.round(this.width * this.dpr);
      this.canvas.height = Math.round(this.height * this.dpr);
      // Cadrage responsive : laisse de l'air pour le bandeau de vague en haut ET la barre de sorts en bas
      const minDim = Math.min(this.width, this.height);
      this.baseScale = S.Math.clamp(minDim / 1270, 0.36, 0.98);
    }

    screenToWorld(sx, sy) {
      const scale = this.baseScale * (1 + (S.FX ? S.FX.zoomImpulse : 0));
      return {
        x: (sx - this.width / 2) / scale + this.camX,
        y: (sy - this.height / 2) / scale + this.camY,
      };
    }

    updateCamera(sim, dt) {
      let tx = 0;
      let ty = 0;
      if (sim.mode === 'playing') {
        tx = sim.player.x * 0.22;
        ty = sim.player.y * 0.22;
      } else {
        tx = Math.cos(sim.time * 0.14) * 32;
        ty = Math.sin(sim.time * 0.14) * 20;
      }
      this.camX = S.Math.lerp(this.camX, tx, Math.min(1, dt * 5));
      this.camY = S.Math.lerp(this.camY, ty, Math.min(1, dt * 5));
    }

    render(sim, fx, world, uiState) {
      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;
      const ec = sim.eclipseAmount;
      const uni = sim.universe || S.universeForWave(sim.wave);
      const amb = sim.ambiance || S.ambianceForWave(sim.wave);

      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      // 1) Ciel de l'univers qui bascule vers l'ambiance du boss
      this._drawSky(ctx, w, h, ec, sim.time, uni, amb);

      // Caméra monde + trauma shake
      const zoom = this.baseScale * (1 + fx.zoomImpulse);
      ctx.save();
      ctx.translate(w / 2 + fx.shakeX, h / 2 + fx.shakeY);
      ctx.rotate(fx.shakeRot);
      ctx.scale(zoom, zoom);
      ctx.translate(-this.camX, -this.camY);

      // 2) Mer de nuages en parallaxe sous la plateforme
      this._drawClouds(ctx, world, ec, uni, amb);

      // 3) Décor de l'univers (cache offscreen ultra-rapide)
      const arena = world.getArenaCanvas(uni);
      if (arena) {
        const half = world.size / 2;
        ctx.drawImage(arena, -half, -half);
      }

      // 4) Anneaux d'astrolabe mobiles incrustés dans le sol
      this._drawAstrolabeRings(ctx, sim.astrolabeAngle, ec, sim.time, uni, amb);

      // 5) Ondulations aquatiques des 4 bassins astraux
      this._drawPoolRipples(ctx, world, sim.time, uni);

      // 6) Traces persistantes de combat
      if (fx.decalCanvas) {
        const dh = fx.decalSize / 2;
        ctx.drawImage(fx.decalCanvas, -dh, -dh);
      }

      // 7) Zones au sol (flammes du Phénix, cercles météores télégraphés)
      this._drawHazards(ctx, sim.hazards, sim.time);
      this._drawPickups(ctx, sim);
      this._drawPowerWorld(ctx, sim);

      // 8) Ondes de choc ennemies (anneaux à traverser en Élan !)
      this._drawShockwaves(ctx, sim.shockwaves);

      // 9) Télégraphes d'apparition
      for (const sq of sim.spawnQueue) {
        if (!sq.telegraphed) continue;
        const t = 1 - S.Math.clamp(sq.timer / 0.45, 0, 1);
        ctx.save();
        ctx.strokeStyle = sq.type === 'boss' ? ((sq.variant === 'eclipse' || sq.variant === 'final') ? '#e879f9' : '#ffbe4f') : '#ff6e3b';
        ctx.lineWidth = 3;
        ctx.globalAlpha = 0.8;
        ctx.beginPath();
        ctx.arc(sq.x, sq.y, 44 * (1 - t * 0.55), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 10) Fantômes d'Élan
      for (const g of fx.ghosts) {
        const a = g.life / g.maxLife;
        ctx.save();
        ctx.globalAlpha = a * 0.42;
        ctx.fillStyle = g.color;
        ctx.beginPath();
        ctx.arc(g.x, g.y, g.radius * (0.85 + (1 - a) * 0.25), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 11) Faisceaux d'horloge du Boss (télégraphe fin -> rayon ardent)
      for (const e of sim.enemies) {
        if (e.type === 'boss') this._drawBossBeams(ctx, e, sim.time);
      }

      // 12) Obélisques et leurs ombres portées directionnelles
      this._drawObelisks(ctx, world, ec, uni, amb);

      // 13) Entités triées par Y pour un chevauchement propre
      const actors = [];
      for (const e of sim.enemies) actors.push({ y: e.y, kind: 'enemy', ref: e });
      if (sim.mode !== 'title') actors.push({ y: sim.player.y, kind: 'player', ref: sim.player });
      else actors.push({ y: sim.player.y, kind: 'player', ref: sim.player });
      actors.sort((a, b) => a.y - b.y);

      for (const item of actors) {
        if (item.kind === 'player') this._drawPlayer(ctx, item.ref, sim);
        else this._drawEnemy(ctx, item.ref, sim.time);
      }

      // 14) Projectiles (avec cœur ivoire & halo très lisible + indice de parade proche)
      this._drawBullets(ctx, sim.bullets, sim.time, sim);

      // 15) Arcs d'épée, tourbillon & bouclier de parade du joueur
      this._drawPlayerArcs(ctx, sim.player, sim);

      // Marqueur discret de destination quand on maintient Clic G pour se déplacer
      if (uiState && uiState.movingToPointer && sim.mode === 'playing') {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 224, 130, 0.78)';
        ctx.lineWidth = 2;
        const r = 10 + Math.sin(sim.time * 12) * 3;
        ctx.beginPath();
        ctx.arc(uiState.moveX, uiState.moveY, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#fff3c4';
        ctx.beginPath();
        ctx.arc(uiState.moveX, uiState.moveY, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 16) Anneaux FX, éclairs dorés, particules
      this._drawFXRings(ctx, fx.rings);
      this._drawBolts(ctx, fx.bolts);
      this._drawParticles(ctx, fx.particles);

      // 17) Poussières / braises flottantes ambiantes
      this._drawMotes(ctx, world, ec, uni, amb);

      // 17b) Rayons volumétriques subtils venant de la source de l'univers (haut-gauche)
      this._drawSunShafts(ctx, ec, sim.time, uni, amb);

      // 18) Nombres & callouts flottants
      this._drawTexts(ctx, fx.texts);

      ctx.restore(); // Fin espace monde

      // 19) Teinte d'ambiance du boss & vignette cinématique
      if (ec > 0.05) {
        const tint = amb ? amb.tint : [120, 20, 26];
        const eg = ctx.createRadialGradient(w / 2, h / 2, h * 0.28, w / 2, h / 2, Math.max(w, h) * 0.72);
        eg.addColorStop(0, `rgba(${tint[0]}, ${tint[1]}, ${tint[2]}, 0)`);
        eg.addColorStop(1, `rgba(${tint[0]}, ${tint[1]}, ${tint[2]}, ${0.42 * ec})`);
        ctx.fillStyle = eg;
        ctx.fillRect(0, 0, w, h);
      }

      if (sim._isTimeFrozen()) {
        const fg = ctx.createRadialGradient(w / 2, h / 2, h * 0.25, w / 2, h / 2, Math.max(w, h) * 0.72);
        fg.addColorStop(0, 'rgba(192, 132, 252, 0.03)');
        fg.addColorStop(1, 'rgba(139, 92, 246, 0.28)');
        ctx.fillStyle = fg;
        ctx.fillRect(0, 0, w, h);
      }

      // Alerte visuelle douce lorsque les PV sont critiques (<= 25 %)
      if (sim.mode === 'playing' && sim.player.hp > 0 && sim.player.hp / sim.player.maxHp <= 0.25) {
        const pulse = 0.5 + 0.5 * Math.sin(sim.time * 5.2);
        const lowG = ctx.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, Math.max(w, h) * 0.72);
        lowG.addColorStop(0, 'rgba(200, 30, 30, 0)');
        lowG.addColorStop(1, `rgba(195, 38, 38, ${0.14 + pulse * 0.16})`);
        ctx.fillStyle = lowG;
        ctx.fillRect(0, 0, w, h);
      }

      const vig = ctx.createRadialGradient(w / 2, h / 2, h * 0.38, w / 2, h / 2, Math.max(w, h) * 0.78);
      vig.addColorStop(0, 'rgba(8, 10, 18, 0)');
      vig.addColorStop(1, 'rgba(6, 8, 16, 0.56)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);

      // 20) Flash d'impact doux (respecte reduceFlash)
      if (fx.flashAlpha > 0.005) {
        ctx.fillStyle = fx.flashColor;
        ctx.globalAlpha = fx.flashAlpha;
        ctx.fillRect(0, 0, w, h);
        ctx.globalAlpha = 1;
      }

      ctx.restore();
    }

    _blendRgb(a, b, t) {
      return [
        Math.round(S.Math.lerp(a[0], b[0], t)),
        Math.round(S.Math.lerp(a[1], b[1], t)),
        Math.round(S.Math.lerp(a[2], b[2], t)),
      ];
    }

    _rgbStr(c, alpha) {
      return alpha === undefined ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
    }

    _drawSky(ctx, w, h, ec, time, uni, amb) {
      const top = this._blendRgb(uni.sky.top, amb ? amb.skyTop : [32, 14, 28], ec);
      const mid = this._blendRgb(uni.sky.mid, amb ? amb.skyMid : [98, 34, 42], ec);
      const horizon = this._blendRgb(uni.sky.horizon, amb ? amb.skyHorizon : [150, 48, 42], ec);
      const sun = this._blendRgb(uni.sky.sun, amb ? amb.sun : [255, 110, 59], ec);

      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, this._rgbStr(top));
      g.addColorStop(0.55, this._rgbStr(mid));
      g.addColorStop(1, this._rgbStr(horizon));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      this._drawUniverseBackdrop(ctx, w, h, time, uni, ec, sun);

      // Halo solaire/éclipse lointain en haut à gauche
      const sx = w * 0.2;
      const sy = h * 0.16;
      const sunR = Math.min(w, h) * 0.22;
      const sg = ctx.createRadialGradient(sx, sy, 8, sx, sy, sunR);
      sg.addColorStop(0, this._rgbStr(sun, ec > 0.4 ? 0.38 : 0.32));
      sg.addColorStop(1, this._rgbStr(sun, 0));
      ctx.fillStyle = sg;
      ctx.fillRect(0, 0, w, h);

      if (ec > 0.25) {
        ctx.save();
        ctx.globalAlpha = S.Math.clamp((ec - 0.25) / 0.6, 0, 1);
        ctx.fillStyle = 'rgba(8, 6, 16, 0.88)';
        ctx.beginPath();
        ctx.arc(sx, sy, sunR * 0.28, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = this._rgbStr(sun, 0.75);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(sx, sy, sunR * 0.29, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Étoiles subtiles (densité propre à l'univers)
      const starCount = Math.round(28 * (uni.sky.stars || 1) + ec * 18);
      ctx.fillStyle = 'rgba(255, 246, 229, 0.45)';
      for (let i = 0; i < starCount; i++) {
        const px = ((i * 193) % 100) / 100 * w;
        const py = ((i * 97) % 58) / 100 * h;
        const tw = 0.4 + 0.6 * Math.sin(time * 1.8 + i);
        ctx.globalAlpha = tw * 0.55;
        ctx.fillRect(px, py, 2, 2);
      }
      ctx.globalAlpha = 1;
    }

    _drawUniverseBackdrop(ctx, w, h, time, uni, ec, sun) {
      ctx.save();
      ctx.globalAlpha = 0.22 + ec * 0.12;
      const accent = this._rgbStr(sun);
      ctx.strokeStyle = accent;
      ctx.fillStyle = accent;
      if (uni.decor === 'bloom') {
        for (let i = 0; i < 5; i++) {
          const x = (i / 4) * w;
          const sway = Math.sin(time * 0.35 + i) * 14;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x, h);
          ctx.quadraticCurveTo(x + sway, h * 0.62, x + sway * 1.6, h * 0.34);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(x + sway * 1.6, h * 0.34, 8 + (i % 2) * 4, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (uni.decor === 'crystal') {
        for (let i = 0; i < 9; i++) {
          const x = ((i * 157) % 100) / 100 * w;
          const hh = 70 + (i * 37) % 130;
          ctx.beginPath();
          ctx.moveTo(x - 26, h);
          ctx.lineTo(x, h - hh);
          ctx.lineTo(x + 26, h);
          ctx.closePath();
          ctx.fill();
        }
      } else if (uni.decor === 'gears') {
        for (let i = 0; i < 4; i++) {
          const x = (i / 3) * w;
          const y = h * 0.72 + Math.sin(i * 2.1) * 40;
          const rad = 60 + (i % 2) * 36;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(time * (i % 2 ? -0.08 : 0.06));
          ctx.lineWidth = 4;
          ctx.beginPath();
          for (let k = 0; k < 24; k++) {
            const a = (k / 24) * Math.PI * 2;
            const rr = k % 2 === 0 ? rad + 10 : rad;
            if (k === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
            else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
          }
          ctx.closePath();
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.restore();
    }

    _drawClouds(ctx, world, ec, uni, amb) {
      for (const c of world.clouds) {
        const cx = Math.cos(c.angle) * c.dist;
        const cy = Math.sin(c.angle) * c.dist * 0.85;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(c.angle * 0.2);
        const warm = ec > 0.5 && amb ? `${amb.shaft}${c.alpha})` : `${uni.cloud.warm}${c.alpha})`;
        ctx.fillStyle = c.warm ? warm : `${uni.cloud.cool}${c.alpha})`;
        ctx.beginPath();
        ctx.ellipse(0, 0, c.rx, c.ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    _drawAstrolabeRings(ctx, angle, ec, time, uni, amb) {
      const ringCol = this._blendRgb(uni.sky.sun, amb ? amb.sun : [255, 130, 75], ec);
      ctx.save();
      ctx.rotate(angle);
      ctx.strokeStyle = this._rgbStr(ringCol, 0.42 + Math.sin(time * 3) * 0.1);
      ctx.lineWidth = 3;
      ctx.setLineDash([28, 16]);
      ctx.beginPath();
      ctx.arc(0, 0, 220, 0, Math.PI * 2);
      ctx.stroke();

      ctx.rotate(-angle * 2.2);
      ctx.setLineDash([12, 24]);
      ctx.lineWidth = 2;
      ctx.strokeStyle = this._rgbStr(ringCol, 0.35);
      ctx.beginPath();
      ctx.arc(0, 0, 148, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    _drawPoolRipples(ctx, world, time, uni) {
      for (let i = 0; i < world.pools.length; i++) {
        const p = world.pools[i];
        const phase = (time * 0.45 + i * 0.3) % 1;
        ctx.save();
        ctx.strokeStyle = uni.pool.ring.replace(/[\d.]+\)$/, `${((1 - phase) * 0.38).toFixed(3)})`);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 10 + phase * (p.r - 12), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawObelisks(ctx, world, ec, uni, amb) {
      const gem = ec > 0.45 && amb
        ? `rgb(${amb.sun[0]},${amb.sun[1]},${amb.sun[2]})`
        : uni.obelisk.gem;
      for (const o of world.obelisks) {
        ctx.save();
        ctx.fillStyle = 'rgba(22, 14, 18, 0.34)';
        ctx.beginPath();
        ctx.ellipse(o.x + 22, o.y + 26, o.r * 1.15, o.r * 0.65, 0.65, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = uni.obelisk.base;
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r + 2, 0, Math.PI * 2);
        ctx.fill();

        const g = ctx.createLinearGradient(o.x - o.r, o.y - o.r, o.x + o.r, o.y + o.r);
        g.addColorStop(0, uni.obelisk.light);
        g.addColorStop(0.55, uni.obelisk.mid);
        g.addColorStop(1, uni.obelisk.dark);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(o.x, o.y - 3, o.r - 2, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = uni.floor.accent;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(o.x, o.y - 5, o.r * 0.56, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = gem;
        ctx.beginPath();
        ctx.arc(o.x, o.y - 5, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    _drawHazards(ctx, hazards, time) {
      for (const h of hazards) {
        if (h.type === 'fire') {
          const a = S.Math.clamp(h.life / h.maxLife, 0, 1);
          const g = ctx.createRadialGradient(h.x, h.y, 4, h.x, h.y, h.r);
          g.addColorStop(0, `rgba(255, 220, 110, ${0.58 * a})`);
          g.addColorStop(0.6, `rgba(255, 90, 30, ${0.42 * a})`);
          g.addColorStop(1, 'rgba(255, 60, 20, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
          ctx.fill();
        } else if (h.type === 'meteor') {
          const p = 1 - S.Math.clamp(h.life / h.maxLife, 0, 1);
          const col = h.friendly ? '#ffe082' : '#ff6e3b';
          ctx.save();
          ctx.fillStyle = h.friendly
            ? `rgba(255, 224, 130, ${0.14 + p * 0.28})`
            : `rgba(239, 68, 68, ${0.14 + p * 0.28})`;
          ctx.beginPath();
          ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = col;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
          ctx.stroke();

          // Cercle intérieur qui se remplit jusqu'à l'impact
          ctx.strokeStyle = h.friendly ? '#fff9db' : '#fff0a6';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(h.x, h.y, Math.max(4, h.r * p), 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        } else if (h.type === 'rift') {
          const a = S.Math.clamp(h.life / h.maxLife, 0, 1);
          ctx.save();
          ctx.translate(h.x, h.y);
          const g = ctx.createRadialGradient(0, 0, 4, 0, 0, h.r);
          g.addColorStop(0, `rgba(192, 132, 252, ${0.5 * a})`);
          g.addColorStop(0.7, `rgba(88, 28, 135, ${0.36 * a})`);
          g.addColorStop(1, 'rgba(88, 28, 135, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(0, 0, h.r, 0, Math.PI * 2);
          ctx.fill();

          ctx.rotate(time * 1.6);
          ctx.strokeStyle = `rgba(232, 121, 249, ${0.85 * a})`;
          ctx.lineWidth = 2.2;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.arc(0, 0, h.r * 0.82, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.strokeStyle = `rgba(240, 171, 252, ${0.6 * a})`;
          ctx.beginPath();
          for (let i = 0; i < 5; i++) {
            const ang = (i / 5) * Math.PI * 2;
            const px = Math.cos(ang) * h.r * 0.55;
            const py = Math.sin(ang) * h.r * 0.55;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    _drawPickups(ctx, sim) {
      for (const pk of sim.pickups || []) {
        const t = sim.time * 3 + pk.phase;
        const bob = Math.sin(t) * 3;
        const fade = pk.life === Infinity ? 1 : S.Math.clamp(pk.life / 1.2, 0.2, 1);
        const color = pk.type === 'power' ? pk.def.color : (pk.type === 'heal' ? '#5eead4' : pk.def.color);
        const label = pk.type === 'power' ? pk.def.icon : (pk.type === 'heal' ? '+' : pk.def.icon);
        ctx.save();
        ctx.translate(pk.x, pk.y + bob);
        ctx.globalAlpha = fade;

        if (pk.life !== Infinity) {
          const ratio = S.Math.clamp(pk.life / pk.maxLife, 0, 1);
          ctx.strokeStyle = color;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(0, 0, pk.r + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
          ctx.stroke();
        }
        const glow = ctx.createRadialGradient(0, 0, 3, 0, 0, pk.r * 2.4);
        glow.addColorStop(0, color);
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = fade * 0.32;
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, pk.r * 2.4, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = fade;
        ctx.fillStyle = 'rgba(14, 16, 30, 0.9)';
        ctx.beginPath();
        ctx.arc(0, 0, pk.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = pk.type === 'power' ? 3.5 : 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, pk.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.font = `800 ${pk.type === 'power' ? 18 : 16}px "Segoe UI", system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, 0, 1);
        ctx.restore();
      }
    }

    _drawPowerWorld(ctx, sim) {
      const pa = sim.powerActive;
      const p = sim.player;
      if (sim.chronoRun) {
        const path = sim.chronoRun.path;
        ctx.save();
        ctx.strokeStyle = '#d8b4fe';
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 6]);
        ctx.beginPath();
        path.forEach((pt, i) => { if (i === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y); });
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
      if (!pa) return;
      if (pa.id === 'chrono_line') {
        const pts = pa.waypoints;
        ctx.save();
        if (pts.length > 0) {
          ctx.strokeStyle = 'rgba(192, 132, 252, 0.72)';
          ctx.lineWidth = 2.5;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          pts.forEach((pt) => ctx.lineTo(pt.x, pt.y));
          ctx.stroke();
          ctx.setLineDash([]);
          pts.forEach((pt, i) => {
            ctx.fillStyle = 'rgba(168, 85, 247, 0.35)';
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 14, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#e9d5ff';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 10, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = '#fff';
            ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(i + 1), pt.x, pt.y);
          });
        }
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 42, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * S.Math.clamp(pa.timer / pa.max, 0, 1));
        ctx.stroke();
        ctx.restore();
      } else if (pa.id === 'solar_nova') {
        const pulse = 150 + Math.sin(sim.time * 14) * 8;
        ctx.save();
        const g = ctx.createRadialGradient(p.x, p.y, 20, p.x, p.y, pulse);
        g.addColorStop(0, 'rgba(255, 127, 84, 0.05)');
        g.addColorStop(0.8, 'rgba(255, 127, 84, 0.16)');
        g.addColorStop(1, 'rgba(255, 127, 84, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 159, 67, 0.65)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (pa.id === 'mirror_storm') {
        ctx.save();
        ctx.strokeStyle = 'rgba(94, 234, 212, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 92, 0, Math.PI * 2);
        ctx.stroke();
        for (let k = 0; k < 4; k++) {
          const a = pa.orbitAngle + k * Math.PI / 2;
          const bx = p.x + Math.cos(a) * 92;
          const by = p.y + Math.sin(a) * 92;
          ctx.save();
          ctx.translate(bx, by);
          ctx.rotate(a + Math.PI / 2);
          ctx.fillStyle = '#5eead4';
          ctx.beginPath();
          ctx.moveTo(0, -15);
          ctx.lineTo(8, 8);
          ctx.lineTo(0, 4);
          ctx.lineTo(-8, 8);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }
    }

    _drawShockwaves(ctx, waves) {
      for (const sw of waves) {
        const a = 1 - sw.r / sw.maxR;
        ctx.save();
        ctx.strokeStyle = sw.color;
        ctx.globalAlpha = Math.max(0.25, a * 0.95);
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#fff7e6';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawPlayer(ctx, p, sim) {
      const P = S.PALETTE;

      // Cape fluide (ruban derrière le héros)
      if (p.trail && p.trail.length > 1) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let i = 0; i < p.trail.length - 1; i++) {
          const t = 1 - i / p.trail.length;
          ctx.strokeStyle = i % 2 === 0 ? P.heroCloak : P.heroCloakDark;
          ctx.lineWidth = 17 * t + 3;
          ctx.beginPath();
          ctx.moveTo(p.trail[i].x, p.trail[i].y);
          ctx.lineTo(p.trail[i + 1].x, p.trail[i + 1].y);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Ombre portée au sol
      ctx.fillStyle = 'rgba(18, 12, 16, 0.35)';
      ctx.beginPath();
      ctx.ellipse(p.x + 5, p.y + 11, p.r * 1.05, p.r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();

      // Aura de bouclier stellaire
      if (p.shield > 0) {
        ctx.save();
        ctx.strokeStyle = '#2dd4bf';
        ctx.lineWidth = 2.5;
        ctx.globalAlpha = 0.68 + Math.sin(sim.time * 5) * 0.2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r + 9, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.scale(p.squashX, p.squashY);

      const blink = p.hurtTimer > 0 && Math.floor(p.hurtTimer * 24) % 2 === 0;
      const bodyColor = blink ? '#ff8a80' : P.heroArmor;

      // Épée solaire tenue sur le côté
      ctx.save();
      ctx.rotate(p.attackTimer > 0 ? 1.1 : -0.6);
      ctx.fillStyle = '#5c3b1e';
      ctx.fillRect(6, 10, 12, 4);
      ctx.fillStyle = '#ffd984';
      ctx.beginPath();
      ctx.moveTo(16, 9);
      ctx.lineTo(42, 12);
      ctx.lineTo(16, 15);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Épaulières cramoisies & or
      ctx.fillStyle = P.heroCloak;
      ctx.beginPath();
      ctx.arc(-2, -10, 9, 0, Math.PI * 2);
      ctx.arc(-2, 10, 9, 0, Math.PI * 2);
      ctx.fill();

      // Torse / casque ivoire
      ctx.fillStyle = bodyColor;
      ctx.strokeStyle = '#2b1e16';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, p.r * 0.86, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Cimier solaire doré indiquant clairement l'orientation
      ctx.fillStyle = P.gold;
      ctx.beginPath();
      ctx.moveTo(p.r * 0.95, 0);
      ctx.lineTo(2, -7);
      ctx.lineTo(5, 0);
      ctx.lineTo(2, 7);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    _drawPlayerArcs(ctx, p, sim) {
      // Arc de frappe d'épée
      if (p.slashVisTimer > 0) {
        const t = p.slashVisTimer / 0.18;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.slashAngle);

        const isThird = p.slashStep === 2;
        const rOuter = p.slashRange;
        const rInner = rOuter * 0.42;
        ctx.globalAlpha = t * 0.92;
        ctx.fillStyle = isThird ? '#fff2b2' : '#ffbe4f';
        ctx.beginPath();
        ctx.arc(0, 0, rOuter, -p.slashArc * 0.5, p.slashArc * 0.5);
        ctx.arc(0, 0, rInner, p.slashArc * 0.5, -p.slashArc * 0.5, true);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#fff9eb';
        ctx.lineWidth = isThird ? 4.5 : 3;
        ctx.beginPath();
        ctx.arc(0, 0, rOuter - 2, -p.slashArc * 0.48, p.slashArc * 0.48);
        ctx.stroke();
        ctx.restore();
      }

      // Tourbillon d'Airain (Q)
      if (p.whirlVisTimer > 0) {
        const t = p.whirlVisTimer / 0.34;
        const rad = S.PLAYER.WHIRL_RADIUS * (sim.hasRelic('solar_lance') ? 1.18 : 1);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate((1 - t) * 9.5);
        ctx.globalAlpha = t * 0.92;
        ctx.strokeStyle = '#5eead4';
        ctx.lineWidth = 10 * t + 2;
        ctx.beginPath();
        ctx.arc(0, 0, rad * (0.65 + (1 - t) * 0.35), 0, Math.PI * 1.45);
        ctx.stroke();
        ctx.strokeStyle = '#ffe082';
        ctx.lineWidth = 5 * t + 1;
        ctx.beginPath();
        ctx.arc(0, 0, rad * (0.55 + (1 - t) * 0.4), Math.PI, Math.PI * 2.35);
        ctx.stroke();
        ctx.restore();
      }

      // Bouclier de Parade doré (ultra visible !)
      if (p.parryTimer > 0) {
        const pr = S.PLAYER.PARRY_RADIUS * (sim.hasRelic('golden_hourglass') ? 1.15 : 1);
        ctx.save();
        ctx.translate(p.x, p.y);
        const pulse = 0.85 + Math.sin(sim.time * 40) * 0.15;
        ctx.fillStyle = p.parryPerfect ? 'rgba(255, 224, 130, 0.28)' : 'rgba(45, 212, 191, 0.18)';
        ctx.beginPath();
        ctx.arc(0, 0, pr, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = p.parryPerfect ? '#fff2b2' : '#ffbe4f';
        ctx.lineWidth = 4 * pulse;
        ctx.beginPath();
        ctx.arc(0, 0, pr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawBossBeams(ctx, e, time) {
      if (e.sweepTelegraph <= 0 && !e.sweepActive) return;
      const beamCount = (e.variant === 'final' && e.phase === 3) ? 3 : (e.phase >= 2 ? 2 : 1);
      for (let i = 0; i < beamCount; i++) {
        const a = e.clockAngle + i * (Math.PI * 2 / beamCount);
        const ex = e.x + Math.cos(a) * 560;
        const ey = e.y + Math.sin(a) * 560;
        ctx.save();
        if (e.sweepTelegraph > 0) {
          ctx.strokeStyle = (e.variant === 'eclipse' || e.variant === 'final') ? 'rgba(232, 121, 249, 0.75)' : 'rgba(255, 210, 128, 0.72)';
          ctx.lineWidth = 2.5;
          ctx.setLineDash([12, 10]);
          ctx.beginPath();
          ctx.moveTo(e.x, e.y);
          ctx.lineTo(ex, ey);
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          ctx.strokeStyle = (e.variant === 'eclipse' || e.variant === 'final') ? 'rgba(192, 132, 252, 0.5)' : 'rgba(255, 110, 59, 0.45)';
          ctx.lineWidth = 24 + Math.sin(time * 35) * 4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(e.x, e.y);
          ctx.lineTo(ex, ey);
          ctx.stroke();

          ctx.strokeStyle = (e.variant === 'eclipse' || e.variant === 'final') ? '#f5d0fe' : '#fff3c4';
          ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.moveTo(e.x, e.y);
          ctx.lineTo(ex, ey);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    _drawEnemy(ctx, e, time) {
      // Télégraphe de charge pour Sentinelle / Faucheur
      if (e.state === 'telegraph' && (e.type === 'sentinel' || e.type === 'reaper' || e.type === 'warden')) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 88, 56, 0.85)';
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 6]);
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + e.lungeDirX * 190, e.y + e.lungeDirY * 190);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Télégraphe de frappe sismique pour Colosse
      if (e.state === 'telegraph' && e.type === 'colossus') {
        ctx.save();
        const prog = 1 - S.Math.clamp(e.stateTimer / 0.82, 0, 1);
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r + 36 + prog * 45, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Ombre portée
      ctx.fillStyle = 'rgba(18, 12, 16, 0.34)';
      ctx.beginPath();
      ctx.ellipse(e.x + 6, e.y + e.r * 0.65, e.r * 1.05, e.r * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(e.x, e.y);

      const fill = e.hitFlash > 0 ? '#fff6e5' : (e.stagger > 0 ? '#cbd5e1' : null);

      if (e.type === 'boss') {
        this._drawBossBody(ctx, e, time, fill);
      } else if (e.type === 'sentinel') {
        ctx.rotate(e.angle);
        // Bouclier / épaulières de laiton pour une silhouette de chevalier automate
        ctx.fillStyle = '#c89b55';
        ctx.beginPath();
        ctx.arc(0, -e.r * 0.72, 6.5, 0, Math.PI * 2);
        ctx.arc(0, e.r * 0.72, 6.5, 0, Math.PI * 2);
        ctx.fill();
        // Lance profilée à pointe brillante
        ctx.fillStyle = '#8b5e34';
        ctx.fillRect(4, -2.5, e.r + 8, 5);
        ctx.fillStyle = '#ffe5a3';
        ctx.beginPath();
        ctx.moveTo(e.r + 10, -5.5);
        ctx.lineTo(e.r + 24, 0);
        ctx.lineTo(e.r + 10, 5.5);
        ctx.closePath();
        ctx.fill();
        // Halo subtil pour contraster même sur les bassins turquoise sombres
        ctx.strokeStyle = 'rgba(255, 240, 200, 0.25)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(0, 0, e.r + 1, 0, Math.PI * 2);
        ctx.stroke();
        // Corps principal
        ctx.fillStyle = fill || '#33241c';
        ctx.strokeStyle = '#f3d085';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, e.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Visière ardente
        ctx.fillStyle = '#ff5238';
        ctx.beginPath();
        ctx.roundRect(4, -6, 8, 12, 3);
        ctx.fill();
        ctx.fillStyle = '#ffd1b8';
        ctx.fillRect(6, -3, 3, 6);
      } else if (e.type === 'crossbow') {
        ctx.rotate(e.angle);
        ctx.fillStyle = fill || '#134e4a';
        ctx.strokeStyle = '#2dd4bf';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(e.r + 6, 0);
        ctx.lineTo(-e.r, -e.r * 0.85);
        ctx.lineTo(-e.r * 0.4, 0);
        ctx.lineTo(-e.r, e.r * 0.85);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#99f6e4';
        ctx.beginPath();
        ctx.arc(2, 0, 5, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'reaper') {
        ctx.rotate(e.angle);
        const flap = Math.sin(time * 16 + e.id) * 0.25;
        ctx.fillStyle = fill || '#2b1c26';
        ctx.strokeStyle = '#ff9f43';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(e.r + 8, 0);
        ctx.lineTo(-e.r * 0.7, -e.r * (1.25 + flap));
        ctx.lineTo(-e.r * 0.35, 0);
        ctx.lineTo(-e.r * 0.7, e.r * (1.25 + flap));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffbe4f';
        ctx.beginPath();
        ctx.arc(4, 0, 5, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'colossus') {
        ctx.fillStyle = fill || '#26212e';
        ctx.strokeStyle = '#c89b55';
        ctx.lineWidth = 4;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
          const px = Math.cos(a) * e.r;
          const py = Math.sin(a) * e.r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(0, 0, 11, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'priest') {
        ctx.save();
        ctx.rotate(time * 1.4);
        ctx.strokeStyle = '#e879f9';
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, e.r + 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        ctx.fillStyle = fill || '#3b1d4a';
        ctx.strokeStyle = '#f0abfc';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, e.r * 0.85, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fff0f6';
        ctx.beginPath();
        ctx.arc(0, 0, 6, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'warden') {
        ctx.save();
        ctx.rotate(e.shieldAngle !== undefined ? e.shieldAngle : e.angle);
        // Bandeau de bouclier frontal — les coups de face sont bloqués
        const shieldUp = e.stagger <= 0;
        ctx.strokeStyle = shieldUp ? '#f3d085' : 'rgba(203, 213, 225, 0.45)';
        ctx.lineWidth = shieldUp ? 7 : 3;
        ctx.beginPath();
        ctx.arc(0, 0, e.r + 6, -1.0, 1.0);
        ctx.stroke();
        if (shieldUp) {
          ctx.strokeStyle = 'rgba(255, 240, 190, 0.65)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, e.r + 11, -0.85, 0.85);
          ctx.stroke();
        }
        ctx.restore();

        ctx.fillStyle = fill || '#3a2a1e';
        ctx.strokeStyle = '#f3d085';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, e.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffbe4f';
        ctx.beginPath();
        ctx.arc(0, 0, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#33241c';
        ctx.beginPath();
        ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'hexer') {
        ctx.save();
        ctx.rotate(-time * 1.8);
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const px = Math.cos(a) * (e.r + 7);
          const py = Math.sin(a) * (e.r + 7);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = fill || '#2d1745';
        ctx.strokeStyle = '#e879f9';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(0, -e.r);
        ctx.lineTo(e.r * 0.86, 0);
        ctx.lineTo(0, e.r);
        ctx.lineTo(-e.r * 0.86, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f5d0fe';
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Étoile d'étourdissement au-dessus de la tête
      if (e.stagger > 0) {
        ctx.fillStyle = '#ffbe4f';
        ctx.font = 'bold 14px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('✦ BRISÉ', 0, -e.r - 14);
      }

      ctx.restore();

      // Mini barre de vie pour les ennemis normaux blessés
      if (e.type !== 'boss' && e.hp < e.maxHp) {
        const bw = Math.max(30, e.r * 1.8);
        const bx = e.x - bw / 2;
        const by = e.y - e.r - 10;
        ctx.fillStyle = 'rgba(10, 12, 22, 0.82)';
        ctx.fillRect(bx, by, bw, 5);
        ctx.fillStyle = e.color;
        ctx.fillRect(bx, by, bw * S.Math.clamp(e.hp / e.maxHp, 0, 1), 5);
      }
    }

    _drawBossBody(ctx, e, time, flashFill) {
      const eclipse = e.variant === 'eclipse' || e.variant === 'final';
      // Grand anneau engrenage d'horlogerie
      ctx.save();
      ctx.rotate(time * (e.phase === 3 ? 0.9 : 0.45));
      ctx.strokeStyle = eclipse
        ? (e.phase === 3 ? '#f0abfc' : '#c084fc')
        : (e.phase === 3 ? '#ff6e3b' : '#e4b767');
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, e.r + 12, 0, Math.PI * 2);
      ctx.stroke();

      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.fillStyle = eclipse ? '#e879f9' : '#f3d085';
        ctx.save();
        ctx.rotate(a);
        ctx.fillRect(e.r + 8, -4, 14, 8);
        ctx.restore();
      }
      ctx.restore();

      // Corps en obsidienne & laiton / éclipse
      ctx.fillStyle = flashFill || (eclipse ? '#1a1029' : '#241928');
      ctx.strokeStyle = eclipse ? '#e879f9' : '#ffbe4f';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, e.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Cadran intérieur
      ctx.strokeStyle = eclipse ? 'rgba(240, 171, 252, 0.6)' : 'rgba(255, 224, 130, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, e.r * 0.65, 0, Math.PI * 2);
      ctx.stroke();

      // Aiguilles rotatives
      ctx.save();
      ctx.rotate(e.clockAngle);
      ctx.fillStyle = eclipse ? '#f5d0fe' : '#fff0a6';
      ctx.fillRect(-10, -4, e.r + 6, 8);
      ctx.restore();

      // Cœur solaire / cœur d'éclipse pulsant
      const pulse = 1 + Math.sin(time * (4 + e.phase * 2)) * 0.14;
      const cg = ctx.createRadialGradient(0, 0, 2, 0, 0, 22 * pulse);
      cg.addColorStop(0, '#fff9db');
      cg.addColorStop(0.5, eclipse ? (e.phase === 3 ? '#a855f7' : '#e879f9') : (e.phase === 3 ? '#ff4d2e' : '#ffbe4f'));
      cg.addColorStop(1, eclipse ? 'rgba(192, 132, 252, 0)' : 'rgba(255, 110, 59, 0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, 24 * pulse, 0, Math.PI * 2);
      ctx.fill();
    }

    _drawBullets(ctx, bullets, time, sim) {
      const parryR = S.PLAYER.PARRY_RADIUS * (sim && sim.hasRelic('golden_hourglass') ? 1.15 : 1);
      for (const b of bullets) {
        ctx.save();
        ctx.translate(b.x, b.y);

        // Cercle subtil d'opportunité de parade quand un projectile ennemi entre à portée !
        if (!b.friendly && sim && sim.mode === 'playing') {
          const d = S.Math.dist(b.x, b.y, sim.player.x, sim.player.y);
          if (d <= parryR + b.r + 18) {
            ctx.strokeStyle = 'rgba(255, 224, 130, 0.72)';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.arc(0, 0, b.r + 7 + Math.sin(time * 28) * 1.5, 0, Math.PI * 2);
            ctx.stroke();
          }
        }

        // Contour sombre discret pour contraster parfaitement sur le marbre clair
        ctx.fillStyle = 'rgba(15, 12, 22, 0.55)';
        ctx.beginPath();
        ctx.arc(0, 0, b.r + 3.2, 0, Math.PI * 2);
        ctx.fill();

        if (b.keyOrb) {
          // Orbe-clé doré renvoyable — scintille pour inviter à la PARADE !
          ctx.rotate(time * 5);
          ctx.fillStyle = '#ffbe4f';
          ctx.beginPath();
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2;
            const rr = i % 2 === 0 ? b.r + 6 : b.r * 0.72;
            if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
            else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
          }
          ctx.closePath();
          ctx.fill();
        } else if (b.lance) {
          ctx.rotate(Math.atan2(b.vy, b.vx));
          ctx.fillStyle = '#ffbe4f';
          ctx.beginPath();
          ctx.moveTo(26, 0);
          ctx.lineTo(-10, -8);
          ctx.lineTo(-22, 0);
          ctx.lineTo(-10, 8);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#fff9eb';
          ctx.beginPath();
          ctx.moveTo(20, 0);
          ctx.lineTo(-8, -3.5);
          ctx.lineTo(-8, 3.5);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
          continue;
        } else if (b.wave) {
          ctx.rotate(Math.atan2(b.vy, b.vx));
          ctx.strokeStyle = b.color;
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.arc(-8, 0, b.r + 6, -0.9, 0.9);
          ctx.stroke();
          ctx.restore();
          continue;
        } else {
          ctx.fillStyle = b.color;
          ctx.beginPath();
          ctx.arc(0, 0, b.r + 1.2, 0, Math.PI * 2);
          ctx.fill();
        }

        // Cœur ivoire éclatant
        ctx.fillStyle = '#fff9eb';
        ctx.beginPath();
        ctx.arc(0, 0, b.r * 0.52, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    _drawFXRings(ctx, rings) {
      for (const r of rings) {
        const t = 1 - r.life / r.maxLife;
        const rad = S.Math.lerp(r.r0, r.r1, S.Math.easeOutCubic(t));
        ctx.save();
        ctx.strokeStyle = r.color;
        ctx.globalAlpha = (1 - t) * 0.9;
        ctx.lineWidth = Math.max(1, r.lw * (1 - t * 0.65));
        ctx.beginPath();
        ctx.arc(r.x, r.y, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawBolts(ctx, bolts) {
      for (const b of bolts) {
        const a = b.life / b.maxLife;
        ctx.save();
        ctx.strokeStyle = b.color;
        ctx.globalAlpha = a;
        ctx.lineWidth = 4;
        ctx.beginPath();
        b.pts.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawParticles(ctx, particles) {
      for (const p of particles) {
        const a = S.Math.clamp(p.life / p.maxLife, 0, 1);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.8, p.size * a), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    _drawMotes(ctx, world, ec, uni, amb) {
      const primary = ec > 0.5 && amb ? amb.shaft : uni.motes.a;
      const secondary = uni.motes.b;
      for (const m of world.motes) {
        const a = (0.28 + Math.sin(m.phase) * 0.22) * (m.gold ? 1 : 0.75);
        ctx.fillStyle = m.gold
          ? primary.replace(/[\d.]+\)$/, `${a.toFixed(3)})`)
          : secondary;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _drawSunShafts(ctx, ec, time, uni, amb) {
      ctx.save();
      ctx.rotate(-0.62);
      const alphaBase = ec > 0.5 ? 0.042 : 0.055;
      const color = ec > 0.5 && amb ? amb.shaftRGB.join(',') : uni.sky.sun.join(',');
      for (let i = 0; i < 3; i++) {
        const x = -280 + i * 240 + Math.sin(time * 0.18 + i) * 24;
        const g = ctx.createLinearGradient(x, -620, x, 620);
        g.addColorStop(0, `rgba(${color}, 0)`);
        g.addColorStop(0.35, `rgba(${color}, ${alphaBase})`);
        g.addColorStop(0.7, `rgba(${color}, ${alphaBase * 0.4})`);
        g.addColorStop(1, `rgba(${color}, 0)`);
        ctx.fillStyle = g;
        ctx.fillRect(x, -620, 92 + i * 20, 1240);
      }
      ctx.restore();
    }

    _drawTexts(ctx, texts) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const t of texts) {
        const a = S.Math.clamp(t.life / (t.maxLife * 0.65), 0, 1);
        ctx.globalAlpha = a;
        ctx.font = `800 ${t.size}px "Segoe UI", system-ui, sans-serif`;
        ctx.strokeStyle = 'rgba(12, 10, 18, 0.85)';
        ctx.lineWidth = 4;
        ctx.strokeText(t.str, t.x, t.y);
        ctx.fillStyle = t.color;
        ctx.fillText(t.str, t.x, t.y);
      }
      ctx.restore();
    }
  }

  S.Renderer = Renderer;
})(typeof window !== 'undefined' ? window : globalThis);

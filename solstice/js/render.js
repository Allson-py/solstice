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
      // Personnages légèrement agrandis (davantage au doigt) : les collisions ne changent pas
      this.vis = this.touchUi ? 1.8 : 1.6;
      const minDim = Math.min(this.width, this.height);
      this.baseScale = S.Math.clamp(minDim / 1270, 0.36, 0.98);
      // Portrait tactile : remonte l'arène pour dégager le joystick et les boutons
      this.centerY = this.height / 2 - (this.touchUi && this.height > this.width ? this.height * 0.07 : 0);
    }

    screenToWorld(sx, sy) {
      const scale = this.baseScale * (1 + (S.FX ? S.FX.zoomImpulse : 0));
      return {
        x: (sx - this.width / 2) / scale + this.camX,
        y: (sy - this.centerY) / scale + this.camY,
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

      if (sim.mode === 'title') {
        // Scène contemplative : une image sur deux suffit et ménage la batterie
        const key = `${w}x${h}`;
        this._titleTick = this._titleKey === key ? this._titleTick + 1 : 0;
        this._titleKey = key;
        if (this._titleTick % 2 === 0) this._drawTitle(ctx, w, h, sim.time);
        ctx.restore();
        return;
      }
      this._titleKey = null;

      // 1) Ciel de l'univers qui bascule vers l'ambiance du boss
      // (peint avec les nuages sur un calque à part, rafraîchi une image sur quatre : tout y bouge lentement)
      const sky = this._skyLayer(w, h, uni, () => {
        const sc = this._sky.ctx;
        this._drawSky(sc, w, h, ec, sim.time, uni, amb);
        sc.save();
        sc.translate(w / 2, this.centerY);
        sc.scale(this.baseScale, this.baseScale);
        sc.translate(-this.camX, -this.camY);
        this._drawClouds(sc, world, ec, uni, amb);
        sc.restore();
      });
      ctx.drawImage(sky, 0, 0, w, h);

      // Caméra monde + trauma shake
      const zoom = this.baseScale * (1 + fx.zoomImpulse);
      ctx.save();
      ctx.translate(w / 2 + fx.shakeX, this.centerY + fx.shakeY);
      ctx.rotate(fx.shakeRot);
      ctx.scale(zoom, zoom);
      ctx.translate(-this.camX, -this.camY);

      // 2-3) Décor de l'univers (cache offscreen ultra-rapide)
      const arena = world.getArenaCanvas(uni);
      if (arena) {
        const half = world.size / 2;
        ctx.drawImage(arena, -half, -half, world.size, world.size);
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
        ctx.strokeStyle = sq.type === 'boss' ? S.BOSSES[sq.variant].color : (sq.champion ? '#ffd984' : '#ff6e3b');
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
        // Silhouette étirée du Gardien
        ctx.translate(g.x, g.y);
        ctx.rotate(g.angle);
        ctx.scale(this.vis, this.vis);
        ctx.beginPath();
        ctx.ellipse(-2, 0, g.radius * 0.6, g.radius * 1.05, 0, 0, Math.PI * 2);
        ctx.ellipse(-g.radius * 0.9, 0, g.radius * 1.2, g.radius * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 11) Faisceaux d'horloge du Boss (télégraphe fin -> rayon ardent)
      for (const e of sim.enemies) {
        if (e.type === 'boss') this._drawBossBeams(ctx, e, sim.time);
      }

      // 12-13) Obélisques et entités triés par Y pour un chevauchement propre
      const actors = [];
      for (const e of sim.enemies) actors.push({ y: e.y, kind: 'enemy', ref: e });
      for (const o of world.obelisks) actors.push({ y: o.y, kind: 'obelisk', ref: o });
      actors.push({ y: sim.player.y, kind: 'player', ref: sim.player });
      actors.sort((a, b) => a.y - b.y);

      for (const item of actors) {
        if (item.kind === 'player') S.drawHero(ctx, item.ref, sim, this.vis);
        else if (item.kind === 'obelisk') this._drawObelisk(ctx, item.ref, ec, uni, amb, sim.time);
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

      // Vagues dans le noir : la lumière ne vient plus que du Gardien
      if (sim.dark && sim.mode !== 'title') {
        const p = sim.player;
        const lr = 330 + Math.sin(sim.time * 1.3) * 14;
        const ng = ctx.createRadialGradient(p.x, p.y, 60, p.x, p.y, lr);
        ng.addColorStop(0, 'rgba(4, 3, 12, 0)');
        ng.addColorStop(0.55, 'rgba(4, 3, 12, 0.35)');
        ng.addColorStop(1, 'rgba(4, 3, 12, 0.86)');
        ctx.fillStyle = ng;
        ctx.fillRect(p.x - 3000, p.y - 3000, 6000, 6000);
      }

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

      // Le doute resserre lentement le champ de vision
      if (sim.doubt > 0 && sim.mode !== 'title') {
        const k = Math.min(1, sim.doubt / 9);
        const breath = 0.9 + Math.sin(sim.time * 0.8) * 0.1;
        const dg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * (0.52 - k * 0.08), w / 2, h / 2, Math.max(w, h) * 0.7);
        dg.addColorStop(0, 'rgba(6, 4, 14, 0)');
        dg.addColorStop(1, `rgba(6, 4, 14, ${0.62 * k * breath})`);
        ctx.fillStyle = dg;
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

    _skyLayer(w, h, uni, paintSky) {
      if (!this._sky) {
        const canvas = document.createElement('canvas');
        this._sky = { canvas, ctx: canvas.getContext('2d'), tick: 0, uni: null };
      }
      const L = this._sky;
      if (L.canvas.width !== Math.round(w) || L.canvas.height !== Math.round(h)) {
        L.canvas.width = Math.round(w);
        L.canvas.height = Math.round(h);
        L.tick = 0;
      }
      if (L.uni !== uni) { L.uni = uni; L.tick = 0; }
      if (L.tick++ % 4 === 0) paintSky();
      return L.canvas;
    }

    // Couronne de l'éclipse : fins rayons irréguliers, précalculés une seule fois
    _coronaSprite() {
      if (this._corona) return this._corona;
      const c = document.createElement('canvas');
      c.width = c.height = 512;
      const g = c.getContext('2d');
      const rng = S.Math.createRng(4242);
      g.translate(256, 256);
      for (let i = 0; i < 150; i++) {
        const len = 120 + Math.pow(rng(), 2.2) * 132;
        const half = 2 + rng() * 7;
        g.save();
        g.rotate(rng() * Math.PI * 2);
        const lg = g.createLinearGradient(70, 0, len, 0);
        lg.addColorStop(0, 'rgba(255, 244, 214, 0.34)');
        lg.addColorStop(1, 'rgba(255, 244, 214, 0)');
        g.fillStyle = lg;
        g.beginPath();
        g.moveTo(70, -half);
        g.lineTo(len, 0);
        g.lineTo(70, half);
        g.closePath();
        g.fill();
        g.restore();
      }
      this._corona = c;
      return c;
    }

    // `amount` : 0 = soleil libre, 1 = éclipse totale (la lune glisse devant le disque)
    _drawEclipse(ctx, x, y, R, sun, amount, time) {
      const col = this._rgbStr(sun);
      ctx.save();
      S.glow(ctx, x, y, R * 5.2, col, 0.4);
      S.glow(ctx, x, y, R * 2.6, col, 0.6);
      const corona = this._coronaSprite();
      for (const dir of [1, -1]) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(time * 0.02 * dir + dir);
        const k = R / 82 * (1 + Math.sin(time * 0.7 + dir) * 0.03);
        ctx.scale(k, k);
        ctx.globalAlpha = 0.35 + amount * 0.55;
        ctx.drawImage(corona, -256, -256);
        ctx.restore();
      }
      const disc = ctx.createRadialGradient(x, y, R * 0.2, x, y, R);
      disc.addColorStop(0, '#fffaf0');
      disc.addColorStop(0.75, '#fff0cf');
      disc.addColorStop(1, col);
      ctx.fillStyle = disc;
      ctx.beginPath();
      ctx.arc(x, y, R, 0, Math.PI * 2);
      ctx.fill();

      const off = (1 - S.Math.clamp(amount, 0, 1)) * R * 1.25;
      ctx.beginPath();
      ctx.arc(x, y, R * 1.02, 0, Math.PI * 2);
      ctx.clip();
      const mx = x + off;
      const my = y - off * 0.45;
      const moon = ctx.createRadialGradient(mx - R * 0.3, my + R * 0.3, R * 0.1, mx, my, R);
      moon.addColorStop(0, '#1d1629');
      moon.addColorStop(1, '#0a0713');
      ctx.fillStyle = moon;
      ctx.beginPath();
      ctx.arc(mx, my, R * 0.965, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Nuage vaporeux teinté, mis en cache par couleur
    _cloudSprite(prefix) {
      this._clouds = this._clouds || new Map();
      if (this._clouds.has(prefix)) return this._clouds.get(prefix);
      const c = document.createElement('canvas');
      c.width = 320;
      c.height = 160;
      const g = c.getContext('2d');
      const rng = S.Math.createRng(90210);
      for (let i = 0; i < 34; i++) {
        const t = rng();
        const x = 60 + t * 200;
        const y = 84 + (rng() - 0.5) * 60 * Math.sin(t * Math.PI);
        const r = 20 + rng() * 40 * Math.sin(t * Math.PI);
        const rg = g.createRadialGradient(x, y, 0, x, y, r);
        rg.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
        rg.addColorStop(1, 'rgba(255, 255, 255, 0)');
        g.fillStyle = rg;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = `${prefix}1)`;
      g.fillRect(0, 0, 320, 160);
      this._clouds.set(prefix, c);
      return c;
    }

    _drawStars(ctx, w, h, count, time, bottom = 0.85) {
      ctx.save();
      for (let i = 0; i < count; i++) {
        const px = ((i * 0.61803) % 1) * w;
        const py = ((i * 0.41421 + (i % 7) * 0.13) % 1) * h * bottom;
        const big = i % 11 === 0;
        ctx.globalAlpha = (0.35 + 0.35 * Math.sin(time * (0.8 + (i % 5) * 0.3) + i)) * (big ? 1 : 0.75);
        if (big) {
          S.glow(ctx, px, py, 7, '#fff6e5', 0.9);
          ctx.fillStyle = '#fff';
          ctx.fillRect(px - 4, py - 0.4, 8, 0.8);
          ctx.fillRect(px - 0.4, py - 4, 0.8, 8);
        } else {
          ctx.fillStyle = i % 4 ? '#fff6e5' : '#cfe0ff';
          const s = 0.8 + (i % 3) * 0.5;
          ctx.fillRect(px, py, s, s);
        }
      }
      ctx.restore();
    }

    _drawSky(ctx, w, h, ec, time, uni, amb) {
      const top = this._blendRgb(uni.sky.top, amb ? amb.skyTop : [32, 14, 28], ec);
      const mid = this._blendRgb(uni.sky.mid, amb ? amb.skyMid : [98, 34, 42], ec);
      const horizon = this._blendRgb(uni.sky.horizon, amb ? amb.skyHorizon : [150, 48, 42], ec);
      // Couleur discrète (et non interpolée) pour que les lueurs restent en cache
      const sun = ec > 0.5 && amb ? amb.sun : uni.sky.sun;

      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, this._rgbStr(top));
      g.addColorStop(0.55, this._rgbStr(mid));
      g.addColorStop(1, this._rgbStr(horizon));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Nébuleuses lointaines
      const m = Math.max(w, h);
      S.glow(ctx, w * 0.86, h * 0.3, m * 0.42, this._rgbStr(uni.sky.sun), 0.13);
      S.glow(ctx, w * 0.62, h * 0.05, m * 0.3, '#8fa8ff', 0.09);
      S.glow(ctx, w * 0.1, h * 0.9, m * 0.45, this._rgbStr(sun), 0.14);

      this._drawStars(ctx, w, h, Math.round(70 * (uni.sky.stars || 1)), time);
      this._drawEclipse(ctx, w * 0.17, h * 0.24, Math.min(w, h) * 0.075, sun, ec, time);
      this._drawUniverseBackdrop(ctx, w, h, time, uni, ec, sun);
    }

    _drawUniverseBackdrop(ctx, w, h, time, uni, ec, sun) {
      const accent = this._rgbStr(sun);
      const dark = this._rgbStr(uni.sky.top);
      ctx.save();
      ctx.translate(-this.camX * 0.12, -this.camY * 0.08 + 10);
      ctx.lineJoin = 'round';
      if (uni.decor === 'sun_dial') {
        // Flèches et coupoles d'observatoires au loin
        for (let i = 0; i < 9; i++) {
          const x = (i / 8) * w * 1.1 - w * 0.05;
          const hh = h * (0.14 + ((i * 37) % 10) / 60);
          const rw = 20 + (i % 3) * 12;
          ctx.globalAlpha = 0.6;
          ctx.fillStyle = dark;
          ctx.beginPath();
          ctx.moveTo(x - rw, h + 20);
          ctx.lineTo(x - rw, h - hh);
          ctx.arc(x, h - hh, rw, Math.PI, 0);
          ctx.lineTo(x + rw, h + 20);
          ctx.closePath();
          ctx.fill();
          ctx.fillRect(x - 1, h - hh - rw - 24, 2, 26);
          ctx.globalAlpha = 0.4;
          ctx.strokeStyle = accent;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(x, h - hh, rw, Math.PI, Math.PI * 1.6);
          ctx.stroke();
          ctx.globalAlpha = 0.55 + Math.sin(time * 1.4 + i) * 0.2;
          S.glow(ctx, x, h - hh + 14, 9, accent, 1);
        }
      } else if (uni.decor === 'bloom') {
        for (let i = 0; i < 10; i++) {
          const x = (i / 9) * w;
          const sway = Math.sin(time * 0.45 + i) * 12;
          const topY = h * (0.62 + ((i * 29) % 10) / 40);
          ctx.globalAlpha = 0.5;
          ctx.strokeStyle = dark;
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(x, h + 20);
          ctx.quadraticCurveTo(x - sway, h * 0.86, x + sway, topY);
          ctx.stroke();
          ctx.globalAlpha = 0.75;
          S.glow(ctx, x + sway, topY, 34, i % 2 ? '#f0abfc' : accent, 0.5);
          ctx.fillStyle = i % 2 ? '#f0abfc' : accent;
          for (let k = 0; k < 6; k++) {
            ctx.save();
            ctx.translate(x + sway, topY);
            ctx.rotate((k / 6) * Math.PI * 2 + time * 0.1);
            ctx.globalAlpha = 0.4;
            ctx.beginPath();
            ctx.ellipse(9, 0, 8, 3.6, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      } else if (uni.decor === 'crystal') {
        for (let i = 0; i < 13; i++) {
          const x = ((i * 0.0797 * 1.02) % 1) * w * 1.05;
          const hh = h * (0.12 + ((i * 47) % 13) / 48);
          const cw = 18 + (i % 4) * 9;
          const lean = ((i % 5) - 2) * 9;
          ctx.globalAlpha = 0.55;
          ctx.fillStyle = this._rgbStr(uni.sky.horizon);
          ctx.beginPath();
          ctx.moveTo(x - cw, h + 20); ctx.lineTo(x - cw * 0.7 + lean, h - hh * 0.8); ctx.lineTo(x + lean, h - hh); ctx.lineTo(x, h + 20);
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = dark;
          ctx.beginPath();
          ctx.moveTo(x + cw, h + 20); ctx.lineTo(x + cw * 0.7 + lean, h - hh * 0.75); ctx.lineTo(x + lean, h - hh); ctx.lineTo(x, h + 20);
          ctx.closePath(); ctx.fill();
          ctx.globalAlpha = 0.45 + Math.sin(time + i * 1.7) * 0.2;
          ctx.strokeStyle = accent;
          ctx.lineWidth = 1.3;
          ctx.beginPath(); ctx.moveTo(x + lean, h - hh); ctx.lineTo(x, h + 20); ctx.stroke();
        }
      } else if (uni.decor === 'gears') {
        for (let i = 0; i < 6; i++) {
          const x = (i / 5) * w;
          const y = h * (0.8 + (i % 2) * 0.13);
          const rad = (74 + (i % 3) * 30) * S.Math.clamp(Math.min(w, h * 1.3) / 1000, 0.42, 1);
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(time * (i % 2 ? -0.08 : 0.06));
          ctx.beginPath();
          for (let k = 0; k < 64; k++) {
            const a = (k / 64) * Math.PI * 2;
            const rr = k % 4 < 2 ? rad * 1.13 : rad;
            if (k === 0) ctx.moveTo(rr, 0); else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
          }
          ctx.closePath();
          for (let k = 0; k < 5; k++) {
            const a = (k / 5) * Math.PI * 2;
            const hx = Math.cos(a) * rad * 0.58;
            const hy = Math.sin(a) * rad * 0.58;
            ctx.moveTo(hx + rad * 0.2, hy);
            ctx.arc(hx, hy, rad * 0.2, 0, Math.PI * 2, true);
          }
          ctx.globalAlpha = 0.6;
          ctx.fillStyle = dark;
          ctx.fill('evenodd');
          ctx.globalAlpha = 0.28;
          ctx.strokeStyle = accent;
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.restore();
    }

    _drawClouds(ctx, world, ec, uni, amb) {
      const warm = ec > 0.5 && amb ? amb.shaft : uni.cloud.warm;
      ctx.save();
      for (const c of world.clouds) {
        const cx = Math.cos(c.angle) * c.dist;
        const cy = Math.sin(c.angle) * c.dist * 0.85;
        ctx.globalAlpha = Math.min(0.6, c.alpha * 3.4);
        ctx.drawImage(this._cloudSprite(c.warm ? warm : uni.cloud.cool), cx - c.rx * 1.5, cy - c.ry * 2, c.rx * 3, c.ry * 4);
      }
      ctx.restore();
    }

    _drawAstrolabeRings(ctx, angle, ec, time, uni, amb) {
      const ringCol = this._blendRgb(uni.sky.sun, amb ? amb.sun : [255, 130, 75], ec);
      ctx.save();
      ctx.rotate(angle);
      ctx.strokeStyle = this._rgbStr(ringCol, 0.5 + Math.sin(time * 3) * 0.1);
      ctx.lineWidth = 2.4;
      ctx.setLineDash([54, 15]);
      ctx.beginPath();
      ctx.arc(0, 0, 220, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = this._rgbStr(ringCol, 0.75);
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(233, 0); ctx.lineTo(220, -6); ctx.lineTo(207, 0); ctx.lineTo(220, 6);
        ctx.closePath();
        ctx.fill();
      }
      ctx.rotate(-angle * 2.2);
      ctx.setLineDash([3, 12]);
      ctx.lineWidth = 5;
      ctx.strokeStyle = this._rgbStr(ringCol, 0.35);
      ctx.beginPath();
      ctx.arc(0, 0, 160, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    _drawPoolRipples(ctx, world, time, uni) {
      for (let i = 0; i < world.pools.length; i++) {
        const p = world.pools[i];
        ctx.save();
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r - 2, 0, Math.PI * 2);
        ctx.clip();
        S.glow(ctx, p.x - 14 + Math.sin(time * 0.7 + i) * 8, p.y - 16, p.r * 0.95, uni.pool.inner, 0.6);
        // Reflets ondulants
        ctx.strokeStyle = uni.pool.ring;
        ctx.lineCap = 'round';
        for (let k = 0; k < 6; k++) {
          const yy = p.y - p.r * 0.7 + k * p.r * 0.28;
          const drift = Math.sin(time * 0.9 + k * 1.7 + i) * 12;
          const len = 10 + ((k * 13) % 17);
          ctx.globalAlpha = 0.22 + 0.2 * Math.sin(time * 1.6 + k * 2.1);
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(p.x + drift - len, yy);
          ctx.quadraticCurveTo(p.x + drift, yy - 4, p.x + drift + len, yy);
          ctx.stroke();
        }
        for (const off of [0, 0.5]) {
          const phase = (time * 0.35 + i * 0.3 + off) % 1;
          ctx.globalAlpha = (1 - phase) * 0.55;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 4 + phase * p.r, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    _drawObelisk(ctx, o, ec, uni, amb, time) {
      const OB = uni.obelisk;
      const gem = ec > 0.45 && amb ? this._rgbStr(amb.sun) : OB.gem;
      const poly = (pts, fill) => {
        ctx.beginPath();
        for (let i = 0; i < pts.length; i += 2) {
          if (i === 0) ctx.moveTo(pts[0], pts[1]); else ctx.lineTo(pts[i], pts[i + 1]);
        }
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
      };
      ctx.save();
      ctx.translate(o.x, o.y);
      // Ombre allongée au sol
      ctx.beginPath();
      ctx.moveTo(-14, 16); ctx.lineTo(56, 54); ctx.lineTo(66, 40); ctx.lineTo(20, -10);
      ctx.closePath();
      ctx.fillStyle = 'rgba(20, 12, 20, 0.28)';
      ctx.fill();
      // Socle à deux marches
      for (const [r, dy] of [[o.r + 2, 5], [o.r - 5, -2]]) {
        ctx.fillStyle = OB.base;
        ctx.beginPath(); ctx.ellipse(0, dy + 5, r, r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
        const g = ctx.createLinearGradient(-r, -r, r, r);
        g.addColorStop(0, OB.light); g.addColorStop(0.55, OB.mid); g.addColorStop(1, OB.dark);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(0, dy, r, r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = uni.floor.accent; ctx.lineWidth = 1.4; ctx.stroke();
      }
      // Fût : face éclairée à gauche, face sombre à droite
      poly([-12, -2, -8, -44, 1, -44, 1, 5], OB.light);
      poly([1, 5, 1, -44, 8, -44, 13, -3], OB.dark);
      poly([-12, -2, -10.4, -18, 1, -13, 1, 5], 'rgba(60, 30, 20, 0.16)');
      poly([-8, -44, 0, -57, 1, -44], '#fff3d0');
      poly([1, -44, 0, -57, 8, -44], OB.mid);
      // Runes incandescentes
      ctx.strokeStyle = gem;
      ctx.lineWidth = 1.6;
      ctx.globalAlpha = 0.65 + Math.sin(time * 2 + o.angle) * 0.25;
      ctx.beginPath();
      ctx.moveTo(-5.500, -37); ctx.lineTo(-3, -32); ctx.lineTo(-6, -27); ctx.moveTo(-6.500, -21); ctx.lineTo(-3, -18); ctx.lineTo(-6.500, -12);
      ctx.stroke();
      ctx.globalAlpha = 1;
      // Gemme en lévitation
      const gy = -69 + Math.sin(time * 1.8 + o.angle) * 3;
      S.glow(ctx, 0, gy, 26, gem, 0.75);
      poly([0, gy - 9, 6, gy, 0, gy + 9, -6, gy], gem);
      poly([0, gy - 9, 0, gy + 9, -6, gy], 'rgba(255, 255, 255, 0.5)');
      ctx.restore();
    }

    _drawShockwaves(ctx, waves) {
      for (const sw of waves) {
        const a = Math.max(0.25, (1 - sw.r / sw.maxR) * 0.95);
        ctx.save();
        ctx.strokeStyle = sw.color;
        for (const [lw, al] of [[26, 0.18], [15, 0.35], [7, 1]]) {
          ctx.globalAlpha = a * al;
          ctx.lineWidth = lw;
          ctx.beginPath();
          ctx.arc(sw.x, sw.y, Math.max(1, sw.r - (lw > 7 ? lw * 0.3 : 0)), 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = a;
        ctx.strokeStyle = '#fff7e6';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawPlayerArcs(ctx, p, sim) {
      const TAU = Math.PI * 2;
      // Croissant de frappe : effilé aux deux bouts, lumineux sur son bord extérieur
      if (p.slashVisTimer > 0) {
        const t = S.Math.clamp(p.slashVisTimer / 0.18, 0, 1);
        const third = p.slashStep === 2;
        const R = p.slashRange;
        const half = p.slashArc * 0.5;
        const crescent = (inner) => {
          ctx.beginPath();
          ctx.arc(0, 0, R, -half, half);
          for (let i = 0; i <= 14; i++) {
            const a = half - (i / 14) * half * 2;
            const k = Math.cos((a / half) * Math.PI * 0.5);
            const r = R - (R - inner) * k;
            ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
          }
          ctx.closePath();
        };
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.slashAngle);
        const g = ctx.createRadialGradient(0, 0, R * 0.4, 0, 0, R);
        g.addColorStop(0, 'rgba(255, 150, 50, 0)');
        g.addColorStop(0.55, third ? 'rgba(255, 190, 80, 0.75)' : 'rgba(255, 160, 60, 0.6)');
        g.addColorStop(1, third ? '#fffbe8' : '#ffe39a');
        ctx.globalAlpha = Math.min(1, t * 1.3);
        ctx.fillStyle = g;
        crescent(R * 0.42);
        ctx.fill();
        ctx.fillStyle = '#fffdf2';
        crescent(R * (third ? 0.86 : 0.91));
        ctx.fill();
        ctx.restore();
      }

      // Tourbillon d'Airain : deux traînées qui s'effilent
      if (p.whirlVisTimer > 0) {
        const t = p.whirlVisTimer / 0.34;
        const rad = S.PLAYER.WHIRL_RADIUS * (sim.hasRelic('solar_lance') ? 1.18 : 1);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate((1 - t) * 9.5);
        ctx.lineCap = 'round';
        for (const [start, color, r] of [[0, '#5eead4', rad * (0.7 + (1 - t) * 0.3)], [Math.PI, '#ffe082', rad * (0.55 + (1 - t) * 0.4)]]) {
          ctx.strokeStyle = color;
          for (let i = 0; i < 12; i++) {
            const u = i / 12;
            ctx.globalAlpha = t * u;
            ctx.lineWidth = 2 + u * 13 * t;
            ctx.beginPath();
            ctx.arc(0, 0, r, start + u * 2.8, start + u * 2.8 + 0.26);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // Bouclier de Parade : dôme facetté
      if (p.parryTimer > 0) {
        const pr = S.PLAYER.PARRY_RADIUS * (sim.hasRelic('golden_hourglass') ? 1.15 : 1);
        const perfect = p.parryPerfect;
        const col = perfect ? '#ffe082' : '#5eead4';
        ctx.save();
        ctx.translate(p.x, p.y);
        const g = ctx.createRadialGradient(0, 0, pr * 0.45, 0, 0, pr);
        g.addColorStop(0, 'rgba(255, 255, 255, 0)');
        g.addColorStop(1, perfect ? 'rgba(255, 214, 110, 0.5)' : 'rgba(45, 212, 191, 0.38)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, pr, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = perfect ? '#fff6d0' : '#d5fff6';
        ctx.lineWidth = 3.4;
        ctx.stroke();
        ctx.rotate(sim.time * 3);
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.6;
        ctx.globalAlpha = 0.7;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU;
          const b = ((i + 1) / 6) * TAU;
          ctx.moveTo(Math.cos(a) * pr, Math.sin(a) * pr);
          ctx.lineTo(Math.cos(b) * pr, Math.sin(b) * pr);
          ctx.moveTo(Math.cos(a) * pr, Math.sin(a) * pr);
          ctx.lineTo(Math.cos(a) * pr * 0.72, Math.sin(a) * pr * 0.72);
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawBossBeams(ctx, e, time) {
      if (e.sweepTelegraph <= 0 && !e.sweepActive) return;
      const ecl = e.variant === 'eclipse' || e.variant === 'prisme';
      const beamCount = S.bossBeamCount(e);
      for (let i = 0; i < beamCount; i++) {
        const a = e.clockAngle + (i / beamCount) * Math.PI * 2;
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(a);
        ctx.lineCap = 'round';
        const line = (color, lw) => {
          ctx.strokeStyle = color;
          ctx.lineWidth = lw;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(560, 0);
          ctx.stroke();
        };
        if (e.sweepTelegraph > 0) {
          line(ecl ? 'rgba(232, 121, 249, 0.16)' : 'rgba(255, 150, 70, 0.16)', 22);
          ctx.setLineDash([14, 10]);
          ctx.lineDashOffset = -time * 90;
          line(ecl ? 'rgba(245, 190, 255, 0.95)' : 'rgba(255, 225, 150, 0.95)', 2.6);
        } else {
          const f = Math.sin(time * 35) * 3;
          line(ecl ? 'rgba(168, 85, 247, 0.22)' : 'rgba(255, 90, 40, 0.22)', 46 + f);
          line(ecl ? 'rgba(217, 100, 250, 0.55)' : 'rgba(255, 130, 60, 0.6)', 25 + f);
          line(ecl ? '#fdeaff' : '#fff6d2', 9);
          S.glow(ctx, 556, 0, 60, ecl ? '#e879f9' : '#ff8a3d', 0.9);
        }
        ctx.restore();
      }
    }

    _drawEnemy(ctx, e, time) {
      const vis = e.type === 'boss' ? 1 : this.vis;
      const vr = e.r * vis;

      // Télégraphe de charge : couloir fléché
      if (e.state === 'telegraph' && (e.type === 'sentinel' || e.type === 'reaper' || e.type === 'warden')) {
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(Math.atan2(e.lungeDirY, e.lungeDirX));
        const g = ctx.createLinearGradient(0, 0, 200, 0);
        g.addColorStop(0, 'rgba(255, 70, 40, 0.42)');
        g.addColorStop(1, 'rgba(255, 70, 40, 0.04)');
        ctx.fillStyle = g;
        ctx.fillRect(0, -vr * 0.75, 200, vr * 1.5);
        ctx.strokeStyle = 'rgba(255, 98, 62, 0.95)';
        ctx.lineWidth = 3.4;
        ctx.lineJoin = 'round';
        const slide = (time * 130) % 42;
        for (let x = vr + 6 + slide; x < 196; x += 42) {
          ctx.globalAlpha = 1 - x / 215;
          ctx.beginPath();
          ctx.moveTo(x, -9); ctx.lineTo(x + 10, 0); ctx.lineTo(x, 9);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Télégraphe de frappe sismique pour Colosse
      if (e.state === 'telegraph' && e.type === 'colossus') {
        ctx.save();
        const prog = 1 - S.Math.clamp(e.stateTimer / 0.82, 0, 1);
        const rr = e.r + 36 + prog * 45;
        const g = ctx.createRadialGradient(e.x, e.y, e.r, e.x, e.y, rr);
        g.addColorStop(0, 'rgba(239, 68, 68, 0)');
        g.addColorStop(1, `rgba(239, 68, 68, ${0.12 + prog * 0.3})`);
        ctx.fillStyle = g;
        ctx.strokeStyle = '#ff5a45';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(e.x, e.y, rr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Ombre portée
      S.glow(ctx, e.x + vr * 0.3, e.y + vr * 0.45, vr * 1.65, '#120a14', 0.7);

      ctx.save();
      ctx.translate(e.x, e.y);
      // Un ennemi imaginaire ne se trahit que par de brefs décrochages
      if (e.phantom) ctx.globalAlpha = Math.sin(time * 9 + e.id * 1.7) > 0.86 ? 0.25 : 0.86;
      S.drawEnemyBody(ctx, e, time, vis);

      // Étoiles d'étourdissement en orbite
      if (e.stagger > 0) {
        for (let i = 0; i < 3; i++) {
          const a = time * 5 + (i / 3) * Math.PI * 2;
          S.glow(ctx, Math.cos(a) * vr * 0.8, -vr * 0.95 + Math.sin(a) * vr * 0.24, 10, '#ffbe4f', 0.8);
          S.drawIcon(ctx, 'invuln', Math.cos(a) * vr * 0.8, -vr * 0.95 + Math.sin(a) * vr * 0.24, 12, '#fff3c4');
        }
      }
      ctx.restore();

      // Mini barre de vie pour les ennemis normaux blessés
      if (e.type !== 'boss' && e.hp < e.maxHp) {
        const bw = Math.max(34, e.r * 2);
        const bx = e.x - bw / 2;
        const by = e.y - vr - 18;
        const ratio = S.Math.clamp(e.hp / e.maxHp, 0, 1);
        ctx.fillStyle = 'rgba(10, 8, 18, 0.88)';
        ctx.beginPath();
        ctx.roundRect(bx - 1.5, by - 1.5, bw + 3, 7, 3.5);
        ctx.fill();
        ctx.fillStyle = e.color;
        ctx.beginPath();
        ctx.roundRect(bx, by, Math.max(4, bw * ratio), 4, 2);
        ctx.fill();
      }
    }

    _drawBullets(ctx, bullets, time, sim) {
      const parryR = S.PLAYER.PARRY_RADIUS * (sim && sim.hasRelic('golden_hourglass') ? 1.15 : 1);
      for (const b of bullets) {
        ctx.save();
        ctx.translate(b.x, b.y);

        // Cercle d'opportunité de parade quand un projectile ennemi entre à portée !
        if (!b.friendly && sim && sim.mode === 'playing') {
          const d = S.Math.dist(b.x, b.y, sim.player.x, sim.player.y);
          if (d <= parryR + b.r + 18) {
            ctx.strokeStyle = 'rgba(255, 236, 160, 0.9)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(0, 0, b.r + 8 + Math.sin(time * 28) * 1.5, 0, Math.PI * 2);
            ctx.stroke();
          }
        }

        const dir = Math.atan2(b.vy, b.vx);
        if (b.lance) {
          ctx.rotate(dir);
          S.glow(ctx, 0, 0, 38, '#ffae3d', 0.6);
          const g = ctx.createLinearGradient(-58, 0, 26, 0);
          g.addColorStop(0, 'rgba(255, 174, 61, 0)');
          g.addColorStop(1, '#ffd36b');
          ctx.fillStyle = g;
          ctx.strokeStyle = 'rgba(90, 44, 10, 0.55)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(32, 0); ctx.lineTo(4, -10); ctx.lineTo(8, -4); ctx.lineTo(-58, 0); ctx.lineTo(8, 4); ctx.lineTo(4, 10);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fffdf2';
          ctx.beginPath();
          ctx.moveTo(28, 0); ctx.lineTo(6, -4); ctx.lineTo(-24, 0); ctx.lineTo(6, 4);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
          continue;
        }
        if (b.wave) {
          ctx.rotate(dir);
          S.glow(ctx, 0, 0, 34, b.color, 0.6);
          ctx.fillStyle = b.color;
          ctx.beginPath();
          ctx.arc(-8, 0, b.r + 10, -1.1, 1.1);
          ctx.quadraticCurveTo(b.r - 2, 0, -8 + Math.cos(-1.1) * (b.r + 10), Math.sin(-1.1) * (b.r + 10));
          ctx.fill();
          ctx.strokeStyle = '#f0fffb';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(-8, 0, b.r + 9, -0.9, 0.9);
          ctx.stroke();
          ctx.restore();
          continue;
        }

        // Traînée de comète
        ctx.save();
        ctx.rotate(dir);
        const len = b.r * (b.friendly ? 5 : 3.8);
        const tail = ctx.createLinearGradient(-len, 0, 0, 0);
        tail.addColorStop(0, 'rgba(0, 0, 0, 0)');
        tail.addColorStop(1, b.color);
        ctx.fillStyle = tail;
        ctx.globalAlpha = 0.75;
        ctx.beginPath();
        ctx.moveTo(-len, 0);
        ctx.lineTo(0, -b.r);
        ctx.lineTo(0, b.r);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        S.glow(ctx, 0, 0, b.r * 3, b.color, 0.55);
        // Contour sombre : reste lisible sur le marbre clair
        ctx.fillStyle = 'rgba(20, 10, 28, 0.8)';
        ctx.beginPath();
        ctx.arc(0, 0, b.r + 2.6, 0, Math.PI * 2);
        ctx.fill();

        if (b.keyOrb) {
          // Orbe-clé doré renvoyable : soleil tournoyant qui invite à la PARADE !
          S.glow(ctx, 0, 0, b.r * 4.2, '#ffbe4f', 0.7 + Math.sin(time * 9) * 0.2);
          ctx.rotate(time * 4);
          ctx.fillStyle = '#ffbe4f';
          ctx.strokeStyle = '#6b3f12';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          for (let i = 0; i < 16; i++) {
            const a = (i / 16) * Math.PI * 2;
            const rr = i % 2 === 0 ? b.r + (i % 4 === 0 ? 9 : 5) : b.r * 0.8;
            if (i === 0) ctx.moveTo(rr, 0); else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillStyle = b.color;
          ctx.beginPath();
          ctx.arc(0, 0, b.r + 0.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#fffdf6';
        ctx.beginPath();
        ctx.arc(0, 0, b.r * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    _drawFXRings(ctx, rings) {
      for (const r of rings) {
        const t = 1 - r.life / r.maxLife;
        const rad = S.Math.lerp(r.r0, r.r1, S.Math.easeOutCubic(t));
        const lw = Math.max(1, r.lw * (1 - t * 0.65));
        ctx.save();
        ctx.strokeStyle = r.color;
        ctx.beginPath();
        ctx.arc(r.x, r.y, rad, 0, Math.PI * 2);
        ctx.globalAlpha = (1 - t) * 0.25;
        ctx.lineWidth = lw * 4;
        ctx.stroke();
        ctx.globalAlpha = (1 - t) * 0.9;
        ctx.lineWidth = lw;
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawBolts(ctx, bolts) {
      for (const b of bolts) {
        const a = b.life / b.maxLife;
        ctx.save();
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.beginPath();
        b.pts.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.strokeStyle = b.color;
        ctx.globalAlpha = a * 0.3;
        ctx.lineWidth = 15;
        ctx.stroke();
        ctx.globalAlpha = a;
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.strokeStyle = '#fffdf6';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.restore();
      }
    }

    // Étincelles étirées dans le sens de leur course
    _drawParticles(ctx, particles) {
      ctx.save();
      ctx.lineCap = 'round';
      for (const p of particles) {
        const a = S.Math.clamp(p.life / p.maxLife, 0, 1);
        const size = Math.max(0.8, p.size * a);
        ctx.globalAlpha = a;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = size * 1.5;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - (p.vx || 0) * 0.035 - 0.01, p.y - (p.vy || 0) * 0.035);
        ctx.stroke();
      }
      ctx.restore();
    }

    /* ==================== ÉCRAN TITRE ==================== */
    _drawTitle(ctx, w, h, time) {
      const portrait = h > w * 0.95;
      const cx = w * (portrait ? 0.5 : 0.7);
      const heroH = h * (portrait ? 0.27 : 0.5);
      const groundY = h * (portrait ? 0.46 : 0.86);
      const R = portrait ? Math.min(w * 0.27, h * 0.14) : h * 0.235;
      const ey = groundY - heroH * (portrait ? 0.86 : 0.88);

      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#0a0c1c');
      sky.addColorStop(0.45, '#27193a');
      sky.addColorStop(0.75, '#6b2f3a');
      sky.addColorStop(1, '#b0573a');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      this._drawStars(ctx, w, h, 150, time, 0.7);
      S.glow(ctx, w * 0.12, h * 0.15, Math.max(w, h) * 0.4, '#6a5bd0', 0.22);

      // Rayons tournants
      ctx.save();
      ctx.translate(cx, ey);
      for (let i = 0; i < 14; i++) {
        ctx.save();
        ctx.rotate((i / 14) * Math.PI * 2 + time * 0.015);
        const len = Math.max(w, h) * (0.55 + (i % 3) * 0.15);
        const g = ctx.createLinearGradient(R, 0, len, 0);
        g.addColorStop(0, 'rgba(255, 190, 110, 0.17)');
        g.addColorStop(1, 'rgba(255, 150, 90, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(R * 0.8, -6); ctx.lineTo(len, -len * 0.06); ctx.lineTo(len, len * 0.06); ctx.lineTo(R * 0.8, 6);
        ctx.fill();
        ctx.restore();
      }
      // Anneaux d'astrolabe autour de l'astre
      for (const [k, dir] of [[1.42, 1], [1.72, -1]]) {
        ctx.save();
        ctx.rotate(time * 0.05 * dir);
        ctx.strokeStyle = 'rgba(255, 206, 120, 0.42)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, R * k, 0, Math.PI * 2);
        ctx.stroke();
        for (let i = 0; i < 72; i++) {
          ctx.rotate(Math.PI / 36);
          ctx.beginPath();
          ctx.moveTo(R * k, 0);
          ctx.lineTo(R * k + (i % 6 === 0 ? 10 : 4), 0);
          ctx.stroke();
        }
        ctx.fillStyle = '#ffd98a';
        ctx.beginPath();
        ctx.arc(R * k, 0, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
      this._drawEclipse(ctx, cx, ey, R, [255, 158, 74], 0.955 + Math.sin(time * 0.25) * 0.02, time);

      // Mer de nuages
      ctx.save();
      for (let i = 0; i < 16; i++) {
        const cw = w * (portrait ? 0.9 : 0.42) * (0.8 + (i % 4) * 0.2);
        const x = ((i * 0.37 + time * 0.004 * (1 + (i % 3))) % 1.4 - 0.2) * w;
        const y = groundY - h * 0.09 + (i % 5) * h * 0.055;
        ctx.globalAlpha = 0.5;
        ctx.drawImage(this._cloudSprite(i % 2 ? 'rgba(255,164,120,' : 'rgba(92,58,104,'), x - cw / 2, y - cw * 0.22, cw, cw * 0.46);
      }
      ctx.restore();

      // Parvis de l'observatoire
      const fw = Math.max(w * (portrait ? 0.8 : 0.44), 200);
      ctx.save();
      ctx.translate(cx, groundY);
      const fl = ctx.createLinearGradient(0, -fw * 0.1, 0, fw * 0.3);
      fl.addColorStop(0, '#a86a4a');
      fl.addColorStop(0.35, '#482a38');
      fl.addColorStop(1, '#150e1e');
      ctx.fillStyle = '#150d1a';
      ctx.beginPath(); ctx.moveTo(-fw, 8); ctx.quadraticCurveTo(-fw * 0.96, h * 0.1, -fw * 0.8, h); ctx.lineTo(fw * 0.8, h); ctx.quadraticCurveTo(fw * 0.96, h * 0.1, fw, 8); ctx.fill();
      ctx.fillStyle = fl;
      ctx.beginPath(); ctx.ellipse(0, 8, fw, fw * 0.12, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#e2a65a'; ctx.lineWidth = 2.4; ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 210, 140, 0.35)'; ctx.lineWidth = 1.4;
      for (const k of [0.82, 0.5]) { ctx.beginPath(); ctx.ellipse(0, 8, fw * k, fw * 0.12 * k, 0, 0, Math.PI * 2); ctx.stroke(); }
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * fw * 0.5, 8 + Math.sin(a) * fw * 0.06);
        ctx.lineTo(Math.cos(a) * fw * 0.82, 8 + Math.sin(a) * fw * 0.0984);
        ctx.stroke();
      }
      // Ombre du Gardien, projetée vers nous
      ctx.fillStyle = 'rgba(12, 6, 16, 0.55)';
      ctx.beginPath(); ctx.moveTo(-heroH * 0.13, -2); ctx.lineTo(heroH * 0.13, -2); ctx.lineTo(heroH * 0.24, fw * 0.085); ctx.quadraticCurveTo(0, fw * 0.115, -heroH * 0.24, fw * 0.085); ctx.closePath(); ctx.fill();
      ctx.scale(heroH / 100, heroH / 100);
      this._drawGuardianPortrait(ctx, time);
      ctx.restore();

      // Braises
      for (let i = 0; i < 40; i++) {
        const t = (i * 0.137 + time * (0.02 + (i % 5) * 0.006)) % 1;
        const x = ((i * 0.618) % 1) * w + Math.sin(time * 0.6 + i) * 18;
        S.glow(ctx, x, h * (1.02 - t), 3 + (i % 4) * 1.8, '#ffb35c', Math.sin(t * Math.PI) * 0.85);
      }
      const vig = ctx.createRadialGradient(cx, ey, h * 0.3, w / 2, h / 2, Math.max(w, h) * 0.8);
      vig.addColorStop(0, 'rgba(8, 6, 16, 0)');
      vig.addColorStop(1, 'rgba(8, 6, 16, 0.75)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
      if (!portrait) {
        const lg = ctx.createLinearGradient(0, 0, w * 0.55, 0);
        lg.addColorStop(0, 'rgba(8, 8, 20, 0.8)');
        lg.addColorStop(1, 'rgba(8, 8, 20, 0)');
        ctx.fillStyle = lg;
        ctx.fillRect(0, 0, w, h);
      }
    }

    // Le Gardien de dos, face à l'éclipse. Repère : pieds en y = 0, hauteur 100.
    _drawGuardianPortrait(ctx, time) {
      const s1 = Math.sin(time * 1.6) * 3;
      const s2 = Math.sin(time * 1.6 + 1.1) * 4;
      const s3 = Math.sin(time * 1.6 + 2.1) * 5;
      const RIM = '#ffc27a';
      const shape = (draw, fill, rim, lw = 0.9) => {
        ctx.beginPath();
        draw();
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        if (rim) { ctx.strokeStyle = rim; ctx.lineWidth = lw; ctx.stroke(); }
      };
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      // Jambières
      for (const x of [-8, 3]) shape(() => { ctx.moveTo(x, -34); ctx.lineTo(x + 6.5, -34); ctx.lineTo(x + 6, -4); ctx.lineTo(x + 7.5, 1); ctx.lineTo(x - 2, 1); ctx.lineTo(x - 0.5, -4); }, '#2b1a22', '#b5713f', 0.6);
      // Épée plantée au sol
      S.glow(ctx, -26, -24, 26, '#ffbe4f', 0.55);
      shape(() => { ctx.moveTo(-28.2, -44); ctx.lineTo(-23.8, -44); ctx.lineTo(-24.4, -4); ctx.lineTo(-26, 2); ctx.lineTo(-27.6, -4); }, '#ffe7a6', '#8a5218', 0.5);
      shape(() => { ctx.moveTo(-26, -44); ctx.lineTo(-23.8, -44); ctx.lineTo(-24.4, -4); ctx.lineTo(-26, 2); }, '#e39a3a');
      // Cape portée par le vent
      const cape = ctx.createLinearGradient(-16, 0, 46, 0);
      cape.addColorStop(0, '#4d0f1b');
      cape.addColorStop(0.35, '#9c2526');
      cape.addColorStop(0.7, '#c93c2c');
      cape.addColorStop(1, '#6d1620');
      shape(() => {
        ctx.moveTo(-13, -79);
        ctx.bezierCurveTo(-19, -56, -17, -34, -15 + s1 * 0.4, -9);
        ctx.quadraticCurveTo(-4, -4 + s1 * 0.5, 7, -10);
        ctx.quadraticCurveTo(18, -17 + s2 * 0.6, 27 + s2, -12 + s2 * 0.6);
        ctx.quadraticCurveTo(38 + s3, -20, 49 + s3, -25 + s3);
        ctx.bezierCurveTo(37 + s2, -40 + s3, 24, -56 + s1, 13, -79);
      }, cape, RIM, 0.9);
      ctx.strokeStyle = 'rgba(48, 6, 16, 0.6)';
      ctx.lineWidth = 1.3;
      for (const [a, b, c, d] of [[-6, -8, -7, -9], [0, 6, 6, -12], [4, 14 + s2 * 0.6, 20 + s2, -17], [8, 24 + s3 * 0.6, 36 + s3, -23 + s3 * 0.6]]) {
        ctx.beginPath(); ctx.moveTo(a, -74); ctx.quadraticCurveTo(b, -42, c, d); ctx.stroke();
      }
      ctx.strokeStyle = '#ffbe4f';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-15 + s1 * 0.4, -9); ctx.quadraticCurveTo(-4, -4 + s1 * 0.5, 7, -10); ctx.quadraticCurveTo(18, -17 + s2 * 0.6, 27 + s2, -12 + s2 * 0.6); ctx.quadraticCurveTo(38 + s3, -20, 49 + s3, -25 + s3);
      ctx.stroke();
      // Emblème solaire sur la cape
      ctx.save();
      ctx.translate(2, -52);
      ctx.strokeStyle = 'rgba(255, 200, 110, 0.9)';
      ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 8; i++) { ctx.rotate(Math.PI / 4); ctx.beginPath(); ctx.moveTo(6.6, 0); ctx.lineTo(i % 2 ? 8.6 : 10.5, 0); ctx.stroke(); }
      ctx.restore();
      // Bras gauche posé sur la garde
      shape(() => { ctx.moveTo(-17, -78); ctx.lineTo(-10, -74); ctx.quadraticCurveTo(-13, -58, -22, -47); ctx.lineTo(-29, -50); ctx.quadraticCurveTo(-23, -62, -17, -78); }, '#8b2a27', RIM, 0.8);
      shape(() => { ctx.moveTo(-23.500, -61); ctx.lineTo(-15.500, -58); ctx.lineTo(-21.500, -47); ctx.lineTo(-29, -50); }, '#b98a4c', '#ffd98a', 0.6);
      shape(() => { ctx.moveTo(-33, -46); ctx.lineTo(-19, -46); ctx.lineTo(-20, -42.500); ctx.lineTo(-32, -42.500); }, '#f0b04a', '#6b3f12', 0.6);
      shape(() => { ctx.ellipse(-26, -50, 3.6, 4, 0, 0, Math.PI * 2); }, '#c98d3e', RIM, 0.7);
      // Col et épaulières
      shape(() => { ctx.ellipse(0, -79, 11, 5, 0, 0, Math.PI * 2); }, '#5d1720', '#ffbe4f', 0.9);
      for (const x of [-14.5, 14.5]) {
        const g = ctx.createRadialGradient(x, -84, 1, x, -79, 9);
        g.addColorStop(0, '#ffd9a0'); g.addColorStop(0.4, '#b5402e'); g.addColorStop(1, '#4a1019');
        shape(() => { ctx.ellipse(x, -79, 8.5, 6.5, x > 0 ? 0.35 : -0.35, 0, Math.PI * 2); }, g, RIM, 1);
      }
      // Heaume et cimier rayonnant
      for (let i = -3; i <= 3; i++) {
        ctx.save(); ctx.translate(0, -92); ctx.rotate(i * 0.36);
        shape(() => { ctx.moveTo(-1.5, -7); ctx.lineTo(0, i % 2 ? -13 : -17); ctx.lineTo(1.5, -7); }, '#ffcb68', '#8a5218', 0.4);
        ctx.restore();
      }
      const hg = ctx.createRadialGradient(0, -97, 1, 0, -91, 10);
      hg.addColorStop(0, '#fff2d6'); hg.addColorStop(0.5, '#a88a6c'); hg.addColorStop(1, '#3f2c30');
      shape(() => { ctx.moveTo(-8, -86); ctx.bezierCurveTo(-10, -103, 10, -103, 8, -86); ctx.quadraticCurveTo(0, -82, -8, -86); }, hg, RIM, 1);
      shape(() => { ctx.moveTo(-1.4, -99); ctx.lineTo(1.4, -99); ctx.lineTo(1, -84); ctx.lineTo(-1, -84); }, '#ffbe4f');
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
S.drawIcon(ctx, pk.type === 'heal' ? 'heal' : ({ memory: 'stellar_aegis', phone: 'aegis_echo' }[pk.type] || pk.def.id), 0, 0, pk.r * 1.25, color);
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

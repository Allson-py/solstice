/* SOLSTICE — Générateur procédural de l'Observatoire d'Éclipse (cache offscreen) */
(function (global) {
  'use strict';

  const S = global.SOLSTICE;

  class WorldBuilder {
    constructor() {
      this.arenaCanvas = null;
      this.arenaCaches = new Map();
      this.universe = null;
      this.size = 1280;
      this.quality = 1; // densité du décor précalculé (relevée sur grand écran par app.js)
      this.obelisks = [];
      this.pools = [];
      this.clouds = [];
      this.motes = [];
      this._initGeometry();
    }

    setUniverse(universe) {
      if (!universe || this.universe === universe) return;
      this.universe = universe;
      this.arenaCanvas = this.getArenaCanvas(universe);
    }

    getArenaCanvas(universe) {
      if (!universe) universe = S.UNIVERSES[0];
      if (this.arenaCaches.has(universe.id)) return this.arenaCaches.get(universe.id);
      this._buildArenaCache(universe);
      return this.arenaCanvas;
    }

    _initGeometry() {
      const A = S.ARENA;
      this.obelisks = [];
      this.pools = [];

      for (let i = 0; i < A.OBELISK_COUNT; i++) {
        const angle = (Math.PI / 4) + i * (Math.PI / 2);
        this.obelisks.push({
          x: Math.cos(angle) * A.OBELISK_DIST,
          y: Math.sin(angle) * A.OBELISK_DIST,
          r: A.OBELISK_RADIUS,
          angle,
        });
      }

      for (let i = 0; i < 4; i++) {
        const angle = i * (Math.PI / 2);
        this.pools.push({
          x: Math.cos(angle) * A.POOL_DIST,
          y: Math.sin(angle) * A.POOL_DIST,
          r: A.POOL_RADIUS,
          angle,
        });
      }

      const rng = S.Math.createRng(20261228);
      this.clouds = [];
      for (let i = 0; i < 24; i++) {
        this.clouds.push({
          angle: rng() * Math.PI * 2,
          dist: 560 + rng() * 520,
          rx: 140 + rng() * 200,
          ry: 55 + rng() * 90,
          speed: (0.008 + rng() * 0.015) * (rng() > 0.5 ? 1 : -1),
          alpha: 0.06 + rng() * 0.1,
          warm: rng() > 0.45,
        });
      }

      this.motes = [];
      for (let i = 0; i < 48; i++) {
        this.motes.push({
          x: (rng() - 0.5) * 1100,
          y: (rng() - 0.5) * 1100,
          r: 1.1 + rng() * 2.1,
          vx: 8 + rng() * 14,
          vy: -14 - rng() * 18,
          phase: rng() * Math.PI * 2,
          gold: rng() > 0.35,
        });
      }
    }

    buildArenaCache(universe) {
      if (typeof document === 'undefined') return;
      const u = universe || S.UNIVERSES[0];
      this.setUniverse(u);
    }

    _buildArenaCache(u) {
      if (typeof document === 'undefined') return;

      const c = document.createElement('canvas');
      c.width = c.height = Math.round(this.size * this.quality);
      const ctx = c.getContext('2d');
      ctx.scale(this.quality, this.quality);
      const cx = this.size / 2;
      const cy = this.size / 2;
      const R = S.ARENA.RADIUS;
      const P = S.PALETTE;
      const F = u.floor;
      const PO = u.pool;
      const OB = u.obelisk;
      const rng = S.Math.createRng(7741 + S.UNIVERSES.indexOf(u) * 393);

      ctx.save();
      ctx.translate(cx, cy);

      // Ombre portée sous la plateforme flottante
      const dropGrad = ctx.createRadialGradient(14, 24, R * 0.72, 14, 24, R + 90);
      dropGrad.addColorStop(0, 'rgba(5, 7, 15, 0.72)');
      dropGrad.addColorStop(0.7, 'rgba(5, 7, 15, 0.32)');
      dropGrad.addColorStop(1, 'rgba(5, 7, 15, 0)');
      ctx.fillStyle = dropGrad;
      ctx.beginPath();
      ctx.arc(14, 24, R + 90, 0, Math.PI * 2);
      ctx.fill();

      // Rebord massif en pierre & laiton (effet 3D subtil)
      for (let d = 30; d >= 4; d -= 2) {
        const k = 1 - d / 30;
        ctx.fillStyle = `rgb(${Math.round(24 + k * 48)}, ${Math.round(16 + k * 34)}, ${Math.round(22 + k * 22)})`;
        ctx.beginPath();
        ctx.arc(0, d, R + 24 - (1 - k) * 8, 0, Math.PI * 2);
        ctx.fill();
      }

      const rimGrad = ctx.createLinearGradient(-R, -R, R, R);
      rimGrad.addColorStop(0, F.rimA);
      rimGrad.addColorStop(0.5, F.mid);
      rimGrad.addColorStop(1, F.rimB);
      ctx.fillStyle = rimGrad;
      ctx.beginPath();
      ctx.arc(0, 0, R + 22, 0, Math.PI * 2);
      ctx.fill();

      // Double filet et gorge sombre : relief de la bordure
      for (const [rr, col, lw] of [[R + 20, 'rgba(255, 246, 214, 0.55)', 2], [R + 3, 'rgba(24, 12, 14, 0.55)', 5], [R + 14, 'rgba(40, 20, 12, 0.35)', 1.5]]) {
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.arc(0, 0, rr, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Sol de l'univers éclairé par sa source lumineuse (haut-gauche)
      const floorGrad = ctx.createRadialGradient(-160, -170, 40, 0, 0, R + 20);
      floorGrad.addColorStop(0, F.light);
      floorGrad.addColorStop(0.45, F.mid);
      floorGrad.addColorStop(0.82, F.dark);
      floorGrad.addColorStop(1, F.shadow);
      ctx.fillStyle = floorGrad;
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, Math.PI * 2);
      ctx.fill();

      // Clip à l'intérieur du disque de marbre pour les détails
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, Math.PI * 2);
      ctx.clip();

      // Dalles taillées : teinte propre, arête claire côté soleil, arête sombre à l'opposé
      const rows = [[148, 220, 16], [220, 325, 24], [325, 430, 32], [430, R, 40]];
      for (const [r0, r1, n] of rows) {
        const shift = rng() * 0.2;
        for (let i = 0; i < n; i++) {
          const a0 = ((i + shift) / n) * Math.PI * 2;
          const a1 = ((i + 1 + shift) / n) * Math.PI * 2;
          const pad = 1.6 / r0;
          ctx.beginPath();
          ctx.arc(0, 0, r1 - 1.6, a0 + pad, a1 - pad);
          ctx.arc(0, 0, r0 + 1.6, a1 - pad, a0 + pad, true);
          ctx.closePath();
          const tone = rng() - 0.5;
          ctx.fillStyle = tone > 0 ? `rgba(255, 246, 224, ${tone * 0.26})` : `rgba(40, 22, 26, ${-tone * 0.26})`;
          ctx.fill();
          const facing = Math.cos((a0 + a1) / 2 + Math.PI * 0.75); // 1 = tournée vers le soleil
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = facing > 0 ? 'rgba(255, 248, 226, 0.34)' : 'rgba(40, 20, 24, 0.22)';
          ctx.beginPath(); ctx.arc(0, 0, r1 - 2.4, a0 + pad, a1 - pad); ctx.stroke();
          ctx.strokeStyle = facing > 0 ? 'rgba(40, 20, 24, 0.22)' : 'rgba(255, 248, 226, 0.34)';
          ctx.beginPath(); ctx.arc(0, 0, r0 + 2.4, a0 + pad, a1 - pad); ctx.stroke();
          ctx.strokeStyle = F.tile;
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(Math.cos(a0) * r0, Math.sin(a0) * r0); ctx.lineTo(Math.cos(a0) * r1, Math.sin(a0) * r1); ctx.stroke();
          // Quelques dalles fissurées
          if (rng() < 0.16) {
            let ca = a0 + (a1 - a0) * (0.25 + rng() * 0.5);
            let cr = r1 - 3;
            ctx.strokeStyle = 'rgba(45, 25, 25, 0.34)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(Math.cos(ca) * cr, Math.sin(ca) * cr);
            for (let k = 0; k < 4; k++) {
              ca += (rng() - 0.5) * 0.07;
              cr -= (r1 - r0) * 0.2;
              ctx.lineTo(Math.cos(ca) * cr, Math.sin(ca) * cr);
            }
            ctx.stroke();
          }
        }
        ctx.strokeStyle = F.tile;
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(0, 0, r0, 0, Math.PI * 2); ctx.stroke();
      }

      // Veines subtiles de marbre & grain organique
      for (let i = 0; i < 220; i++) {
        const a = rng() * Math.PI * 2;
        const d = Math.sqrt(rng()) * R;
        const sz = 2 + rng() * 14;
        ctx.fillStyle = rng() > 0.5 ? 'rgba(255, 246, 224, 0.08)' : 'rgba(65, 45, 30, 0.07)';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * d, Math.sin(a) * d, sz, 0, Math.PI * 2);
        ctx.fill();
      }

      // Motif central propre à l'univers
      this._drawDecorMotif(ctx, u, rng);

      // Mosaïque centrale incrustée
      ctx.strokeStyle = F.mosaic;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 148, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = F.accent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 142, 0, Math.PI * 2);
      ctx.stroke();

      // Rose des vents facettée au centre : chaque branche a un pan clair et un pan sombre
      ctx.fillStyle = F.mosaic;
      ctx.beginPath(); ctx.arc(0, 0, 138, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = F.accent;
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * Math.PI * 2;
        ctx.lineWidth = i % 6 === 0 ? 2.4 : 1;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 137, Math.sin(a) * 137);
        ctx.lineTo(Math.cos(a) * (i % 6 === 0 ? 124 : 131), Math.sin(a) * (i % 6 === 0 ? 124 : 131));
        ctx.stroke();
      }
      for (const [len, base, off] of [[78, 25, Math.PI / 8], [98, 30, Math.PI / 4], [120, 34, 0]]) {
        const n = off === Math.PI / 8 ? 8 : 4;
        for (let i = 0; i < n; i++) {
          const a = off + (i / n) * Math.PI * 2;
          for (const s of [-1, 1]) {
            const b = a + s * (Math.PI / (n === 8 ? 8 : 4));
            const sunny = Math.cos(a + s * Math.PI / 2 + Math.PI * 0.75) > 0;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
            ctx.lineTo(Math.cos(b) * base, Math.sin(b) * base);
            ctx.closePath();
            ctx.fillStyle = sunny ? F.light : F.shadow;
            ctx.globalAlpha = sunny ? 0.85 : 0.6;
            ctx.fill();
            ctx.globalAlpha = 1;
            ctx.strokeStyle = 'rgba(50, 26, 22, 0.35)';
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }
      const boss = ctx.createRadialGradient(-5, -5, 1, 0, 0, 17);
      boss.addColorStop(0, '#fff6d8');
      boss.addColorStop(0.5, F.rimA);
      boss.addColorStop(1, F.shadow);
      ctx.fillStyle = boss;
      ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.fill();

      // Bassins réfléchissants encastrés (contour en pierre)
      for (const p of this.pools) {
        // Margelle de pierre biseautée
        const lip = ctx.createLinearGradient(p.x - p.r, p.y - p.r, p.x + p.r, p.y + p.r);
        lip.addColorStop(0, F.light);
        lip.addColorStop(0.5, F.mid);
        lip.addColorStop(1, F.shadow);
        ctx.fillStyle = 'rgba(24, 14, 18, 0.35)';
        ctx.beginPath(); ctx.arc(p.x + 3, p.y + 5, p.r + 13, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = lip;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 11, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(50, 28, 24, 0.4)';
        ctx.lineWidth = 1.4;
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          ctx.beginPath(); ctx.moveTo(p.x + Math.cos(a) * p.r, p.y + Math.sin(a) * p.r); ctx.lineTo(p.x + Math.cos(a) * (p.r + 11), p.y + Math.sin(a) * (p.r + 11)); ctx.stroke();
        }

        const pg = ctx.createRadialGradient(p.x - 12, p.y - 12, 6, p.x, p.y, p.r);
        pg.addColorStop(0, PO.inner);
        pg.addColorStop(0.55, PO.mid);
        pg.addColorStop(1, PO.outer);
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();

        // Ombre de la margelle sur l'eau, puis filet de métal
        ctx.strokeStyle = 'rgba(4, 8, 16, 0.5)';
        ctx.lineWidth = 7;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r - 3, Math.PI * 0.85, Math.PI * 1.65); ctx.stroke();
        ctx.strokeStyle = PO.ring;
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 1, 0, Math.PI * 2); ctx.stroke();
      }

      // Vignette douce sur le bord interne de l'arène pour une lisibilité parfaite des projectiles
      const edgeGrad = ctx.createRadialGradient(0, 0, R * 0.68, 0, 0, R);
      edgeGrad.addColorStop(0, 'rgba(26, 18, 22, 0)');
      edgeGrad.addColorStop(1, 'rgba(30, 19, 26, 0.48)');
      ctx.fillStyle = edgeGrad;
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore(); // Fin clip

      // Piliers décoratifs de balustrade autour du périmètre
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + Math.PI / 16;
        const bx = Math.cos(a) * (R + 10);
        const by = Math.sin(a) * (R + 10);
        ctx.fillStyle = P.brassLight;
        ctx.beginPath();
        ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = P.brassDark;
        ctx.beginPath();
        ctx.arc(bx + 1.5, by + 1.5, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Anneau extérieur gravé de graduations astronomiques
        ctx.strokeStyle = F.accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, R + 2, 0, Math.PI * 2);
        ctx.stroke();

        for (let i = 0; i < 72; i++) {
          const a = (i / 72) * Math.PI * 2;
          const inner = i % 6 === 0 ? R - 10 : R - 4;
          ctx.strokeStyle = i % 6 === 0 ? F.accent : F.tile;
          ctx.lineWidth = i % 6 === 0 ? 2 : 1;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
          ctx.lineTo(Math.cos(a) * (R + 2), Math.sin(a) * (R + 2));
          ctx.stroke();
        }

        ctx.restore();
        this.arenaCanvas = c;
        this.arenaCaches.set(u.id, c);
      }

      _drawDecorMotif(ctx, u, rng) {
        const R = S.ARENA.RADIUS;
        ctx.save();
        if (u.decor === 'bloom') {
          // Rosace florale & vrilles de lumière
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2;
            ctx.save();
            ctx.rotate(a);
            ctx.fillStyle = i % 2 === 0 ? 'rgba(94, 234, 212, 0.14)' : 'rgba(240, 171, 252, 0.1)';
            ctx.beginPath();
            ctx.ellipse(195, 0, 78, 26, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
          ctx.strokeStyle = 'rgba(167, 243, 208, 0.32)';
          ctx.lineWidth = 2;
          [90, 265, 360].forEach((rr) => {
            ctx.beginPath();
            ctx.arc(0, 0, rr, 0, Math.PI * 2);
            ctx.stroke();
          });
        } else if (u.decor === 'crystal') {
          // Éclats de cristal facettés gravés dans le sol
          for (let i = 0; i < 16; i++) {
            const a = (i / 16) * Math.PI * 2;
            ctx.save();
            ctx.rotate(a);
            ctx.fillStyle = i % 2 === 0 ? 'rgba(167, 139, 250, 0.16)' : 'rgba(153, 246, 228, 0.12)';
            ctx.beginPath();
            ctx.moveTo(300, 0);
            ctx.lineTo(355, -22);
            ctx.lineTo(390, 0);
            ctx.lineTo(355, 22);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
          ctx.strokeStyle = 'rgba(216, 180, 254, 0.32)';
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * 80, Math.sin(a) * 80);
            ctx.lineTo(Math.cos(a) * R * 0.92, Math.sin(a) * R * 0.92);
            ctx.stroke();
          }
        } else if (u.decor === 'gears') {
          // Roues dentées d'airain & rivets incandescents
          const gear = (gx, gy, rad, teeth) => {
            ctx.save();
            ctx.translate(gx, gy);
            ctx.strokeStyle = 'rgba(255, 159, 67, 0.34)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            for (let i = 0; i < teeth * 2; i++) {
              const a = (i / (teeth * 2)) * Math.PI * 2;
              const rr = i % 2 === 0 ? rad + 12 : rad;
              if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
              else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
            }
            ctx.closePath();
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(0, 0, rad * 0.36, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          };
          gear(0, 0, 118, 18);
          for (let i = 0; i < 4; i++) {
            const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
            gear(Math.cos(a) * 255, Math.sin(a) * 255, 62, 10);
          }
        }
        ctx.restore();
      }

    updateAmbient(dt) {
      for (const c of this.clouds) {
        c.angle += c.speed * dt;
      }
      for (const m of this.motes) {
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        m.phase += dt * 2.2;
        if (m.x > 600) m.x = -600;
        if (m.y < -600) m.y = 600;
      }
    }
  }

  S.World = new WorldBuilder();
})(typeof window !== 'undefined' ? window : globalThis);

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
      c.width = this.size;
      c.height = this.size;
      const ctx = c.getContext('2d');
      const cx = this.size / 2;
      const cy = this.size / 2;
      const R = S.ARENA.RADIUS;
      const P = S.PALETTE;
      const F = u.floor;
      const PO = u.pool;
      const OB = u.obelisk;
      const rng = S.Math.createRng(7741 + u.waves[0] * 131);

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
      ctx.fillStyle = '#3b2d26';
      ctx.beginPath();
      ctx.arc(0, 14, R + 24, 0, Math.PI * 2);
      ctx.fill();

      const rimGrad = ctx.createLinearGradient(-R, -R, R, R);
      rimGrad.addColorStop(0, F.rimA);
      rimGrad.addColorStop(0.5, F.mid);
      rimGrad.addColorStop(1, F.rimB);
      ctx.fillStyle = rimGrad;
      ctx.beginPath();
      ctx.arc(0, 0, R + 22, 0, Math.PI * 2);
      ctx.fill();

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

      // Dalles radiales concentriques
      ctx.strokeStyle = F.tile;
      ctx.lineWidth = 1.6;
      [115, 220, 325, 430].forEach((rr) => {
        ctx.beginPath();
        ctx.arc(0, 0, rr, 0, Math.PI * 2);
        ctx.stroke();
      });

      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const inner = i % 3 === 0 ? 75 : (i % 2 === 0 ? 115 : 220);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
        ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R);
        ctx.stroke();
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

      // Étoile / sceau gravé au centre
      ctx.fillStyle = F.mosaic;
      ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const rr = i % 2 === 0 ? 110 : 48;
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();

      // Bassins réfléchissants encastrés (contour en pierre)
      for (const p of this.pools) {
        ctx.fillStyle = 'rgba(62, 46, 34, 0.42)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r + 7, 0, Math.PI * 2);
        ctx.fill();

        const pg = ctx.createRadialGradient(p.x - 12, p.y - 12, 6, p.x, p.y, p.r);
        pg.addColorStop(0, PO.inner);
        pg.addColorStop(0.55, PO.mid);
        pg.addColorStop(1, PO.outer);
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = PO.ring;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r + 2, 0, Math.PI * 2);
        ctx.stroke();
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

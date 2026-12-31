/* SOLSTICE — Personnages : Gardien, automates et boss, dessinés en vue de dessus */
(function (global) {
  'use strict';

  const S = global.SOLSTICE;
  const TAU = Math.PI * 2;
  const SUN = -Math.PI * 0.75; // la lumière vient toujours du haut-gauche de l'écran
  const INK = '#1a1118';

  /* ---------- Sprites de lueur mis en cache (remplacent shadowBlur, trop coûteux) ---------- */
  const glowCache = new Map();
  function glowSprite(color) {
    if (glowCache.has(color)) return glowCache.get(color);
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, '#fff');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.45)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color;
    g.fillRect(0, 0, 64, 64);
    glowCache.set(color, c);
    return c;
  }
  S.glow = function (ctx, x, y, r, color, alpha = 1) {
    const old = ctx.globalAlpha;
    ctx.globalAlpha = old * alpha;
    ctx.drawImage(glowSprite(color), x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = old;
  };

  /* ---------- Outils de dessin ---------- */
  // Volume sphérique : le point clair reste côté soleil même quand le personnage tourne
  function lit(ctx, x, y, r, light, mid, dark, rot) {
    const a = SUN - rot;
    const g = ctx.createRadialGradient(x + Math.cos(a) * r * 0.45, y + Math.sin(a) * r * 0.45, r * 0.08, x, y, r * 1.08);
    g.addColorStop(0, light);
    g.addColorStop(0.5, mid);
    g.addColorStop(1, dark);
    return g;
  }
  function poly(ctx, pts) {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 2) {
      if (i === 0) ctx.moveTo(pts[0], pts[1]);
      else ctx.lineTo(pts[i], pts[i + 1]);
    }
    ctx.closePath();
  }
  function oval(ctx, x, y, rx, ry, rot = 0) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
  }
  function paint(ctx, fill, stroke, lw = 1.6) {
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  }
  function groundShadow(ctx, x, y, r) {
    ctx.save();
    ctx.translate(x + r * 0.35, y + r * 0.55);
    ctx.scale(1.25, 0.82);
    S.glow(ctx, 0, 0, r * 1.5, '#120a14', 0.75);
    ctx.restore();
  }
  function gearPath(ctx, r, teeth, depth) {
    const n = teeth * 4;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = ((i - 0.5) / n) * TAU;
      const rr = i % 4 < 2 ? r + depth : r;
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
  }

  /* ==================== LE GARDIEN ==================== */
  function drawCape(ctx, p, scale, time) {
    if (!p.trail || p.trail.length < 2) return;
    // À l'arrêt, la traînée se tasse : on garde une longueur de cape minimale derrière le dos
    const bx = -Math.cos(p.angle);
    const by = -Math.sin(p.angle);
    const end = p.trail[p.trail.length - 1];
    const slack = S.Math.clamp(1 - Math.hypot(end.x - p.x, end.y - p.y) / 60, 0, 1);
    const T = p.trail.map((q, i) => ({ x: q.x + bx * i * 7.5 * slack, y: q.y + by * i * 7.5 * slack }));
    const L = [];
    const R = [];
    let px = -Math.cos(p.angle);
    let py = -Math.sin(p.angle);
    for (let i = 0; i < T.length; i++) {
      const a = T[Math.max(0, i - 1)];
      const b = T[Math.min(T.length - 1, i + 1)];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      if (d > 0.5) { px = (b.x - a.x) / d; py = (b.y - a.y) / d; }
      const t = i / (T.length - 1);
      const wave = Math.sin(time * 7 - i * 0.9) * 3.2 * t;
      const half = (9 + t * 7) * scale;
      const cx = T[i].x - py * wave;
      const cy = T[i].y + px * wave;
      L.push(cx - py * half, cy + px * half);
      R.push(cx + py * half, cy - px * half);
    }
    const n = T.length;
    const tail = T[n - 1];
    const body = () => {
      ctx.beginPath();
      ctx.moveTo(L[0], L[1]);
      for (let i = 1; i < n; i++) ctx.lineTo(L[i * 2], L[i * 2 + 1]);
      ctx.quadraticCurveTo(tail.x + px * 9 * scale, tail.y + py * 9 * scale, R[(n - 1) * 2], R[(n - 1) * 2 + 1]);
      for (let i = n - 2; i >= 0; i--) ctx.lineTo(R[i * 2], R[i * 2 + 1]);
      ctx.closePath();
    };
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.translate(5, 8);
    body();
    paint(ctx, 'rgba(18, 10, 18, 0.28)');
    ctx.translate(-5, -8);
    const g = ctx.createLinearGradient(T[0].x, T[0].y, tail.x + px * 6, tail.y + py * 6);
    g.addColorStop(0, '#7d1d1c');
    g.addColorStop(0.45, '#d8432f');
    g.addColorStop(1, '#a92b22');
    body();
    paint(ctx, g, '#4d1015', 1.8);
    // Plis du tissu
    ctx.strokeStyle = 'rgba(70, 10, 16, 0.5)';
    ctx.lineWidth = 1.6;
    for (const k of [0.3, 0.7]) {
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const x = L[i * 2] * (1 - k) + R[i * 2] * k;
        const y = L[i * 2 + 1] * (1 - k) + R[i * 2 + 1] * k;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // Ourlet doré
    ctx.strokeStyle = '#ffce6b';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(L[(n - 1) * 2], L[(n - 1) * 2 + 1]);
    ctx.quadraticCurveTo(tail.x + px * 9 * scale, tail.y + py * 9 * scale, R[(n - 1) * 2], R[(n - 1) * 2 + 1]);
    ctx.stroke();
    ctx.restore();
  }

  function drawSword(ctx) {
    // Poignée à l'origine, lame vers +x
    ctx.lineJoin = 'round';
    S.glow(ctx, 22, 0, 24, '#ffbe4f', 0.35);
    poly(ctx, [5, -3.6, 34, -2.6, 43, 0, 34, 2.6, 5, 3.6]);
    paint(ctx, '#ffd76e', '#6b3f12', 1.4);
    poly(ctx, [6, -2.4, 34, -1.6, 41, 0, 6, 0]);
    paint(ctx, '#fffbe6');
    poly(ctx, [2, -7, 6, -6, 6, 6, 2, 7]);
    paint(ctx, '#e9a93c', '#5a3310', 1.2);
    ctx.fillStyle = '#5c2a1c';
    ctx.fillRect(-6, -1.8, 8, 3.6);
    oval(ctx, -7, 0, 2.4, 2.4);
    paint(ctx, '#ffce6b');
  }

  S.drawHero = function (ctx, p, sim, vis) {
    const time = sim.time;
    const k = vis;
    drawCape(ctx, p, k * 0.9, time);
    groundShadow(ctx, p.x, p.y, p.r * k);

    const speed = Math.hypot(p.vx, p.vy);
    const stride = Math.min(1, speed / 220) * Math.sin(time * 17);
    const slash = p.slashVisTimer > 0 ? S.Math.clamp(p.slashVisTimer / 0.18, 0, 1) : 0;
    const whirl = p.whirlVisTimer > 0 ? (1 - p.whirlVisTimer / 0.34) * TAU : 0;
    const angle = (slash ? p.slashAngle : p.angle) + whirl;
    const blink = p.hurtTimer > 0 && Math.floor(p.hurtTimer * 24) % 2 === 0;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(angle);
    ctx.scale(k * p.squashX, k * p.squashY);
    ctx.lineJoin = 'round';

    // Bottes
    for (const s of [-1, 1]) {
      oval(ctx, 1 + stride * 6 * s, 5 * s, 5.4, 3.4);
      paint(ctx, '#54301f', INK, 1.4);
    }

    // Bras gauche et garde
    oval(ctx, 8, -9, 6.5, 3.4, 0.5);
    paint(ctx, '#d9cdb4', INK, 1.4);
    oval(ctx, 13, -6.500, 3, 3);
    paint(ctx, '#e9a93c', INK, 1.2);

    // Épée : au repos sur le côté, puis balayage synchronisé avec l'arc de frappe
    ctx.save();
    if (slash) {
      const dir = p.slashStep === 1 ? -1 : 1;
      const a = dir * S.Math.lerp(p.slashArc * 0.5, -p.slashArc * 0.5, slash);
      ctx.rotate(a);
      ctx.translate(15, 0);
    } else {
      ctx.translate(11, 11);
      ctx.rotate(-0.28 + Math.sin(time * 2.4) * 0.05);
    }
    drawSword(ctx);
    oval(ctx, -1, 0, 3.3, 3.3);
    paint(ctx, '#e9a93c', INK, 1.2);
    ctx.restore();

    // Torse
    oval(ctx, -1, 0, 8.5, 12.5);
    paint(ctx, lit(ctx, -1, 0, 12.5, '#fffaf0', '#e4d4b6', '#8f7558', angle), INK, 1.8);

    // Épaulières cramoisies cerclées d'or
    for (const s of [-1, 1]) {
      oval(ctx, -2, 11 * s, 7, 5.8);
      paint(ctx, lit(ctx, -2, 11 * s, 7, '#ff8a68', '#cf3b2c', '#6f1719', angle), INK, 1.7);
      ctx.beginPath();
      ctx.ellipse(-2, 11 * s, 5, 3.9, 0, 0, TAU);
      paint(ctx, null, '#ffce6b', 1.2);
    }

    // Casque ivoire, visière sombre et cimier solaire
    oval(ctx, 1.500, 0, 9.4, 8.8);
    paint(ctx, blink ? '#ff8a80' : lit(ctx, 1.5, 0, 9.4, '#ffffff', '#f3e6cc', '#a98f6c', angle), INK, 1.8);
    ctx.beginPath();
    ctx.arc(1.5, 0, 8.2, -0.78, 0.78);
    ctx.arc(1.5, 0, 4.6, 0.7, -0.7, true);
    ctx.closePath();
    paint(ctx, '#2a1a24');
    ctx.fillStyle = '#ffdf7e';
    ctx.fillRect(7.1, -3.6, 1.7, 2.5);
    ctx.fillRect(7.1, 1.1, 1.7, 2.5);
    poly(ctx, [6.5, 0, 0, -2.600, -13, -1.200, -10, 0, -13, 1.200, 0, 2.600]);
    paint(ctx, '#ffbe4f', '#7a4a12', 1);
    ctx.restore();

    // Bouclier stellaire : bulle fine avec éclats
    if (p.shield > 0) {
      const r = p.r * k + 11;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.globalAlpha = 0.75 + Math.sin(time * 5) * 0.15;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      const g = ctx.createRadialGradient(0, 0, r * 0.6, 0, 0, r);
      g.addColorStop(0, 'rgba(94, 234, 212, 0)');
      g.addColorStop(1, 'rgba(94, 234, 212, 0.34)');
      paint(ctx, g, '#5eead4', 1.8);
      ctx.strokeStyle = '#f0fffb';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      for (let i = 0; i < Math.min(p.shield, 6); i++) {
        const a = time * 1.6 + (i / Math.min(p.shield, 6)) * TAU;
        ctx.beginPath();
        ctx.arc(0, 0, r, a, a + 0.35);
        ctx.stroke();
      }
      ctx.restore();
    }
  };

  /* ==================== LES AUTOMATES ==================== */
  // Chaque dessin part d'un rayon de référence de 20 unités, face vers +x. `fl` = éclair d'impact.
  const ART = {
    sentinel(ctx, e, time, a, fl) {
      const step = Math.sin(time * 11 + e.id) * Math.min(1, Math.hypot(e.vx, e.vy) / 80);
      const thrust = e.state === 'telegraph' ? -8 : (e.state === 'lunge' ? 8 : 0);
      for (const s of [-1, 1]) { oval(ctx, step * 6 * s, 7 * s, 7, 4); paint(ctx, '#4a321f', INK, 1.4); }
      // Lance
      ctx.save();
      ctx.translate(thrust, 0);
      ctx.fillStyle = '#6d4526';
      ctx.fillRect(-10, 14, 40, 3.4);
      poly(ctx, [29, 10.500, 48, 15.700, 29, 21, 33, 15.700]);
      paint(ctx, '#ffe9b0', '#6b3f12', 1.4);
      poly(ctx, [32, 15.700, 48, 15.700, 29, 21]);
      paint(ctx, '#d99a3e');
      oval(ctx, 14, 15.700, 4, 4); paint(ctx, '#c89b55', INK, 1.3);
      ctx.restore();
      // Corps
      oval(ctx, -1, 0, 11, 16); paint(ctx, fl || lit(ctx, 0, 0, 16, '#8a6240', '#4b3323', '#21150f', a), INK, 1.8);
      for (const s of [-1, 1]) {
        oval(ctx, -2, 14 * s, 8, 6.500); paint(ctx, fl || lit(ctx, -2, 14 * s, 8, '#ffe7a8', '#c48f42', '#6a431c', a), INK, 1.7);
        oval(ctx, -2, 14 * s, 2, 2); paint(ctx, '#6a431c');
      }
      // Petit bouclier rond
      oval(ctx, 11, -11, 5, 9, 0.35); paint(ctx, fl || lit(ctx, 11, -11, 9, '#ffe7a8', '#b98238', '#5b3817', a), INK, 1.7);
      // Heaume à crête et visière ardente
      oval(ctx, 2, 0, 10, 9.500); paint(ctx, fl || lit(ctx, 2, 0, 10, '#f7d792', '#a8773a', '#4d3018', a), INK, 1.8);
      poly(ctx, [4, -2.500, -15, -2, -18, 0, -15, 2, 4, 2.500]); paint(ctx, '#d2452f', '#5b1414', 1.2);
      S.glow(ctx, 9, 0, 11, '#ff5238', 0.8);
      poly(ctx, [7, -6, 11, -4.500, 11, 4.500, 7, 6]); paint(ctx, '#ff6a45');
      ctx.fillStyle = '#ffe3cf'; ctx.fillRect(8.4, -3, 1.600, 6);
    },

    crossbow(ctx, e, time, a, fl) {
      const draw = S.Math.clamp(1 - e.attackCooldown / 0.8, 0, 1);
      // Cape à pans
      const w = Math.sin(time * 4 + e.id) * 2;
      poly(ctx, [4, -13, -14, -15 + w, -24, -7 + w, -17, 0, -24, 7 - w, -14, 15 - w, 4, 13]);
      paint(ctx, fl || lit(ctx, -8, 0, 19, '#2fa69a', '#12605b', '#07302f', a), INK, 1.8);
      ctx.strokeStyle = 'rgba(4, 34, 34, 0.6)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(-2, -6); ctx.lineTo(-20, -8 + w); ctx.moveTo(-2, 6); ctx.lineTo(-20, 8 - w); ctx.stroke();
      // Arbalète
      ctx.fillStyle = '#6d4526'; ctx.fillRect(4, -2.400, 22, 4.800);
      ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.lineCap = 'round';
      const limb = () => { ctx.beginPath(); ctx.moveTo(13, -20); ctx.quadraticCurveTo(28, -10, 25, 0); ctx.quadraticCurveTo(28, 10, 13, 20); ctx.stroke(); };
      limb();
      ctx.strokeStyle = '#e0ac55'; ctx.lineWidth = 3.4; limb();
      const sx = 17 - draw * 9;
      ctx.strokeStyle = '#d5fff6'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(13, -20); ctx.lineTo(sx, 0); ctx.lineTo(13, 20); ctx.stroke();
      S.glow(ctx, 25, 0, 6 + draw * 10, '#2dd4bf', 0.4 + draw * 0.5);
      poly(ctx, [sx, -1.400, 26, -1.400, 26, -4, 34, 0, 26, 4, 26, 1.400, sx, 1.400]); paint(ctx, '#99f6e4', '#0f5650', 1);
      for (const s of [-1, 1]) { oval(ctx, 10, 6 * s, 4, 3); paint(ctx, '#c89b55', INK, 1.2); }
      // Capuche
      ctx.beginPath(); ctx.moveTo(10, 0); ctx.quadraticCurveTo(9, -11, -2, -11); ctx.quadraticCurveTo(-11, -9, -16, 0);
      ctx.quadraticCurveTo(-11, 9, -2, 11); ctx.quadraticCurveTo(9, 11, 10, 0); ctx.closePath();
      paint(ctx, fl || lit(ctx, -1, 0, 12, '#5ad3c4', '#1b7d75', '#0a403e', a), INK, 1.8);
      oval(ctx, 4.500, 0, 4.500, 6.500); paint(ctx, '#061d20');
      S.glow(ctx, 6, 0, 8, '#5eead4', 0.7);
      ctx.fillStyle = '#d5fff6'; ctx.fillRect(5, -4, 2, 2.600); ctx.fillRect(5, 1.400, 2, 2.600);
    },

    reaper(ctx, e, time, a, fl) {
      const flap = Math.sin(time * 13 + e.id);
      const sweep = e.state === 'telegraph' ? 9 : 0;
      for (const s of [-1, 1]) {
        const y = (v) => v * s * (1 + flap * 0.13);
        ctx.beginPath();
        ctx.moveTo(7, y(5));
        ctx.quadraticCurveTo(12 - sweep, y(18), -2 - sweep, y(33));
        ctx.lineTo(-7 - sweep, y(25)); ctx.lineTo(-14 - sweep, y(27)); ctx.lineTo(-14, y(18));
        ctx.lineTo(-21, y(17)); ctx.lineTo(-15, y(9)); ctx.lineTo(-19, y(6)); ctx.lineTo(-8, y(3));
        ctx.closePath();
        paint(ctx, fl || lit(ctx, -3, y(16), 20, '#7a4a5e', '#3a2434', '#170d18', a), '#ff9f43', 1.7);
        ctx.strokeStyle = 'rgba(255, 159, 67, 0.4)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(4, y(8)); ctx.lineTo(-7 - sweep, y(25)); ctx.moveTo(2, y(7)); ctx.lineTo(-14, y(18)); ctx.stroke();
        // Serres-faux
        ctx.beginPath(); ctx.moveTo(6, y(9)); ctx.quadraticCurveTo(24, y(18), 27, y(4)); ctx.quadraticCurveTo(18, y(10), 9, y(5)); ctx.closePath();
        paint(ctx, '#ffe0a0', '#7a3a12', 1.2);
      }
      poly(ctx, [-8, -5, -28, -5, -23, 0, -28, 5, -8, 5]); paint(ctx, fl || '#2a1826', '#c46a2c', 1.2);
      oval(ctx, -2, 0, 12, 7.500); paint(ctx, fl || lit(ctx, -2, 0, 12, '#8a5a6e', '#432a3b', '#1a0e1a', a), INK, 1.7);
      // Masque de rapace
      ctx.beginPath(); ctx.moveTo(23, 0); ctx.quadraticCurveTo(13, -9, 4, -7); ctx.lineTo(1, 0); ctx.lineTo(4, 7); ctx.quadraticCurveTo(13, 9, 23, 0); ctx.closePath();
      paint(ctx, fl || lit(ctx, 9, 0, 11, '#fff1d0', '#e0ab62', '#7d4a22', a), INK, 1.6);
      S.glow(ctx, 9, 0, 11, '#ff9f43', 0.6);
      poly(ctx, [7, -5, 13, -3, 8, -1.500]); paint(ctx, '#b52a14');
      poly(ctx, [7, 5, 13, 3, 8, 1.500]); paint(ctx, '#b52a14');
    },

    colossus(ctx, e, time, a, fl) {
      const wind = e.state === 'telegraph' ? S.Math.clamp(1 - e.stateTimer / 0.82, 0, 1) : 0;
      const heat = 0.55 + Math.sin(time * 4 + e.id) * 0.2 + wind * 0.5;
      const step = Math.sin(time * 6 + e.id) * Math.min(1, Math.hypot(e.vx, e.vy) / 60);
      // Poings de pierre
      for (const s of [-1, 1]) {
        const fx = 13 + step * 3 * s - wind * 9;
        const fy = (17 + wind * 3) * s;
        poly(ctx, [-3, 13 * s, fx - 2, fy - 5, fx + 4, fy + 4 * s, 0, 20 * s]); paint(ctx, fl || '#2c2532', INK, 1.4);
        poly(ctx, [fx - 6, fy - 4, fx - 1, fy - 7, fx + 6, fy - 5, fx + 8, fy + 1, fx + 4, fy + 6, fx - 4, fy + 6]);
        paint(ctx, fl || lit(ctx, fx, fy, 8, '#9d8fa6', '#50465a', '#201a26', a), INK, 1.7);
        if (wind > 0) S.glow(ctx, fx, fy, 13, '#ff5a30', wind);
      }
      // Plaques d'obsidienne
      poly(ctx, [12, -9, 14, 0, 12, 9, 4, 18, -9, 17, -17, 8, -18, -4, -11, -16, 3, -18]);
      paint(ctx, fl || lit(ctx, 0, 0, 19, '#8f8299', '#443b4c', '#17121c', a), INK, 2);
      poly(ctx, [3, -18, -11, -16, -5, -6, 5, -8]); paint(ctx, 'rgba(255, 240, 255, 0.10)');
      poly(ctx, [4, 18, -9, 17, -5, 7, 5, 8]); paint(ctx, 'rgba(0, 0, 0, 0.2)');
      // Fissures en fusion
      ctx.lineCap = 'round';
      const cracks = () => {
        ctx.beginPath();
        ctx.moveTo(-3, -4); ctx.lineTo(-8, -9); ctx.lineTo(-7, -14); ctx.moveTo(-8, -9); ctx.lineTo(-14, -8);
        ctx.moveTo(-3, 4); ctx.lineTo(-7, 9); ctx.lineTo(-4, 14); ctx.moveTo(-7, 9); ctx.lineTo(-13, 9);
        ctx.moveTo(-5, 0); ctx.lineTo(-15, 1);
        ctx.stroke();
      };
      ctx.strokeStyle = `rgba(255, 70, 30, ${0.5 * heat})`; ctx.lineWidth = 4; cracks();
      ctx.strokeStyle = '#ffb067'; ctx.lineWidth = 1.3; cracks();
      // Cerclage de laiton et cœur
      oval(ctx, -1, 0, 7.500, 7.500); paint(ctx, '#2a1210', '#d8a24e', 2.2);
      S.glow(ctx, -1, 0, 17, '#ff4a26', heat);
      oval(ctx, -1, 0, 4.200, 4.200); paint(ctx, '#ffd9a0');
      // Tête
      poly(ctx, [7, -6, 14, -5, 17, 0, 14, 5, 7, 6]); paint(ctx, fl || lit(ctx, 11, 0, 8, '#a99bb2', '#574c61', '#241d2a', a), INK, 1.6);
      ctx.fillStyle = '#ff6a45'; ctx.fillRect(13, -3.500, 1.800, 2.400); ctx.fillRect(13, 1.100, 1.800, 2.400);
    },

    priest(ctx, e, time, a, fl) {
      // Halo d'éclipse
      ctx.save();
      ctx.translate(-5, 0);
      ctx.rotate(time * 0.7);
      S.glow(ctx, 0, 0, 34, '#e879f9', 0.4);
      ctx.beginPath(); ctx.arc(0, 0, 21, 0, TAU); paint(ctx, null, '#6b21a8', 4);
      ctx.beginPath(); ctx.arc(0, 0, 21, 0, TAU); paint(ctx, null, '#f5b8ff', 1.8);
      for (let i = 0; i < 8; i++) {
        ctx.rotate(TAU / 8);
        poly(ctx, [21, -2.500, i % 2 ? 26 : 31, 0, 21, 2.500]); paint(ctx, '#f5b8ff', '#6b21a8', 0.8);
      }
      ctx.restore();
      // Robe ondulante
      ctx.beginPath();
      for (let i = 0; i <= 24; i++) {
        const t = (i / 24) * TAU;
        const back = 0.5 - 0.5 * Math.cos(t);
        const r = 13 + back * 5 + Math.sin(t * 6 + time * 4) * 1.3 * back;
        const x = Math.cos(t) * r - 2;
        const y = Math.sin(t) * r;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      paint(ctx, fl || lit(ctx, -2, 0, 18, '#a35ac4', '#54246d', '#220b33', a), INK, 1.8);
      ctx.strokeStyle = 'rgba(250, 204, 120, 0.8)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-17, 0); ctx.lineTo(6, 0); ctx.stroke();
      // Mains chargées d'énergie
      for (const s of [-1, 1]) {
        const fy = (12 + Math.sin(time * 3 + s) * 1.5) * s;
        S.glow(ctx, 14, fy, 11, '#e879f9', 0.9);
        oval(ctx, 14, fy, 3, 3); paint(ctx, '#fff0fb', '#a21caf', 1.2);
      }
      // Mitre
      poly(ctx, [11, 0, 3, -8.500, -9, -6, -13, 0, -9, 6, 3, 8.500]);
      paint(ctx, fl || lit(ctx, 0, 0, 11, '#fff3dc', '#e2bf85', '#86582c', a), INK, 1.7);
      oval(ctx, 0, 0, 4.600, 4.600); paint(ctx, '#1b0b2a', '#c026d3', 1.4);
      ctx.beginPath(); ctx.arc(0, 0, 4.600, 0.6, 2.8); paint(ctx, null, '#ffd0ff', 1.6);
    },

    warden(ctx, e, time, a, fl) {
      const step = Math.sin(time * 8 + e.id) * Math.min(1, Math.hypot(e.vx, e.vy) / 70);
      for (const s of [-1, 1]) { oval(ctx, step * 5 * s, 8 * s, 8, 5); paint(ctx, '#3a2515', INK, 1.4); }
      // Masse
      ctx.fillStyle = '#5d3a20'; ctx.fillRect(-4, 16, 22, 4);
      ctx.save(); ctx.translate(20, 18); ctx.rotate(0.3); gearPath(ctx, 5.500, 7, 2.600); paint(ctx, fl || '#d29a48', INK, 1.4); oval(ctx, 0, 0, 2, 2); paint(ctx, '#5b3817'); ctx.restore();
      // Cuirasse
      oval(ctx, -2, 0, 14, 17.500); paint(ctx, fl || lit(ctx, -2, 0, 17.500, '#c99655', '#76502a', '#2f1d10', a), INK, 2);
      for (const s of [-1, 1]) {
        oval(ctx, -3, 15 * s, 9, 7); paint(ctx, fl || lit(ctx, -3, 15 * s, 9, '#fff0b8', '#d29a48', '#6a431c', a), INK, 1.8);
        ctx.beginPath(); ctx.arc(-3, 15 * s, 5, 0, TAU); paint(ctx, null, 'rgba(90, 52, 20, 0.7)', 1.3);
      }
      // Casque à cornes
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(-1, 7 * s); ctx.quadraticCurveTo(0, 16 * s, 11, 14 * s); ctx.quadraticCurveTo(5, 11 * s, 6, 6 * s); ctx.closePath();
        paint(ctx, '#f6e6c2', INK, 1.4);
      }
      oval(ctx, 1, 0, 10, 9.500); paint(ctx, fl || lit(ctx, 1, 0, 10, '#fff0b8', '#c08a3f', '#573618', a), INK, 1.8);
      ctx.fillStyle = '#2a180e'; ctx.fillRect(5, -5.500, 4, 11);
      S.glow(ctx, 7.500, 0, 9, '#ffbe4f', 0.8);
      ctx.fillStyle = '#fff1b8'; ctx.fillRect(6.400, -4, 1.800, 8);
    },

    hexer(ctx, e, time, a, fl) {
      // Pattes d'araignée articulées
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const legs = () => {
        ctx.beginPath();
        for (const s of [-1, 1]) {
          for (let i = 0; i < 4; i++) {
            const base = 0.55 + i * 0.62;
            const w = Math.sin(time * 9 + i * 1.9 + s) * 0.13;
            const kx = Math.cos(base + w) * 19; const ky = Math.sin(base + w) * 19 * s;
            ctx.moveTo(Math.cos(base) * 7, Math.sin(base) * 7 * s);
            ctx.lineTo(kx, ky);
            ctx.lineTo(Math.cos(base + w + (i < 2 ? -0.22 : 0.22)) * 31, Math.sin(base + w + (i < 2 ? -0.22 : 0.22)) * 31 * s);
          }
        }
        ctx.stroke();
      };
      ctx.strokeStyle = INK; ctx.lineWidth = 5; legs();
      ctx.strokeStyle = fl || '#9b6bd1'; ctx.lineWidth = 2.4; legs();
      // Abdomen au sceau lumineux
      oval(ctx, -10, 0, 13, 11.500); paint(ctx, fl || lit(ctx, -10, 0, 13, '#8b5cc9', '#3f2068', '#160826', a), INK, 1.8);
      ctx.save(); ctx.translate(-11, 0); ctx.rotate(-time * 1.2);
      S.glow(ctx, 0, 0, 15, '#e879f9', 0.6);
      ctx.beginPath();
      // Toile : huit rayons et deux fils
      for (let i = 0; i < 8; i++) {
        const t = (i / 8) * TAU;
        const n = ((i + 1) / 8) * TAU;
        ctx.moveTo(0, 0); ctx.lineTo(Math.cos(t) * 8.500, Math.sin(t) * 8.500);
        for (const q of [4, 7]) { ctx.moveTo(Math.cos(t) * q, Math.sin(t) * q); ctx.quadraticCurveTo(Math.cos((t + n) / 2) * q * 0.75, Math.sin((t + n) / 2) * q * 0.75, Math.cos(n) * q, Math.sin(n) * q); }
      }
      paint(ctx, null, '#ffd0ff', 1);
      ctx.restore();
      // Buste, masque et yeux multiples
      oval(ctx, 5, 0, 8.500, 8); paint(ctx, fl || lit(ctx, 5, 0, 8.500, '#a97be0', '#55308a', '#200e38', a), INK, 1.7);
      ctx.beginPath(); ctx.moveTo(17, 0); ctx.quadraticCurveTo(14, -7, 7, -6); ctx.lineTo(5, 0); ctx.lineTo(7, 6); ctx.quadraticCurveTo(14, 7, 17, 0); ctx.closePath();
      paint(ctx, fl || '#f3e8ff', INK, 1.4);
      ctx.fillStyle = '#c026d3';
      for (const [x, y] of [[11, -3], [11, 3], [14, -1.600], [14, 1.600], [8.500, -2], [8.500, 2]]) { ctx.beginPath(); ctx.arc(x, y, 1.200, 0, TAU); ctx.fill(); }
    },
  };

  S.drawEnemyBody = function (ctx, e, time, vis) {
    if (e.type === 'boss') { drawBoss(ctx, e, time); return; }
    const k = (e.r / 20) * vis;
    if (e.champion) {
      // Champion : halo doré et couronne de rayons
      S.glow(ctx, 0, 0, e.r * vis * 2.3, '#ffc94f', 0.75);
      ctx.save();
      ctx.rotate(time * 0.8);
      for (let i = 0; i < 8; i++) {
        ctx.rotate(TAU / 8);
        poly(ctx, [e.r * vis * 1.32, -4, e.r * vis * 1.62, 0, e.r * vis * 1.32, 4]);
        paint(ctx, '#ffe39a', INK, 1.2);
      }
      ctx.restore();
    }
    const flash = e.hitFlash > 0 ? '#fff6e5' : null;
    ctx.save();
    ctx.rotate(e.angle);
    ctx.scale(k, k);
    ctx.lineJoin = 'round';
    ART[e.type](ctx, e, time, e.angle, flash);
    ctx.restore();

    // Pavois : son orientation est indépendante du corps, les coups de face sont bloqués
    if (e.type === 'warden') {
      const up = e.stagger <= 0;
      const rot = e.shieldAngle !== undefined ? e.shieldAngle : e.angle;
      ctx.save();
      ctx.rotate(rot);
      ctx.scale(k, k);
      ctx.globalAlpha *= up ? 1 : 0.45;
      if (up) S.glow(ctx, 22, 0, 26, '#ffd984', 0.35);
      ctx.beginPath();
      ctx.arc(0, 0, 28, -0.95, 0.95);
      ctx.arc(0, 0, 21, 0.95, -0.95, true);
      ctx.closePath();
      paint(ctx, lit(ctx, 24, 0, 22, '#fff4c8', '#d69d4a', '#7a4d1f', rot), INK, 2);
      ctx.beginPath(); ctx.arc(0, 0, 24.500, -0.82, 0.82); paint(ctx, null, 'rgba(94, 54, 18, 0.75)', 1.4);
      for (const t of [-0.75, -0.38, 0.38, 0.75]) { oval(ctx, Math.cos(t) * 24.500, Math.sin(t) * 24.500, 1.700, 1.700); paint(ctx, '#fff4c8', '#7a4d1f', 0.8); }
      poly(ctx, [28.500, 0, 24, -4.500, 20.500, 0, 24, 4.500]); paint(ctx, '#ff7b54', INK, 1.2);
      ctx.restore();
    }
  };

  /* ==================== LES BOSS ==================== */
  const BOSS_SKIN = {
    floraison: { hi: '#e6fff4', mid: '#4fb59a', lo: '#123f3c', edge: '#9ff5dc', glows: ['#5eead4', '#f472b6'], face: ['#27564f', '#10302f', '#061716'], hand: '#ffe3f1' },
    prisme: { hi: '#f2f6ff', mid: '#7f97e6', lo: '#232a6b', edge: '#c3d2ff', glows: ['#93b4ff', '#c084fc'], face: ['#2c3578', '#141a44', '#070a20'], hand: '#ffffff' },
  };

  // Parure de chaque gardien, dessinée derrière le cadran
  function petals(ctx, r, C, spin, time) {
    for (const [n, len, wide, dir, tone] of [[8, 40, 17, 0.5, '#d9508f'], [8, 27, 13, -0.35, C.mid]]) {
      for (let i = 0; i < n; i++) {
        ctx.save();
        ctx.rotate((i / n) * TAU + spin * dir);
        const l = r + len + Math.sin(time * 2.2 + i) * 4;
        ctx.beginPath(); ctx.moveTo(r - 8, -6);
        ctx.quadraticCurveTo(r + len * 0.45, -wide, l, 0);
        ctx.quadraticCurveTo(r + len * 0.45, wide, r - 8, 6);
        ctx.closePath();
        paint(ctx, tone, INK, 2);
        ctx.beginPath(); ctx.moveTo(r, 0); ctx.lineTo(l - 9, 0); paint(ctx, null, C.hi, 1.4);
        ctx.restore();
      }
    }
  }

  function shards(ctx, r, C, spin, time) {
    for (let i = 0; i < 9; i++) {
      ctx.save();
      ctx.rotate((i / 9) * TAU + spin * 0.45);
      const l = r + (i % 3 === 0 ? 46 : 30) + Math.sin(time * 1.8 + i * 1.7) * 4;
      poly(ctx, [r - 4, -11, r + 12, -13, l, 0, r + 12, 13, r - 4, 11]); paint(ctx, C.mid, INK, 2);
      poly(ctx, [r - 4, -11, r + 12, -13, l, 0, r - 4, 0]); paint(ctx, C.hi);
      ctx.restore();
    }
  }

  function drawBoss(ctx, e, time) {
    const ecl = e.variant === 'eclipse';
    const rage = e.phase === 3;
    const r = e.r;
    const C = BOSS_SKIN[e.variant] ? { ...BOSS_SKIN[e.variant], glow: BOSS_SKIN[e.variant].glows[rage ? 1 : 0] } : ecl
      ? { hi: '#ffd9ff', mid: '#b266e0', lo: '#3b1466', edge: '#f0abfc', glow: rage ? '#a855f7' : '#e879f9', face: ['#3a1d5c', '#170a2b', '#07030f'], hand: '#fdf0ff' }
      : { hi: '#fff3bf', mid: '#d69a45', lo: '#5e3816', edge: '#ffce6b', glow: rage ? '#ff4d2e' : '#ffae3d', face: ['#5b3a4a', '#2c1a29', '#110910'], hand: '#fff6cf' };
    const spin = time * (rage ? 0.9 : 0.45);
    const flash = e.hitFlash > 0;
    const metal = (rot) => lit(ctx, 0, 0, r + 24, C.hi, C.mid, C.lo, rot);

    S.glow(ctx, 0, 0, r * (2.15 + Math.sin(time * 3) * 0.08), C.glow, ecl ? 0.6 : 0.42);

    if (e.variant === 'floraison') petals(ctx, r, C, spin, time);
    else if (e.variant === 'prisme') shards(ctx, r, C, spin, time);
    else if (ecl) {
      // Couronne solaire : flammes derrière le disque noir
      ctx.save();
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * TAU + spin * 0.35;
        const len = r + 20 + Math.sin(time * 3.1 + i * 2.3) * 9 + (i % 2 ? 0 : 12);
        ctx.save(); ctx.rotate(a);
        ctx.beginPath(); ctx.moveTo(r - 4, -8); ctx.quadraticCurveTo(r + 12, -4, len, 0); ctx.quadraticCurveTo(r + 12, 4, r - 4, 8); ctx.closePath();
        ctx.globalAlpha = 0.85;
        paint(ctx, i % 2 ? C.mid : C.edge);
        ctx.restore();
      }
      ctx.restore();
    } else {
      // Petits rouages satellites entraînés par la grande roue
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU + spin * 0.4;
        ctx.save();
        ctx.translate(Math.cos(a) * (r + 17), Math.sin(a) * (r + 17));
        ctx.rotate(-spin * 3 + i);
        gearPath(ctx, 14, 8, 5); paint(ctx, lit(ctx, 0, 0, 18, C.hi, '#b47a35', C.lo, -spin * 3 + i), INK, 2);
        oval(ctx, 0, 0, 5, 5); paint(ctx, '#2c1a29', C.edge, 1.6);
        ctx.restore();
      }
      ctx.save();
      ctx.rotate(spin);
      gearPath(ctx, r + 9, 18, 8);
      paint(ctx, metal(spin), INK, 2.4);
      for (let i = 0; i < 18; i++) { ctx.rotate(TAU / 18); oval(ctx, r + 6, 0, 1.800, 1.800); paint(ctx, C.lo); }
      ctx.restore();
    }

    // Lunette de métal
    ctx.beginPath(); ctx.arc(0, 0, r + 2, 0, TAU); paint(ctx, metal(0), INK, 2.4);
    // Cadran
    ctx.beginPath(); ctx.arc(0, 0, r - 5, 0, TAU);
    const fg = ctx.createRadialGradient(-r * 0.3, -r * 0.35, 4, 0, 0, r);
    C.face.forEach((c, i) => fg.addColorStop(i / 2, c));
    paint(ctx, flash ? '#fff6e5' : fg, INK, 1.6);

    // Graduations : douze heures, les quarts marqués d'un losange
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * TAU;
      const hour = i % 5 === 0;
      const c = Math.cos(a); const s = Math.sin(a);
      ctx.beginPath(); ctx.moveTo(c * (r - 8), s * (r - 8)); ctx.lineTo(c * (r - (hour ? 15 : 10.500)), s * (r - (hour ? 15 : 10.500)));
      ctx.globalAlpha = hour ? 0.95 : 0.4;
      paint(ctx, null, C.edge, hour ? 2.6 : 1);
      ctx.globalAlpha = 1;
      if (i % 15 === 0) { ctx.save(); ctx.rotate(a); poly(ctx, [r - 14, 0, r - 19, -4, r - 24, 0, r - 19, 4]); paint(ctx, C.hi); ctx.restore(); }
    }

    // Rouage visible à travers le cadran ajouré
    ctx.save();
    ctx.rotate(-spin * 1.6);
    ctx.globalAlpha = 0.55;
    gearPath(ctx, r * 0.42, 12, 5); paint(ctx, null, C.mid, 2.4);
    for (let i = 0; i < 6; i++) { ctx.rotate(TAU / 6); ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(r * 0.42, 0); paint(ctx, null, C.mid, 2); }
    ctx.restore();

    // Fêlures ardentes à mesure que les phases avancent
    if (e.phase >= 2) {
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const crack = (a, n) => {
        ctx.beginPath();
        for (let i = 0; i <= n; i++) {
          const rr = r - 6 - i * 8;
          const t = a + (i % 2 ? 0.13 : -0.05) * (1 + i * 0.2);
          if (i === 0) ctx.moveTo(Math.cos(t) * rr, Math.sin(t) * rr); else ctx.lineTo(Math.cos(t) * rr, Math.sin(t) * rr);
        }
        ctx.strokeStyle = C.glow; ctx.lineWidth = 4; ctx.globalAlpha = 0.5; ctx.stroke();
        ctx.strokeStyle = '#fff3e0'; ctx.lineWidth = 1.4; ctx.globalAlpha = 0.95; ctx.stroke();
      };
      const list = rage ? [0.5, 1.7, 2.6, 3.9, 5.2] : [0.5, 2.6, 5.2];
      list.forEach((a, i) => crack(a, 3 + (i % 2)));
      ctx.restore();
    }

    // Petite aiguille puis grande aiguille : cette dernière indique la direction du rayon
    ctx.save(); ctx.rotate(e.clockAngle * 0.35 + 2); poly(ctx, [-7, -2.500, r * 0.4, -3.500, r * 0.52, 0, r * 0.4, 3.500, -7, 2.500]); paint(ctx, C.mid, INK, 1.4); ctx.restore();
    ctx.save();
    ctx.rotate(e.clockAngle);
    S.glow(ctx, r * 0.6, 0, 20, C.glow, 0.7);
    poly(ctx, [-15, -4, -9, 0, -15, 4, 4, 4, r * 0.62, 5.500, r + 4, 0, r * 0.62, -5.500, 4, -4]);
    paint(ctx, C.hand, INK, 1.8);
    ctx.restore();

    // Cœur
    const pulse = 1 + Math.sin(time * (4 + e.phase * 2)) * 0.12;
    S.glow(ctx, 0, 0, 32 * pulse, C.glow, 1);
    oval(ctx, 0, 0, 10.500, 10.500); paint(ctx, metal(0), INK, 1.8);
    if (ecl) {
      oval(ctx, 0, 0, 7, 7); paint(ctx, '#07030f');
      ctx.beginPath(); ctx.arc(0, 0, 7, time, time + 2.4); paint(ctx, null, '#ffd9ff', 2.4);
    } else {
      oval(ctx, 0, 0, 6 * pulse, 6 * pulse); paint(ctx, '#fff9db');
    }

    // Reflet de verre
    ctx.beginPath(); ctx.arc(0, 0, r - 8, -2.7, -1.75); ctx.arc(-4, -4, r - 16, -1.8, -2.65, true); ctx.closePath();
    paint(ctx, 'rgba(255, 255, 255, 0.13)');
  }
})(typeof window !== 'undefined' ? window : globalThis);

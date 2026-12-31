/* SOLSTICE — Jeu d'icônes vectorielles partagé entre le DOM (SVG) et le Canvas (Path2D), grille 24×24 */
(function (global) {
  'use strict';

  const S = global.SOLSTICE;

  // s : tracés au trait · f : formes pleines
  const ICONS = {
    // Compétences
    attack: { s: 'M4 20l4-4M6 14l4 4M9 15L19 5V3h-2L7 13' , f: 'M9 15L19 5V3l-1.2.6L8.4 13.6z' },
    parry: { s: 'M12 3l8 3v6c0 5-3.4 7.8-8 9.500-4.600-1.700-8-4.500-8-9.500V6z', f: 'M12 7l1.300 3.200L16.500 11.500 13.300 12.800 12 16l-1.300-3.200L7.500 11.500l3.200-1.300z' },
    dash: { s: 'M4 7l5 5-5 5M10 7l5 5-5 5M16 7l5 5-5 5' },
    lance: { s: 'M3 21L14 10M5.500 15.500l3 3', f: 'M21 3l-3 9-3-3-3-3z' },
    whirl: { s: 'M12 4a8 8 0 0 1 8 8M12 20a8 8 0 0 1-8-8M12 8a4 4 0 0 0-4 4M12 16a4 4 0 0 0 4-4', f: 'M22 11l-2 4-2.500-3.500zM2 13l2-4 2.500 3.500z' },
    burst: { s: 'M12 2v4M12 18v4M2 12h4M18 12h4M5 5l2.800 2.800M16.200 16.200L19 19M19 5l-2.800 2.800M7.800 16.200L5 19', f: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z' },
    // Pouvoirs
    chrono_line: { s: 'M6 3h12M6 21h12M7.500 3c0 5 3.500 6 4.500 9-1 3-4.500 4-4.500 9M16.500 3c0 5-3.500 6-4.500 9 1 3 4.500 4 4.500 9', f: 'M9 20c.6-2 2-2.800 3-3.800 1 1 2.400 1.800 3 3.800z' },
    cheat_volley: { f: 'M13.500 2L5 13.500h5.500L9 22l9.500-12H13z' },
    solar_nova: { s: 'M12 1.500v3M12 19.500v3M1.500 12h3M19.500 12h3M4.600 4.600l2 2M17.400 17.400l2 2M19.400 4.600l-2 2M6.600 17.400l-2 2M12 6.500a5.500 5.500 0 1 0 0 11 5.500 5.500 0 0 0 0-11z', f: 'M12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z' },
    mirror_storm: { s: 'M12 2l3 5-3 5-3-5zM12 12l3 5-3 5-3-5z', f: 'M2 12l5-3 2.500 3L7 15zM22 12l-5-3-2.500 3L17 15z' },
    // Reliques
    mirror_blade: { s: 'M12 2l7 10-7 10L5 12zM12 2v20', f: 'M12 5v14l5-7z' },
    phoenix_ash: { s: 'M12 21c-4 0-6.500-2.600-6.500-6 0-4.500 4-5.500 4.500-12 4 2 4 5 4 7 1-.6 1.700-1.500 2-3 2 2 2.500 5 2.500 8 0 3.400-2.500 6-6.500 6z', f: 'M12 19c-1.800 0-3-1.200-3-2.800 0-2 1.800-2.700 2.500-5.200 2 1.300 3.500 3 3.500 5.200 0 1.600-1.200 2.800-3 2.800z' },
    brass_heart: { s: 'M12 20.500C6 16.500 3 13 3 9a4.500 4.500 0 0 1 9-1.500A4.500 4.500 0 0 1 21 9c0 4-3 7.500-9 11.500z', f: 'M13 8l-4 5h2.600L11 17l4-5.200h-2.600z' },
    double_dawn: { s: 'M4 5c7 0 11 4 11 14M9 3c7 1 11 6 11 13', f: 'M4 9c4 0 7 3 7 10-1.500-4.500-3.500-7.500-7-10z' },
    golden_hourglass: { s: 'M6 3h12M6 21h12M8 3v3c0 3 8 9 8 12v3M16 3v3c0 3-8 9-8 12v3', f: 'M9.500 19.500L12 16l2.500 3.500zM10 6h4l-2 3z' },
    stellar_aegis: { s: 'M12 2.500l8 3V12c0 4.800-3.400 7.800-8 9.500C7.400 19.800 4 16.800 4 12V5.500z', f: 'M12 7l1.500 3.200 3.500.4-2.600 2.400.7 3.500-3.100-1.700-3.100 1.700.7-3.500L7 10.600l3.500-.4z' },
    solar_lance: { s: 'M12 22V9M8.500 13h7', f: 'M12 1.500L15.500 9 12 11 8.500 9z' },
    swift_zephyr: { s: 'M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7' },
    eclipse_crown: { s: 'M4 18h16M4 18L3 8l5 4 4-7 4 7 5-4-1 10', f: 'M12 12.500a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600z' },
    aegis_echo: { s: 'M12 7l4 1.500V12c0 2.400-1.700 4-4 5-2.300-1-4-2.600-4-5V8.500zM4 5c-2 4-2 10 0 14M20 5c2 4 2 10 0 14' },
    twin_lance: { s: 'M7 22V10M17 22V10M4.500 14h5M14.500 14h5', f: 'M7 2l2.500 6L7 10 4.500 8zM17 2l2.500 6-2.500 2-2.500-2z' },
    vampiric_dawn: { s: 'M12 2.500C8 8 5.500 11.500 5.500 15a6.500 6.500 0 0 0 13 0c0-3.500-2.500-7-6.500-12.500z', f: 'M11 11h2v3h3v2h-3v3h-2v-3H8v-2h3z' },
    chrono_pendulum: { s: 'M5 3h14M12 3l4.500 11M12 3L7 8M12 3v5', f: 'M17.500 14a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z' },
    starfall: { s: 'M3 3l6 6M9 2l4 4M2 9l4 4', f: 'M15 8.500l1.800 3.900 4.200.5-3.100 2.900.8 4.200-3.700-2.100-3.700 2.100.8-4.200L9 12.900l4.200-.5z' },
    solar_boots: { s: 'M8 3h5v9l6 3.500c1 .6 1.500 1.500 1.500 2.500v1H6v-5zM6 21.500h14.500M2 7h3M1 11h4', f: 'M8 12.500h5l1.500 1-6.500 1z' },
    // Bonus et soins
    heal: { f: 'M9.500 3h5v6.500H21v5h-6.500V21h-5v-6.500H3v-5h6.500z' },
    overdrive: { s: 'M4 20l3-3M20 20l-3-3M5 15l4 4M19 15l-4 4', f: 'M4 3l12 12-2 2L4 6zM20 3L8 15l2 2L20 6z' },
    swift: { f: 'M4 5l8 7-8 7zM12 5l8 7-8 7z' },
    aegis: { f: 'M12 2.500l8 3V12c0 4.800-3.400 7.800-8 9.500C7.400 19.800 4 16.800 4 12V5.500z' },
    solar: { s: 'M12 2v3M12 19v3M2 12h3M19 12h3', f: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z' },
    invuln: { f: 'M12 2l2.500 7.500L22 12l-7.500 2.500L12 22l-2.500-7.500L2 12l7.500-2.500z' },
    // Talents
    vitality: { f: 'M12 20.500C6 16.500 3 13 3 9a4.500 4.500 0 0 1 9-1.500A4.500 4.500 0 0 1 21 9c0 4-3 7.500-9 11.500z' },
  };
  Object.assign(ICONS, {
    vigor: ICONS.overdrive,
    astral_flux: ICONS.swift_zephyr,
    starlight_shield: ICONS.stellar_aegis,
    solar_resonance: ICONS.phoenix_ash,
    eclipse_mastery: ICONS.eclipse_crown,
  });

  S.hasIcon = (id) => Object.prototype.hasOwnProperty.call(ICONS, id);

  S.iconSvg = function (id) {
    const ic = ICONS[id];
    if (!ic) return '';
    return '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">'
      + (ic.f ? `<path d="${ic.f}" fill="currentColor"/>` : '')
      + (ic.s ? `<path d="${ic.s}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>` : '')
      + '</svg>';
  };

  const pathCache = new Map();
  S.drawIcon = function (ctx, id, x, y, size, color) {
    const ic = ICONS[id];
    if (!ic) return;
    if (!pathCache.has(id)) pathCache.set(id, { s: ic.s && new Path2D(ic.s), f: ic.f && new Path2D(ic.f) });
    const p = pathCache.get(id);
    ctx.save();
    ctx.translate(x - size / 2, y - size / 2);
    ctx.scale(size / 24, size / 24);
    ctx.fillStyle = ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.lineCap = ctx.lineJoin = 'round';
    if (p.f) ctx.fill(p.f);
    if (p.s) ctx.stroke(p.s);
    ctx.restore();
  };
})(typeof window !== 'undefined' ? window : globalThis);

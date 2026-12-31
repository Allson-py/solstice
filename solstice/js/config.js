/* SOLSTICE — Configuration, constantes, reliques et utilitaires partagés */
(function (global) {
  'use strict';

  const S = global.SOLSTICE = global.SOLSTICE || {};

  S.ARENA = {
    RADIUS: 520,         // Rayon praticable de l'observatoire circulaire
    OBELISK_COUNT: 4,
    OBELISK_DIST: 315,
    OBELISK_RADIUS: 28,
    POOL_DIST: 385,
    POOL_RADIUS: 56,
  };

  S.PALETTE = {
    skyTop: '#13172a',
    skyMid: '#241f3a',
    skyHorizon: '#422c3d',
    sunGlow: '#f6a756',
    marbleLight: '#e3d1b3',
    marbleMid: '#c8b08a',
    marbleDark: '#9e8462',
    marbleShadow: '#5e4c3d',
    brassLight: '#f3d085',
    brassMid: '#c79246',
    brassDark: '#734f24',
    poolDeep: '#0d4f52',
    poolGlow: '#2dd4bf',
    heroCloak: '#d84a38',
    heroCloakDark: '#8b241d',
    heroTrim: '#ffd984',
    heroArmor: '#fff7e6',
    ivory: '#fff6e5',
    gold: '#ffbe4f',
    vermilion: '#ff6e3b',
    crimson: '#ef4444',
    teal: '#2dd4bf',
    obsidian: '#121524',
    enemyMetal: '#6e5235',
    enemyCore: '#ff5238',
    enemyArcane: '#38f0d8',
  };

  S.PLAYER = {
    RADIUS: 16,
    MAX_HP: 100,
    SPEED: 295,
    ACCEL: 2400,
    FRICTION: 1850,
    DASH_SPEED: 760,
    DASH_DURATION: 0.165,
    DASH_COOLDOWN: 0.72,
    DASH_CHARGES: 2,
    DASH_IFRAMES: 0.21,
    ECLIPSE_WINDOW: 0.19,
    ATTACK_RANGE: 96,
    ATTACK_ARC: Math.PI * 0.74,
    ATTACK_COOLDOWN: 0.23,
    ATTACK_COMBO_WINDOW: 0.65,
    ATTACK_DAMAGE: [24, 28, 44],
    LANCE_COOLDOWN: 2.5,
    LANCE_DAMAGE: 46,
    WHIRL_COOLDOWN: 4.0,
    WHIRL_RADIUS: 132,
    WHIRL_DAMAGE: 38,
    PARRY_DURATION: 0.24,
    PARRY_PERFECT_WINDOW: 0.14,
    PARRY_COOLDOWN: 0.42,
    PARRY_RADIUS: 82,
    PARRY_PUSH_FORCE: 340,
    MAX_ENERGY: 100,
    BURST_RADIUS: 340,
    HURT_IFRAMES: 0.65,
  };

  S.RELICS = [
    {
      id: 'mirror_blade',
      symbol: '◈',
      rarity: 'PRISME',
      name: 'Lame de Miroir',
      desc: 'Chaque projectile renvoyé se divise en 3 traits dorés perforants (+25 % dégâts).',
    },
    {
      id: 'phoenix_ash',
      symbol: '✹',
      rarity: 'SOLAIRE',
      name: 'Cendres du Phénix',
      desc: 'Votre Élan laisse une traînée de braises brûlantes qui blessent et ralentissent.',
    },
    {
      id: 'brass_heart',
      symbol: '✦',
      rarity: 'TEMPÊTE',
      name: 'Cœur d’Airain',
      desc: 'Les Parades Parfaites libèrent un arc de foudre dorée sur l’ennemi le plus proche.',
    },
    {
      id: 'double_dawn',
      symbol: '☽',
      rarity: 'ÉCHO',
      name: 'Aube Double',
      desc: 'Le 3e coup de combo invoque une onde astrale tranchante à longue portée.',
    },
    {
      id: 'golden_hourglass',
      symbol: '⌛',
      rarity: 'CHRONOS',
      name: 'Sablier d’Or',
      desc: 'Élargit les fenêtres de Parade et d’Éclipse. +30 % de gain d’Éclat Solaire.',
    },
    {
      id: 'stellar_aegis',
      symbol: '⛨',
      rarity: 'BASTION',
      name: 'Égide Stellaire',
      desc: 'Accorde un bouclier qui se régénère après chaque vague et rend +20 PV.',
    },
    {
      id: 'solar_lance',
      symbol: '➤',
      rarity: 'ZÉNITH',
      name: 'Lance Céleste',
      desc: '+22 % de portée d’épée et +20 % de dégâts de mêlée. Vos critiques soignent 2 PV.',
    },
    {
      id: 'swift_zephyr',
      symbol: '≈',
      rarity: 'SOUFFLE',
      name: 'Zéphyr Doré',
      desc: '+1 charge d’Élan, vitesse +14 % et recharge d’Élan 25 % plus rapide.',
    },
    {
      id: 'eclipse_crown',
      symbol: '◉',
      rarity: 'COURONNE',
      name: 'Couronne d’Éclipse',
      desc: 'Éclat Solaire inflige +50 % de dégâts et coûte 20 % moins d’énergie.',
    },
    {
      id: 'aegis_echo',
      symbol: '◈',
      rarity: 'ÉCHO',
      name: 'Écho de l’Égide',
      desc: 'Chaque Parade libère une onde dorée qui blesse et repousse les ennemis proches.',
    },
    {
      id: 'twin_lance',
      symbol: '➤',
      rarity: 'ZÉNITH',
      name: 'Lance Jumelle',
      desc: 'La Lance Astrale tire deux traits secondaires en éventail.',
    },
    {
      id: 'vampiric_dawn',
      symbol: '❤',
      rarity: 'AUBE',
      name: 'Aube Vampirique',
      desc: 'Tous les 8 ennemis vaincus, vous récupérez 8 PV.',
    },
    {
      id: 'chrono_pendulum',
      symbol: '⌛',
      rarity: 'CHRONOS',
      name: 'Pendule d’Éclipse',
      desc: 'La fenêtre d’Éclipse dure 60 % plus longtemps et libère une onde étourdissante.',
    },
    {
      id: 'starfall',
      symbol: '✦',
      rarity: 'CÉLESTE',
      name: 'Pluie d’Étoiles',
      desc: 'Toutes les 6 secondes, une étoile filante frappe un ennemi aléatoire.',
    },
    {
      id: 'solar_boots',
      symbol: '≈',
      rarity: 'SOUFFLE',
      name: 'Sandales de Lumière',
      desc: 'Chaque élimination accélère vos déplacements de 25 % pendant 2 secondes.',
    },
  ];

  S.ENEMIES = {
    sentinel: {
      name: 'Sentinelle',
      hp: 64,
      radius: 17,
      speed: 150,
      score: 120,
      damage: 11,
      color: '#ff6e3b',
    },
    crossbow: {
      name: 'Arbalétrier Astral',
      hp: 58,
      radius: 16,
      speed: 95,
      score: 160,
      damage: 12,
      color: '#2dd4bf',
    },
    reaper: {
      name: 'Faucheur de Vent',
      hp: 76,
      radius: 18,
      speed: 225,
      score: 190,
      damage: 16,
      color: '#ff9f43',
    },
    colossus: {
      name: 'Colosse d’Obsidienne',
      hp: 210,
      radius: 30,
      speed: 90,
      score: 360,
      damage: 22,
      color: '#ef4444',
    },
    priest: {
      name: 'Prêtre d’Éclipse',
      hp: 105,
      radius: 19,
      speed: 120,
      score: 260,
      damage: 15,
      color: '#e879f9',
    },
    warden: {
      name: 'Gardien de Laiton',
      hp: 155,
      radius: 22,
      speed: 112,
      score: 300,
      damage: 18,
      color: '#f3d085',
    },
    hexer: {
      name: 'Tisserand du Crépuscule',
      hp: 118,
      radius: 19,
      speed: 108,
      score: 310,
      damage: 14,
      color: '#c084fc',
    },
    boss: {
      name: 'L’HORLOGER DU SOLSTICE',
      hp: 1450,
      radius: 54,
      speed: 62,
      score: 2000,
      damage: 24,
      color: '#ffbe4f',
    },
  };

  S.MEDALS = [
    { id: 'parry_master', label: '✦ Maître de Parade', test: (s) => s.perfectParries >= 5 },
    { id: 'eclipse_dancer', label: '☽ Danseur d’Éclipse', test: (s) => s.eclipses >= 4 },
    { id: 'unscathed', label: '⛨ Sans Égratignure', test: (s) => s.damageTaken === 0 && s.wavesCleared >= 2 },
    { id: 'combo_king', label: '✹ Série Impériale', test: (s) => s.maxCombo >= 15 },
    { id: 'clock_slayer', label: '◈ Tueur d’Horloger', test: (s) => s.bossesDefeated >= 1 },
    { id: 'solstice_restored', label: '☼ Solstice Restauré', test: (s) => s.victory },
  ];

  S.TALENTS = [
    {
      id: 'vitality',
      name: 'Vitalité Solaire',
      icon: '❤',
      maxLevel: 5,
      costBase: 100,
      costFactor: 1.5,
      desc: (lvl) => `Augmente les PV maximaux de +${lvl * 15} (Base: 100 → ${100 + lvl * 15}).`,
    },
    {
      id: 'vigor',
      name: 'Vigueur Astrale',
      icon: '⚔',
      maxLevel: 5,
      costBase: 120,
      costFactor: 1.6,
      desc: (lvl) => `Augmente les dégâts de mêlée et de compétences de +${lvl * 10} %.`,
    },
    {
      id: 'astral_flux',
      name: 'Flux Céleste',
      icon: '≈',
      maxLevel: 5,
      costBase: 150,
      costFactor: 1.7,
      desc: (lvl) => `Réduit tous les temps de recharge de +${lvl * 8} %.`,
    },
    {
      id: 'starlight_shield',
      name: 'Égide Permanente',
      icon: '⛨',
      maxLevel: 3,
      costBase: 250,
      costFactor: 2.0,
      desc: (lvl) => `Accorde ${lvl} point(s) de bouclier permanent au début de chaque vague.`,
    },
    {
      id: 'solar_resonance',
      name: 'Résonance du Phénix',
      icon: '✹',
      maxLevel: 5,
      costBase: 180,
      costFactor: 1.65,
      desc: (lvl) => `Augmente le gain d’Éclat Solaire de +${lvl * 15} %.`,
    },
    {
      id: 'eclipse_mastery',
      name: 'Maîtrise de l’Éclipse',
      icon: '◉',
      maxLevel: 4,
      costBase: 220,
      costFactor: 1.8,
      desc: (lvl) => `Éclat Solaire : +${lvl * 12} % dégâts et +${lvl * 6} % de rayon.`,
    },
  ];

  S.UNIVERSES = [
    {
      id: 'observatoire',
      roman: 'I',
      name: 'Observatoire Solaire',
      waves: [1, 4],
      advantage: {
        id: 'zenith_light',
        icon: '☼',
        label: 'Lumière du Zénith',
        desc: '+20 % Éclat Solaire · +12 % recharge d’Élan',
      },
      sky: { top: [20, 24, 44], mid: [36, 31, 58], horizon: [66, 44, 62], sun: [255, 210, 128], stars: 1 },
      floor: {
        light: '#ecd9bc', mid: '#d1b790', dark: '#a78863', shadow: '#7a5f46',
        rimA: '#c89b55', rimB: '#3d2a18', tile: 'rgba(72,50,34,0.24)',
        mosaic: 'rgba(118,78,34,0.22)', accent: 'rgba(255,232,178,0.45)',
      },
      pool: { inner: '#228b88', mid: '#0f5e61', outer: '#08333a', ring: 'rgba(243,208,133,0.6)' },
      obelisk: { base: '#5a4434', light: '#ebd8b8', mid: '#ad8a61', dark: '#584031', gem: '#2dd4bf' },
      cloud: { warm: 'rgba(235,185,145,', cool: 'rgba(110,122,168,' },
      motes: { a: 'rgba(255,190,79,0.5)', b: 'rgba(255,246,229,0.4)' },
      accent: '#ffbe4f',
      decor: 'sun_dial',
    },
    {
      id: 'jardin',
      roman: 'II',
      name: 'Jardin des Étoiles',
      waves: [5, 8],
      advantage: {
        id: 'astral_sap',
        icon: '✿',
        label: 'Sève Astrale',
        desc: '+1 PV / 5 s · +1 bouclier par vague',
      },
      sky: { top: [10, 32, 38], mid: [16, 58, 62], horizon: [32, 88, 78], sun: [153, 246, 228], stars: 1.4 },
      floor: {
        light: '#d9efe4', mid: '#a9d3c0', dark: '#6fa392', shadow: '#3f6a60',
        rimA: '#7fd8b8', rimB: '#244a42', tile: 'rgba(24,74,62,0.22)',
        mosaic: 'rgba(34,110,88,0.22)', accent: 'rgba(180,255,225,0.5)',
      },
      pool: { inner: '#5eead4', mid: '#1c9c92', outer: '#0a4d50', ring: 'rgba(180,255,225,0.7)' },
      obelisk: { base: '#284c42', light: '#dff5e8', mid: '#87bfa9', dark: '#2d5a4f', gem: '#a7f3d0' },
      cloud: { warm: 'rgba(150,235,205,', cool: 'rgba(70,150,170,' },
      motes: { a: 'rgba(94,234,212,0.5)', b: 'rgba(240,171,252,0.4)' },
      accent: '#5eead4',
      decor: 'bloom',
    },
    {
      id: 'abysse',
      roman: 'III',
      name: 'Abysse de Cristal',
      waves: [9, 12],
      advantage: {
        id: 'abyssal_echo',
        icon: '◈',
        label: 'Résonance Abyssale',
        desc: 'Parades +40 % étourdissement · tirs renvoyés +25 % dégâts',
      },
      sky: { top: [8, 12, 34], mid: [20, 24, 66], horizon: [48, 32, 88], sun: [192, 132, 252], stars: 1.7 },
      floor: {
        light: '#c7d2f0', mid: '#94a6d4', dark: '#5d6ea6', shadow: '#2e3968',
        rimA: '#a78bfa', rimB: '#2b2352', tile: 'rgba(40,42,96,0.26)',
        mosaic: 'rgba(76,62,150,0.26)', accent: 'rgba(216,180,254,0.55)',
      },
      pool: { inner: '#a78bfa', mid: '#5b3bb0', outer: '#1f1552', ring: 'rgba(216,180,254,0.7)' },
      obelisk: { base: '#2f2a5c', light: '#e0e7ff', mid: '#9aa9e0', dark: '#3a356e', gem: '#c084fc' },
      cloud: { warm: 'rgba(168,130,240,', cool: 'rgba(70,90,180,' },
      motes: { a: 'rgba(192,132,252,0.5)', b: 'rgba(153,246,228,0.4)' },
      accent: '#c084fc',
      decor: 'crystal',
    },
    {
      id: 'forge',
      roman: 'IV',
      name: 'Forge de l’Éclipse',
      waves: [13, 16],
      advantage: {
        id: 'brass_fire',
        icon: '⚒',
        label: 'Feu d’Airain',
        desc: '+20 % dégâts · Éclat Solaire −15 % d’énergie',
      },
      sky: { top: [28, 12, 16], mid: [58, 24, 22], horizon: [104, 44, 28], sun: [255, 140, 60], stars: 0.7 },
      floor: {
        light: '#e8c9a0', mid: '#c2915f', dark: '#8c5a34', shadow: '#4a2b1b',
        rimA: '#f3a64b', rimB: '#3b1d12', tile: 'rgba(70,28,14,0.28)',
        mosaic: 'rgba(140,60,20,0.28)', accent: 'rgba(255,190,100,0.55)',
      },
      pool: { inner: '#ff9f43', mid: '#c2410c', outer: '#5c1a08', ring: 'rgba(255,214,130,0.75)' },
      obelisk: { base: '#4a2a1c', light: '#f6d5a8', mid: '#b87a45', dark: '#55301d', gem: '#ff6e3b' },
      cloud: { warm: 'rgba(255,140,80,', cool: 'rgba(120,50,60,' },
      motes: { a: 'rgba(255,159,67,0.5)', b: 'rgba(255,224,130,0.4)' },
      accent: '#ff9f43',
      decor: 'gears',
    },
  ];

  S.BOSS_AMBIANCES = {
    4: {
      name: 'ÉCLIPSE CRAMOISIE',
      skyTop: [46, 12, 18], skyMid: [92, 26, 26], skyHorizon: [150, 48, 32],
      sun: [255, 90, 50], tint: [120, 20, 26], shaft: 'rgba(255,110,59,', shaftRGB: [255, 110, 59],
    },
    8: {
      name: 'FLORAISON FUNESTE',
      skyTop: [6, 26, 34], skyMid: [24, 48, 62], skyHorizon: [104, 38, 82],
      sun: [244, 150, 200], tint: [70, 20, 62], shaft: 'rgba(150,255,220,', shaftRGB: [150, 255, 220],
    },
    12: {
      name: 'NUIT PRISMATIQUE',
      skyTop: [6, 10, 34], skyMid: [20, 28, 84], skyHorizon: [58, 60, 140],
      sun: [170, 200, 255], tint: [30, 34, 110], shaft: 'rgba(150,180,255,', shaftRGB: [150, 180, 255],
    },
    16: {
      name: 'NÉANT ASTRAL',
      skyTop: [6, 4, 20], skyMid: [28, 10, 54], skyHorizon: [72, 18, 104],
      sun: [232, 121, 249], tint: [96, 18, 132], shaft: 'rgba(192,132,252,', shaftRGB: [192, 132, 252],
    },
  };

  S.universeForWave = function (wave) {
    return S.UNIVERSES.find((u) => wave >= u.waves[0] && wave <= u.waves[1]) || S.UNIVERSES[0];
  };

  S.ambianceForWave = function (wave) {
    return S.BOSS_AMBIANCES[wave] || null;
  };

  S.POWERS = [
    {
      id: 'chrono_line',
      name: 'Chrono-Ligne',
      icon: '⌛',
      color: '#c084fc',
      duration: 6,
      cooldown: 22,
      hint: 'Temps figé 6 s : clique la plateforme pour tracer ton itinéraire, puis one-shot sur tout le trajet !',
    },
    {
      id: 'cheat_volley',
      name: 'Rafale Cheatée',
      icon: '⚡',
      color: '#ffbe4f',
      duration: 5,
      cooldown: 20,
      hint: '5 s de rafales surpuissantes à guidage pendant que tu te déplaces !',
    },
    {
      id: 'solar_nova',
      name: 'Nova Solaire',
      icon: '☀',
      color: '#ff7b54',
      duration: 5,
      cooldown: 22,
      hint: '5 s d’aura incandescente qui pulvérise tout autour de toi !',
    },
    {
      id: 'mirror_storm',
      name: 'Tempête de Miroirs',
      icon: '❖',
      color: '#5eead4',
      duration: 5,
      cooldown: 20,
      hint: '5 s de lames orbitales qui tranchent et renvoient les tirs !',
    },
  ];

  S.PICKUP_BONUSES = [
    { id: 'overdrive', name: 'Surpuissance', icon: '⚔', color: '#ffbe4f', duration: 8, desc: '+60 % dégâts' },
    { id: 'swift', name: 'Célérité', icon: '➤', color: '#5eead4', duration: 8, desc: '+45 % vitesse' },
    { id: 'aegis', name: 'Égide', icon: '◈', color: '#2dd4bf', duration: 0, desc: '+2 bouclier' },
    { id: 'solar', name: 'Éclat Infini', icon: '☼', color: '#ffe082', duration: 8, desc: 'Éclat Solaire à 45 % de coût' },
    { id: 'invuln', name: 'Phase Astrale', icon: '✦', color: '#c084fc', duration: 3.5, desc: 'Invulnérabilité' },
  ];

  S.PICKUPS = {
    HEAL_AMOUNT: 18,
    HEAL_LIFE: 5,
    HEAL_INTERVAL: [11, 16],
    BONUS_LIFE: 6,
    BONUS_INTERVAL: [14, 20],
  };

  S.powerForId = function (id) {
    return S.POWERS.find((p) => p.id === id) || null;
  };

  S.SAVE_VERSION = 2;

  S.talentCost = function (talent, currentLevel) {
    return Math.round(talent.costBase * Math.pow(talent.costFactor, currentLevel));
  };

  S.fragmentsForRun = function (summary) {
    return Math.max(6,
      Math.round(summary.score / 420) +
      summary.wavesCleared * 12 +
      summary.bossesDefeated * 35 +
      (summary.victory ? 140 : 0)
    );
  };

  // Utilitaires mathématiques & PRNG déterministe (Mulberry32)
  S.Math = {
    clamp(v, a, b) { return v < a ? a : (v > b ? b : v); },
    lerp(a, b, t) { return a + (b - a) * t; },
    dist(x1, y1, x2, y2) { return Math.hypot(x2 - x1, y2 - y1); },
    angleDiff(a, b) {
      let d = (b - a + Math.PI) % (Math.PI * 2);
      if (d < 0) d += Math.PI * 2;
      return d - Math.PI;
    },
    easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); },
    easeOutBack(t) {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    },
    createRng(seed) {
      let a = (seed >>> 0) || 0x9e3779b9;
      return function () {
        a |= 0;
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    },
  };

  S.STORAGE_KEY = 'solstice_save_v1';
})(typeof window !== 'undefined' ? window : globalThis);

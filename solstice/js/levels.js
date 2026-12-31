/* SOLSTICE — Les 60 vagues, les 12 boss, la montée en puissance et les bénédictions */
(function (global) {
  'use strict';

  const S = global.SOLSTICE;

  /*
   * Trois cycles de quatre chapitres (un par univers), cinq vagues par chapitre, la cinquième étant un boss.
   * Une vague = des assauts séparés par `|`. Chaque lettre est un ennemi, suivie de son nombre (1 par défaut) ;
   * une majuscule désigne un champion : plus résistant, plus fort, il lâche un bonus en tombant.
   *   s Sentinelle · c Arbalétrier · r Faucheur · k Colosse · p Prêtre · w Gardien de Laiton · h Tisserand
   */
  const LETTERS = { s: 'sentinel', c: 'crossbow', r: 'reaper', k: 'colossus', p: 'priest', w: 'warden', h: 'hexer' };

  const CHAPTERS = [
    // ---------- CYCLE I : apprendre ----------
    { waves: [['L’ÉVEIL DE L’ASTROLABE', 's2 | s c'], ['LES VEILLEURS DU SEUIL', 'c2 | s2 c'], ['LE VENT SE LÈVE', 'r2 | s2 c | r2 c'], ['LA RONDE DES AIGUILLES', 's2 r | c2 r | s2 c2']],
      boss: { type: 'horloger', tier: 1, name: 'L’HORLOGER DU SOLSTICE', hp: 2600, might: 0.6 } },
    { waves: [['CENDRES D’OR', 'p s3 | p c2 s2'], ['RACINES D’OBSIDIENNE', 'k r2 | k c2 r2'], ['LA GRANDE NUÉE', 'r3 s | r3 p c | R k c2'], ['LES ÉPINES DU SOIR', 'p s2 c | k r2 | S p c2']],
      boss: { type: 'floraison', tier: 1, name: 'LA ROSACE ASTRALE', hp: 9000, might: 0.8, escort: 'c2' } },
    { waves: [['LES TOILES DU CRÉPUSCULE', 'h s3 | h2 r2 | p c2'], ['MURAILLES DE LAITON', 'w2 c | w c3 p | k r2'], ['LE CHŒUR ABYSSAL', 'p2 h | k2 r2 | P w h c'], ['LE REFLET QUI BOUGE', 'h2 c2 | w2 r2 | H k p']],
      boss: { type: 'prisme', tier: 1, name: 'LE PRISME ABYSSAL', hp: 17000, might: 0.8, escort: 'h c' } },
    { waves: [['LE FEU SOUS L’AIRAIN', 'w2 r3 | k2 c3 | h2 s3 p'], ['LA MEUTE ÉCARLATE', 'r5 c | R h2 p2 | R k2 r3'], ['L’ENCLUME DU CIEL', 'k2 w | p2 h2 r2 | K w c3'], ['LE DERNIER REMPART', 'w2 h2 c2 | K p2 r3 | W P h2 r2']],
      boss: { type: 'eclipse', tier: 1, name: 'L’ÉCLIPSE NAISSANTE', hp: 32000, might: 0.95, escort: 'h2' } },
    // ---------- CYCLE II : douter ----------
    { waves: [['LA MÊME HEURE, ENCORE', 's4 c2 | S r3 c | s3 w2'], ['LES PAS DANS LE COULOIR', 'r4 s2 | c3 p2 | R r2 w'], ['DOUZE COUPS DE TROP', 'c4 s2 | k2 c2 | C2 w2 r'], ['CE QUI TOURNE À L’ENVERS', 'w2 s3 | S2 h2 | k2 r3 p']],
      boss: { type: 'horloger', tier: 2, name: 'L’HORLOGER BRISÉ', hp: 42000, might: 0.8, escort: 'S' } },
    { waves: [['LE JARDIN QUI SE SOUVIENT', 'p3 s3 | k2 r2 | P c4'], ['LES FLEURS SANS PARFUM', 'k2 c3 | h2 p2 r | K r3'], ['L’ESSAIM', 'r6 | r4 p2 | R2 r2 c2'], ['SOUS LA MOUSSE', 'k3 | k2 h2 c | K2 p2']],
      boss: { type: 'floraison', tier: 2, name: 'LA ROSACE FANÉE', hp: 62000, might: 1.05, escort: 'p c2' } },
    { waves: [['ILS TE RESSEMBLENT', 'h3 s3 | w2 h2 | H c4'], ['LE COULOIR DE VERRE', 'w3 c3 | W p2 c2 | r4 h2'], ['PERSONNE N’A PARLÉ', 'p3 h2 | P k2 r2 | c4 h2'], ['LES MURS SE RAPPROCHENT', 'w4 c2 | W2 p2 | K h2 r3']],
      boss: { type: 'prisme', tier: 2, name: 'LE PRISME MENTEUR', hp: 78000, might: 1.05, escort: 'h2' } },
    { waves: [['LA FORGE DES REMORDS', 'k3 w | W r4 | h3 p2 c2'], ['BRAISES ET SILENCE', 'r6 c | R2 h2 p | K r3 c2'], ['CE QUE TU AS FORGÉ', 'w3 k2 | K W c3 | P2 h2 r2'], ['LA PORTE EST TIÈDE', 'k2 h3 c2 | K R2 p2 | W2 h2 c2']],
      boss: { type: 'eclipse', tier: 2, name: 'L’ÉCLIPSE PLEINE', hp: 96000, might: 1.1, escort: 'H h' } },
    // ---------- CYCLE III : se souvenir ----------
    { waves: [['LA MINUTE D’AVANT', 'S2 c4 | R2 w3 | s4 h2 p2'], ['LE TÉLÉPHONE SONNE', 'c5 p2 | C2 k2 r2 | W h2 r3'], ['NE REGARDE PAS L’HEURE', 'r6 h | R3 p2 | K2 c4'], ['TU ÉTAIS EN RETARD', 'w4 h2 | W2 S2 c2 | K R2 p2']],
      boss: { type: 'horloger', tier: 3, name: 'L’HEURE ZÉRO', hp: 125000, might: 0.95, escort: 'W' } },
    { waves: [['LA CHAISE VIDE', 'p3 k2 r2 | P2 c4 | K h2 r3'], ['CE QU’ELLE PLANTAIT', 'k3 h3 | K2 r4 | P2 w2 c3'], ['LE DERNIER ÉTÉ', 'r5 R2 | p3 h3 c | K R2 c3'], ['RACINES ET CENDRES', 'K2 p3 | H2 r4 c | K W P c3']],
      boss: { type: 'floraison', tier: 3, name: 'LA ROSACE DE CENDRE', hp: 200000, might: 1.6, escort: 'P c2' } },
    { waves: [['LE VISAGE DANS LA VITRE', 'h4 w2 | H2 c4 | W2 r4'], ['TOUT CE QUE TU N’AS PAS DIT', 'W2 p3 c2 | P2 h3 r2 | K2 c4'], ['LA CHAMBRE AU FOND', 'w4 h3 | W2 H k2 | R3 p2 c2'], ['PLUS DE REFLET', 'H2 P2 c3 | K2 w3 | W2 R2 h2']],
      boss: { type: 'prisme', tier: 3, name: 'LE PRISME SANS REFLET', hp: 260000, might: 1.4, escort: 'H c2' } },
    { waves: [['LA LONGUE NUIT', 'K2 r4 c2 | W2 h3 p2 | R3 k2 c2'], ['CE QUI BRÛLE ENCORE', 'R3 r3 p2 | K2 H2 c3 | W3 p2 r2'], ['LE SEUIL', 'W2 K2 c3 | H2 P2 r4 | K2 R2 h3'], ['RETIENS TON SOUFFLE', 'K2 W2 p3 | R4 h3 c | K2 W2 H2 P2']],
      boss: { type: 'eclipse', tier: 3, name: 'L’ÉCLIPSE ABSOLUE', hp: 460000, might: 1.9, escort: 'H2' } },
  ];

  function parseAssault(text) {
    return text.trim().split(/\s+/).map((unit) => {
      const letter = unit[0];
      const low = letter.toLowerCase();
      return { type: LETTERS[low], champion: letter !== low, count: Number(unit.slice(1)) || 1 };
    });
  }

  const PER_CHAPTER = 5;
  S.WAVE_TEMPLATES = CHAPTERS.flatMap((ch) => [
    ...ch.waves.map(([sub, text]) => ({ sub, assauts: text.split('|').map(parseAssault) })),
    { sub: 'LE GARDIEN DU CHAPITRE', boss: ch.boss, assauts: [[{ type: 'boss', count: 1 }, ...(ch.boss.escort ? parseAssault(ch.boss.escort) : [])]] },
  ]).map((w, i) => ({ label: `VAGUE ${i + 1}`, ...w }));

  S.chapterOf = (wave) => Math.floor((wave - 1) / PER_CHAPTER);
  S.isBossWave = (wave) => wave % PER_CHAPTER === 0;
  S.universeForWave = (wave) => S.UNIVERSES[S.chapterOf(wave) % S.UNIVERSES.length];
  S.ambianceForWave = (wave) => (S.isBossWave(wave) ? S.BOSS_AMBIANCES[S.chapterOf(wave) % S.BOSS_AMBIANCES.length] : null);

  // Montée en puissance. Jusqu'à la vague 20 les PV accélèrent (les reliques se multiplient entre elles),
  // puis ils suivent le rythme des bénédictions. Dégâts et cadence montent jusqu'au bout.
  S.RAMP = {
    hp(wave) {
      const s = Math.min(wave - 1, 19);
      return (1 + s * 0.16 + s * s * 0.045) * (1 + Math.max(0, wave - 20) * 0.095);
    },
    damage: (wave) => 1 + Math.min(wave - 1, 19) * 0.07 + Math.max(0, wave - 20) * 0.045,
    tempo: (wave) => Math.min(wave - 1, 19) * 0.022 + Math.max(0, wave - 20) * 0.055,
    // À partir du deuxième cycle : tirs plus rapides, et résistance passagère après un étourdissement
    bulletSpeed: (wave) => 1 + Math.min(0.32, Math.max(0, wave - 10) * 0.0065),
    poise: (wave) => Math.min(5, Math.max(0, wave - 18) * 0.16),
    // Les ennemis tardifs reculent de moins en moins sous les coups
    knockback: (wave) => 1 / (1 + Math.max(0, wave - 15) * 0.06),
    assaultDelay: 13,
  };
  S.CHAMPION = { hp: 2.4, damage: 1.25 };

  // `cycle` : attaques jouées en boucle ; `fury` : en phase 3 (dès la phase 2 au troisième cycle)
  S.BOSSES = {
    horloger: { color: '#ffbe4f', shot: '#ff6e3b', summon: 'sentinel', extra: 'crown', poise: 1.5,
      cycle: ['fan', 'quake', 'sweep'], fury: ['fan', 'quake', 'sweep', 'fan'] },
    floraison: { color: '#5eead4', shot: '#f472b6', summon: 'priest', extra: 'crown', poise: 4,
      cycle: ['petals', 'fan', 'quake'], fury: ['petals', 'quake', 'petals', 'fan', 'sweep'] },
    prisme: { color: '#93b4ff', shot: '#a78bfa', summon: 'warden', extra: 'petals', poise: 5,
      cycle: ['wall', 'sweep', 'crown'], fury: ['wall', 'crown', 'sweep', 'quake'] },
    eclipse: { color: '#e879f9', shot: '#c084fc', summon: 'hexer', extra: 'wall', poise: 6,
      cycle: ['crown', 'quake', 'sweep', 'petals', 'fan'], fury: ['wall', 'petals', 'sweep', 'crown', 'quake'] },
  };
  // Une aiguille, puis deux ; trois pour l'Éclipse en phase finale
  S.bossBeamCount = (e) => (e.phase === 3 && e.variant === 'eclipse' ? 3 : (e.phase >= 2 ? 2 : 1));

  // Bénédictions : cumulables (jusqu'à `max` s'il est précisé), elles prennent le relais quand les reliques sont toutes trouvées
  S.BLESSINGS = [
    { id: 'force', icon: 'vigor', name: 'Force du Zénith', desc: '+16 % de dégâts.' },
    { id: 'souffle', icon: 'vitality', name: 'Second Souffle', desc: '+15 PV maximum, et rend 30 PV.' },
    { id: 'hate', max: 4, icon: 'astral_flux', name: 'Hâte Sidérale', desc: 'Temps de recharge réduits de 5 %.' },
    { id: 'ecaille', max: 5, icon: 'starlight_shield', name: 'Écaille d’Étoile', desc: 'Dégâts subis réduits de 6 %.' },
    { id: 'ferveur', max: 3, icon: 'solar_resonance', name: 'Ferveur Solaire', desc: '+12 % de gain d’Éclat Solaire.' },
    { id: 'rosee', icon: 'heal', name: 'Rosée du Matin', desc: 'Rend 5 PV au début de chaque vague.' },
  ];
})(typeof window !== 'undefined' ? window : globalThis);

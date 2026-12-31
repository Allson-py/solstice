/* SOLSTICE — Orchestration, boucle RAF, entrées (clavier/souris/tactile), UI par événements & sauvegarde */
(function (global) {
  'use strict';

  const S = global.SOLSTICE;

  const DEFAULT_SAVE = {
    version: S.SAVE_VERSION,
    bestScore: 0,
    bestWave: 0,
    bestCombo: 0,
    wins: 0,
    runs: 0,
    fragments: 0,
    talents: {},
    settings: {
      volume: 0.7,
      muted: false,
      shakeStrength: 1.0,
      reduceFlash: false,
      autoAim: true,
    },
  };

  function loadSave() {
    try {
      const raw = global.localStorage.getItem(S.STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_SAVE);
      const parsed = JSON.parse(raw);
      const talents = {};
      for (const t of S.TALENTS) {
        const lvl = Number(parsed.talents && parsed.talents[t.id]) || 0;
        talents[t.id] = S.Math.clamp(Math.floor(lvl), 0, t.maxLevel);
      }
      return {
        ...DEFAULT_SAVE,
        ...parsed,
        version: S.SAVE_VERSION,
        fragments: Math.max(0, Math.floor(Number(parsed.fragments) || 0)),
        talents,
        meta: { ...S.STORY.emptyMeta(), ...(parsed.meta || {}) },
        settings: { ...DEFAULT_SAVE.settings, ...(parsed.settings || {}) },
      };
    } catch {
      return structuredClone(DEFAULT_SAVE);
    }
  }

  function persistSave(data) {
    try {
      global.localStorage.setItem(S.STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignorer si le stockage est bloqué (navigation privée / file://)
    }
  }

  const dom = {
    canvas: document.getElementById('game-canvas'),
    hud: document.getElementById('hud'),
    hpFill: document.getElementById('hp-fill'),
    hpTrail: document.getElementById('hp-trail'),
    hpText: document.getElementById('hp-text'),
    shieldPips: document.getElementById('shield-pips'),
    energyFill: document.getElementById('energy-fill'),
    energyLabel: document.getElementById('energy-label'),
    dashDiamonds: document.getElementById('dash-diamonds'),
    relicStrip: document.getElementById('relic-strip'),
    cdParry: document.getElementById('cd-parry'),
    cdDash: document.getElementById('cd-dash'),
    cdLance: document.getElementById('cd-lance'),
    cdWhirl: document.getElementById('cd-whirl'),
    cdBurst: document.getElementById('cd-burst'),
    slotParry: document.getElementById('slot-parry'),
    slotDash: document.getElementById('slot-dash'),
    slotLance: document.getElementById('slot-lance'),
    slotWhirl: document.getElementById('slot-whirl'),
    slotBurst: document.getElementById('slot-burst'),
    slotPower: document.getElementById('slot-power'),
    cdPower: document.getElementById('cd-power'),
    powerIcon: document.getElementById('power-icon'),
    powerName: document.getElementById('power-name'),
    bonusStrip: document.getElementById('bonus-strip'),
    pickupStrip: document.getElementById('pickup-strip'),
    powerToast: document.getElementById('power-toast'),
    waveLabel: document.getElementById('wave-label'),
    enemyCount: document.getElementById('enemy-count'),
    universeChip: document.getElementById('universe-chip'),
    universeName: document.getElementById('universe-name'),
    universeAdvantage: document.getElementById('universe-advantage'),
    bossHud: document.getElementById('boss-hud'),
    ambianceTag: document.getElementById('ambiance-tag'),
    bossName: document.getElementById('boss-name'),
    bossFill: document.getElementById('boss-fill'),
    bossTrail: document.getElementById('boss-trail'),
    scoreVal: document.getElementById('score-val'),
    comboWrap: document.getElementById('combo-wrap'),
    comboMult: document.getElementById('combo-mult'),
    comboTimerFill: document.getElementById('combo-timer-fill'),
    banner: document.getElementById('banner'),
    bannerSub: document.getElementById('banner-sub'),
    bannerMain: document.getElementById('banner-main'),
    titleScreen: document.getElementById('screen-title'),
    titleStats: document.getElementById('title-stats'),
    talentsScreen: document.getElementById('screen-talents'),
    talentsGrid: document.getElementById('talents-grid'),
    fragmentsCount: document.getElementById('fragments-count'),
    relicScreen: document.getElementById('screen-relic'),
    relicScreenCard: document.querySelector('#screen-relic .modal-wide'),
    relicTitle: document.getElementById('relic-title'),
    relicText: document.getElementById('relic-text'),
    voice: document.getElementById('voice'),
    btnContinue: document.getElementById('btn-continue'),
    btnCheckpoint: document.getElementById('btn-checkpoint'),
    btnPlay: document.getElementById('btn-play'),
    goVoice: document.getElementById('go-voice'),
    relicGrid: document.getElementById('relic-grid'),
    relicEyebrow: document.getElementById('relic-eyebrow'),
    pauseScreen: document.getElementById('screen-pause'),
    settingsScreen: document.getElementById('screen-settings'),
    goScreen: document.getElementById('screen-gameover'),
    goEyebrow: document.getElementById('go-eyebrow'),
    goTitle: document.getElementById('go-title'),
    goRecord: document.getElementById('go-record'),
    goStats: document.getElementById('go-stats'),
    goMedals: document.getElementById('go-medals'),
    touchControls: document.getElementById('touch-controls'),
    touchStick: document.getElementById('touch-stick'),
    touchKnob: document.getElementById('touch-knob'),
    optVolume: document.getElementById('opt-volume'),
    optVolumeVal: document.getElementById('opt-volume-val'),
    optMute: document.getElementById('opt-mute'),
    optShake: document.getElementById('opt-shake'),
    optReduceFlash: document.getElementById('opt-reduce-flash'),
    optAutoAim: document.getElementById('opt-auto-aim'),
  };

  const save = loadSave();
  if (!save.meta) save.meta = S.STORY.emptyMeta();
  S.World.quality = global.matchMedia('(pointer: coarse)').matches ? 1 : 1.5;
  S.World.buildArenaCache(S.universeForWave(1));
  S.FX.initDecalLayer();

  // Contrôles tactiles sur tout écran tactile ; interface compacte si le doigt est le pointeur principal
  const isTouchDevice = ('ontouchstart' in global || navigator.maxTouchPoints > 0);
  const isTouchUi = isTouchDevice && global.matchMedia('(pointer: coarse)').matches;
  document.body.classList.toggle('touch-ui', isTouchUi);

  const renderer = new S.Renderer(dom.canvas);
  renderer.touchUi = isTouchUi;
  renderer.resize();

  let bannerTimer = 0;
  let powerToastTimer = 0;
  const voiceQueue = []; // répliques à venir : { text, delay, memory }
  let voiceTimer = 0;
  let chronoToastShown = false;
  let lastOverlay = null; // pour fermer proprement la fenêtre Options vers Pause/Titre
  let prevHp = 100;
  let hpTrailTimeout = null;
  let prevBossHp = null;
  let bossTrailTimeout = null;

  const sim = new S.GameSim({
    seed: Date.now(),
    meta: save.meta,
    fx: S.FX,
    audio: S.Audio,
    world: S.World,
    onEvent: (type, payload) => {
      if (type === 'banner') {
        dom.bannerSub.textContent = payload.sub;
        dom.bannerMain.textContent = payload.main;
        dom.banner.classList.remove('hidden');
        bannerTimer = 2.4;
      } else if (type === 'power_offer') {
        dom.bannerSub.textContent = 'POUVOIR UNIQUE DE LA PARTIE';
        dom.bannerMain.textContent = `${payload.name} · ramasse l’orbe !`;
        dom.banner.classList.remove('hidden');
        bannerTimer = 2.6;
      } else if (type === 'power_hint') {
        dom.powerToast.textContent = isTouchUi
          ? payload.text.replace('Appuie sur [R]', 'Touche POUV.').replace('clique la', 'touche la')
          : payload.text;
        dom.powerToast.classList.remove('hidden');
        powerToastTimer = 6.5;
      } else if (type === 'hud_sync') {
        updateHud(payload);
      } else if (type === 'relic_choices') {
        openRelicScreen(payload);
      } else if (type === 'mode') {
        syncModeUI(payload);
      } else if (type === 'voice') {
        if (payload.delay === 0 || payload.wave) voiceQueue.length = 0; // une nouvelle vague fait taire la précédente
        voiceQueue.push({ ...payload });
        const meta = save.meta;
        if (payload.call) meta.calls++;
        if (payload.memory && !meta.memories.includes(payload.memory)) meta.memories.push(payload.memory);
        if (payload.other && payload.wave && !meta.others.includes(payload.wave)) meta.others.push(payload.wave);
        if (payload.call || payload.memory || payload.other) persistSave(save);
      } else if (type === 'scene_choice') {
        save.meta[payload]++;
      } else if (type === 'checkpoint') {
        // `now` : début de la vague en cours ; `chapter` : début du chapitre, où l'on revient après une chute
        const old = save.run || {};
        const same = old.id === runId;
        save.run = {
          id: runId,
          paid: same ? old.paid : 0,
          falls: same ? old.falls : 0,
          now: payload.run,
          chapter: payload.chapterStart ? payload.run : (same ? old.chapter : null),
        };
        persistSave(save);
      } else if (type === 'end') {
        showEndScreen(payload);
      }
    },
  });

  sim.setTalents(save.talents);

  // ==================== PARTIE EN COURS ====================
  let runId = 0;

  function newGame() {
    runId = Date.now();
    voiceQueue.length = 0;
    sim.startGame();
  }

  function resumeGame(snapshot) {
    runId = save.run.id;
    voiceQueue.length = 0;
    try {
      sim.resumeRun(snapshot);
    } catch {
      // Sauvegarde illisible (fichier modifié ou version trop ancienne) : on repart de zéro
      save.run = null;
      persistSave(save);
      newGame();
    }
  }

  // Recommencer efface la partie en cours : on demande un second appui
  function guardedNewGame(btn) {
    if (!save.run || btn.dataset.armed) {
      disarm(btn);
      newGame();
      return;
    }
    btn.dataset.armed = btn.textContent;
    btn.textContent = `EFFACER LA VAGUE ${save.run.now.wave} ?`;
    global.setTimeout(() => disarm(btn), 3500);
  }

  function disarm(btn) {
    if (!btn.dataset.armed) return;
    btn.textContent = btn.dataset.armed;
    delete btn.dataset.armed;
  }

  function renderContinue() {
    const run = save.run;
    dom.btnContinue.classList.toggle('hidden', !run);
    dom.titleScreen.classList.toggle('btn-continue-shown', !!run);
    if (run) dom.btnContinue.textContent = `REPRENDRE · VAGUE ${run.now.wave}`;
    disarm(dom.btnPlay);
    dom.btnPlay.textContent = run ? 'NOUVELLE PARTIE' : 'ENTRER DANS L\'ARÈNE';
    dom.btnPlay.classList.toggle('btn-primary', !run);
    dom.btnPlay.classList.toggle('btn-secondary', !!run);
  }

  // Variante de pouvoir pour les tests : ?power=solar_nova, etc.
  const powerParam = new URLSearchParams(global.location.search).get('power');
  if (powerParam) sim.forcedPower = S.powerForId(powerParam);

  // Expose une référence légère pour le débogage / inspection
  global.SOLSTICE_APP = { sim, renderer, save };

  function applySettings() {
    const st = save.settings;
    S.Audio.setVolume(st.volume);
    S.Audio.setMuted(st.muted);
    S.FX.shakeStrength = st.shakeStrength;
    S.FX.reduceFlash = st.reduceFlash;

    dom.optVolume.value = Math.round(st.volume * 100);
    dom.optVolumeVal.textContent = `${Math.round(st.volume * 100)} %`;
    dom.optMute.checked = !st.muted;
    dom.optShake.value = String(st.shakeStrength);
    dom.optReduceFlash.checked = !!st.reduceFlash;
    dom.optAutoAim.checked = st.autoAim !== false;

    const muteBtn = document.getElementById('btn-mute-hud');
    if (muteBtn) muteBtn.textContent = st.muted ? '✕' : '♪';
  }

  function renderTitleStats() {
    const items = [];
    if (save.bestScore > 0) items.push(`<span>RECORD<strong>${save.bestScore.toLocaleString('fr-FR')}</strong></span>`);
    if (save.bestWave > 0) items.push(`<span>VAGUE MAX<strong>${save.bestWave}</strong></span>`);
    if (save.meta.endings.length) items.push(`<span>FINS<strong>${save.meta.endings.length} / ${Object.keys(S.STORY.endings).length}</strong></span>`);
    if (save.wins > 0) items.push(`<span>VICTOIRES<strong>${save.wins}</strong></span>`);
    if (save.bestCombo > 0) items.push(`<span>SÉRIE MAX<strong>${save.bestCombo}</strong></span>`);
    if (save.fragments > 0) items.push(`<span>FRAGMENTS<strong>${save.fragments} ✹</strong></span>`);
    dom.titleStats.innerHTML = items.join('');
  }

  function renderJournal() {
    const L = S.STORY;
    const m = save.meta;
    const section = (title, rows) => `<h3>${title}</h3><ul>${rows.map(([ok, text]) => `<li class="${ok ? '' : 'unknown'}">${text}</li>`).join('')}</ul>`;
    const heard = L.other.filter(([w]) => m.others.includes(w));
    document.getElementById('journal-body').innerHTML = [
      section('Souvenirs', Object.entries(L.memories).map(([w, text]) => (m.memories.includes(Number(w))
        ? [true, text.replace('Souvenir : ', '')]
        : [false, `Quelque chose brille, vague ${w}. Il faudrait trois parades parfaites pour le faire apparaître.`]))),
      section('Fins', Object.entries(L.endings).map(([id, e]) => (m.endings.includes(id)
        ? [true, `<strong>${e.title}.</strong> ${e.text}`]
        : [false, id === 'matin' ? '. . .' : 'Une porte que tu n’as pas encore poussée.']))),
      heard.length || m.endings.length
        ? section('L’autre voix', L.other.map(([w, , text]) => (m.others.includes(w) ? [true, text] : [false, '. . .'])))
        : '',
    ].join('');
  }

  function openTalents() {
    renderTalents();
    dom.talentsScreen.classList.remove('hidden');
    const first = dom.talentsGrid.querySelector('button:not(:disabled)');
    if (first) first.focus({ preventScroll: true });
    else document.getElementById('btn-talents-close').focus({ preventScroll: true });
  }

  function closeTalents() {
    dom.talentsScreen.classList.add('hidden');
    document.getElementById('btn-talents-title').focus({ preventScroll: true });
  }

  function renderTalents() {
    dom.fragmentsCount.textContent = String(save.fragments);
    dom.talentsGrid.innerHTML = '';
    for (const t of S.TALENTS) {
      const lvl = save.talents[t.id] || 0;
      const maxed = lvl >= t.maxLevel;
      const cost = maxed ? 0 : S.talentCost(t, lvl);
      const canBuy = !maxed && save.fragments >= cost;
      const card = document.createElement('div');
      card.className = 'talent-card';
      card.innerHTML = `
        <div class="talent-icon">${S.iconSvg(t.id)}</div>
        <div class="talent-name">${t.name}</div>
        <div class="talent-level">NIVEAU ${lvl} / ${t.maxLevel}</div>
        <div class="talent-desc">${t.desc(maxed ? lvl : lvl + 1)}</div>
        <button class="btn btn-secondary talent-buy-btn" type="button" ${canBuy ? '' : 'disabled'}>
          ${maxed ? 'MAXIMUM' : `AMÉLIORER · ${cost} ✹`}
        </button>
      `;
      const btn = card.querySelector('button');
      if (canBuy) {
        btn.addEventListener('click', () => {
          if (save.fragments < cost || (save.talents[t.id] || 0) >= t.maxLevel) return;
          save.fragments -= cost;
          save.talents[t.id] = lvl + 1;
          persistSave(save);
          sim.setTalents(save.talents);
          S.Audio.unlock();
          S.Audio.play('talent');
          renderTalents();
          renderTitleStats();
          const next = dom.talentsGrid.querySelector('button:not(:disabled)');
          if (next) next.focus({ preventScroll: true });
        });
      }
      dom.talentsGrid.appendChild(card);
    }
  }

  function syncModeUI(mode) {
    dom.titleScreen.classList.toggle('hidden', mode !== 'title');
    dom.pauseScreen.classList.toggle('hidden', mode !== 'paused');
    dom.relicScreen.classList.toggle('hidden', mode !== 'relic');
    dom.goScreen.classList.toggle('hidden', mode !== 'gameover' && mode !== 'victory');
    dom.hud.classList.toggle('hidden', mode === 'title');
    dom.hud.classList.toggle('dimmed', mode !== 'playing');
    dom.touchControls.classList.toggle('hidden', !isTouchDevice || mode !== 'playing');

    if (mode === 'title') {
      renderTitleStats();
      renderContinue();
      document.getElementById('title-whisper').textContent = S.STORY.titleLine(save.meta, save.run, new Date());
      S.Audio.setIntensity(0.05);
      (save.run ? dom.btnContinue : dom.btnPlay).focus({ preventScroll: true });
    } else if (mode === 'paused') {
      S.Audio.setIntensity(0.08);
      document.getElementById('btn-resume').focus({ preventScroll: true });
    } else if (mode === 'relic') {
      S.Audio.setIntensity(0.14);
    } else if (mode === 'playing') {
      S.Audio.setIntensity(sim.wave >= 4 && sim.enemies.some((e) => e.type === 'boss') ? 0.95 : 0.62);
    }
  }

  function updateHud(h) {
    const hpPct = S.Math.clamp((h.hp / h.maxHp) * 100, 0, 100);
    dom.hpFill.style.width = `${hpPct}%`;
    if (h.hp < prevHp) {
      clearTimeout(hpTrailTimeout);
      hpTrailTimeout = setTimeout(() => { dom.hpTrail.style.width = `${hpPct}%`; }, 240);
    } else {
      clearTimeout(hpTrailTimeout);
      dom.hpTrail.style.width = `${hpPct}%`;
    }
    prevHp = h.hp;
    dom.hpText.textContent = `${h.hp} / ${h.maxHp}`;

    // Bouclier stellaire
    dom.shieldPips.innerHTML = '';
    for (let i = 0; i < h.maxShield; i++) {
      const pip = document.createElement('span');
      pip.className = 'shield-pip' + (i < h.shield ? ' active' : '');
      dom.shieldPips.appendChild(pip);
    }

    // Jauge solaire
    const ePct = S.Math.clamp((h.energy / h.burstCost) * 100, 0, 100);
    dom.energyFill.style.width = `${ePct}%`;
    const ready = h.energy >= h.burstCost;
    dom.energyFill.classList.toggle('ready', ready);
    dom.energyLabel.classList.toggle('ready', ready);
    dom.energyLabel.textContent = isTouchUi
      ? (ready ? 'ÉCLAT PRÊT !' : 'ÉCLAT')
      : (ready ? 'ÉCLAT PRÊT [S] !' : 'ÉCLAT [S]');

    // Mise à jour de la barre de compétences (AZQS + D)
    const setCd = (el, slot, ratio) => {
      if (!el || !slot) return;
      const clamped = S.Math.clamp(ratio, 0, 1);
      el.style.height = `${Math.round(clamped * 100)}%`;
      slot.classList.toggle('on-cd', clamped > 0.01);
    };
    setCd(dom.cdParry, dom.slotParry, h.parryMaxCd ? h.parryCooldown / h.parryMaxCd : 0);
    setCd(dom.cdDash, dom.slotDash, h.dashCharges > 0 ? 0 : (1 - (h.dashRechargeRatio || 0)));
    setCd(dom.cdLance, dom.slotLance, h.lanceMaxCd ? h.lanceCooldown / h.lanceMaxCd : 0);
    setCd(dom.cdWhirl, dom.slotWhirl, h.whirlMaxCd ? h.whirlCooldown / h.whirlMaxCd : 0);
    setCd(dom.cdBurst, dom.slotBurst, ready ? 0 : 1 - ePct / 100);
    if (dom.slotBurst) dom.slotBurst.classList.toggle('ready-ult', ready);

    // Même information de recharge sur les boutons tactiles
    const setTouchCd = (id, ratio) => {
      document.getElementById(id).style.setProperty('--cd', `${Math.round(S.Math.clamp(ratio, 0, 1) * 100)}%`);
    };
    setTouchCd('tbtn-parry', h.parryMaxCd ? h.parryCooldown / h.parryMaxCd : 0);
    setTouchCd('tbtn-dash', h.dashCharges > 0 ? 0 : (1 - (h.dashRechargeRatio || 0)));
    setTouchCd('tbtn-lance', h.lanceMaxCd ? h.lanceCooldown / h.lanceMaxCd : 0);
    setTouchCd('tbtn-whirl', h.whirlMaxCd ? h.whirlCooldown / h.whirlMaxCd : 0);
    setTouchCd('tbtn-burst', ready ? 0 : 1 - ePct / 100);

    // Charges d'Élan
    dom.dashDiamonds.innerHTML = '';
    for (let i = 0; i < h.maxDashCharges; i++) {
      const d = document.createElement('span');
      d.className = 'dash-diamond' + (i < h.dashCharges ? ' ready' : '');
      dom.dashDiamonds.appendChild(d);
    }

    // Reliques acquises
    dom.relicStrip.innerHTML = '';
    for (const r of h.relics) {
      const chip = document.createElement('span');
      chip.className = 'relic-chip';
      chip.title = `${r.name} — ${r.desc}`;
      chip.innerHTML = S.iconSvg(r.id);
      dom.relicStrip.appendChild(chip);
    }

    dom.waveLabel.textContent = `VAGUE ${h.wave} / ${h.totalWaves}`;
    dom.enemyCount.textContent = h.enemiesRemaining > 0 ? `${h.enemiesRemaining} REST.` : 'NETTOYÉ';

    const uni = h.universe || S.universeForWave(h.wave);
    S.World.setUniverse(uni);
    if (dom.universeChip) {
      dom.universeChip.style.setProperty('--uni-accent', uni.accent);
      dom.universeName.textContent = `${uni.roman} · ${uni.name.toUpperCase()}`;
      dom.universeAdvantage.textContent = `${uni.advantage.icon} ${uni.advantage.label} — ${uni.advantage.desc}`;
    }

    const pw = h.power;
    if (dom.slotPower && pw) {
      dom.slotPower.classList.remove('locked');
      dom.slotPower.style.setProperty('--power-color', pw.color);
      dom.slotPower.title = `${pw.name} — ${pw.hint}`;
      if (dom.powerIcon.dataset.icon !== pw.id) {
        dom.powerIcon.dataset.icon = pw.id;
        dom.powerIcon.innerHTML = S.iconSvg(pw.id);
      }
      dom.powerName.textContent = pw.active ? `${pw.active.timer.toFixed(1)}s` : (pw.claimed ? (pw.cooldown > 0 ? `${Math.ceil(pw.cooldown)}s` : pw.name) : 'À ramasser');
      const cdRatio = pw.active ? (1 - pw.active.timer / pw.active.max) : (pw.cooldown > 0 ? pw.cooldown / (pw.maxCooldown || 22) : 0);
      const powerCd = pw.claimed ? cdRatio : 1;
      dom.cdPower.style.height = `${Math.round(S.Math.clamp(powerCd, 0, 1) * 100)}%`;
      setTouchCd('tbtn-power', powerCd);
      dom.slotPower.classList.toggle('locked', !pw.claimed);
      dom.slotPower.classList.toggle('ready', pw.claimed && !pw.active && pw.cooldown <= 0);
      dom.slotPower.classList.toggle('active', !!pw.active);
    }
    // Le bandeau de Chrono-Ligne suit l'état du pouvoir, pas un minuteur (un ralenti les désynchroniserait)
    if (pw && pw.active && pw.active.id === 'chrono_line') {
      dom.powerToast.textContent = `TEMPS FIGÉ · ${pw.active.timer.toFixed(1)} s · ${pw.active.waypoints} point(s) ${isTouchUi ? 'tracé(s)' : 'cliqué(s)'} puis ONE SHOT !`;
      dom.powerToast.classList.remove('hidden');
      powerToastTimer = 0;
      chronoToastShown = true;
    } else if (chronoToastShown) {
      dom.powerToast.classList.add('hidden');
      chronoToastShown = false;
    }
    if (dom.bonusStrip) {
      dom.bonusStrip.innerHTML = '';
      for (const b of h.bonuses || []) {
        const chip = document.createElement('span');
        chip.className = 'bonus-chip';
        chip.style.setProperty('--bonus-color', b.color);
        chip.appendChild(document.createTextNode(`${b.icon} ${b.name} `));
        const t = document.createElement('b');
        t.textContent = `${b.timer.toFixed(1)}s`;
        chip.appendChild(t);
        dom.bonusStrip.appendChild(chip);
      }
    }
    if (dom.pickupStrip) {
      dom.pickupStrip.innerHTML = '';
      for (const pk of h.pickups || []) {
        const chip = document.createElement('span');
        chip.className = `pickup-chip ${pk.type}`;
        chip.textContent = pk.life === Infinity ? `✦ ${pk.label}${pk.type === 'power' ? ' · 1/partie' : ''}` : `${pk.label} · ${Math.ceil(pk.life)}s`;
        dom.pickupStrip.appendChild(chip);
      }
    }

    if (h.boss) {
      dom.bossHud.classList.remove('hidden');
      dom.universeChip.classList.add('hidden');
      if (dom.ambianceTag) {
        dom.ambianceTag.textContent = h.ambiance ? h.ambiance.name : '';
        dom.ambianceTag.classList.toggle('hidden', !h.ambiance);
      }
      dom.bossName.textContent = `${h.boss.name} · PHASE ${h.boss.phase}`;
      const bp = S.Math.clamp((h.boss.hp / h.boss.maxHp) * 100, 0, 100);
      dom.bossFill.style.width = `${bp}%`;
      if (prevBossHp === null || h.boss.hp > prevBossHp) {
        clearTimeout(bossTrailTimeout);
        dom.bossTrail.style.width = `${bp}%`;
      } else if (h.boss.hp < prevBossHp) {
        clearTimeout(bossTrailTimeout);
        bossTrailTimeout = setTimeout(() => { dom.bossTrail.style.width = `${bp}%`; }, 240);
      }
      prevBossHp = h.boss.hp;
    } else {
      dom.bossHud.classList.add('hidden');
      dom.universeChip.classList.remove('hidden');
      prevBossHp = null;
    }

    dom.scoreVal.textContent = Math.round(h.score).toLocaleString('fr-FR');
    if (h.combo >= 2) {
      dom.comboWrap.classList.remove('hidden');
      dom.comboMult.textContent = `×${h.comboMult}`;
      dom.comboTimerFill.style.width = `${h.comboRatio * 100}%`;
    } else {
      dom.comboWrap.classList.add('hidden');
    }
  }

  function openRelicScreen(payload) {
    const scene = payload.scene;
    dom.relicEyebrow.textContent = S.isBossWave(payload.wave) && payload.wave < S.WAVE_TEMPLATES.length
      ? `CHAPITRE ${S.chapterOf(payload.wave) + 1} — CAP SUR ${S.universeForWave(payload.wave + 1).name.toUpperCase()}`
      : `VAGUE ${payload.wave} TERMINÉE`;
    dom.relicTitle.textContent = scene ? scene.title : (payload.choices.some((c) => !c.kind) ? 'Choisissez une Relique Astrale' : 'Recevez une Bénédiction');
    dom.relicText.textContent = scene ? scene.text : '';
    dom.relicText.classList.toggle('hidden', !scene);
    dom.relicScreenCard.classList.toggle('scene', !!scene);
    dom.relicGrid.dataset.count = payload.choices.length;
    dom.relicGrid.innerHTML = '';
    payload.choices.forEach((relic, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'relic-card';
      btn.innerHTML = `
        <div class="relic-icon">${S.iconSvg(relic.icon || relic.id)}</div>
        <div class="relic-rarity">${relic.rarity || relic.effect || ''}</div>
        <div class="relic-name">${relic.name}</div>
        <div class="relic-desc">${relic.desc}</div>
        <div class="relic-key">[${idx + 1}] CHOISIR</div>
      `;
      btn.addEventListener('click', () => {
        S.Audio.unlock();
        S.Audio.play('ui');
        sim.chooseRelic(relic.id);
      });
      dom.relicGrid.appendChild(btn);
    });
    const first = dom.relicGrid.querySelector('.relic-card');
    if (first) first.focus({ preventScroll: true });
  }

  function showEndScreen(summary) {
    save.runs++;
    let isRecord = false;
    if (summary.score > save.bestScore) { save.bestScore = summary.score; isRecord = true; }
    if (summary.wave > save.bestWave) save.bestWave = summary.wave;
    if (summary.maxCombo > save.bestCombo) save.bestCombo = summary.maxCombo;
    if (summary.victory) save.wins++;
    // Une partie reprise ne paie que ce qui n'a pas déjà été versé
    const total = S.fragmentsForRun(summary);
    const run = save.run && save.run.id === runId ? save.run : null;
    const earned = Math.max(0, total - (run ? run.paid : 0));
    save.fragments += earned;
    if (run) {
      run.paid = Math.max(run.paid, total);
      run.falls++;
      if (summary.victory) save.run = null;
      else if (run.chapter) run.now = run.chapter;
      else save.run = null;
    }
    const meta = save.meta;
    if (summary.ending) {
      if (!meta.endings.includes(summary.ending)) meta.endings.push(summary.ending);
      meta.lastEnding = summary.ending;
      meta.falls = 0;
      meta.lastWave = 0;
    } else {
      meta.falls++;
      meta.lastWave = summary.wave;
    }
    persistSave(save);
    const canResume = !summary.victory && !!save.run && save.run.id === runId;
    const ending = summary.ending && S.STORY.endings[summary.ending];
    voiceQueue.length = 0;
    dom.voice.classList.add('hidden');
    dom.goVoice.textContent = ending ? ending.text : S.STORY.pick(S.STORY.death, meta.falls);
    dom.btnCheckpoint.classList.toggle('hidden', !canResume);
    if (canResume) dom.btnCheckpoint.textContent = `REPRENDRE · VAGUE ${save.run.now.wave}`;
    const retry = document.getElementById('btn-retry');
    disarm(retry);
    retry.classList.toggle('btn-primary', !canResume);
    retry.classList.toggle('btn-secondary', canResume);

    dom.goEyebrow.textContent = ending ? `FIN ${meta.endings.length} SUR ${Object.keys(S.STORY.endings).length}` : 'ÉCLIPSE TERMINÉE';
    dom.goTitle.textContent = ending ? ending.title : 'Chute du Gardien';
    dom.goRecord.classList.toggle('hidden', !isRecord);

    dom.goStats.innerHTML = [
      ['Score', summary.score.toLocaleString('fr-FR')],
      ['Vague', `${summary.wave} / ${S.WAVE_TEMPLATES.length}`],
      ['Parades', `${summary.parries} (${summary.perfectParries} parf.)`],
      ['Éclipses', `${summary.eclipses}`],
      ['Série max', `${summary.maxCombo}`],
      ['Ennemis vaincus', `${summary.kills}`],
      ['Fragments gagnés', `+${earned} ✹`],
    ].map(([l, v]) => `
      <div class="result-cell">
        <div class="result-label">${l}</div>
        <div class="result-value">${v}</div>
      </div>
    `).join('');

    dom.goMedals.innerHTML = summary.medals.map((m) => `<span class="medal-pill">${m}</span>`).join('');
    syncModeUI(summary.victory ? 'victory' : 'gameover');
    (canResume ? dom.btnCheckpoint : retry).focus({ preventScroll: true });
  }

  // ==================== ENTRÉES ====================
  const keys = new Set();
  const mouse = {
    sx: 0,
    sy: 0,
    active: false,
    downLeft: false,
    leftHoldTime: 0,
    leftDownX: 0,
    leftDownY: 0,
    leftDragging: false, // true = maintien Clic G -> déplacement vers curseur
  };
  const touchMove = { x: 0, y: 0, activeId: null };
  const HOLD_MOVE_DELAY = 0.14; // secondes avant qu'un appui Clic G devienne un déplacement continu
  const HOLD_MOVE_DIST = 10;    // ou mouvement de souris > 10px pendant maintien

  function togglePause() {
    if (!dom.settingsScreen.classList.contains('hidden')) {
      closeSettings();
      return;
    }
    if (!dom.talentsScreen.classList.contains('hidden')) {
      closeTalents();
      return;
    }
    if (sim.mode === 'playing') {
      sim.mode = 'paused';
      syncModeUI('paused');
    } else if (sim.mode === 'paused') {
      sim.mode = 'playing';
      syncModeUI('playing');
    }
  }

  function openSettings(from) {
    lastOverlay = from;
    dom.settingsScreen.classList.remove('hidden');
    dom.optVolume.focus({ preventScroll: true });
  }

  function closeSettings() {
    dom.settingsScreen.classList.add('hidden');
    persistSave(save);
    if (lastOverlay === 'title') document.getElementById('btn-settings-title').focus({ preventScroll: true });
    else if (lastOverlay === 'paused') document.getElementById('btn-resume').focus({ preventScroll: true });
  }

  global.addEventListener('keydown', (e) => {
    const code = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      e.preventDefault();
    }
    S.Audio.unlock();

    if (code === 'Escape' || code === 'KeyP') {
      togglePause();
      return;
    }
    if (code === 'KeyM') {
      save.settings.muted = !save.settings.muted;
      applySettings();
      persistSave(save);
      return;
    }

    // Raccourcis clavier pour choisir une relique (1 / 2 / 3)
    if (sim.mode === 'relic') {
      const idx = code === 'Digit1' ? 0 : (code === 'Digit2' ? 1 : (code === 'Digit3' ? 2 : -1));
      if (idx >= 0 && sim.relicChoices[idx]) {
        sim.chooseRelic(sim.relicChoices[idx].id);
      }
      return;
    }

    if (sim.mode === 'title' && code === 'KeyT' && dom.talentsScreen.classList.contains('hidden')) {
      openTalents();
      return;
    }

    // Entrée sur écran Titre ou R sur Fin lance une partie instantanément
    if (sim.mode === 'title' && code === 'Enter' && document.activeElement === document.body) {
      if (save.run) resumeGame(save.run.now);
      else newGame();
      return;
    }
    if ((sim.mode === 'gameover' || sim.mode === 'victory') && code === 'KeyR') {
      if (save.run && save.run.id === runId) resumeGame(save.run.now);
      else newGame();
      return;
    }
    if (sim.mode === 'playing' && code === 'KeyR') {
      sim.bufferAction('power');
      return;
    }

    if (!keys.has(code)) {
      const k = (e.key || '').toLowerCase();
      // Touches exactes AZERTY/QWERTY via e.key : A=Élan, Z=Lance, Q=Tourbillon, S=Éclat, D=Parer/Repousser
      if (k === 'a' || code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') sim.bufferAction('dash');
      else if (k === 'z') sim.bufferAction('lance');
      else if (k === 'q') sim.bufferAction('whirl');
      else if (k === 's' || k === 'e' || code === 'KeyL') sim.bufferAction('burst');
      else if (k === 'd' || code === 'KeyK') sim.bufferAction('parry');
      else if (code === 'KeyJ') sim.bufferAction('attack');
    }
    keys.add(code);
  });

  global.addEventListener('keyup', (e) => keys.delete(e.code));
  global.addEventListener('blur', () => {
    keys.clear();
    mouse.downLeft = false;
    if (sim.mode === 'playing') {
      sim.mode = 'paused';
      syncModeUI('paused');
    }
  });

  dom.canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') {
      mouse.sx = e.clientX;
      mouse.sy = e.clientY;
      mouse.active = true;
      if (mouse.downLeft && Math.hypot(e.clientX - mouse.leftDownX, e.clientY - mouse.leftDownY) > HOLD_MOVE_DIST) {
        mouse.leftDragging = true;
      }
    }
  });

  dom.canvas.addEventListener('pointerdown', (e) => {
    S.Audio.unlock();
    if (sim.mode === 'playing' && sim.powerActive && sim.powerActive.id === 'chrono_line') {
      const w = renderer.screenToWorld(e.clientX, e.clientY);
      sim.addPowerWaypoint(w.x, w.y);
      e.preventDefault();
      return;
    }
    if (e.pointerType === 'mouse') {
      mouse.sx = e.clientX;
      mouse.sy = e.clientY;
      mouse.active = true;
      if (e.button === 0) {
        mouse.downLeft = true;
        mouse.leftHoldTime = 0;
        mouse.leftDownX = e.clientX;
        mouse.leftDownY = e.clientY;
        mouse.leftDragging = false;
      } else if (e.button === 2) {
        sim.bufferAction('parry');
      }
    }
  });

  global.addEventListener('pointerup', (e) => {
    if (e.button === 0) {
      // Clic G court (tap) -> Attaque d'épée !
      if (mouse.downLeft && !mouse.leftDragging && mouse.leftHoldTime < HOLD_MOVE_DELAY) {
        sim.bufferAction('attack');
      }
      mouse.downLeft = false;
      mouse.leftDragging = false;
      mouse.leftHoldTime = 0;
    }
  });

  // Cliquer sur un slot de la barre de compétences lance aussi l'action
  [['slot-parry', 'parry'], ['slot-dash', 'dash'], ['slot-lance', 'lance'], ['slot-whirl', 'whirl'], ['slot-burst', 'burst'], ['slot-power', 'power']].forEach(([id, act]) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      S.Audio.unlock();
      sim.bufferAction(act);
    });
  });

  dom.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  dom.canvas.addEventListener('wheel', () => {
    if (sim.mode === 'playing') sim.bufferAction('burst');
  }, { passive: true });

  dom.touchControls.classList.toggle('hidden', !isTouchDevice || sim.mode !== 'playing');

  dom.touchStick.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    touchMove.activeId = e.pointerId;
    dom.touchStick.setPointerCapture(e.pointerId);
    updateStick(e);
  });
  dom.touchStick.addEventListener('pointermove', (e) => {
    if (e.pointerId === touchMove.activeId) updateStick(e);
  });
  const releaseStick = () => {
    touchMove.activeId = null;
    touchMove.x = 0; touchMove.y = 0;
    dom.touchKnob.style.transform = 'translate(0, 0)';
  };
  dom.touchStick.addEventListener('pointerup', releaseStick);
  dom.touchStick.addEventListener('pointercancel', releaseStick);

  function updateStick(e) {
    const r = dom.touchStick.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    const max = 38;
    const d = Math.hypot(dx, dy) || 1;
    const c = Math.min(max, d);
    touchMove.x = (dx / d) * (c / max);
    touchMove.y = (dy / d) * (c / max);
    dom.touchKnob.style.transform = `translate(${(dx / d) * c}px, ${(dy / d) * c}px)`;
  }

  [['tbtn-attack', 'attack'], ['tbtn-dash', 'dash'], ['tbtn-parry', 'parry'], ['tbtn-lance', 'lance'], ['tbtn-whirl', 'whirl'], ['tbtn-burst', 'burst'], ['tbtn-power', 'power']].forEach(([id, act]) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      S.Audio.unlock();
      mouse.active = false;
      sim.bufferAction(act);
    });
  });

  // Boutons UI
  document.getElementById('btn-play').addEventListener('click', () => {
    S.Audio.unlock();
    S.Audio.play('ui');
    guardedNewGame(dom.btnPlay);
  });
  for (const btn of [dom.btnContinue, dom.btnCheckpoint]) {
    btn.addEventListener('click', () => {
      S.Audio.unlock();
      S.Audio.play('ui');
      if (save.run) resumeGame(save.run.now);
    });
  }
  document.getElementById('btn-resume').addEventListener('click', () => {
    S.Audio.play('ui');
    sim.mode = 'playing';
    syncModeUI('playing');
  });
  document.getElementById('btn-restart-pause').addEventListener('click', (e) => {
    S.Audio.play('ui');
    guardedNewGame(e.currentTarget);
  });
  document.getElementById('btn-quit-pause').addEventListener('click', () => {
    S.Audio.play('ui');
    sim.reset();
    S.FX.reset();
    syncModeUI('title');
  });
  document.getElementById('btn-retry').addEventListener('click', (e) => {
    S.Audio.play('ui');
    guardedNewGame(e.currentTarget);
  });
  document.getElementById('btn-go-title').addEventListener('click', () => {
    S.Audio.play('ui');
    sim.reset();
    S.FX.reset();
    syncModeUI('title');
  });
  const journal = document.getElementById('screen-journal');
  document.getElementById('btn-journal').addEventListener('click', () => {
    S.Audio.unlock();
    S.Audio.play('ui');
    renderJournal();
    journal.classList.remove('hidden');
    document.getElementById('btn-journal-close').focus({ preventScroll: true });
  });
  document.getElementById('btn-journal-close').addEventListener('click', () => {
    S.Audio.play('ui');
    journal.classList.add('hidden');
    document.getElementById('btn-journal').focus({ preventScroll: true });
  });
  document.getElementById('btn-talents-title').addEventListener('click', () => {
    S.Audio.unlock();
    S.Audio.play('ui');
    openTalents();
  });
  document.getElementById('btn-talents-close').addEventListener('click', () => {
    S.Audio.play('ui');
    closeTalents();
  });
  document.getElementById('btn-settings-title').addEventListener('click', () => openSettings('title'));
  document.getElementById('btn-settings-pause').addEventListener('click', () => openSettings('paused'));
  document.getElementById('btn-settings-close').addEventListener('click', closeSettings);
  document.getElementById('btn-pause-hud').addEventListener('click', togglePause);
  document.getElementById('btn-mute-hud').addEventListener('click', () => {
    save.settings.muted = !save.settings.muted;
    applySettings();
    persistSave(save);
  });

  dom.optVolume.addEventListener('input', () => {
    save.settings.volume = Number(dom.optVolume.value) / 100;
    applySettings();
  });
  dom.optMute.addEventListener('change', () => {
    save.settings.muted = !dom.optMute.checked;
    applySettings();
  });
  dom.optShake.addEventListener('change', () => {
    save.settings.shakeStrength = Number(dom.optShake.value);
    applySettings();
  });
  dom.optReduceFlash.addEventListener('change', () => {
    save.settings.reduceFlash = dom.optReduceFlash.checked;
    applySettings();
  });
  dom.optAutoAim.addEventListener('change', () => {
    save.settings.autoAim = dom.optAutoAim.checked;
    applySettings();
  });

  global.addEventListener('resize', () => renderer.resize());

  // ==================== BOUCLE PRINCIPALE ====================
  function gatherInput(realDt) {
    let mx = touchMove.x;
    let my = touchMove.y;
    // Flèches directionnelles conservées en fallback clavier
    if (keys.has('ArrowLeft')) mx -= 1;
    if (keys.has('ArrowRight')) mx += 1;
    if (keys.has('ArrowUp')) my -= 1;
    if (keys.has('ArrowDown')) my += 1;

    const aimW = mouse.active ? renderer.screenToWorld(mouse.sx, mouse.sy) : null;

    // Maintien Clic G : déplacement fluide vers le curseur souris
    let movingToPointer = false;
    if (mouse.downLeft && aimW && sim.mode === 'playing') {
      mouse.leftHoldTime += realDt;
      if (mouse.leftHoldTime >= HOLD_MOVE_DELAY || mouse.leftDragging) {
        mouse.leftDragging = true;
        const dx = aimW.x - sim.player.x;
        const dy = aimW.y - sim.player.y;
        const d = Math.hypot(dx, dy);
        if (d > 14) {
          mx = dx / d;
          my = dy / d;
          movingToPointer = true;
        }
      }
    }

    return {
      moveX: mx,
      moveY: my,
      aimActive: mouse.active && !!aimW,
      aimX: aimW ? aimW.x : 0,
      aimY: aimW ? aimW.y : 0,
      attackHeld: keys.has('KeyJ'),
      autoAim: save.settings.autoAim !== false,
      movingToPointer,
    };
  }

  let lastTs = performance.now();
  function frame(ts) {
    const realDt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;

    // La musique & le shaking décroissent en temps réel même pendant hit-stop / pause
    S.Audio.update(realDt);
    if (sim.mode === 'playing') {
      const bossAlive = sim.enemies.some((e) => e.type === 'boss');
      S.Audio.setIntensity(bossAlive ? 0.96 : Math.min(0.8, 0.5 + sim.combo * 0.02));
    }

    // La voix : une réplique à la fois, une fois le bandeau de vague effacé
    if (sim.mode === 'playing') {
      if (voiceTimer > 0) {
        voiceTimer -= realDt;
        if (voiceTimer <= 0) dom.voice.classList.add('hidden');
      }
      if (voiceQueue.length > 0) {
        voiceQueue[0].delay -= realDt;
        if (voiceQueue[0].delay <= 0 && bannerTimer <= 0) {
          const v = voiceQueue.shift();
          dom.voice.textContent = v.text;
          dom.voice.classList.toggle('memory', !!v.memory);
          dom.voice.classList.toggle('other', !!v.other);
          dom.voice.classList.remove('hidden');
          voiceTimer = 2.4 + v.text.length * 0.045;
        }
      }
    } else if (voiceTimer > 0) {
      voiceTimer = 0;
      dom.voice.classList.add('hidden');
    }

    if (bannerTimer > 0) {
      bannerTimer -= realDt;
      if (bannerTimer <= 0) dom.banner.classList.add('hidden');
    }
    if (powerToastTimer > 0) {
      powerToastTimer -= realDt;
      if (powerToastTimer <= 0) dom.powerToast.classList.add('hidden');
    }

    const simDt = sim.mode === 'paused' ? 0 : S.FX.stepTime(realDt);
    const input = gatherInput(realDt);

    if (sim.mode === 'playing') {
      // Sous-pas fixe pour stabilité physique même sur écrans 144Hz ou baisses ponctuelles
      const maxStep = 1 / 60;
      let rem = simDt;
      while (rem > 0) {
        const s = Math.min(rem, maxStep);
        sim.update(s, input);
        rem -= s;
      }
      S.FX.update(realDt * (S.FX.hitStopTimer > 0 ? 0.25 : 1));
    } else if (sim.mode === 'title') {
      sim.time += realDt;
      sim.astrolabeAngle += 0.07 * realDt;
      sim.eclipseAmount = S.Math.lerp(sim.eclipseAmount, 0.12 + Math.sin(sim.time * 0.25) * 0.08, realDt);
    } else {
      S.FX.update(realDt * 0.5);
    }

    S.World.updateAmbient(realDt);
    renderer.updateCamera(sim, realDt);
    renderer.render(sim, S.FX, S.World, {
      movingToPointer: input.movingToPointer,
      moveX: input.aimX,
      moveY: input.aimY,
    });

    global.requestAnimationFrame(frame);
  }

  // Une ancienne version en ligne installait un mode hors ligne qui bloque les mises à jour : on le retire
  if ('serviceWorker' in navigator && global.isSecureContext && global.location.protocol !== 'file:') {
    navigator.serviceWorker.getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .then(() => caches.keys())
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('solstice-')).map((k) => caches.delete(k))))
      .catch(() => {});
  }

  document.querySelectorAll('[data-icon]').forEach((el) => {
    if (S.hasIcon(el.dataset.icon)) el.innerHTML = S.iconSvg(el.dataset.icon);
  });

  applySettings();
  renderTitleStats();
  syncModeUI('title');
  global.requestAnimationFrame(frame);
})(typeof window !== 'undefined' ? window : globalThis);

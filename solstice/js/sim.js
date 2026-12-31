/* SOLSTICE — Simulation pure (découplée du DOM, testable headless sous Node) */
(function (global) {
  'use strict';

  const S = global.SOLSTICE;

  // Vagues, boss et montée en puissance : js/levels.js. Histoire et choix : js/story.js.
  const { WAVE_TEMPLATES, RAMP, CHAMPION, BOSSES, STORY } = S;
  // Chrono-Ligne élimine les ennemis normaux, mais n'entame un boss que de cette part de ses PV max
  const CHRONO_BOSS_RATIO = 0.15;

  class GameSim {
    constructor(opts = {}) {
      this.rng = S.Math.createRng(opts.seed || Date.now());
      this.onEvent = opts.onEvent || (() => {});
      this.fx = opts.fx || null;
      this.audio = opts.audio || null;
      this.world = opts.world || S.World;
      this.talents = {};
      this.meta = opts.meta || STORY.emptyMeta();   // mémoire conservée d'une partie à l'autre
      this.reset();
    }

    setTalents(talents) {
      this.talents = { ...(talents || {}) };
      if (this.player) {
        const maxHp = this._talentMaxHp();
        this.player.maxHp = maxHp;
        this.player.hp = Math.min(maxHp, Math.max(1, this.player.hp));
        if (this.mode === 'title') {
          const shield = this._talentShield();
          this.player.maxShield = shield;
          this.player.shield = shield;
        }
      }
      this._emit('hud_sync', this.getHudSnapshot());
    }

    talentLevel(id) {
      return this.talents[id] || 0;
    }

    // Nombre d'exemplaires d'une bénédiction
    blessing(id) {
      return (this.blessings && this.blessings[id]) || 0;
    }

    _talentMaxHp() {
      return S.PLAYER.MAX_HP + (this.talentLevel('vitality') + this.blessing('souffle')) * 15;
    }

    _hasBonus(id) {
      return !!(this.activeBonuses && this.activeBonuses.some((b) => b.def.id === id));
    }

    _talentDmgMul() {
      const uniMul = this._universeBonus() === 'brass_fire' ? 1.2 : 1;
      const bonusMul = this._hasBonus('overdrive') ? 1.6 : 1;
      return (1 + this.talentLevel('vigor') * 0.10) * (1 + this.blessing('force') * 0.16) * uniMul * bonusMul;
    }

    _burstCost() {
      const base = this.hasRelic('eclipse_crown') ? 80 : S.PLAYER.MAX_ENERGY;
      const uniMul = this._universeBonus() === 'brass_fire' ? 0.85 : 1;
      const bonusMul = this._hasBonus('solar') ? 0.45 : 1;
      return Math.round(base * uniMul * bonusMul);
    }

    _talentCdMul() {
      return Math.max(0.4, (1 - this.talentLevel('astral_flux') * 0.08) * Math.pow(0.95, this.blessing('hate')));
    }

    _talentEnergyMul() {
      return 1 + this.talentLevel('solar_resonance') * 0.15 + this.blessing('ferveur') * 0.12;
    }

    _talentShield() {
      return Math.max(this.talentLevel('starlight_shield'), this.hasRelic('stellar_aegis') ? 1 : 0);
    }

    _universeBonus() {
      return this.universe && this.universe.advantage ? this.universe.advantage.id : null;
    }

    reset(seed) {
      if (seed !== undefined) this.rng = S.Math.createRng(seed);
      this.mode = 'title'; // 'title' | 'playing' | 'relic' | 'paused' | 'gameover' | 'victory'
      this.time = 0;
      this.wave = 1;
      this.waveDelay = 0;
      this.eclipseTarget = 0;
      this.eclipseAmount = 0;
      this.universe = S.universeForWave(1);
      this.ambiance = null;
      this.sapTimer = 5;
      this.runPower = null;
      this.runPowerClaimed = false;
      this.powerOfferTimer = 0;
      this.powerCooldown = 0;
      this.powerActive = null;
      this.chronoRun = null;
      this.pickups = [];
      this.healTimer = S.PICKUPS.HEAL_INTERVAL[0];
      this.bonusTimer = S.PICKUPS.BONUS_INTERVAL[0];
      this.activeBonuses = [];
      this.astrolabeAngle = 0;
      this.astrolabeSpeed = 0.08;

      this.blessings = {};
      this.doubt = 0;            // 0 = lucide ; monte quand on écoute la voix
      this.memories = [...this.meta.memories]; // vagues dont le souvenir caché a été trouvé
      this.scenesDone = 0;
      this.waveMark = { perfect: 0, damage: 0 };
      this.woundedSaid = false;
      this.dark = false;
      this.ringTimer = 0;
      this.phoneRang = false;

      const startHp = this._talentMaxHp();
      this.player = {
        x: 0,
        y: 120,
        vx: 0,
        vy: 0,
        r: S.PLAYER.RADIUS,
        angle: -Math.PI / 2,
        hp: startHp,
        maxHp: startHp,
        shield: this._talentShield(),
        maxShield: this._talentShield(),
        energy: 35,
        dashCharges: S.PLAYER.DASH_CHARGES,
        maxDashCharges: S.PLAYER.DASH_CHARGES,
        dashRecharge: 0,
        dashTimer: 0,
        dashDirX: 0,
        dashDirY: -1,
        dashInvuln: 0,
        eclipseTimer: 0,
        eclipseTriggeredThisDash: false,
        attackTimer: 0,
        attackCooldown: 0,
        comboStep: 0,
        comboReset: 0,
        slashVisTimer: 0,
        slashAngle: 0,
        slashArc: S.PLAYER.ATTACK_ARC,
        slashRange: S.PLAYER.ATTACK_RANGE,
        slashStep: 0,
        parryTimer: 0,
        parryCooldown: 0,
        parryPerfect: false,
        parryHitAny: false,
        lanceCooldown: 0,
        whirlCooldown: 0,
        whirlVisTimer: 0,
        hurtTimer: 0,
        stepTimer: 0,
        hasteTimer: 0,
        squashX: 1,
        squashY: 1,
        trail: Array.from({ length: 7 }, () => ({ x: 0, y: 120 })),
      };

      // Buffers d'entrées pour une réactivité parfaite
      this.buf = { dash: 0, attack: 0, parry: 0, burst: 0, lance: 0, whirl: 0, power: 0 };

      this.relics = [];
      this.relicIds = new Set();
      this.relicChoices = [];

      this.enemies = [];
      this.bullets = [];
      this.shockwaves = [];
      this.hazards = [];   // flaques de feu du Phénix, zones de météores boss, rifts
      this.starfallTimer = 6;
      this.spawnQueue = [];
      this.assaults = [];      // assauts de la vague pas encore entrés
      this.nextId = 1;

      this.score = 0;
      this.combo = 0;
      this.comboTimer = 0;
      this.maxCombo = 0;
      this.stats = {
        kills: 0,
        parries: 0,
        perfectParries: 0,
        eclipses: 0,
        damageTaken: 0,
        wavesCleared: 0,
        bossesDefeated: 0,
        timePlayed: 0,
      };

      this._emit('hud_sync', this.getHudSnapshot());
    }

    hasRelic(id) {
      return this.relicIds ? this.relicIds.has(id) : false;
    }

    _emit(type, payload) {
      this.onEvent(type, payload);
    }

    _sfx(name, param) {
      if (this.audio) this.audio.play(name, param);
    }

    _fxBurst(x, y, count, opts) {
      if (this.fx) this.fx.burst(x, y, count, opts);
    }

    _fxRing(x, y, r0, r1, color, lw, life) {
      if (this.fx) this.fx.ring(x, y, r0, r1, color, lw, life);
    }

    _fxText(x, y, str, color, size, life) {
      if (this.fx) this.fx.text(x, y, str, color, size, life);
    }

    _shake(amount) {
      if (this.fx) this.fx.addTrauma(amount);
    }

    _stop(dur) {
      if (this.fx) this.fx.hitStop(dur);
    }

    _slow(dur, scale) {
      if (this.fx) this.fx.slowMo(dur, scale);
    }

    _flash(color, alpha) {
      if (this.fx) this.fx.flash(color, alpha);
    }

    startGame() {
      this.reset();
      if (this.fx) this.fx.reset();
      this.mode = 'playing';
      this.runPower = this.forcedPower || S.POWERS[0];
      this.runPowerClaimed = false;
      this.powerOfferTimer = 1.0;
      this.startWave(1);
      this._emit('mode', 'playing');
      this._emit('hud_sync', this.getHudSnapshot());
    }

    // Instantané de la partie au début d'une vague, pour la reprendre plus tard
    exportRun() {
      const p = this.player;
      return {
        wave: this.wave, hp: Math.ceil(p.hp), energy: Math.round(p.energy), score: Math.round(this.score), maxCombo: this.maxCombo,
        relics: [...this.relicIds], blessings: { ...this.blessings }, stats: { ...this.stats },
        doubt: this.doubt, memories: [...this.memories], scenesDone: this.scenesDone,
        power: this.runPower.id, powerClaimed: this.runPowerClaimed,
      };
    }

    resumeRun(run) {
      this.reset();
      if (this.fx) this.fx.reset();
      this.mode = 'playing';
      this.relics = S.RELICS.filter((r) => run.relics.includes(r.id));
      this.relicIds = new Set(this.relics.map((r) => r.id));
      this.blessings = { ...run.blessings };
      this.stats = { ...this.stats, ...run.stats };
      this.score = run.score;
      this.maxCombo = run.maxCombo;
      this.doubt = run.doubt;
      this.memories = [...new Set([...this.meta.memories, ...run.memories])];
      this.scenesDone = run.scenesDone;
      this.runPower = this.forcedPower || S.powerForId(run.power) || S.POWERS[0];
      this.runPowerClaimed = run.powerClaimed;
      this.powerOfferTimer = 1.0;
      const p = this.player;
      p.maxHp = this._talentMaxHp();
      p.hp = S.Math.clamp(run.hp, 1, p.maxHp);
      p.energy = run.energy;
      if (this.hasRelic('swift_zephyr')) {
        p.maxDashCharges = S.PLAYER.DASH_CHARGES + 1;
        p.dashCharges = p.maxDashCharges;
      }
      this._emit('mode', 'playing');
      this.startWave(run.wave);
    }

    startWave(waveNum) {
      this.wave = waveNum;
      const tpl = WAVE_TEMPLATES[Math.min(waveNum - 1, WAVE_TEMPLATES.length - 1)];
      this.enemies = [];
      this.bullets = [];
      this.shockwaves = [];
      this.hazards = [];
      this.spawnQueue = [];

      this.universe = S.universeForWave(waveNum);
      this.ambiance = S.ambianceForWave(waveNum);
      this.sapTimer = 5;

      // Régénération du bouclier de l'Égide Stellaire / Égide Permanente / Sève Astrale
      const shield = this._talentShield() + (this._universeBonus() === 'astral_sap' ? 1 : 0);
      this.player.maxShield = shield;
      this.player.shield = shield;

      // Le premier assaut entre tout de suite ; les suivants attendent dans `assaults`
      this.assaults = [...tpl.assauts];
      this.assaultCount = this.assaults.length;
      this._launchAssault();

      // L'éclipse gagne du terrain de la première à la dernière vague ; elle s'accentue face aux boss
      const progress = (waveNum - 1) / (WAVE_TEMPLATES.length - 1);
      this.eclipseTarget = tpl.boss ? 0.7 + progress * 0.3 : 0.08 + progress * 0.74;
      this.waveMark = { perfect: this.stats.perfectParries, damage: this.stats.damageTaken };
      this.woundedSaid = false;
      const dew = this.blessing('rosee') * 5;
      if (dew) this.player.hp = Math.min(this.player.maxHp, this.player.hp + dew);
      this.waveDelay = 0;
      this.starfallTimer = 6;

      if (tpl.boss) {
        this._sfx('boss_horn');
        this._shake(0.5);
      } else {
        this._sfx('wave_start');
      }

      const ambSuffix = this.ambiance ? ` · ${this.ambiance.name}` : '';
      this._emit('banner', {
        main: tpl.label,
        sub: `${this.universe.roman} · ${this.universe.name} — ${tpl.sub}${ambSuffix}`,
      });
      this._emit('universe', { universe: this.universe, ambiance: this.ambiance });
      this._emit('hud_sync', this.getHudSnapshot());
      const line = STORY.lineFor(waveNum, this.meta);
      if (line) this._emit('voice', { ...line, wave: waveNum, delay: 2.5 });
      this.dark = STORY.darkWaves.includes(waveNum);
      this.ringTimer = waveNum === STORY.phoneWave ? 7 : 0;
      this.pickups = this.pickups.filter((pk) => pk.type !== 'phone');
      if (waveNum > 1) this._emit('checkpoint', { run: this.exportRun(), chapterStart: (waveNum - 1) % 5 === 0 });
    }

    // Fait entrer l'assaut suivant, chaque arrivée étant télégraphée
    _launchAssault() {
      const groups = this.assaults.shift();
      this.assaultTimer = RAMP.assaultDelay;
      let delay = 0.5;
      const phantoms = S.isBossWave(this.wave) ? 0 : STORY.phantomCount(this.wave, this.doubt);
      const list = phantoms ? [...groups, { type: groups[0].type, count: phantoms, phantom: true }] : groups;
      for (const { type, count, champion, phantom } of list) {
        const isBoss = type === 'boss';
        for (let i = 0; i < count; i++) {
          const pos = this._pickSpawnPos(isBoss);
          this.spawnQueue.push({
            type, x: pos.x, y: pos.y, champion: !!champion, phantom: !!phantom,
            variant: isBoss ? WAVE_TEMPLATES[this.wave - 1].boss.type : null,
            timer: isBoss ? 0.65 : delay,
            telegraphed: false,
          });
          delay += isBoss ? 0.5 : 0.28;
        }
      }
    }

    _pickSpawnPos(isBoss) {
      if (isBoss) return { x: 0, y: -155 };
      const R = S.ARENA.RADIUS - 88;
      for (let attempt = 0; attempt < 18; attempt++) {
        const a = this.rng() * Math.PI * 2;
        const d = 220 + this.rng() * (R - 220);
        const x = Math.cos(a) * d;
        const y = Math.sin(a) * d;
        if (S.Math.dist(x, y, this.player.x, this.player.y) < 165) continue;
        let blocked = false;
        for (const o of this.world.obelisks) {
          if (S.Math.dist(x, y, o.x, o.y) < o.r + 36) { blocked = true; break; }
        }
        if (!blocked) return { x, y };
      }
      return { x: 0, y: -260 };
    }

    _spawnEnemy(type, x, y, variant = null, champion = false, phantom = false) {
      const def = S.ENEMIES[type];
      const boss = type === 'boss' ? WAVE_TEMPLATES[this.wave - 1].boss : null;
      const hp = boss ? boss.hp : (phantom ? 1 : Math.round(def.hp * RAMP.hp(this.wave) * (champion ? CHAMPION.hp : 1)));
      const color = boss ? BOSSES[variant].color : def.color;
      const e = {
        id: this.nextId++,
        type,
        variant,
        champion,
        phantom,             // ennemi imaginaire : s'efface au moindre contact, ne blesse jamais
        phantomLife: 9,
        tier: boss ? boss.tier : 0,
        might: boss ? boss.might : 1,
        volley: null,
        poise: 0,
        name: boss ? boss.name : def.name,
        x, y,
        vx: 0, vy: 0,
        r: def.radius,
        hp,
        maxHp: hp,
        speed: def.speed,
        damage: Math.round(def.damage * (champion ? CHAMPION.damage : 1)),
        score: def.score * (champion ? 3 : 1),
        color,
        angle: Math.atan2(this.player.y - y, this.player.x - x),
        state: 'idle',
        stateTimer: 0.45 + this.rng() * 0.55,
        attackCooldown: type === 'boss' ? 1.15 : 1.05 + this.rng() * 0.85,
        hitFlash: 0,
        stagger: 0,
        burnTimer: 0,
        phase: 1,
        // Télégraphes & attaques spécifiques
        lungeDirX: 0,
        lungeDirY: 0,
        slamX: x,
        slamY: y,
        clockAngle: -Math.PI / 2,
        clockSpeed: 0.65,
        sweepActive: false,
        sweepTelegraph: 0,
        sweepDir: 1,
        bossPattern: 0,
        animTime: this.rng() * 10,
      };
      this.enemies.push(e);
      this._fxRing(x, y, 8, def.radius * 2.4, color, 3, 0.36);
      if (champion) this._fxText(x, y - 46, 'CHAMPION', '#ffd984', 17, 1.2);
      this._fxBurst(x, y, 10, { color, speedMin: 50, speedMax: 150, lifeMax: 0.42 });
      return e;
    }

    // API d'entrées tamponnées (appelée par app.js ou par tests automatisés)
    bufferAction(action) {
      if (this.mode !== 'playing') return;
      if (action === 'dash') this.buf.dash = 0.14;
      else if (action === 'attack') this.buf.attack = 0.14;
      else if (action === 'parry') this.buf.parry = 0.13;
      else if (action === 'burst') this.buf.burst = 0.18;
      else if (action === 'lance') this.buf.lance = 0.15;
      else if (action === 'whirl') this.buf.whirl = 0.15;
      else if (action === 'power') this.buf.power = 0.2;
    }

    _isTimeFrozen() {
      return !!(this.chronoRun || (this.powerActive && this.powerActive.id === 'chrono_line'));
    }

    addPowerWaypoint(x, y) {
      if (!this.powerActive || this.powerActive.id !== 'chrono_line') return false;
      const max = S.ARENA.RADIUS - 28;
      const d = Math.hypot(x, y);
      if (d > max) { x = (x / d) * max; y = (y / d) * max; }
      const pts = this.powerActive.waypoints;
      if (pts.length >= 24) return false;
      pts.push({ x, y });
      this._fxRing(x, y, 4, 30, '#c084fc', 2.5, 0.45);
      this._sfx('telegraph');
      this._emit('hud_sync', this.getHudSnapshot());
      return true;
    }

    _activatePower() {
      const def = this.runPower;
      if (!def || this.powerCooldown > 0 || this.powerActive || this.chronoRun) return false;
      this.buf.power = 0;
      this.powerActive = {
        id: def.id,
        timer: def.duration,
        max: def.duration,
        waypoints: [],
        fireAcc: 0,
        auraAcc: 0,
        orbitAngle: 0,
      };
      const p = this.player;
      p.dashInvuln = Math.max(p.dashInvuln, def.duration + 2.5);
      this._sfx('power_start');
      this._fxRing(p.x, p.y, 14, 150, def.color, 5, 0.5);
      this._fxText(p.x, p.y - 44, `${def.icon} ${def.name.toUpperCase()} !`, def.color, 20, 1.1);
      if (def.id === 'chrono_line') this._emit('power_hint', { text: def.hint });
      this._emit('hud_sync', this.getHudSnapshot());
      return true;
    }

    _endPower() {
      const def = this.runPower;
      this.powerActive = null;
      this.powerCooldown = def ? def.cooldown : 0;
      this._sfx('power_end');
      this._emit('hud_sync', this.getHudSnapshot());
    }

    _updatePower(dt) {
      if (this.chronoRun) {
        this._updateChronoRun(dt);
        return;
      }
      if (this.buf.power > 0 && this.runPowerClaimed && this.runPower) {
        this._activatePower();
      }
      const pa = this.powerActive;
      if (!pa) return;
      const p = this.player;
      pa.timer -= dt;
      if (pa.id === 'cheat_volley') {
        const moving = Math.hypot(p.vx, p.vy) > 40;
        const interval = moving ? 0.075 : 0.22;
        pa.fireAcc += dt;
        while (pa.fireAcc >= interval) {
          pa.fireAcc -= interval;
          const count = moving ? 3 : 1;
          for (let k = 0; k < count; k++) {
            const a = p.angle + (k - (count - 1) / 2) * 0.16 + (this.rng() - 0.5) * 0.06;
            this.bullets.push({
              id: this.nextId++,
              friendly: true,
              x: p.x + Math.cos(a) * 20,
              y: p.y + Math.sin(a) * 20,
              vx: Math.cos(a) * 680,
              vy: Math.sin(a) * 680,
              r: 7,
              damage: Math.round(36 * this._talentDmgMul()),
              color: '#ffbe4f',
              life: 1.35,
              pierce: 2,
              homing: 7,
              hitIds: new Set(),
              powerShot: true,
            });
          }
        }
      } else if (pa.id === 'solar_nova') {
        pa.auraAcc += dt;
        if (pa.auraAcc >= 0.28) {
          pa.auraAcc = 0;
          this._fxRing(p.x, p.y, 20, 155, '#ff7b54', 4, 0.32);
          for (let i = this.enemies.length - 1; i >= 0; i--) {
            const e = this.enemies[i];
            if (S.Math.dist(p.x, p.y, e.x, e.y) < 155 + e.r) {
              const a = Math.atan2(e.y - p.y, e.x - p.x);
              this._damageEnemy(e, Math.round(38 * this._talentDmgMul()), true, Math.cos(a), Math.sin(a), 210);
            }
          }
        }
      } else if (pa.id === 'mirror_storm') {
        pa.orbitAngle += dt * 6;
        for (let k = 0; k < 4; k++) {
          const a = pa.orbitAngle + k * Math.PI / 2;
          const bx = p.x + Math.cos(a) * 92;
          const by = p.y + Math.sin(a) * 92;
          for (let i = this.enemies.length - 1; i >= 0; i--) {
            const e = this.enemies[i];
            if (S.Math.dist(bx, by, e.x, e.y) < e.r + 20) {
              const d = Math.atan2(e.y - by, e.x - bx);
              this._damageEnemy(e, Math.round(30 * this._talentDmgMul()), true, Math.cos(d), Math.sin(d), 180);
            }
          }
        }
        for (const b of this.bullets) {
          if (!b.friendly && S.Math.dist(p.x, p.y, b.x, b.y) < 92) {
            b.friendly = true;
            b.hitIds = new Set();
            b.homing = 6;
            b.vx = -b.vx * 1.3;
            b.vy = -b.vy * 1.3;
            b.damage *= 1.5;
            b.color = '#5eead4';
          }
        }
      }
      if (pa.timer <= 0) {
        if (pa.id === 'chrono_line') this._executeChronoLine();
        else this._endPower();
      }
    }

    _executeChronoLine() {
      const pts = this.powerActive ? this.powerActive.waypoints : [];
      this.powerActive = null;
      const p = this.player;
      if (pts.length === 0) {
        this.powerCooldown = 4;
        this._fxText(p.x, p.y - 36, 'AUCUN POINT', '#cbd5e1', 14, 0.8);
        return;
      }
      this.chronoRun = { path: [{ x: p.x, y: p.y }, ...pts], seg: 0, t: 0, segDur: 0.08, bossHit: new Set() };
      this._sfx('dash');
      this._fxRing(p.x, p.y, 10, 70, '#c084fc', 4, 0.3);
    }

    _updateChronoRun(dt) {
      const cr = this.chronoRun;
      const p = this.player;
      let remaining = dt;
      while (remaining > 0 && cr.seg < cr.path.length - 1) {
        const step = Math.min(remaining, cr.segDur - cr.t);
        cr.t += step;
        remaining -= step;
        const a = cr.path[cr.seg];
        const b = cr.path[cr.seg + 1];
        if (cr.t >= cr.segDur - 1e-6) {
          p.x = b.x;
          p.y = b.y;
          this._chronoSlashSegment(a, b);
          cr.seg++;
          cr.t = 0;
        } else {
          const u = cr.t / cr.segDur;
          p.x = S.Math.lerp(a.x, b.x, u);
          p.y = S.Math.lerp(a.y, b.y, u);
        }
      }
      if (cr.seg >= cr.path.length - 1) {
        this.chronoRun = null;
        this.powerCooldown = this.runPower ? this.runPower.cooldown : 22;
        p.dashInvuln = Math.max(p.dashInvuln, 0.6);
        this._fxText(p.x, p.y - 36, 'CHRONO-LIGNE !', '#e9d5ff', 20, 0.9);
        this._sfx('power_end');
        this._emit('hud_sync', this.getHudSnapshot());
      }
    }

    _chronoSlashSegment(a, b) {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len2 = dx * dx + dy * dy || 1;
      const len = Math.sqrt(len2);
      if (this.fx) this.fx.lightning(a.x, a.y, b.x, b.y, '#d8b4fe', 0.26);
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        const t = S.Math.clamp(((e.x - a.x) * dx + (e.y - a.y) * dy) / len2, 0, 1);
        const cx = a.x + dx * t;
        const cy = a.y + dy * t;
        if (Math.hypot(e.x - cx, e.y - cy) <= e.r + 36) {
          if (e.type === 'boss') {
            // Une seule entaille par activation, quel que soit le nombre de passages
            const hits = this.chronoRun && this.chronoRun.bossHit;
            if (hits && hits.has(e.id)) continue;
            if (hits) hits.add(e.id);
            this._damageEnemy(e, Math.round(e.maxHp * CHRONO_BOSS_RATIO), true, dx / len, dy / len, 240, false, true);
            this._fxText(e.x, e.y - e.r - 10, 'ENTAILLE TEMPORELLE', '#e879f9', 16, 0.8);
            continue;
          }
          this._damageEnemy(e, e.hp + 99999, true, dx / len, dy / len, 240, false, true);
          this._fxText(e.x, e.y - e.r - 10, 'ONE SHOT', '#e879f9', 16, 0.8);
        }
      }
    }

    _pickupPos() {
      const a = this.rng() * Math.PI * 2;
      const r = 150 + this.rng() * (S.ARENA.RADIUS - 230);
      return { x: Math.cos(a) * r, y: Math.sin(a) * r };
    }

    _spawnPickup(type, def, life) {
      const pos = this._pickupPos();
      const pk = {
        id: this.nextId++,
        type,
        def: def || null,
        x: pos.x,
        y: pos.y,
        r: type === 'power' ? 20 : 15,
        life,
        maxLife: life,
        phase: this.rng() * Math.PI * 2,
      };
      this.pickups.push(pk);
      this._fxRing(pk.x, pk.y, 6, pk.r * 2.6, def ? def.color : '#5eead4', 3, 0.45);
      this._sfx('telegraph');
      return pk;
    }

    _updatePickups(dt) {
      if (!this.runPower) return;
      if (!this.runPowerClaimed) {
        this.powerOfferTimer -= dt;
        if (this.powerOfferTimer <= 0 && !this.pickups.some((pk) => pk.type === 'power')) {
          this._spawnPickup('power', this.runPower, Infinity);
          this._emit('power_offer', { icon: this.runPower.icon, name: this.runPower.name });
        }
      }
      this.healTimer -= dt;
      if (this.healTimer <= 0) {
        this.healTimer = S.Math.lerp(S.PICKUPS.HEAL_INTERVAL[0], S.PICKUPS.HEAL_INTERVAL[1], this.rng());
        if (this.pickups.filter((pk) => pk.type === 'heal').length < 3) {
          this._spawnPickup('heal', null, S.PICKUPS.HEAL_LIFE);
        }
      }
      this.bonusTimer -= dt;
      if (this.bonusTimer <= 0) {
        this.bonusTimer = S.Math.lerp(S.PICKUPS.BONUS_INTERVAL[0], S.PICKUPS.BONUS_INTERVAL[1], this.rng());
        if (this.pickups.filter((pk) => pk.type === 'bonus').length < 3) {
          const def = S.PICKUP_BONUSES[Math.floor(this.rng() * S.PICKUP_BONUSES.length)];
          this._spawnPickup('bonus', def, S.PICKUPS.BONUS_LIFE);
        }
      }

      const p = this.player;
      for (let i = this.pickups.length - 1; i >= 0; i--) {
        const pk = this.pickups[i];
        if (pk.life !== Infinity) pk.life -= dt;
        if (pk.life <= 0) {
          this.pickups.splice(i, 1);
          continue;
        }
        if (S.Math.dist(p.x, p.y, pk.x, pk.y) < p.r + pk.r + 8) {
          this.pickups.splice(i, 1);
          this._collectPickup(pk);
        }
      }
    }

    _checkMemory() {
      if (!STORY.memories[this.wave] || this.memories.includes(this.wave)) return;
      if (this.pickups.some((pk) => pk.type === 'memory')) return;
      if (this.stats.perfectParries - this.waveMark.perfect < STORY.MEMORY_PARRIES) return;
      this._spawnPickup('memory', { id: 'memory', name: 'Souvenir', color: '#fff3c4' }, Infinity);
    }

    _collectPickup(pk) {
      const p = this.player;
      if (pk.type === 'phone') {
        this._fxRing(pk.x, pk.y, 10, 130, '#ff8a9a', 3, 0.7);
        this._emit('voice', { text: STORY.pick(STORY.calls, this.meta.calls), delay: 0, other: true, call: true });
        this._emit('hud_sync', this.getHudSnapshot());
        return;
      }
      if (pk.type === 'memory') {
        this.memories.push(this.wave);
        this._sfx('relic');
        this._fxRing(pk.x, pk.y, 10, 160, '#fff3c4', 4, 0.8);
        this._emit('voice', { text: STORY.memories[this.wave], delay: 0, memory: this.wave });
        this._emit('voice', { text: STORY.memory, delay: 4.6 });
        this._emit('hud_sync', this.getHudSnapshot());
        return;
      }
      if (pk.type === 'power') {
        this.runPowerClaimed = true;
        this.powerCooldown = 0;
        this._sfx('power_start');
        this._fxRing(pk.x, pk.y, 10, 120, pk.def.color, 5, 0.5);
        this._fxText(p.x, p.y - 40, `${pk.def.icon} ${pk.def.name.toUpperCase()} [R]`, pk.def.color, 18, 1.2);
        this._emit('power_hint', { text: `${pk.def.name} : ${pk.def.hint} Appuie sur [R] pour l’activer.` });
      } else if (pk.type === 'heal') {
        p.hp = Math.min(p.maxHp, p.hp + S.PICKUPS.HEAL_AMOUNT);
        this._sfx('pickup');
        this._fxRing(pk.x, pk.y, 8, 70, '#5eead4', 3, 0.35);
        this._fxText(p.x, p.y - 32, `+${S.PICKUPS.HEAL_AMOUNT} PV`, '#5eead4', 16, 0.85);
      } else if (pk.type === 'bonus') {
        const def = pk.def;
        if (def.id === 'aegis') {
          p.shield += 2;
          p.maxShield = Math.max(p.maxShield, p.shield);
        } else if (def.id === 'solar') {
          p.energy = this._burstCost();
        }
        const existing = this.activeBonuses.find((b) => b.def.id === def.id);
        if (existing) existing.timer = def.duration;
        else this.activeBonuses.push({ def, timer: def.duration });
        this._sfx('pickup');
        this._fxRing(pk.x, pk.y, 8, 84, def.color, 3.5, 0.4);
        this._fxText(p.x, p.y - 32, `${def.icon} ${def.name.toUpperCase()}`, def.color, 16, 0.9);
      }
      this._emit('hud_sync', this.getHudSnapshot());
    }

    _updateBonuses(dt) {
      for (let i = this.activeBonuses.length - 1; i >= 0; i--) {
        this.activeBonuses[i].timer -= dt;
        if (this.activeBonuses[i].timer <= 0) this.activeBonuses.splice(i, 1);
      }
    }

    chooseRelic(relicId) {
      if (this.mode !== 'relic') return false;
      const relic = this.relicChoices.find((r) => r.id === relicId);
      if (!relic) return false;
      if (relic.kind === 'scene') {
        this._chooseScene(relic.id);
        return true;
      }
      if (relic.kind === 'ending') {
        this.mode = 'victory';
        this._sfx('victory');
        this._emit('end', { ...this.getEndSummary(true), ending: STORY.endingFor(relic.id, this.doubt) });
        return true;
      }
      if (relic.kind === 'blessing') {
        this._addBlessing(relic.id);
      } else {
        this.relics.push(relic);
        this.relicIds.add(relic.id);
      }

      // Effets immédiats des reliques
      if (relic.id === 'stellar_aegis') {
        this.player.maxShield = this._talentShield();
        this.player.shield = this.player.maxShield;
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 20);
      } else if (relic.id === 'swift_zephyr') {
        this.player.maxDashCharges = S.PLAYER.DASH_CHARGES + 1;
        this.player.dashCharges = this.player.maxDashCharges;
      } else {
        // Petit soin entre chaque vague pour garder un bon rythme
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 15);
      }

      this._sfx('relic');
      this._fxRing(this.player.x, this.player.y, 12, 120, '#ffbe4f', 4, 0.5);
      this._fxText(this.player.x, this.player.y - 26, relic.name.toUpperCase(), '#ffd984', 15, 1.0);

      this.mode = 'playing';
      this._emit('mode', 'playing');
      this.startWave(this.wave + 1);
      return true;
    }

    // Dilemme après un boss ; la dernière porte ferme l'histoire
    _openScene() {
      const last = this.wave >= WAVE_TEMPLATES.length;
      const scene = last ? STORY.finale : STORY.scenes[S.chapterOf(this.wave)];
      if (last) {
        const o = STORY.finale.options;
        this.relicChoices = [{ id: 'rester', ...o.rester }, { id: 'ouvrir', ...o.ouvrir }];
        if (this.memories.length >= Object.keys(STORY.memories).length) this.relicChoices.push({ id: 'nommer', ...o.nommer });
        // La vraie sortie ne s'ouvre qu'à qui a déjà vu les quatre autres fins
        if (['nuit', 'crepuscule', 'aube', 'nom'].every((k) => this.meta.endings.includes(k))) {
          this.relicChoices = [{ id: 'reveiller', ...o.reveiller }, this.relicChoices[0], this.relicChoices[1]];
        }
      } else {
        this.relicChoices = [
          { id: 'heed', name: scene.heed, desc: scene.heedText, icon: 'eclipse_mastery', effect: '2 bénédictions · le doute grandit' },
          { id: 'defy', name: scene.defy, desc: scene.defyText, icon: 'heal', effect: 'Tous les PV · l’esprit s’éclaircit' },
        ];
      }
      this.relicChoices.forEach((c) => { c.kind = last ? 'ending' : 'scene'; });
      this.mode = 'relic';
      this._emit('relic_choices', { wave: this.wave, scene, choices: this.relicChoices });
      this._emit('mode', 'relic');
    }

    _openBlessings() {
      return S.BLESSINGS.filter((b) => !b.max || this.blessing(b.id) < b.max);
    }

    _addBlessing(id) {
      this.blessings[id] = this.blessing(id) + 1;
      if (id === 'souffle') {
        this.player.maxHp = this._talentMaxHp();
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 30);
      }
    }

    _chooseScene(id) {
      this._emit('scene_choice', id);
      const p = this.player;
      if (id === 'heed') {
        this.doubt = Math.min(STORY.MAX_DOUBT, this.doubt + 1);
        for (let i = 0; i < 2; i++) {
          const open = this._openBlessings();
          this._addBlessing(open[Math.floor(this.rng() * open.length)].id);
        }
      } else {
        this.doubt = Math.max(0, this.doubt - 1);
        p.hp = p.maxHp;
      }
      this.scenesDone++;
      this._sfx('relic');
      this._openRelicDraft();
    }

    _openRelicDraft() {
      const pool = S.RELICS.filter((r) => !this.relicIds.has(r.id));
      // Mélange Fisher-Yates déterministe
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        const tmp = pool[i];
        pool[i] = pool[j];
        pool[j] = tmp;
      }
      // Deux reliques et une bénédiction, puis trois bénédictions quand il n'y a plus de relique à trouver
      const gifts = this._openBlessings();
      for (let i = gifts.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [gifts[i], gifts[j]] = [gifts[j], gifts[i]];
      }
      const found = pool.slice(0, 2);
      this.relicChoices = [...found, ...gifts.slice(0, 3 - found.length).map((b) => ({
        ...b, kind: 'blessing', rarity: this.blessing(b.id) ? `Bénédiction · niv. ${this.blessing(b.id) + 1}` : 'Bénédiction',
      }))];
      this.mode = 'relic';
      this._emit('relic_choices', { wave: this.wave, choices: this.relicChoices });
      this._emit('mode', 'relic');
    }

    update(dt, input = {}) {
      this.time += dt;
      this.eclipseAmount = S.Math.lerp(this.eclipseAmount, this.eclipseTarget, dt * 1.4);
      this.astrolabeSpeed = 0.06 + this.eclipseAmount * 0.24 + (this.mode === 'playing' ? 0.05 : 0);
      this.astrolabeAngle += this.astrolabeSpeed * dt;

      if (this.mode !== 'playing') return;

      this.stats.timePlayed += dt;

      // Décompte des buffers d'entrées
      this.buf.dash = Math.max(0, this.buf.dash - dt);
      this.buf.attack = Math.max(0, this.buf.attack - dt);
      this.buf.parry = Math.max(0, this.buf.parry - dt);
      this.buf.burst = Math.max(0, this.buf.burst - dt);
      this.buf.lance = Math.max(0, this.buf.lance - dt);
      this.buf.whirl = Math.max(0, this.buf.whirl - dt);
      this.buf.power = Math.max(0, this.buf.power - dt);

      this._updateBonuses(dt);
      this.powerCooldown = Math.max(0, this.powerCooldown - dt);
      this._updatePower(dt);
      const frozen = this._isTimeFrozen();

      if (!frozen) {
        for (let i = this.spawnQueue.length - 1; i >= 0; i--) {
          const sq = this.spawnQueue[i];
          sq.timer -= dt;
          if (!sq.telegraphed && sq.timer <= 0.45) {
            sq.telegraphed = true;
            this._fxRing(sq.x, sq.y, 48, 8, this.universe.accent, 2.5, 0.45);
          }
          if (sq.timer <= 0) {
            this._spawnEnemy(sq.type, sq.x, sq.y, sq.variant, sq.champion, sq.phantom);
            this.spawnQueue.splice(i, 1);
          }
        }

        if (this.ringTimer > 0) {
          this.ringTimer -= dt;
          if (this.ringTimer <= 0) {
            const answered = this.pickups.some((pk) => pk.type === 'phone');
            if (!answered && !this.phoneRang) {
              this.phoneRang = true;
              this._spawnPickup('phone', { id: 'phone', name: 'Décrocher', color: '#ff8a9a' }, 16);
            }
            if (this.pickups.some((pk) => pk.type === 'phone')) {
              this._sfx('ring');
              this.ringTimer = 2.2;
            }
          }
        }

        if (this.assaults.length > 0 && this.spawnQueue.length === 0) {
          this.assaultTimer -= dt;
          if (this.enemies.length <= (this.wave >= 9 ? 2 : 1) || this.assaultTimer <= 0) {
            this._launchAssault();
            const last = this.assaults.length === 0;
            this._fxText(0, -120, last ? 'DERNIER ASSAUT' : `ASSAUT ${this.assaultCount - this.assaults.length}`, this.universe.accent, 22, 1.3);
            this._sfx('telegraph');
          }
        }

        if (this._universeBonus() === 'astral_sap' && this.player.hp < this.player.maxHp) {
          this.sapTimer -= dt;
          if (this.sapTimer <= 0) {
            this.sapTimer = 5;
            this.player.hp = Math.min(this.player.maxHp, this.player.hp + 1);
            this._fxText(this.player.x, this.player.y - 30, '+1 PV', '#a7f3d0', 13, 0.65);
          }
        }

        if (this.combo > 0) {
          this.comboTimer -= dt;
          if (this.comboTimer <= 0) {
            this.combo = 0;
            this.comboTimer = 0;
          }
        }

        if (this.hasRelic('starfall')) {
          this.starfallTimer -= dt;
          if (this.starfallTimer <= 0 && this.enemies.length > 0) {
            this.starfallTimer = 6;
            const target = this.enemies[Math.floor(this.rng() * this.enemies.length)];
            this.hazards.push({
              type: 'meteor', friendly: true,
              x: target.x, y: target.y, r: 62,
              life: 0.85, maxLife: 0.85, damage: 70,
            });
            this._fxRing(target.x, target.y, 52, 12, '#ffe082', 2.5, 0.8);
            this._sfx('telegraph');
          }
        }
      }

      this._updatePickups(dt);
      this._updatePlayer(dt, input);
      if (!frozen) {
        this._updateEnemies(dt);
        this._updateBullets(dt);
        this._updateShockwaves(dt);
        this._updateHazards(dt);
        this._resolveActorCollisions();
      }

      // Vérification de fin de vague
      if (this.enemies.length === 0 && this.spawnQueue.length === 0 && this.assaults.length === 0) {
        this.waveDelay += dt;
        if (this.waveDelay >= 1.15) {
          this.stats.wavesCleared = Math.max(this.stats.wavesCleared, this.wave);
          this.score += 300 * this.wave;
          this.pickups = this.pickups.filter((pk) => pk.type !== 'memory');
          if (S.isBossWave(this.wave)) this._openScene();
          else this._openRelicDraft();
        }
      }

      this._emit('hud_sync', this.getHudSnapshot());
    }

    _updatePlayer(dt, input) {
      const p = this.player;
      const P = S.PLAYER;
      if (this.chronoRun) {
        p.vx = 0;
        p.vy = 0;
        return;
      }
      const moveX = input.moveX || 0;
      const moveY = input.moveY || 0;
      const moveLen = Math.hypot(moveX, moveY);
      const nx = moveLen > 0.01 ? moveX / moveLen : 0;
      const ny = moveLen > 0.01 ? moveY / moveLen : 0;

      // Retour progressif du squash & stretch vers (1, 1)
      p.squashX = S.Math.lerp(p.squashX, 1, Math.min(1, dt * 16));
      p.squashY = S.Math.lerp(p.squashY, 1, Math.min(1, dt * 16));

      // Timers
      p.dashInvuln = Math.max(0, p.dashInvuln - dt);
      p.eclipseTimer = Math.max(0, p.eclipseTimer - dt);
      p.hurtTimer = Math.max(0, p.hurtTimer - dt);
      p.attackCooldown = Math.max(0, p.attackCooldown - dt);
      p.attackTimer = Math.max(0, p.attackTimer - dt);
      p.slashVisTimer = Math.max(0, p.slashVisTimer - dt);
      p.parryCooldown = Math.max(0, p.parryCooldown - dt);
      p.parryTimer = Math.max(0, p.parryTimer - dt);
      p.lanceCooldown = Math.max(0, p.lanceCooldown - dt);
      p.whirlCooldown = Math.max(0, p.whirlCooldown - dt);
      p.whirlVisTimer = Math.max(0, p.whirlVisTimer - dt);
      p.hasteTimer = Math.max(0, p.hasteTimer - dt);
      if (p.comboReset > 0) {
        p.comboReset -= dt;
        if (p.comboReset <= 0) p.comboStep = 0;
      }

      // Recharge des charges d'Élan
      const dashCd = P.DASH_COOLDOWN * (this.hasRelic('swift_zephyr') ? 0.75 : 1) * this._talentCdMul()
        * (this._universeBonus() === 'zenith_light' ? 0.88 : 1);
      if (p.dashCharges < p.maxDashCharges) {
        p.dashRecharge += dt;
        if (p.dashRecharge >= dashCd) {
          p.dashRecharge = 0;
          p.dashCharges++;
        }
      } else {
        p.dashRecharge = 0;
      }

      // Visée (curseur souris ou visée assistée clavier)
      if (input.aimActive && typeof input.aimX === 'number' && typeof input.aimY === 'number') {
        p.angle = Math.atan2(input.aimY - p.y, input.aimX - p.x);
      } else if (input.autoAim !== false && this.enemies.length > 0) {
        let best = null;
        let bestD = Infinity;
        for (const e of this.enemies) {
          const d = S.Math.dist(p.x, p.y, e.x, e.y);
          if (d < bestD) { bestD = d; best = e; }
        }
        if (best) p.angle = Math.atan2(best.y - p.y, best.x - p.x);
      } else if (moveLen > 0.1) {
        p.angle = Math.atan2(ny, nx);
      }

      // Éclat Solaire (S / E) — priorité haute
      const burstCost = this._burstCost();
      if (this.buf.burst > 0 && p.energy >= burstCost) {
        this.buf.burst = 0;
        this._triggerSolarBurst(burstCost);
      }

      // Lance Astrale (Z) — projectile solaire perforant longue portée
      if (this.buf.lance > 0 && p.lanceCooldown <= 0) {
        this.buf.lance = 0;
        this._performLance();
      }

      // Tourbillon d'Airain (Q) — onde 360° qui blesse, repousse et dissipe les petits tirs
      if (this.buf.whirl > 0 && p.whirlCooldown <= 0) {
        this.buf.whirl = 0;
        this._performWhirl();
      }

      // Déclenchement Élan (Dash) — peut annuler la fin d'une Parade pour une réactivité parfaite
      if (this.buf.dash > 0 && p.dashCharges > 0 && p.dashTimer <= 0) {
        this.buf.dash = 0;
        p.parryTimer = 0;
        p.dashCharges--;
        p.dashTimer = P.DASH_DURATION;
        p.dashInvuln = P.DASH_IFRAMES;
        p.eclipseTimer = P.ECLIPSE_WINDOW * (this.hasRelic('golden_hourglass') ? 1.35 : 1) * (this.hasRelic('chrono_pendulum') ? 1.6 : 1);
        p.eclipseTriggeredThisDash = false;
        p.dashDirX = moveLen > 0.1 ? nx : Math.cos(p.angle);
        p.dashDirY = moveLen > 0.1 ? ny : Math.sin(p.angle);
        p.squashX = 1.35;
        p.squashY = 0.72;
        this._sfx('dash');
        this._fxBurst(p.x, p.y, 7, { color: '#fff2cc', speedMin: 40, speedMax: 130, lifeMax: 0.28 });
      }

      // Déclenchement Parade & Repoussement (D / Clic D)
      if (this.buf.parry > 0 && p.parryCooldown <= 0 && p.parryTimer <= 0) {
        this.buf.parry = 0;
        const winBonus = this.hasRelic('golden_hourglass') ? 1.32 : 1;
        p.parryTimer = P.PARRY_DURATION * winBonus;
        p.parryCooldown = P.PARRY_COOLDOWN * this._talentCdMul();
        p.parryHitAny = false;
        p.parryPerfect = false;
        p.squashX = 0.86;
        p.squashY = 1.16;
        this._sfx('parry_swing');
        this._fxRing(p.x, p.y, 16, P.PARRY_RADIUS * 1.05, 'rgba(255, 224, 130, 0.72)', 3, 0.22);
        this._pushEnemiesFromParry();
        this._checkParryImmediate();
      }

      // Maintien de la détection de parade active pendant la fenêtre
      if (p.parryTimer > 0) {
        this._checkParryImmediate();
      }

      // Déclenchement Frappe / Combo 3 coups
      if ((this.buf.attack > 0 || input.attackHeld) && p.attackCooldown <= 0 && p.parryTimer <= 0.05) {
        this.buf.attack = 0;
        this._performSlash();
      }

      // Physique de déplacement
      const speedMul = (this.hasRelic('swift_zephyr') ? 1.14 : 1) * (this.hasRelic('solar_boots') && p.hasteTimer > 0 ? 1.25 : 1) * (this._hasBonus('swift') ? 1.45 : 1);
      if (p.dashTimer > 0) {
        p.dashTimer -= dt;
        p.vx = p.dashDirX * P.DASH_SPEED;
        p.vy = p.dashDirY * P.DASH_SPEED;
        if (this.fx && this.time % 0.032 < dt) {
          this.fx.ghost(p.x, p.y, p.angle, p.eclipseTriggeredThisDash ? '#ffbe4f' : '#fff6e5', p.r, 0.22);
        }
        if (this.hasRelic('phoenix_ash') && this.rng() < dt * 28) {
          this.hazards.push({
            type: 'fire',
            x: p.x, y: p.y, r: 26, life: 1.5, maxLife: 1.5, dps: 28,
          });
        }
      } else {
        const targetVx = nx * P.SPEED * speedMul;
        const targetVy = ny * P.SPEED * speedMul;
        const rate = moveLen > 0.1 ? P.ACCEL : P.FRICTION;
        const dvx = targetVx - p.vx;
        const dvy = targetVy - p.vy;
        const dLen = Math.hypot(dvx, dvy);
        if (dLen <= rate * dt) {
          p.vx = targetVx;
          p.vy = targetVy;
        } else {
          p.vx += (dvx / dLen) * rate * dt;
          p.vy += (dvy / dLen) * rate * dt;
        }

        // Petits bruits de pas, poussière & éclaboussures dans les bassins astraux
        if (moveLen > 0.15) {
          p.stepTimer -= dt;
          if (p.stepTimer <= 0) {
            p.stepTimer = 0.24;
            this._sfx('step');
            const inPool = this.world.pools.some((pool) => S.Math.dist(p.x, p.y, pool.x, pool.y) < pool.r - 4);
            if (inPool) {
              this._fxRing(p.x, p.y + 4, 6, 26, 'rgba(153, 246, 228, 0.72)', 2, 0.42);
              this._fxBurst(p.x, p.y + 4, 3, {
                color: '#99f6e4', speedMin: 20, speedMax: 65, sizeMin: 1.5, sizeMax: 3, lifeMax: 0.3, glow: false,
              });
            } else {
              this._fxBurst(p.x, p.y + 8, 2, {
                color: 'rgba(235, 214, 180, 0.6)',
                speedMin: 15, speedMax: 45, sizeMin: 2, sizeMax: 3.5, lifeMax: 0.25, glow: false,
              });
            }
          }
        }
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      this._constrainToArena(p);

      // Physique de cape (ruban fluide de 7 nœuds)
      if (p.trail.length > 0) {
        p.trail[0].x = p.x - Math.cos(p.angle) * 6;
        p.trail[0].y = p.y - Math.sin(p.angle) * 6;
        for (let i = 1; i < p.trail.length; i++) {
          const prev = p.trail[i - 1];
          const cur = p.trail[i];
          const dx = cur.x - prev.x;
          const dy = cur.y - prev.y;
          const d = Math.hypot(dx, dy) || 0.001;
          const seg = 6.2;
          if (d > seg) {
            cur.x = prev.x + (dx / d) * seg;
            cur.y = prev.y + (dy / d) * seg;
          }
        }
      }
    }

    _performSlash() {
      const p = this.player;
      const P = S.PLAYER;
      const step = p.comboStep;
      const rangeMul = this.hasRelic('solar_lance') ? 1.22 : 1;
      const dmgMul = (this.hasRelic('solar_lance') ? 1.2 : 1) * this._talentDmgMul() * (1 + Math.min(this.combo, 20) * 0.015);
      const range = P.ATTACK_RANGE * rangeMul * (step === 2 ? 1.18 : 1);
      const arc = P.ATTACK_ARC * (step === 2 ? 1.22 : 1);
      const baseDmg = P.ATTACK_DAMAGE[step];

      p.attackTimer = 0.14;
      p.attackCooldown = step === 2 ? P.ATTACK_COOLDOWN * 1.45 : P.ATTACK_COOLDOWN;
      p.comboReset = P.ATTACK_COMBO_WINDOW;
      p.comboStep = (step + 1) % 3;
      p.slashVisTimer = 0.18;
      p.slashAngle = p.angle;
      p.slashArc = arc;
      p.slashRange = range;
      p.slashStep = step;

      // Léger élan vers l'avant pour la sensation de poids
      const lunge = step === 2 ? 230 : 120;
      p.vx += Math.cos(p.angle) * lunge;
      p.vy += Math.sin(p.angle) * lunge;
      p.squashX = 1.22;
      p.squashY = 0.84;

      this._sfx('slash', step);
      if (this.fx) {
        this.fx.stampSlashMark(
          p.x + Math.cos(p.angle) * 42,
          p.y + Math.sin(p.angle) * 42,
          p.angle + Math.PI / 2,
          step === 2 ? 64 : 44
        );
      }

      // Onde astrale du 3e coup avec Aube Double
      if (step === 2 && this.hasRelic('double_dawn')) {
        this.bullets.push({
          id: this.nextId++,
          friendly: true,
          x: p.x + Math.cos(p.angle) * 24,
          y: p.y + Math.sin(p.angle) * 24,
          vx: Math.cos(p.angle) * 560,
          vy: Math.sin(p.angle) * 560,
          r: 14,
          damage: Math.round(38 * dmgMul),
          color: '#2dd4bf',
          life: 1.4,
          pierce: 3,
          hitIds: new Set(),
          wave: true,
        });
      }

      let hitCount = 0;
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        const d = S.Math.dist(p.x, p.y, e.x, e.y);
        if (d > range + e.r) continue;
        const aTo = Math.atan2(e.y - p.y, e.x - p.x);
        if (Math.abs(S.Math.angleDiff(p.angle, aTo)) <= arc * 0.52 || d < e.r + 22) {
          const isCrit = step === 2 || e.stagger > 0;
          const dmg = Math.round(baseDmg * dmgMul * (e.stagger > 0 ? 1.45 : 1));
          this._damageEnemy(e, dmg, isCrit, Math.cos(aTo), Math.sin(aTo), step === 2 ? 210 : 110);
          hitCount++;
          if (isCrit && this.hasRelic('solar_lance')) {
            p.hp = Math.min(p.maxHp, p.hp + 2);
          }
        }
      }

      // Le 3e coup peut aussi fendre et renvoyer un projectile proche
      if (step === 2) {
        for (const b of this.bullets) {
          if (b.friendly) continue;
          const d = S.Math.dist(p.x, p.y, b.x, b.y);
          if (d <= range + b.r) {
            const aTo = Math.atan2(b.y - p.y, b.x - p.x);
            if (Math.abs(S.Math.angleDiff(p.angle, aTo)) <= arc * 0.55) {
              this._deflectBullet(b, false);
            }
          }
        }
      }

      if (hitCount > 0) {
        this._stop(step === 2 ? 0.055 : 0.028);
        this._shake(step === 2 ? 0.34 : 0.16);
      }
    }

    _pushEnemiesFromParry() {
      const p = this.player;
      const rad = S.PLAYER.PARRY_RADIUS + 26;
      const force = S.PLAYER.PARRY_PUSH_FORCE;
      for (const e of this.enemies) {
        const d = S.Math.dist(p.x, p.y, e.x, e.y);
        if (d <= rad + e.r) {
          const a = Math.atan2(e.y - p.y, e.x - p.x);
          const mul = e.type === 'boss' ? 0.1 : (e.type === 'colossus' ? 0.45 : 1);
          e.vx += Math.cos(a) * force * mul;
          e.vy += Math.sin(a) * force * mul;
          if (e.type !== 'boss' && e.state !== 'lunge') {
            e.stagger = Math.max(e.stagger, 0.35);
          }
        }
      }
    }

    _performLance() {
      const p = this.player;
      const P = S.PLAYER;
      p.lanceCooldown = P.LANCE_COOLDOWN * this._talentCdMul();
      const dmgMul = (this.hasRelic('solar_lance') ? 1.25 : 1) * this._talentDmgMul() * (1 + Math.min(this.combo, 20) * 0.015);
      const a = p.angle;
      const spd = 760;

      this.bullets.push({
        id: this.nextId++,
        friendly: true,
        lance: true,
        x: p.x + Math.cos(a) * 20,
        y: p.y + Math.sin(a) * 20,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        r: 13,
        damage: Math.round(P.LANCE_DAMAGE * dmgMul),
        color: '#ffe082',
        life: 1.5,
        pierce: 5,
        hitIds: new Set(),
        staggerOnHit: 0.45,
      });

      if (this.hasRelic('twin_lance')) {
        [-0.2, 0.2].forEach((off) => {
          this.bullets.push({
            id: this.nextId++,
            friendly: true,
            x: p.x + Math.cos(a + off) * 20,
            y: p.y + Math.sin(a + off) * 20,
            vx: Math.cos(a + off) * spd * 0.92,
            vy: Math.sin(a + off) * spd * 0.92,
            r: 9,
            damage: Math.round(P.LANCE_DAMAGE * dmgMul * 0.55),
            color: '#fff0b8',
            life: 1.15,
            pierce: 2,
            hitIds: new Set(),
            staggerOnHit: 0.25,
          });
        });
      }

      p.vx -= Math.cos(a) * 110;
      p.vy -= Math.sin(a) * 110;
      p.squashX = 1.28;
      p.squashY = 0.78;
      this._sfx('slash', 2);
      this._shake(0.18);
      this._fxBurst(p.x + Math.cos(a) * 22, p.y + Math.sin(a) * 22, 8, {
        color: '#ffe082', angle: a, spread: 0.65, speedMin: 90, speedMax: 240, lifeMax: 0.28,
      });
    }

    _performWhirl() {
      const p = this.player;
      const P = S.PLAYER;
      const rad = P.WHIRL_RADIUS * (this.hasRelic('solar_lance') ? 1.18 : 1);
      const dmgMul = (this.hasRelic('solar_lance') ? 1.2 : 1) * this._talentDmgMul() * (1 + Math.min(this.combo, 20) * 0.015);

      p.whirlCooldown = P.WHIRL_COOLDOWN * this._talentCdMul();
      p.whirlVisTimer = 0.34;
      p.squashX = 1.25;
      p.squashY = 1.25;

      this._sfx('slash', 2);
      this._sfx('parry');
      this._shake(0.32);
      this._fxRing(p.x, p.y, 18, rad, '#2dd4bf', 6, 0.36);
      this._fxRing(p.x, p.y, 10, rad * 0.78, '#ffbe4f', 3, 0.3);
      this._fxBurst(p.x, p.y, 18, { color: '#5eead4', speedMin: 110, speedMax: 290, lifeMax: 0.38 });

      // Dissipe les projectiles ennemis non-clés proches
      for (let i = this.bullets.length - 1; i >= 0; i--) {
        const b = this.bullets[i];
        if (!b.friendly && !b.keyOrb && S.Math.dist(p.x, p.y, b.x, b.y) <= rad) {
          this._fxBurst(b.x, b.y, 4, { color: '#99f6e4', speedMin: 40, speedMax: 120, lifeMax: 0.25 });
          this.bullets.splice(i, 1);
        }
      }

      // Blesse & repousse fortement tous les ennemis autour
      let hits = 0;
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        const d = S.Math.dist(p.x, p.y, e.x, e.y);
        if (d <= rad + e.r) {
          const a = Math.atan2(e.y - p.y, e.x - p.x);
          e.stagger = Math.max(e.stagger, e.type === 'boss' ? 0 : 0.75);
          this._damageEnemy(e, Math.round(P.WHIRL_DAMAGE * dmgMul), true, Math.cos(a), Math.sin(a), 360);
          hits++;
        }
      }
      if (hits > 0) this._stop(0.045);
    }

    _checkParryImmediate() {
      const p = this.player;
      const P = S.PLAYER;
      const isPerfectWindow = p.parryTimer >= (P.PARRY_DURATION * (this.hasRelic('golden_hourglass') ? 1.32 : 1) - P.PARRY_PERFECT_WINDOW);
      const parryR = P.PARRY_RADIUS * (this.hasRelic('golden_hourglass') ? 1.15 : 1);

      // 1) Renvoi de projectiles
      for (let i = this.bullets.length - 1; i >= 0; i--) {
        const b = this.bullets[i];
        if (b.friendly) continue;
        const d = S.Math.dist(p.x, p.y, b.x, b.y);
        if (d <= parryR + b.r) {
          this._deflectBullet(b, isPerfectWindow);
          p.parryHitAny = true;
          if (isPerfectWindow) p.parryPerfect = true;
        }
      }

      // 2) Parade au corps à corps d'une charge ennemie
      for (const e of this.enemies) {
        if (e.state !== 'lunge') continue;
        const d = S.Math.dist(p.x, p.y, e.x, e.y);
        if (d <= parryR + e.r + 10) {
          e.state = 'stagger';
          e.stagger = 1.6 * (this._universeBonus() === 'abyssal_echo' ? 1.4 : 1);
          e.vx = -e.lungeDirX * 260;
          e.vy = -e.lungeDirY * 260;
          this._onParrySuccess(e.x, e.y, true);
          this._damageEnemy(e, 32, true, -e.lungeDirX, -e.lungeDirY, 160);
        }
      }
    }

    _deflectBullet(b, isPerfect) {
      const p = this.player;
      const spd = Math.max(540, Math.hypot(b.vx, b.vy) * (isPerfect ? 2.6 : 2.1));

      // Trouve une cible (le tireur ou l'ennemi le plus proche)
      let target = this.enemies.find((e) => e.id === b.ownerId) || null;
      if (!target && this.enemies.length > 0) {
        let bestD = Infinity;
        for (const e of this.enemies) {
          const d = S.Math.dist(p.x, p.y, e.x, e.y);
          if (d < bestD) { bestD = d; target = e; }
        }
      }

      const aim = target
        ? Math.atan2(target.y - b.y, target.x - b.x)
        : p.angle;

      b.friendly = true;
      b.deflected = true;
      b.vx = Math.cos(aim) * spd;
      b.vy = Math.sin(aim) * spd;
      const abyss = this._universeBonus() === 'abyssal_echo';
      b.damage = (b.keyOrb ? 150 : (isPerfect ? 72 : 48)) * (this.hasRelic('mirror_blade') ? 1.25 : 1) * this._talentDmgMul() * (abyss ? 1.25 : 1);
      b.color = abyss ? '#e879f9' : (b.keyOrb ? '#fff4b8' : '#ffbe4f');
      b.r = Math.max(b.r + 3, b.keyOrb ? 13 : 9);
      b.life = 2.4;
      b.homing = 4.2;
      b.staggerOnHit = (b.keyOrb ? 2.2 : (isPerfect ? 0.9 : 0)) * (abyss ? 1.4 : 1);

      // Lame de Miroir : scinde en 3 traits dorés
      if (this.hasRelic('mirror_blade') && !b.isSplit) {
        [-0.2, 0.2].forEach((off) => {
          this.bullets.push({
            id: this.nextId++,
            friendly: true,
            deflected: true,
            isSplit: true,
            x: b.x,
            y: b.y,
            vx: Math.cos(aim + off) * spd * 0.96,
            vy: Math.sin(aim + off) * spd * 0.96,
            r: 7,
            damage: Math.round(b.damage * 0.65),
            color: '#ffd984',
            life: 1.8,
            homing: 2.2,
          });
        });
      }

      this._onParrySuccess(b.x, b.y, isPerfect);
    }

    _onParrySuccess(x, y, isPerfect) {
      const p = this.player;
      const eGainMul = this.hasRelic('golden_hourglass') ? 1.3 : 1;
      this.stats.parries++;
      if (isPerfect) {
        this.stats.perfectParries++;
        this._checkMemory();
        p.dashCharges = Math.min(p.maxDashCharges, p.dashCharges + 1);
        this._gainEnergy(22 * eGainMul);
        this._addCombo(2);
        this.score += 180 * this._comboMult();
        this._sfx('parry_perfect');
        this._stop(0.068);
        this._shake(0.45);
        this._flash('#fff4cc', 0.26);
        if (this.fx) this.fx.pulseZoom(0.045);
        this._fxRing(x, y, 10, 128, '#ffbe4f', 5, 0.36);
        this._fxText(p.x, p.y - 34, 'PARADE PARFAITE !', '#ffe082', 17, 0.85);

        // Cœur d'Airain : éclair doré automatique
        if (this.hasRelic('brass_heart') && this.enemies.length > 0) {
          let best = this.enemies[0];
          let bd = Infinity;
          for (const e of this.enemies) {
            const d = S.Math.dist(p.x, p.y, e.x, e.y);
            if (d < bd) { bd = d; best = e; }
          }
          if (this.fx) this.fx.lightning(p.x, p.y, best.x, best.y, '#ffe08a', 0.28);
          this._damageEnemy(best, Math.round(52 * this._talentDmgMul()), true, 0, 0, 80);
        }
      } else {
        this._gainEnergy(12 * eGainMul);
        this._addCombo(1);
        this.score += 90 * this._comboMult();
        this._sfx('parry');
        this._stop(0.036);
        this._shake(0.24);
        this._fxRing(x, y, 8, 72, '#ffd984', 3.5, 0.26);
        this._fxText(p.x, p.y - 28, 'PARADE', '#fff2cc', 14, 0.65);
      }

      this._fxBurst(x, y, isPerfect ? 16 : 9, {
        color: '#ffe08a', speedMin: 90, speedMax: 300, lifeMax: 0.4,
      });

      if (this.hasRelic('aegis_echo')) {
        const rad = 145;
        this._fxRing(p.x, p.y, 14, rad, '#ffbe4f', 4, 0.32);
        for (let i = this.enemies.length - 1; i >= 0; i--) {
          const e = this.enemies[i];
          const d = S.Math.dist(p.x, p.y, e.x, e.y);
          if (d <= rad + e.r) {
            const a = Math.atan2(e.y - p.y, e.x - p.x);
            e.stagger = Math.max(e.stagger, e.type === 'boss' ? 0 : 0.5);
            this._damageEnemy(e, Math.round(34 * this._talentDmgMul()), true, Math.cos(a), Math.sin(a), 260);
          }
        }
      }
    }

    _triggerEclipse(bx, by) {
      const p = this.player;
      if (p.eclipseTriggeredThisDash) return;
      p.eclipseTriggeredThisDash = true;
      p.dashCharges = Math.min(p.maxDashCharges, p.dashCharges + 1);
      const eGainMul = this.hasRelic('golden_hourglass') ? 1.3 : 1;
      this.stats.eclipses++;
      this._gainEnergy(18 * eGainMul);
      this._addCombo(2);
      this.score += 220 * this._comboMult();
      this._sfx('eclipse');
      this._slow(0.32, 0.38);
      this._shake(0.32);
      this._flash('#2dd4bf', 0.18);
      this._fxRing(p.x, p.y, 12, 130, '#2dd4bf', 4, 0.42);
      this._fxBurst(bx, by, 14, { color: '#2dd4bf', speedMin: 80, speedMax: 240, lifeMax: 0.42 });
      this._fxText(p.x, p.y - 34, 'ÉCLIPSE !', '#5eead4', 18, 0.9);

      if (this.hasRelic('chrono_pendulum')) {
        const rad = 175;
        this._fxRing(p.x, p.y, 20, rad, '#5eead4', 5, 0.4);
        for (let i = this.enemies.length - 1; i >= 0; i--) {
          const e = this.enemies[i];
          if (S.Math.dist(p.x, p.y, e.x, e.y) <= rad + e.r) {
            const a = Math.atan2(e.y - p.y, e.x - p.x);
            e.stagger = Math.max(e.stagger, e.type === 'boss' ? 0 : 0.85);
            this._damageEnemy(e, Math.round(28 * this._talentDmgMul()), false, Math.cos(a), Math.sin(a), 190);
          }
        }
      }
    }

    _triggerSolarBurst(cost) {
      const p = this.player;
      p.energy = Math.max(0, p.energy - cost);
      p.dashInvuln = Math.max(p.dashInvuln, 0.55);
      const mastery = this.talentLevel('eclipse_mastery');
      const rad = S.PLAYER.BURST_RADIUS * (1 + mastery * 0.06);
      const dmg = (this.hasRelic('eclipse_crown') ? 135 : 90) * this._talentDmgMul() * (1 + mastery * 0.12);

      this._sfx('burst');
      this._shake(0.75);
      this._stop(0.085);
      this._flash('#ffe6a3', 0.36);
      if (this.fx) {
        this.fx.pulseZoom(0.065);
        this.fx.stampScorch(p.x, p.y, 120, 'rgba(255, 190, 79, 0.18)');
      }
      this._fxRing(p.x, p.y, 18, rad, '#ffbe4f', 10, 0.55);
      this._fxRing(p.x, p.y, 10, rad * 0.72, '#fff7e6', 4, 0.42);
      this._fxBurst(p.x, p.y, 34, { color: '#ffd984', speedMin: 120, speedMax: 420, sizeMax: 6, lifeMax: 0.65 });
      this._fxText(p.x, p.y - 42, 'ÉCLAT SOLAIRE !', '#fff2cc', 22, 1.0);

      // Convertit TOUS les projectiles ennemis dans le rayon en lances dorées à tête chercheuse
      for (const b of this.bullets) {
        if (b.friendly) continue;
        if (S.Math.dist(p.x, p.y, b.x, b.y) <= rad) {
          b.friendly = true;
          b.deflected = true;
          b.color = '#ffe082';
          b.damage = 64;
          b.r = 9;
          b.homing = 6.5;
          b.life = 2.6;
          const spd = 620;
          const a = Math.atan2(b.y - p.y, b.x - p.x);
          b.vx = Math.cos(a) * spd;
          b.vy = Math.sin(a) * spd;
        }
      }

      // Efface les ondes de choc ennemies
      this.shockwaves = this.shockwaves.filter((sw) => S.Math.dist(p.x, p.y, sw.x, sw.y) > rad);

      // Dégâts massifs & étourdissement des ennemis proches
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        const d = S.Math.dist(p.x, p.y, e.x, e.y);
        if (d <= rad + e.r) {
          const a = Math.atan2(e.y - p.y, e.x - p.x);
          e.stagger = Math.max(e.stagger, 1.2);
          this._damageEnemy(e, dmg, true, Math.cos(a), Math.sin(a), 320);
        }
      }
    }

    _updateEnemies(dt) {
      const p = this.player;
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        e.animTime += dt;
        // Cadence : le temps entre deux attaques se resserre au fil des vagues
        if (e.stagger <= 0) e.attackCooldown -= dt * RAMP.tempo(this.wave);
        e.hitFlash = Math.max(0, e.hitFlash - dt);

        if (e.burnTimer > 0) {
          e.burnTimer -= dt;
          if (Math.random() < dt * 8) {
            this._fxBurst(e.x, e.y, 1, { color: '#ff7a33', speedMin: 20, speedMax: 60, lifeMax: 0.28 });
          }
        }

        if (e.phantom) {
          // Il marche vers le Gardien et s'efface avant de le toucher
          const pd = S.Math.dist(e.x, e.y, p.x, p.y) || 1;
          e.phantomLife -= dt;
          e.angle = Math.atan2(p.y - e.y, p.x - e.x);
          e.x += ((p.x - e.x) / pd) * e.speed * 0.7 * dt;
          e.y += ((p.y - e.y) / pd) * e.speed * 0.7 * dt;
          if (pd < p.r + e.r + 6 || e.phantomLife <= 0) this._dispelPhantom(e, e.phantomLife > 0);
          continue;
        }

        // Résistance passagère après un étourdissement, pour ne pas pouvoir enchaîner sans fin
        if (e.poise > 0) {
          e.poise -= dt;
          e.stagger = 0;
        } else if (e.stagger > 0 && e.stagger <= dt) {
          e.poise = e.type === 'boss' ? BOSSES[e.variant].poise + e.tier - 1 : RAMP.poise(this.wave);
        }

        if (e.stagger > 0) {
          e.stagger = Math.max(0, e.stagger - dt);
          e.vx *= Math.exp(-6 * dt);
          e.vy *= Math.exp(-6 * dt);
          e.x += e.vx * dt;
          e.y += e.vy * dt;
          this._constrainToArena(e);
          continue;
        }

        const dx = p.x - e.x;
        const dy = p.y - e.y;
        const d = Math.hypot(dx, dy) || 1;
        const nx = dx / d;
        const ny = dy / d;
        e.angle = Math.atan2(dy, dx);

        switch (e.type) {
          case 'sentinel': this._aiSentinel(e, dt, d, nx, ny); break;
          case 'crossbow': this._aiCrossbow(e, dt, d, nx, ny); break;
          case 'reaper': this._aiReaper(e, dt, d, nx, ny); break;
          case 'colossus': this._aiColossus(e, dt, d, nx, ny); break;
          case 'priest': this._aiPriest(e, dt, d, nx, ny); break;
          case 'warden': this._aiWarden(e, dt, d, nx, ny); break;
          case 'hexer': this._aiHexer(e, dt, d, nx, ny); break;
          case 'boss': this._aiBoss(e, dt, d, nx, ny); break;
        }

        e.x += e.vx * dt;
        e.y += e.vy * dt;
        this._constrainToArena(e);
      }
    }

    _aiSentinel(e, dt, d, nx, ny) {
      if (e.state === 'idle') {
        const desired = 125;
        const move = d > desired ? 1 : -0.4;
        e.vx = S.Math.lerp(e.vx, nx * e.speed * move - ny * e.speed * 0.3, dt * 6);
        e.vy = S.Math.lerp(e.vy, ny * e.speed * move + nx * e.speed * 0.3, dt * 6);
        e.attackCooldown -= dt;
        if (e.attackCooldown <= 0 && d < 270) {
          e.state = 'telegraph';
          e.stateTimer = 0.54;
          e.lungeDirX = nx;
          e.lungeDirY = ny;
          e.vx = 0; e.vy = 0;
          this._sfx('telegraph');
        }
      } else if (e.state === 'telegraph') {
        e.vx *= 0.85; e.vy *= 0.85;
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'lunge';
          e.stateTimer = 0.28;
          e.vx = e.lungeDirX * 520;
          e.vy = e.lungeDirY * 520;
          this._sfx('dash');
        }
      } else if (e.state === 'lunge') {
        e.stateTimer -= dt;
        if (S.Math.dist(e.x, e.y, this.player.x, this.player.y) < e.r + this.player.r + 4) {
          this._damagePlayer(e.damage, e.x, e.y);
        }
        if (e.stateTimer <= 0) {
          e.state = 'recover';
          e.stateTimer = 0.52;
          e.vx *= 0.3; e.vy *= 0.3;
        }
      } else {
        e.vx *= Math.exp(-7 * dt);
        e.vy *= Math.exp(-7 * dt);
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'idle';
          e.attackCooldown = 1.25 + this.rng() * 0.5;
        }
      }
    }

    _aiCrossbow(e, dt, d, nx, ny) {
      if (e.state === 'idle') {
        const push = d < 220 ? -0.9 : (d > 340 ? 0.85 : 0.0);
        e.vx = S.Math.lerp(e.vx, nx * e.speed * push - ny * e.speed * 0.55, dt * 5);
        e.vy = S.Math.lerp(e.vy, ny * e.speed * push + nx * e.speed * 0.55, dt * 5);
        e.attackCooldown -= dt;
        if (e.attackCooldown <= 0) {
          e.state = 'telegraph';
          e.stateTimer = 0.62;
          e.lungeDirX = nx; e.lungeDirY = ny;
          e.vx = 0; e.vy = 0;
          this._sfx('telegraph');
        }
      } else if (e.state === 'telegraph') {
        e.stateTimer -= dt;
        e.angle = Math.atan2(this.player.y - e.y, this.player.x - e.x);
        if (e.stateTimer <= 0) {
          const base = e.angle;
          [-0.22, 0, 0.22].forEach((off) => {
            this._spawnEnemyBullet(e, e.x, e.y, base + off, 275, 11, '#2dd4bf', 8);
          });
          e.state = 'idle';
          e.attackCooldown = 1.85 + this.rng() * 0.5;
        }
      }
    }

    _aiReaper(e, dt, d, nx, ny) {
      if (e.state === 'idle') {
        const orbit = e.id % 2 === 0 ? 1 : -1;
        e.vx = S.Math.lerp(e.vx, (-ny * orbit * 0.9 + nx * (d > 210 ? 0.5 : -0.2)) * e.speed, dt * 6);
        e.vy = S.Math.lerp(e.vy, (nx * orbit * 0.9 + ny * (d > 210 ? 0.5 : -0.2)) * e.speed, dt * 6);
        e.attackCooldown -= dt;
        if (e.attackCooldown <= 0) {
          e.state = 'telegraph';
          e.stateTimer = 0.48;
          e.vx *= 0.2; e.vy *= 0.2;
          this._sfx('telegraph');
        }
      } else if (e.state === 'telegraph') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          const base = Math.atan2(this.player.y - e.y, this.player.x - e.x);
          this._spawnEnemyBullet(e, e.x, e.y, base - 0.14, 340, 12, '#ff9f43', 8);
          this._spawnEnemyBullet(e, e.x, e.y, base + 0.14, 340, 12, '#ff9f43', 8);
          e.state = 'lunge';
          e.stateTimer = 0.22;
          e.lungeDirX = Math.cos(base);
          e.lungeDirY = Math.sin(base);
          e.vx = e.lungeDirX * 420;
          e.vy = e.lungeDirY * 420;
        }
      } else if (e.state === 'lunge') {
        e.stateTimer -= dt;
        if (S.Math.dist(e.x, e.y, this.player.x, this.player.y) < e.r + this.player.r + 3) {
          this._damagePlayer(e.damage, e.x, e.y);
        }
        if (e.stateTimer <= 0) {
          e.state = 'idle';
          e.attackCooldown = 1.45 + this.rng() * 0.4;
        }
      }
    }

    _aiColossus(e, dt, d, nx, ny) {
      if (e.state === 'idle') {
        e.vx = S.Math.lerp(e.vx, nx * e.speed, dt * 4);
        e.vy = S.Math.lerp(e.vy, ny * e.speed, dt * 4);
        e.attackCooldown -= dt;
        if (e.attackCooldown <= 0) {
          e.state = 'telegraph';
          e.stateTimer = 0.82;
          e.vx = 0; e.vy = 0;
          this._sfx('telegraph');
        }
      } else if (e.state === 'telegraph') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          // Onde de choc au sol + salve radiale
          this.shockwaves.push({
            x: e.x, y: e.y, r: 22, maxR: 290, speed: 270, damage: 18, color: '#ef4444', hitPlayer: false,
          });
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2 + e.animTime;
            this._spawnEnemyBullet(e, e.x, e.y, a, 210, 12, '#ff6e3b', 9);
          }
          this._shake(0.38);
          this._sfx('hit');
          if (this.fx) this.fx.stampScorch(e.x, e.y, 48, 'rgba(30, 14, 14, 0.34)');
          e.state = 'recover';
          e.stateTimer = 1.05;
        }
      } else {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'idle';
          e.attackCooldown = 2.4 + this.rng() * 0.6;
        }
      }
    }

    _aiPriest(e, dt, d, nx, ny) {
      if (e.state === 'idle') {
        e.vx = S.Math.lerp(e.vx, -ny * e.speed * 0.7, dt * 4);
        e.vy = S.Math.lerp(e.vy, nx * e.speed * 0.7, dt * 4);
        e.attackCooldown -= dt;
        if (e.attackCooldown <= 0) {
          e.state = 'telegraph';
          e.stateTimer = 0.68;
          e.vx = 0; e.vy = 0;
          this._fxRing(e.x, e.y, 12, 54, '#e879f9', 2.5, 0.6);
        }
      } else if (e.state === 'telegraph') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          const count = 6;
          for (let k = 0; k < count; k++) {
            const a = (k / count) * Math.PI * 2 + e.animTime * 0.9;
            this._spawnEnemyBullet(e, e.x, e.y, a, 200, 11, '#e879f9', 8);
          }
          // Petite téléportation stylée
          const tpA = this.rng() * Math.PI * 2;
          const tpD = 200 + this.rng() * 190;
          this._fxBurst(e.x, e.y, 10, { color: '#e879f9', speedMin: 50, speedMax: 160 });
          e.x = Math.cos(tpA) * tpD;
          e.y = Math.sin(tpA) * tpD;
          this._constrainToArena(e);
          this._fxRing(e.x, e.y, 44, 8, '#e879f9', 2, 0.35);
          e.state = 'idle';
          e.attackCooldown = 2.3 + this.rng() * 0.6;
        }
      }
    }

    _aiWarden(e, dt, d, nx, ny) {
      if (typeof e.shieldAngle !== 'number') e.shieldAngle = e.angle;
      const target = Math.atan2(this.player.y - e.y, this.player.x - e.x);
      e.shieldAngle += S.Math.clamp(S.Math.angleDiff(e.shieldAngle, target), -1.35 * dt, 1.35 * dt);
      e.angle = e.shieldAngle;

      if (e.state === 'idle') {
        e.vx = S.Math.lerp(e.vx, nx * e.speed, dt * 4);
        e.vy = S.Math.lerp(e.vy, ny * e.speed, dt * 4);
        e.attackCooldown -= dt;
        if (e.attackCooldown <= 0 && d < 290) {
          e.state = 'telegraph';
          e.stateTimer = 0.68;
          e.lungeDirX = nx; e.lungeDirY = ny;
          e.vx = 0; e.vy = 0;
          this._sfx('telegraph');
        }
      } else if (e.state === 'telegraph') {
        e.vx *= 0.85; e.vy *= 0.85;
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'lunge';
          e.stateTimer = 0.32;
          e.vx = e.lungeDirX * 440;
          e.vy = e.lungeDirY * 440;
          this._sfx('dash');
        }
      } else if (e.state === 'lunge') {
        e.stateTimer -= dt;
        if (S.Math.dist(e.x, e.y, this.player.x, this.player.y) < e.r + this.player.r + 6) {
          this._damagePlayer(e.damage, e.x, e.y);
        }
        if (e.stateTimer <= 0) {
          e.state = 'recover';
          e.stateTimer = 0.72;
          e.vx *= 0.25; e.vy *= 0.25;
        }
      } else {
        e.vx *= Math.exp(-7 * dt);
        e.vy *= Math.exp(-7 * dt);
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'idle';
          e.attackCooldown = 1.85 + this.rng() * 0.55;
        }
      }
    }

    _aiHexer(e, dt, d, nx, ny) {
      if (e.state === 'idle') {
        const orbit = e.id % 2 === 0 ? 1 : -1;
        const push = d < 250 ? -0.6 : (d > 390 ? 0.7 : 0);
        e.vx = S.Math.lerp(e.vx, (-ny * orbit * 0.85 + nx * push) * e.speed, dt * 5);
        e.vy = S.Math.lerp(e.vy, (nx * orbit * 0.85 + ny * push) * e.speed, dt * 5);
        e.attackCooldown -= dt;
        if (e.attackCooldown <= 0) {
          e.state = 'telegraph';
          e.stateTimer = 0.62;
          e.vx = 0; e.vy = 0;
          this._fxRing(e.x, e.y, 12, 60, '#c084fc', 3, 0.6);
          this._sfx('telegraph');
        }
      } else if (e.state === 'telegraph') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          const rx = this.player.x + (this.rng() - 0.5) * 70;
          const ry = this.player.y + (this.rng() - 0.5) * 70;
          this.hazards.push({
            type: 'rift', x: rx, y: ry, r: 54,
            life: 3.0, maxLife: 3.0, tick: 0.35,
            damage: 10, ownerId: e.id,
          });
          this._fxRing(rx, ry, 8, 62, '#c084fc', 3, 0.45);
          this._sfx('hit');
          const base = Math.atan2(this.player.y - e.y, this.player.x - e.x);
          for (let k = -1; k <= 1; k++) {
            const b = this._spawnEnemyBullet(e, e.x, e.y, base + k * 0.28, 235, 11, '#c084fc', 8);
            b.homing = 1.1;
          }
          e.state = 'idle';
          e.attackCooldown = 2.5 + this.rng() * 0.6;
        }
      }
    }

    _aiBoss(e, dt, d, nx, ny) {
      const def = BOSSES[e.variant];
      const hpPct = e.hp / e.maxHp;
      const newPhase = hpPct <= 0.25 ? 3 : (hpPct <= 0.6 ? 2 : 1);
      if (newPhase > e.phase) {
        e.phase = newPhase;
        e.stagger = 0.9;
        this._sfx('boss_horn');
        this._shake(0.65);
        this._flash('#ff6e3b', 0.32);
        this._fxRing(e.x, e.y, 30, 360, def.color, 7, 0.65);
        this._fxText(e.x, e.y - 68, `PHASE ${newPhase}`, def.color, 24, 1.3);
        if (this.enemies.length < 4 && (newPhase === 2 || e.tier >= 2)) {
          this._spawnEnemy(def.summon, -240, -140);
          this._spawnEnemy(def.summon, 240, -140);
        }
      }

      // Déplacement majestueux vers le centre / orbite lente
      const targetX = Math.cos(e.animTime * 0.45) * (newPhase === 3 ? 110 : 70);
      const targetY = Math.sin(e.animTime * 0.45) * (newPhase === 3 ? 90 : 55) - 20;
      e.vx = S.Math.lerp(e.vx, (targetX - e.x) * 1.1, dt * 3);
      e.vy = S.Math.lerp(e.vy, (targetY - e.y) * 1.1, dt * 3);

      // Aiguilles balayantes (rayon télégraphé)
      if (e.sweepTelegraph > 0) {
        e.sweepTelegraph -= dt;
        if (e.sweepTelegraph <= 0) {
          e.sweepActive = true;
          e.stateTimer = e.phase >= 2 ? 3.0 : 2.3;
          this._sfx('boss_horn');
        }
      } else if (e.sweepActive) {
        e.clockSpeed = (e.phase === 3 ? 1.15 : (e.phase === 2 ? 0.98 : 0.72)) * e.sweepDir;
        e.clockAngle += e.clockSpeed * dt;
        e.stateTimer -= dt;
        const beams = S.bossBeamCount(e);
        for (let i = 0; i < beams; i++) this._checkBossBeam(e, e.clockAngle + (i / beams) * Math.PI * 2);
        if (e.stateTimer <= 0) e.sweepActive = false;
      }

      // Attaques étalées dans le temps : pétales en spirale, second mur
      if (e.volley) {
        e.volley.timer -= dt;
        if (e.volley.timer <= 0) this._bossVolley(e, def);
      }

      e.attackCooldown -= dt;
      if (e.attackCooldown <= 0) {
        const furious = e.phase === 3 || (e.tier === 3 && e.phase === 2);
        const base = furious ? def.fury : def.cycle;
        const list = e.tier >= 2 ? [...base, def.extra] : base;
        e.bossPattern = (e.bossPattern + 1) % list.length;
        this._bossAttack(e, def, list[e.bossPattern]);
      }
    }

    _bossShot(e, angle, speed, damage, color, isKey = false) {
      const b = this._spawnEnemyBullet(e, e.x, e.y, angle, speed, Math.round(damage * e.might), isKey ? '#fff0a6' : color, isKey ? 12 : 8);
      if (isKey) b.keyOrb = true;
    }

    // Chaque salve contient au moins un orbe-clé doré : le renvoyer étourdit le boss
    _bossAttack(e, def, kind) {
      const rage = e.phase === 3;
      const aim = Math.atan2(this.player.y - e.y, this.player.x - e.x);
      if (kind === 'sweep' && (e.sweepActive || e.sweepTelegraph > 0)) kind = 'fan';

      if (kind === 'fan') {
        const n = rage ? 7 : 5;
        const mid = (n - 1) / 2;
        for (let k = 0; k < n; k++) {
          const isKey = k === mid;
          this._bossShot(e, aim + (k - mid) * 0.2, isKey ? 255 : 295, isKey ? 16 : 12, def.shot, isKey);
        }
        e.attackCooldown = rage ? 1.5 : 2.05;
      } else if (kind === 'quake') {
        // Onde de choc et météores télégraphés
        this.shockwaves.push({
          x: e.x, y: e.y, r: 46, maxR: 490, speed: rage ? 285 : 240, damage: Math.round(20 * e.might), color: def.color, hitPlayer: false,
        });
        const meteors = e.phase + e.tier - 1;
        for (let m = 0; m < meteors; m++) {
          const spread = m === 0 ? 30 : 270;
          this.hazards.push({
            type: 'meteor', r: 62, life: 1.05, maxLife: 1.05, damage: Math.round(22 * e.might),
            x: this.player.x + (this.rng() - 0.5) * spread,
            y: this.player.y + (this.rng() - 0.5) * spread,
          });
        }
        e.attackCooldown = rage ? 1.7 : 2.3;
      } else if (kind === 'sweep') {
        e.clockAngle = aim + 0.9;
        e.sweepDir = this.rng() > 0.5 ? 1 : -1;
        e.sweepTelegraph = 0.95;
        e.attackCooldown = rage ? 2.3 : 3.1;
      } else if (kind === 'crown') {
        // Double couronne de tirs, deux vitesses
        const outer = rage ? 12 : 9;
        for (let k = 0; k < outer; k++) this._bossShot(e, (k / outer) * Math.PI * 2 + e.animTime, 195, 13, def.shot, k === 0);
        const inner = e.phase >= 2 ? 6 : 4;
        for (let k = 0; k < inner; k++) this._bossShot(e, (k / inner) * Math.PI * 2 - e.animTime * 1.4, 265, 11, def.color);
        e.attackCooldown = rage ? 1.6 : 2.15;
      } else if (kind === 'petals') {
        // Rosace : des bras de tirs tournent lentement, on se glisse entre eux
        e.volley = { kind, left: rage ? 12 : 9, timer: 0, angle: aim + 0.5, dir: this.rng() > 0.5 ? 1 : -1 };
        e.attackCooldown = rage ? 2.5 : 3;
      } else {
        // Mur circulaire percé d'une brèche proche du joueur
        e.volley = { kind: 'wall', left: e.phase >= 2 ? 2 : 1, timer: 0, angle: aim, dir: this.rng() > 0.5 ? 1 : -1 };
        e.attackCooldown = rage ? 2.5 : 3;
      }
    }

    _bossVolley(e, def) {
      const v = e.volley;
      v.left--;
      if (v.kind === 'petals') {
        const arms = 3 + e.tier;
        for (let k = 0; k < arms; k++) {
          this._bossShot(e, v.angle + (k / arms) * Math.PI * 2, 205, 11, k % 2 ? def.color : def.shot, k === 0 && v.left % 4 === 0);
        }
        v.angle += 0.17 * v.dir;
        v.timer = 0.13;
      } else {
        const n = 28;
        const gap = v.angle + v.dir * 0.55;
        for (let k = 0; k < n; k++) {
          const off = (k / n) * Math.PI * 2;
          if (Math.abs(S.Math.angleDiff(0, off)) < 0.36) continue;
          this._bossShot(e, gap + off, 175, 13, def.shot, k === 3 || k === n - 3);
        }
        v.dir = -v.dir;
        v.timer = 0.95;
      }
      if (v.left <= 0) e.volley = null;
    }

    _checkBossBeam(boss, angle) {
      const p = this.player;
      const len = 540;
      const ex = boss.x + Math.cos(angle) * len;
      const ey = boss.y + Math.sin(angle) * len;
      const bx = ex - boss.x;
      const by = ey - boss.y;
      const t = S.Math.clamp(((p.x - boss.x) * bx + (p.y - boss.y) * by) / (len * len), 0, 1);
      const cx = boss.x + bx * t;
      const cy = boss.y + by * t;
      const d = S.Math.dist(p.x, p.y, cx, cy);
      if (d < p.r + 10) {
        if (p.eclipseTimer > 0) {
          this._triggerEclipse(p.x, p.y);
        } else {
          this._damagePlayer(Math.round(16 * boss.might), cx, cy);
        }
      }
    }

    _spawnEnemyBullet(owner, x, y, angle, speed, damage, color, r = 8) {
      const b = {
        id: this.nextId++,
        ownerId: owner.id,
        friendly: false,
        deflected: false,
        keyOrb: false,
        x: x + Math.cos(angle) * (owner.r * 0.8),
        y: y + Math.sin(angle) * (owner.r * 0.8),
        vx: Math.cos(angle) * speed * RAMP.bulletSpeed(this.wave),
        vy: Math.sin(angle) * speed * RAMP.bulletSpeed(this.wave),
        r,
        damage,
        color,
        life: 4.0,
        homing: 0,
      };
      this.bullets.push(b);
      return b;
    }

    _updateBullets(dt) {
      const p = this.player;
      for (let i = this.bullets.length - 1; i >= 0; i--) {
        const b = this.bullets[i];
        b.life -= dt;
        if (b.life <= 0) {
          this.bullets.splice(i, 1);
          continue;
        }

        // Guidage doux pour les projectiles renvoyés ou convertis par Éclat Solaire
        if (b.friendly && b.homing > 0 && this.enemies.length > 0) {
          let best = null;
          let bestD = Infinity;
          for (const e of this.enemies) {
            if (b.hitIds && b.hitIds.has(e.id)) continue;
            const d = S.Math.dist(b.x, b.y, e.x, e.y);
            if (d < bestD) { bestD = d; best = e; }
          }
          if (best) {
            const spd = Math.hypot(b.vx, b.vy);
            const cur = Math.atan2(b.vy, b.vx);
            const tgt = Math.atan2(best.y - b.y, best.x - b.x);
            const next = cur + S.Math.clamp(S.Math.angleDiff(cur, tgt), -b.homing * dt, b.homing * dt);
            b.vx = Math.cos(next) * spd;
            b.vy = Math.sin(next) * spd;
          }
        }

        b.x += b.vx * dt;
        b.y += b.vy * dt;

        // Hors arène
        if (Math.hypot(b.x, b.y) > S.ARENA.RADIUS + 40) {
          this.bullets.splice(i, 1);
          continue;
        }

        // Collision avec obélisques
        let hitObs = false;
        for (const o of this.world.obelisks) {
          if (S.Math.dist(b.x, b.y, o.x, o.y) < o.r + b.r * 0.6) {
            this._fxBurst(b.x, b.y, 4, { color: b.color, speedMin: 40, speedMax: 120, lifeMax: 0.25 });
            hitObs = true;
            break;
          }
        }
        if (hitObs) {
          this.bullets.splice(i, 1);
          continue;
        }

        if (b.friendly) {
          let consumed = false;
          for (let j = this.enemies.length - 1; j >= 0; j--) {
            const e = this.enemies[j];
            if (b.hitIds && b.hitIds.has(e.id)) continue;
            if (S.Math.dist(b.x, b.y, e.x, e.y) < e.r + b.r) {
              const spd = Math.hypot(b.vx, b.vy) || 1;
              if (b.staggerOnHit > 0) e.stagger = Math.max(e.stagger, b.staggerOnHit);
              this._damageEnemy(e, Math.round(b.damage), b.deflected, b.vx / spd, b.vy / spd, 170);
              if (b.pierce && b.pierce > 1) {
                b.pierce--;
                b.hitIds.add(e.id);
              } else {
                consumed = true;
                break;
              }
            }
          }
          if (consumed) this.bullets.splice(i, 1);
        } else {
          const d = S.Math.dist(b.x, b.y, p.x, p.y);
          if (d < p.r + b.r + 3) {
            if (p.eclipseTimer > 0) {
              this._triggerEclipse(b.x, b.y);
              continue;
            }
            if (p.dashInvuln <= 0) {
              this._damagePlayer(b.damage, b.x, b.y);
              this.bullets.splice(i, 1);
            }
          }
        }
      }
    }

    _updateShockwaves(dt) {
      const p = this.player;
      for (let i = this.shockwaves.length - 1; i >= 0; i--) {
        const sw = this.shockwaves[i];
        sw.r += sw.speed * dt;
        if (sw.r >= sw.maxR) {
          this.shockwaves.splice(i, 1);
          continue;
        }
        if (sw.hitPlayer) continue;
        const d = S.Math.dist(p.x, p.y, sw.x, sw.y);
        if (Math.abs(d - sw.r) < p.r + 7) {
          if (p.eclipseTimer > 0) {
            this._triggerEclipse(p.x, p.y);
            sw.hitPlayer = true;
          } else if (p.dashInvuln <= 0) {
            sw.hitPlayer = true;
            this._damagePlayer(sw.damage, sw.x, sw.y);
          }
        }
      }
    }

    _updateHazards(dt) {
      const p = this.player;
      for (let i = this.hazards.length - 1; i >= 0; i--) {
        const h = this.hazards[i];
        h.life -= dt;
        if (h.type === 'fire') {
          for (let j = this.enemies.length - 1; j >= 0; j--) {
            const e = this.enemies[j];
            if (S.Math.dist(h.x, h.y, e.x, e.y) < h.r + e.r) {
              e.burnTimer = 0.25;
              this._damageEnemy(e, h.dps * dt, false, 0, 0, 0, true);
            }
          }
        }
        if (h.type === 'rift') {
          h.tick -= dt;
          if (h.tick <= 0) {
            h.tick = 0.8;
            const owner = { id: h.ownerId || -1, r: 10 };
            const base = this.rng() * Math.PI * 2;
            for (let k = 0; k < 4; k++) {
              this._spawnEnemyBullet(owner, h.x, h.y, base + (k / 4) * Math.PI * 2, 165, h.damage, '#c084fc', 7);
            }
          }
        }
        if (h.life <= 0) {
          if (h.type === 'meteor') {
            const col = h.friendly ? '#ffe082' : '#ff6e3b';
            this._fxRing(h.x, h.y, 8, h.r * 1.4, col, 5, 0.35);
            this._fxBurst(h.x, h.y, 16, { color: h.friendly ? '#fff0b8' : '#ff9f43', speedMin: 70, speedMax: 240, lifeMax: 0.45 });
            if (this.fx) this.fx.stampScorch(h.x, h.y, h.r * 0.72, 'rgba(26, 12, 12, 0.38)');
            this._shake(0.32);
            this._sfx('hit');
            if (h.friendly) {
              for (let j = this.enemies.length - 1; j >= 0; j--) {
                const e = this.enemies[j];
                if (S.Math.dist(h.x, h.y, e.x, e.y) <= h.r + e.r) {
                  const a = Math.atan2(e.y - h.y, e.x - h.x);
                  e.stagger = Math.max(e.stagger, e.type === 'boss' ? 0 : 0.4);
                  this._damageEnemy(e, Math.round(h.damage * this._talentDmgMul()), true, Math.cos(a), Math.sin(a), 180);
                }
              }
            } else if (S.Math.dist(p.x, p.y, h.x, h.y) < h.r + p.r * 0.6) {
              this._damagePlayer(h.damage, h.x, h.y);
            }
          }
          this.hazards.splice(i, 1);
        }
      }
    }

    // Un ennemi imaginaire se défait au contact, sans score ni série
    _dispelPhantom(e, speak = true) {
      const idx = this.enemies.indexOf(e);
      if (idx === -1) return;
      this.enemies.splice(idx, 1);
      this._fxRing(e.x, e.y, 6, e.r * 3, '#cbd5ff', 2, 0.7);
      this._fxBurst(e.x, e.y, 14, { color: '#cbd5ff', speedMin: 15, speedMax: 90, lifeMax: 0.8 });
      if (speak && this.time - (this.phantomSaid || -99) > 20) {
        this.phantomSaid = this.time;
        this._emit('voice', { text: STORY.pick(STORY.phantom, this.time), delay: 0.2 });
      }
    }

    _damageEnemy(e, dmg, isCrit, dirX, dirY, kb = 120, silent = false, ignoreShield = false) {
      if (e.phantom) {
        this._dispelPhantom(e);
        return;
      }
      let blocked = false;
      if (!silent && !ignoreShield && e.type === 'warden' && e.stagger <= 0 && (dirX !== 0 || dirY !== 0)) {
        const fromAttacker = Math.atan2(dirY, dirX) + Math.PI;
        if (Math.abs(S.Math.angleDiff(e.shieldAngle || e.angle, fromAttacker)) < 1.0) {
          dmg *= 0.25;
          blocked = true;
        }
      }
      kb *= RAMP.knockback(this.wave);
      e.hp -= dmg;
      if (!silent) {
        if (blocked) this._fxText(e.x, e.y - e.r - 22, 'BLOQUÉ', '#f3d085', 11, 0.45);
        e.hitFlash = 0.12;
        e.vx += dirX * kb * (e.type === 'boss' ? 0.08 : (e.type === 'colossus' ? 0.28 : 1));
        e.vy += dirY * kb * (e.type === 'boss' ? 0.08 : (e.type === 'colossus' ? 0.28 : 1));
        const eGainMul = this.hasRelic('golden_hourglass') ? 1.3 : 1;
        this._gainEnergy((isCrit ? 6 : 3.5) * eGainMul);
        this._fxBurst(e.x, e.y, isCrit ? 9 : 5, {
          color: isCrit ? '#ffe082' : '#fff6e5',
          angle: Math.atan2(dirY, dirX),
          spread: 1.1,
          speedMin: 80, speedMax: 240, lifeMax: 0.32,
        });
        this._fxText(
          e.x, e.y - e.r - 4,
          isCrit ? `${Math.round(dmg)} !` : `${Math.round(dmg)}`,
          isCrit ? '#ffbe4f' : '#fff6e5',
          isCrit ? 19 : 14,
          0.62
        );
        this._sfx(blocked ? 'shield_break' : (isCrit ? 'crit' : 'hit'));
      }

      if (e.hp <= 0) {
        const idx = this.enemies.indexOf(e);
        if (idx !== -1) this.enemies.splice(idx, 1);
        this.stats.kills++;
        if (this.hasRelic('vampiric_dawn') && this.stats.kills % 8 === 0) {
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + 8);
          this._fxText(this.player.x, this.player.y - 32, '+8 PV', '#5eead4', 15, 0.75);
        }
        if (this.hasRelic('solar_boots')) this.player.hasteTimer = 2.2;
        if (e.champion) {
          const pk = this._spawnPickup('bonus', S.PICKUP_BONUSES[Math.floor(this.rng() * S.PICKUP_BONUSES.length)], S.PICKUPS.BONUS_LIFE + 3);
          pk.x = e.x;
          pk.y = e.y;
        }
        if (e.type === 'boss') {
          this.stats.bossesDefeated++;
          // Franchir un univers redonne du souffle
          const heal = Math.round(this.player.maxHp * 0.3);
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + heal);
          this._fxText(this.player.x, this.player.y - 32, `+${heal} PV`, '#5eead4', 18, 1);
        }
        this._addCombo(e.type === 'boss' ? 6 : 1);
        this.score += e.score * this._comboMult();
        this._sfx('kill');
        this._shake(e.type === 'boss' ? 0.85 : (e.type === 'colossus' ? 0.45 : 0.22));
        this._stop(e.type === 'boss' ? 0.14 : 0.04);
        this._fxRing(e.x, e.y, 10, e.r * 3.1, e.color, e.type === 'boss' ? 8 : 4, 0.42);
        this._fxBurst(e.x, e.y, e.type === 'boss' ? 42 : 16, {
          color: e.color, speedMin: 70, speedMax: 320, sizeMax: 6, lifeMax: 0.6,
        });
        if (this.fx) this.fx.stampScorch(e.x, e.y, e.r * 1.4, 'rgba(20, 14, 18, 0.24)');
      }
    }

    _damagePlayer(dmg, srcX, srcY) {
      const p = this.player;
      if (p.hurtTimer > 0 || p.dashInvuln > 0 || this._hasBonus('invuln')) return;
      // Tous les coups (contact, tirs, zones) deviennent plus durs au fil des vagues
      dmg = Math.round(dmg * RAMP.damage(this.wave) * Math.pow(0.94, this.blessing('ecaille')));

      // Bouclier stellaire absorbe un coup entier !
      if (p.shield > 0) {
        p.shield--;
        p.hurtTimer = S.PLAYER.HURT_IFRAMES;
        this._sfx('shield_break');
        this._shake(0.4);
        this._fxRing(p.x, p.y, 10, 88, '#2dd4bf', 5, 0.35);
        this._fxText(p.x, p.y - 30, 'BOUCLIER BRISÉ', '#5eead4', 14, 0.8);
        return;
      }

      p.hp = Math.max(0, p.hp - dmg);
      p.hurtTimer = S.PLAYER.HURT_IFRAMES;
      this.stats.damageTaken += dmg;
      this.combo = 0;
      this.comboTimer = 0;

      const a = Math.atan2(p.y - srcY, p.x - srcX);
      p.vx += Math.cos(a) * 260;
      p.vy += Math.sin(a) * 260;

      this._sfx('hurt');
      this._shake(0.55);
      this._stop(0.055);
      this._flash('#ef4444', 0.32);
      this._fxBurst(p.x, p.y, 14, { color: '#ff6e3b', speedMin: 70, speedMax: 240, lifeMax: 0.4 });
      this._fxText(p.x, p.y - 26, `-${dmg}`, '#ff6b6b', 18, 0.72);
      if (p.hp > 0 && p.hp < p.maxHp * 0.25 && !this.woundedSaid) {
        this.woundedSaid = true;
        this._emit('voice', { text: STORY.pick(STORY.wounded, this.wave), delay: 0.3 });
      }

      if (p.hp <= 0) {
        this.mode = 'gameover';
        this._emit('end', this.getEndSummary(false));
      }
    }

    _gainEnergy(amount) {
      const uniMul = this._universeBonus() === 'zenith_light' ? 1.2 : 1;
      this.player.energy = Math.min(S.PLAYER.MAX_ENERGY, this.player.energy + amount * this._talentEnergyMul() * uniMul);
    }

    _addCombo(n) {
      this.combo += n;
      this.comboTimer = 3.2;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    }

    _comboMult() {
      return 1 + Math.min(7, Math.floor(this.combo / 4));
    }

    _constrainToArena(ent) {
      const maxR = S.ARENA.RADIUS - ent.r - 4;
      const d = Math.hypot(ent.x, ent.y);
      if (d > maxR) {
        ent.x = (ent.x / d) * maxR;
        ent.y = (ent.y / d) * maxR;
      }
      // Glissement fluide autour des 4 obélisques
      for (const o of this.world.obelisks) {
        const dx = ent.x - o.x;
        const dy = ent.y - o.y;
        const od = Math.hypot(dx, dy) || 0.001;
        const minD = o.r + ent.r;
        if (od < minD) {
          ent.x = o.x + (dx / od) * minD;
          ent.y = o.y + (dy / od) * minD;
        }
      }
    }

    _resolveActorCollisions() {
      for (let i = 0; i < this.enemies.length; i++) {
        for (let j = i + 1; j < this.enemies.length; j++) {
          const a = this.enemies[i];
          const b = this.enemies[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.hypot(dx, dy) || 0.001;
          const minD = a.r + b.r;
          if (d < minD) {
            const push = (minD - d) * 0.5;
            const nx = dx / d;
            const ny = dy / d;
            if (a.type !== 'boss') { a.x -= nx * push; a.y -= ny * push; }
            if (b.type !== 'boss') { b.x += nx * push; b.y += ny * push; }
          }
        }
      }
    }

    getHudSnapshot() {
      const p = this.player;
      const boss = this.enemies.find((e) => e.type === 'boss') || null;
      const burstCost = this._burstCost();
      return {
        hp: Math.ceil(p.hp),
        maxHp: p.maxHp,
        shield: p.shield,
        maxShield: p.maxShield,
        energy: p.energy,
        burstCost,
        dashCharges: p.dashCharges,
        maxDashCharges: p.maxDashCharges,
        dashRechargeRatio: S.Math.clamp(p.dashRecharge / (S.PLAYER.DASH_COOLDOWN * (this.hasRelic('swift_zephyr') ? 0.75 : 1) * this._talentCdMul() * (this._universeBonus() === 'zenith_light' ? 0.88 : 1)), 0, 1),
        parryCooldown: p.parryCooldown,
        parryMaxCd: S.PLAYER.PARRY_COOLDOWN * this._talentCdMul(),
        lanceCooldown: p.lanceCooldown,
        lanceMaxCd: S.PLAYER.LANCE_COOLDOWN * this._talentCdMul(),
        whirlCooldown: p.whirlCooldown,
        whirlMaxCd: S.PLAYER.WHIRL_COOLDOWN * this._talentCdMul(),
        wave: this.wave,
        totalWaves: WAVE_TEMPLATES.length,
        universe: this.universe,
        ambiance: this.ambiance,
        enemiesRemaining: this.enemies.length + this.spawnQueue.length
          + this.assaults.reduce((n, a) => n + a.reduce((m, g) => m + g.count, 0), 0),
        score: this.score,
        combo: this.combo,
        comboMult: this._comboMult(),
        comboRatio: S.Math.clamp(this.comboTimer / 3.2, 0, 1),
        relics: this.relics,
        doubt: this.doubt,
        power: this.runPower ? {
          id: this.runPower.id,
          name: this.runPower.name,
          icon: this.runPower.icon,
          color: this.runPower.color,
          hint: this.runPower.hint,
          claimed: !!this.runPowerClaimed,
          cooldown: this.powerCooldown,
          maxCooldown: this.runPower.cooldown,
          active: this.powerActive ? {
            id: this.powerActive.id,
            timer: this.powerActive.timer,
            max: this.powerActive.max,
            waypoints: this.powerActive.waypoints.length,
          } : null,
          running: !!this.chronoRun,
        } : null,
        pickups: this.pickups.map((pk) => ({
          type: pk.type, life: pk.life, maxLife: pk.maxLife,
          label: pk.type === 'power' ? pk.def.name : (pk.type === 'heal' ? `+${S.PICKUPS.HEAL_AMOUNT} PV` : pk.def.name),
        })),
        bonuses: this.activeBonuses.map((b) => ({
          id: b.def.id, name: b.def.name, icon: b.def.icon, color: b.def.color,
          timer: b.timer, max: b.def.duration,
        })),
        boss: boss ? { name: boss.name, hp: boss.hp, maxHp: boss.maxHp, phase: boss.phase } : null,
      };
    }

    getEndSummary(victory) {
      const summary = {
        victory,
        score: Math.round(this.score),
        wave: this.wave,
        maxCombo: this.maxCombo,
        kills: this.stats.kills,
        parries: this.stats.parries,
        perfectParries: this.stats.perfectParries,
        eclipses: this.stats.eclipses,
        damageTaken: this.stats.damageTaken,
        wavesCleared: this.stats.wavesCleared,
        bossesDefeated: this.stats.bossesDefeated,
        timePlayed: Math.round(this.stats.timePlayed),
        doubt: this.doubt,
        memories: this.memories.length,
      };
      summary.medals = S.MEDALS.filter((m) => m.test(summary)).map((m) => m.label);
      return summary;
    }
  }

  S.GameSim = GameSim;
})(typeof window !== 'undefined' ? window : globalThis);

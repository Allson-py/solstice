/* SOLSTICE — Synthèse Web Audio adaptative (musique modale + SFX à variation) */
(function (global) {
  'use strict';

  const S = global.SOLSTICE;

  // Gamme Ré dorien / phrygien pour une ambiance observatoire crépusculaire
  const SCALE_HZ = [146.83, 164.81, 174.61, 220.00, 246.94, 261.63, 293.66, 329.63, 349.23, 440.00, 523.25, 587.33];
  const ARP_PATTERN = [0, 3, 5, 7, 6, 3, 4, 2, 0, 3, 6, 9, 8, 6, 3, 1];

  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.musicGain = null;
      this.sfxGain = null;
      this.muted = false;
      this.volume = 0.7;
      this.noiseBuf = null;
      this.intensity = 0;      // 0 = menu/relique, 0.5 = combat, 1 = boss
      this.musicTimer = 0;
      this.step = 0;
      this.padNodes = null;
      this.unlocked = false;
    }

    unlock() {
      if (this.unlocked) {
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return;
      }
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : this.volume;

        // Limiteur léger pour éviter tout clipping pendant les gros combos
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -12;
        comp.knee.value = 18;
        comp.ratio.value = 6;
        comp.attack.value = 0.005;
        comp.release.value = 0.14;

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = 0.34;
        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = 0.72;

        this.musicGain.connect(comp);
        this.sfxGain.connect(comp);
        comp.connect(this.master);
        this.master.connect(this.ctx.destination);

        this._buildNoiseBuffer();
        this._startAmbientPad();
        this.unlocked = true;
      } catch (e) {
        // Silencieux si le navigateur bloque Web Audio
      }
    }

    _buildNoiseBuffer() {
      const len = this.ctx.sampleRate * 0.6;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuf = buf;
    }

    _startAmbientPad() {
      if (!this.ctx) return;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 340;

      const padGain = this.ctx.createGain();
      padGain.gain.value = 0.18;

      const freqs = [73.42, 110.0, 146.83]; // D2, A2, D3
      const oscs = freqs.map((f, idx) => {
        const osc = this.ctx.createOscillator();
        osc.type = idx === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.value = f;
        osc.detune.value = (idx - 1) * 5;
        const g = this.ctx.createGain();
        g.gain.value = idx === 0 ? 0.3 : 0.45;
        osc.connect(g);
        g.connect(filter);
        osc.start();
        return osc;
      });

      filter.connect(padGain);
      padGain.connect(this.musicGain);
      this.padNodes = { oscs, filter, padGain };
    }

    setVolume(v) {
      this.volume = S.Math.clamp(v, 0, 1);
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
      }
    }

    setMuted(m) {
      this.muted = !!m;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
      }
    }

    setIntensity(target) {
      this.intensity = S.Math.clamp(target, 0, 1);
    }

    // Appelé chaque frame avec dt réel pour cadencer l'arpège et la percussion adaptatifs
    update(dt) {
      if (!this.unlocked || !this.ctx || this.ctx.state !== 'running') return;
      const t = this.ctx.currentTime;

      if (this.padNodes) {
        const cutoff = 260 + this.intensity * 620;
        this.padNodes.filter.frequency.setTargetAtTime(cutoff, t, 0.4);
        this.padNodes.padGain.gain.setTargetAtTime(0.14 + this.intensity * 0.14, t, 0.4);
      }

      const tempo = this.intensity > 0.75 ? 132 : (this.intensity > 0.25 ? 114 : 84);
      const stepDur = 60 / tempo / 2; // croches
      this.musicTimer += dt;
      if (this.musicTimer >= stepDur) {
        this.musicTimer -= stepDur;
        this._playMusicStep(this.step++, t);
      }
    }

    _playMusicStep(step, t) {
      // Harpe / kalimba douce sur les temps impairs
      if (this.intensity > 0.05 || step % 2 === 0) {
        const idx = ARP_PATTERN[step % ARP_PATTERN.length];
        const freq = SCALE_HZ[idx] * (this.intensity > 0.8 && step % 8 === 0 ? 0.5 : 1);
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        const g = this.ctx.createGain();
        const peak = 0.075 + this.intensity * 0.055;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(peak, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
        osc.connect(g);
        g.connect(this.musicGain);
        osc.start(t);
        osc.stop(t + 0.38);
      }

      // Basse pulsée en combat
      if (this.intensity > 0.3 && step % 4 === 0) {
        const bassHz = (Math.floor(step / 16) % 2 === 0) ? 73.42 : 65.41; // D2 / C2
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(bassHz * 1.05, t);
        osc.frequency.exponentialRampToValueAtTime(bassHz, t + 0.08);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.24 * this.intensity, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        osc.connect(g);
        g.connect(this.musicGain);
        osc.start(t);
        osc.stop(t + 0.3);
      }

      // Shaker rythmique discret dès que la tension monte
      if (this.intensity > 0.48 && this.noiseBuf && step % 2 === 1) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 5400;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.032 * this.intensity, t);
        g.gain.exponentialRampToValueAtTime(0.0008, t + 0.045);
        src.connect(hp);
        hp.connect(g);
        g.connect(this.musicGain);
        src.start(t);
        src.stop(t + 0.055);
      }
    }

    _noiseBurst(dur, freq, type, vol, q = 1.2) {
      if (!this.ctx || !this.noiseBuf) return;
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = this.ctx.createBiquadFilter();
      f.type = type;
      f.frequency.setValueAtTime(freq, t);
      f.Q.value = q;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(f);
      f.connect(g);
      g.connect(this.sfxGain);
      src.start(t);
      src.stop(t + dur + 0.02);
    }

    _tone(freqStart, freqEnd, dur, type, vol, delay = 0) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, t);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + dur);
      }
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    }

    play(name, param = 0) {
      if (!this.unlocked || !this.ctx || this.ctx.state !== 'running') return;
      const jitter = 0.92 + Math.random() * 0.16;

      switch (name) {
        case 'slash': {
          const pitch = param === 2 ? 0.78 : (param === 1 ? 1.05 : 1.0);
          this._noiseBurst(0.11, 1400 * pitch * jitter, 'bandpass', 0.24, 1.4);
          this._tone(420 * pitch * jitter, 140 * pitch, 0.09, 'triangle', 0.16);
          break;
        }
        case 'hit': {
          this._tone(160 * jitter, 58, 0.11, 'sawtooth', 0.22);
          this._noiseBurst(0.06, 900 * jitter, 'lowpass', 0.16);
          break;
        }
        case 'crit': {
          this._tone(240 * jitter, 70, 0.14, 'sawtooth', 0.26);
          this._tone(720 * jitter, 460, 0.16, 'triangle', 0.18);
          break;
        }
        case 'kill': {
          this._tone(280 * jitter, 64, 0.24, 'sawtooth', 0.22);
          this._tone(587 * jitter, 880 * jitter, 0.18, 'triangle', 0.13);
          this._noiseBurst(0.16, 1200, 'lowpass', 0.16);
          break;
        }
        case 'dash': {
          this._noiseBurst(0.15, 2200 * jitter, 'bandpass', 0.22, 0.9);
          this._tone(360, 120, 0.14, 'sine', 0.14);
          break;
        }
        case 'eclipse': {
          // Accord cristallin doré d'Éclipse Parfaite
          this._tone(587.33, 880, 0.32, 'triangle', 0.22);
          this._tone(880, 1174.66, 0.42, 'sine', 0.18, 0.03);
          this._tone(293.66, 587.33, 0.25, 'sine', 0.14);
          break;
        }
        case 'parry_swing': {
          this._tone(540 * jitter, 340, 0.09, 'triangle', 0.12);
          break;
        }
        case 'parry': {
          // Cloche de bronze / acier résonnante
          this._tone(1046.5 * jitter, 1020, 0.38, 'sine', 0.25);
          this._tone(1568 * jitter, 1520, 0.32, 'triangle', 0.16);
          this._tone(220, 90, 0.12, 'square', 0.14);
          break;
        }
        case 'parry_perfect': {
          this._tone(1174.66, 1174.66, 0.55, 'sine', 0.32);
          this._tone(1760, 1740, 0.48, 'triangle', 0.22, 0.02);
          this._tone(2349.3, 2320, 0.38, 'sine', 0.14, 0.04);
          this._tone(146.83, 62, 0.22, 'sawtooth', 0.24);
          break;
        }
        case 'burst': {
          // Éclat Solaire — grand accord montant
          this._noiseBurst(0.38, 1600, 'lowpass', 0.26);
          [293.66, 440, 587.33, 880].forEach((f, i) => {
            this._tone(f * 0.85, f * 1.12, 0.65, i % 2 === 0 ? 'triangle' : 'sine', 0.18, i * 0.035);
          });
          break;
        }
        case 'hurt': {
          this._tone(150, 48, 0.22, 'sawtooth', 0.28);
          this._noiseBurst(0.14, 650, 'lowpass', 0.24);
          break;
        }
        case 'shield_break': {
          this._tone(980, 320, 0.3, 'triangle', 0.24);
          this._noiseBurst(0.22, 3200, 'highpass', 0.2);
          break;
        }
        case 'ring': {
          // Sonnerie de téléphone, étouffée
          for (const t of [0, 0.09, 0.18, 0.27, 0.36, 0.45]) this._tone(t % 0.18 < 0.05 ? 1320 : 1060, t % 0.18 < 0.05 ? 1320 : 1060, 0.09, 'sine', 0.07, t);
          break;
        }
        case 'telegraph': {
          this._tone(420 * jitter, 660 * jitter, 0.16, 'sine', 0.09);
          break;
        }
        case 'wave_start': {
          this._tone(196, 293.66, 0.48, 'triangle', 0.2);
          this._tone(293.66, 440, 0.62, 'sine', 0.15, 0.14);
          break;
        }
        case 'boss_horn': {
          this._tone(73.42, 69, 1.1, 'sawtooth', 0.24);
          this._tone(146.83, 140, 1.0, 'triangle', 0.18);
          this._tone(220, 210, 0.85, 'sine', 0.12, 0.12);
          break;
        }
        case 'relic': {
          [440, 587.33, 880].forEach((f, i) => {
            this._tone(f, f, 0.42, 'triangle', 0.16, i * 0.08);
          });
          break;
        }
        case 'talent': {
          [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
            this._tone(f, f * 1.01, 0.36, 'sine', 0.13, i * 0.06);
          });
          break;
        }
        case 'power_start': {
          [220, 330, 440, 660, 880].forEach((f, i) => {
            this._tone(f, f * 1.04, 0.55, 'sawtooth', 0.11, i * 0.06);
          });
          break;
        }
        case 'power_end': {
          this._tone(660, 220, 0.45, 'triangle', 0.14);
          this._tone(880, 440, 0.35, 'sine', 0.09, 0.05);
          break;
        }
        case 'pickup': {
          [587.33, 880].forEach((f, i) => {
            this._tone(f, f * 1.02, 0.22, 'sine', 0.12, i * 0.05);
          });
          break;
        }
        case 'step': {
          this._noiseBurst(0.035, 620 * jitter, 'lowpass', 0.045);
          break;
        }
        case 'ui': {
          this._tone(680, 820, 0.06, 'sine', 0.08);
          break;
        }
        case 'victory': {
          [293.66, 369.99, 440, 587.33, 739.99, 880].forEach((f, i) => {
            this._tone(f, f, 0.85, 'triangle', 0.17, i * 0.09);
          });
          break;
        }
      }
    }
  }

  S.Audio = new AudioEngine();
})(typeof window !== 'undefined' ? window : globalThis);

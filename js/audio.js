// Процедурный Web Audio API синтезатор (синтвейв-музыка + сочные SFX без внешних файлов)
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.muted = localStorage.getItem('runi_muted') === '1';
    this.musicMode = 'none'; // 'none' | 'menu' | 'battle' | 'boss'
    this.step = 0;
    this.timer = null;
    this.noiseBuffer = null;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.musicGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();

    this.master.gain.value = this.muted ? 0 : 0.72;
    this.musicGain.gain.value = 0.24;
    this.sfxGain.gain.value = 0.55;

    this.musicGain.connect(this.master);
    this.sfxGain.connect(this.master);
    this.master.connect(this.ctx.destination);

    // Генерация буфера белого шума для перкуссии и глитчей
    const len = this.ctx.sampleRate * 0.6;
    this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  }

  toggleMute() {
    this.muted = !this.muted;
    localStorage.setItem('runi_muted', this.muted ? '1' : '0');
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.03);
    }
    return this.muted;
  }

  // ==================== ДИНАМИЧЕСКАЯ МУЗЫКА ====================
  setMusic(mode) {
    if (this.musicMode === mode) return;
    this.musicMode = mode;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (mode === 'none') return;

    const bpm = mode === 'boss' ? 140 : mode === 'battle' ? 124 : 92;
    const stepMs = (60 / bpm / 4) * 1000; // 16-е ноты
    this.step = 0;

    this.timer = setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
      this._playMusicStep(this.musicMode, this.step++);
    }, stepMs);
  }

  _midiToFreq(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  _playMusicStep(mode, step) {
    const t = this.ctx.currentTime + 0.02;
    const s16 = step % 16;
    const bar = Math.floor(step / 16) % 4;

    // Прогрессия аккордов (минорный кибер-синтвейв: Am - F - C - G / Em)
    const bassRoots = mode === 'boss'
      ? [45, 45, 43, 41] // A2 - A2 - G2 - F2 (напряжённый драйв)
      : [45, 41, 48, 43]; // A2 - F2 - C3 - G2

    const root = bassRoots[bar];

    if (mode === 'menu') {
      // Спокойный атмосферный арпеджио-пэд
      if (s16 % 4 === 0) {
        const arp = [0, 7, 12, 15][Math.floor(s16 / 4)];
        this._synthNote(this._midiToFreq(root + 12 + arp), t, 0.35, 'triangle', 0.14, this.musicGain);
      }
      if (s16 === 0) {
        this._synthNote(this._midiToFreq(root), t, 0.9, 'sine', 0.22, this.musicGain);
      }
      return;
    }

    // Драйвовый синтвейв для боя и босса
    // 1. Пульсирующий бас (8-е ноты)
    if (s16 % 2 === 0) {
      const oct = s16 % 4 === 2 ? 12 : 0;
      this._bassNote(this._midiToFreq(root + oct), t, 0.13, mode === 'boss' ? 0.3 : 0.24);
    }

    // 2. Бочка (Kick)
    if (s16 % 4 === 0 || (mode === 'boss' && s16 === 14)) {
      this._kick(t, mode === 'boss' ? 0.42 : 0.34);
    }

    // 3. Снэйр (Snare)
    if (s16 === 4 || s16 === 12) {
      this._snare(t, 0.22);
    }

    // 4. Хай-хэт
    if (s16 % 2 === 1) {
      this._hat(t, 0.06);
    }

    // 5. Неоновый лид-арпеджио
    const melodyPattern = mode === 'boss'
      ? [12, 15, 19, 15, 24, 19, 18, 15, 12, 15, 19, 22, 24, 22, 19, 15]
      : [12, -1, 15, 19, -1, 15, 12, 19, 24, -1, 19, 15, 17, -1, 15, 12];
    const offset = melodyPattern[s16];
    if (offset >= 0) {
      const type = mode === 'boss' ? 'sawtooth' : 'square';
      this._synthNote(this._midiToFreq(root + 12 + offset), t, 0.11, type, mode === 'boss' ? 0.11 : 0.08, this.musicGain, 1800);
    }
  }

  _synthNote(freq, t, dur, type, vol, dest, filterFreq = 2600) {
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, t);
    filter.frequency.exponentialRampToValueAtTime(320, t + dur);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _bassNote(freq, t, dur, vol) {
    this._synthNote(freq, t, dur, 'sawtooth', vol, this.musicGain, 680);
  }

  _kick(t, vol) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.11);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  _snare(t, vol) {
    if (!this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    src.start(t);
    src.stop(t + 0.12);
  }

  _hat(t, vol) {
    if (!this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 6500;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    src.start(t);
    src.stop(t + 0.04);
  }

  // ==================== ЗВУКОВЫЕ ЭФФЕКТЫ (SFX) ====================
  shoot() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const base = 660 + Math.random() * 110;
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(210, t + 0.08);
    gain.gain.setValueAtTime(0.16, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.09);
  }

  hit(isCrit = false) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = isCrit ? 'sawtooth' : 'square';
    osc.frequency.setValueAtTime(isCrit ? 880 : 280, t);
    osc.frequency.exponentialRampToValueAtTime(isCrit ? 1320 : 95, t + 0.07);
    gain.gain.setValueAtTime(isCrit ? 0.22 : 0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.09);
  }

  kill() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, t);
    osc.frequency.exponentialRampToValueAtTime(62, t + 0.16);
    gain.gain.setValueAtTime(0.24, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  playerHit() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.linearRampToValueAtTime(48, t + 0.22);
    gain.gain.setValueAtTime(0.36, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  // CTRL+X — резкий кибер-срез
  dash() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(3200, t);
      filter.frequency.exponentialRampToValueAtTime(520, t + 0.18);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.35, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      src.start(t);
      src.stop(t + 0.2);
    }
    this._synthNote(920, t, 0.12, 'triangle', 0.22, this.sfxGain);
  }

  // CTRL+C/V — появление голограммы
  clone() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this._synthNote(f, t + i * 0.04, 0.16, 'sine', 0.2, this.sfxGain);
    });
  }

  // CTRL+Z — культовый звук обратной перемотки плёнки!
  rewind() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(1280, t + 0.24);
    osc.frequency.exponentialRampToValueAtTime(640, t + 0.34);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, t);

    gain.gain.setValueAtTime(0.02, t);
    gain.gain.linearRampToValueAtTime(0.34, t + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.37);
  }

  aiAlert() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this._synthNote(840, t, 0.09, 'square', 0.18, this.sfxGain);
    this._synthNote(620, t + 0.11, 0.12, 'square', 0.18, this.sfxGain);
  }

  promptPick() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    [440, 554.37, 659.25, 880].forEach((f, i) => {
      this._synthNote(f, t + i * 0.05, 0.2, 'triangle', 0.22, this.sfxGain);
    });
  }

  bossPhase() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.55);
    gain.gain.setValueAtTime(0.4, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.58);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.6);
  }

  achievement() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    [587.33, 739.99, 880, 1174.66].forEach((f, i) => {
      this._synthNote(f, t + i * 0.065, 0.26, 'triangle', 0.24, this.sfxGain);
    });
  }

  victory() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      this._synthNote(f, t + i * 0.09, 0.36, 'triangle', 0.26, this.sfxGain);
    });
  }
}

window.SFX = new SoundEngine();
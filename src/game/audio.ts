export class RallyAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private splashFilter: BiquadFilterNode | null = null;
  private splashGain: GainNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private screechGain: GainNode | null = null;
  private nitroGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private voiceEnabled = true;
  private lastVoiceTs = 0;
  private initialized = false;
  private lastGear = 1;

  public unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.48;
      this.masterGain.connect(this.ctx.destination);

      // Realistic 3-oscillator 4-stroke motorcycle exhaust stack
      this.engineOsc1 = this.ctx.createOscillator();
      this.engineOsc2 = this.ctx.createOscillator();
      this.engineSubOsc = this.ctx.createOscillator();
      this.engineOsc1.type = 'sawtooth';
      this.engineOsc2.type = 'triangle';
      this.engineSubOsc.type = 'square';
      this.engineOsc1.frequency.value = 54;
      this.engineOsc2.frequency.value = 108;
      this.engineSubOsc.frequency.value = 27;

      const subGain = this.ctx.createGain();
      subGain.gain.value = 0.28;

      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 340;
      this.engineFilter.Q.value = 3.2;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;

      this.engineOsc1.connect(this.engineFilter);
      this.engineOsc2.connect(this.engineFilter);
      this.engineSubOsc.connect(subGain);
      subGain.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.masterGain);

      this.engineOsc1.start();
      this.engineOsc2.start();
      this.engineSubOsc.start();

      // Shared white noise buffer for wind, rain, tire screech & nitro
      const bufferSize = this.ctx.sampleRate * 2;
      const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = noiseBuffer;

      // Mountain wind gusts
      const windSource = this.ctx.createBufferSource();
      windSource.buffer = noiseBuffer;
      windSource.loop = true;
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 420;
      this.windFilter.Q.value = 1.15;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0;
      windSource.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.masterGain);
      windSource.start();

      // Ambient monsoon rain hiss
      const rainSource = this.ctx.createBufferSource();
      rainSource.buffer = noiseBuffer;
      rainSource.loop = true;
      const rainFilter = this.ctx.createBiquadFilter();
      rainFilter.type = 'highpass';
      rainFilter.frequency.value = 1800;
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0;
      rainSource.connect(rainFilter);
      rainFilter.connect(this.rainGain);
      this.rainGain.connect(this.masterGain);
      rainSource.start();

      // Wet tire water-splash / rooster-tail hiss modulated by speed in rain
      const splashSource = this.ctx.createBufferSource();
      splashSource.buffer = noiseBuffer;
      splashSource.loop = true;
      this.splashFilter = this.ctx.createBiquadFilter();
      this.splashFilter.type = 'bandpass';
      this.splashFilter.frequency.value = 1050;
      this.splashFilter.Q.value = 0.72;
      this.splashGain = this.ctx.createGain();
      this.splashGain.gain.value = 0;
      splashSource.connect(this.splashFilter);
      this.splashFilter.connect(this.splashGain);
      this.splashGain.connect(this.masterGain);
      splashSource.start();

      // Tire drift / hard braking screech
      const screechSource = this.ctx.createBufferSource();
      screechSource.buffer = noiseBuffer;
      screechSource.loop = true;
      this.screechFilter = this.ctx.createBiquadFilter();
      this.screechFilter.type = 'bandpass';
      this.screechFilter.frequency.value = 1520;
      this.screechFilter.Q.value = 7.5;
      this.screechGain = this.ctx.createGain();
      this.screechGain.gain.value = 0;
      screechSource.connect(this.screechFilter);
      this.screechFilter.connect(this.screechGain);
      this.screechGain.connect(this.masterGain);
      screechSource.start();

      // Nitro whoosh
      const nitroSource = this.ctx.createBufferSource();
      nitroSource.buffer = noiseBuffer;
      nitroSource.loop = true;
      const nitroFilter = this.ctx.createBiquadFilter();
      nitroFilter.type = 'bandpass';
      nitroFilter.frequency.value = 980;
      nitroFilter.Q.value = 1.6;
      this.nitroGain = this.ctx.createGain();
      this.nitroGain.gain.value = 0;
      nitroSource.connect(nitroFilter);
      nitroFilter.connect(this.nitroGain);
      this.nitroGain.connect(this.masterGain);
      nitroSource.start();

      this.initialized = true;
    } catch {
      // Ignore Web Audio errors on restricted devices
    }
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (muted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.48, this.ctx.currentTime, 0.04);
    }
  }

  public setVoiceEnabled(enabled: boolean) {
    this.voiceEnabled = enabled;
    if (!enabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  public isVoiceEnabled() {
    return this.voiceEnabled;
  }

  /** Spoken race commentary & Nepali co-driver callouts via Web Speech API (zero external MP3/404s) */
  public speak(text: string, minGapMs = 3400, rate = 1.04) {
    if (this.muted || !this.voiceEnabled || typeof window === 'undefined') return;
    if (!('speechSynthesis' in window)) return;
    const now = performance.now();
    if (now - this.lastVoiceTs < minGapMs) return;
    this.lastVoiceTs = now;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = rate;
      utter.pitch = 1.0;
      utter.volume = 0.85;
      const voices = window.speechSynthesis.getVoices();
      const preferred =
        voices.find((v) => /en-IN|en-GB|hi-IN|ne-NP/i.test(v.lang)) ??
        voices.find((v) => /^en/i.test(v.lang));
      if (preferred) utter.voice = preferred;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore speech synthesis errors on restricted browsers
    }
  }

  /** Subtle crowd cheer & mountain whistle sting when passing spectators or landmarks */
  public playCrowdCheer() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(920, t);
    bp.frequency.linearRampToValueAtTime(1450, t + 0.45);
    bp.frequency.linearRampToValueAtTime(840, t + 1.05);
    bp.Q.value = 1.2;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.11, t + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 1.15);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain);
    src.start(t);
    src.stop(t + 1.2);
  }

  public isMuted() {
    return this.muted;
  }

  public updateEngine(
    speedRatio: number,
    gear: number,
    active: boolean,
    boosting: boolean,
    windKmh: number,
    screechLevel = 0,
    rainLevel = 0,
    splashLevel = 0,
    altitudeM = 1400,
    timeScale = 1
  ) {
    if (
      !this.initialized ||
      !this.ctx ||
      !this.engineGain ||
      !this.engineOsc1 ||
      !this.engineOsc2 ||
      !this.engineSubOsc ||
      !this.engineFilter ||
      !this.windGain ||
      !this.windFilter ||
      !this.nitroGain ||
      !this.screechGain ||
      !this.rainGain ||
      !this.splashGain ||
      !this.splashFilter
    ) {
      return;
    }
    const t = this.ctx.currentTime;
    const altWindBoost = Math.min(0.45, Math.max(0, (altitudeM - 1200) / 4500));
    const gustWave = 0.72 + Math.sin(t * 0.68) * 0.22 + Math.sin(t * 1.77) * 0.14;

    if (!active) {
      this.engineGain.gain.setTargetAtTime(0, t, 0.12);
      this.windGain.gain.setTargetAtTime(Math.min(0.08, (windKmh / 60 + altWindBoost) * 0.05 * gustWave), t, 0.25);
      this.nitroGain.gain.setTargetAtTime(0, t, 0.08);
      this.screechGain.gain.setTargetAtTime(0, t, 0.05);
      this.splashGain.gain.setTargetAtTime(0, t, 0.08);
      this.rainGain.gain.setTargetAtTime(rainLevel * 0.065, t, 0.25);
      this.lastGear = gear;
      return;
    }

    if (gear !== this.lastGear && speedRatio > 0.1) {
      this.playExhaustPop(gear > this.lastGear);
      this.lastGear = gear;
    }

    const pitchScale = Math.max(0.38, Math.min(1.25, timeScale));
    const gearPitch = 1 + (gear - 1) * 0.14;
    const baseFreq =
      (46 + speedRatio * 142 * (0.72 + gearPitch * 0.25)) *
      (boosting ? 1.18 : 1) *
      pitchScale;
    this.engineOsc1.frequency.setTargetAtTime(baseFreq, t, 0.035);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.98, t, 0.035);
    this.engineOsc3FreqSafe(baseFreq * 0.5, t);
    this.engineFilter.frequency.setTargetAtTime(
      (240 + speedRatio * 1240 + (boosting ? 520 : 0)) * (0.55 + pitchScale * 0.45),
      t,
      0.045
    );
    this.engineGain.gain.setTargetAtTime(
      (0.09 + speedRatio * 0.13) * (pitchScale < 0.7 ? 0.8 : 1),
      t,
      0.055
    );

    const windFactor = Math.min(1.25, (speedRatio * 0.8 + windKmh / 55 + altWindBoost) * gustWave);
    this.windFilter.frequency.setTargetAtTime((240 + windFactor * 940) * pitchScale, t, 0.12);
    this.windGain.gain.setTargetAtTime(Math.min(0.2, windFactor * 0.15), t, 0.12);

    this.rainGain.gain.setTargetAtTime(Math.min(0.12, rainLevel * 0.105), t, 0.22);
    this.splashFilter.frequency.setTargetAtTime((750 + speedRatio * 950) * pitchScale, t, 0.06);
    this.splashGain.gain.setTargetAtTime(Math.min(0.16, splashLevel * 0.155), t, 0.06);
    this.screechFilter?.frequency.setTargetAtTime(1520 * pitchScale, t, 0.04);
    this.screechGain.gain.setTargetAtTime(Math.min(0.11, screechLevel * 0.11), t, 0.04);
    this.nitroGain.gain.setTargetAtTime(boosting ? 0.22 : 0, t, 0.04);
  }

  private engineOsc3FreqSafe(freq: number, t: number) {
    this.engineSubOsc?.frequency.setTargetAtTime(freq, t, 0.04);
  }

  /** Twin-stage turbocharger turbine spool-up whine */
  public playTurboSpool() {
    this.unlock();
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(2480, t + 0.42);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.09, t + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.52);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.54);

    if (this.noiseBuffer) {
      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(640, t);
      bp.frequency.exponentialRampToValueAtTime(2900, t + 0.36);
      bp.Q.value = 1.9;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.001, t);
      nGain.gain.linearRampToValueAtTime(0.16, t + 0.08);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      nSrc.connect(bp);
      bp.connect(nGain);
      nGain.connect(this.masterGain);
      nSrc.start(t);
      nSrc.stop(t + 0.44);
    }
  }

  /** Pneumatic turbo blow-off valve flutter on boost release */
  public playBlowOff() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted || !this.noiseBuffer) {
      return;
    }
    const t = this.ctx.currentTime;
    const pulses = [0, 0.06, 0.12];
    pulses.forEach((offset, idx) => {
      if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(2600 - idx * 380, t + offset);
      hp.Q.value = 2.6;
      const g = this.ctx.createGain();
      const peak = 0.13 / (idx + 1);
      g.gain.setValueAtTime(0.001, t + offset);
      g.gain.linearRampToValueAtTime(peak, t + offset + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.055);
      src.connect(hp);
      hp.connect(g);
      g.connect(this.masterGain);
      src.start(t + offset);
      src.stop(t + offset + 0.06);
    });
  }

  private playExhaustPop(upshift: boolean) {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(upshift ? 95 : 145, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.09);
    gain.gain.setValueAtTime(upshift ? 0.14 : 0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.11);
  }

  /** Dual-tone Nepali highway motorcycle horn (E key) */
  public playHorn() {
    this.unlock();
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    [392, 494].forEach((freq) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      filter.type = 'bandpass';
      filter.frequency.value = freq * 2.1;
      filter.Q.value = 1.8;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.02);
      gain.gain.setValueAtTime(0.13, t + 0.22);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.31);
    });
  }

  public playThunder() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    // Deep sub-bass lightning crack
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(64, t);
    osc.frequency.exponentialRampToValueAtTime(22, t + 1.8);
    oscGain.gain.setValueAtTime(0.001, t);
    oscGain.gain.linearRampToValueAtTime(0.24, t + 0.09);
    oscGain.gain.exponentialRampToValueAtTime(0.001, t + 2.0);
    osc.connect(oscGain);
    oscGain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 2.05);

    // Layered rolling valley thunderclap noise tail
    if (this.noiseBuffer) {
      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(480, t);
      lp.frequency.exponentialRampToValueAtTime(95, t + 2.6);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.001, t);
      nGain.gain.linearRampToValueAtTime(0.28, t + 0.12);
      nGain.gain.exponentialRampToValueAtTime(0.14, t + 0.75);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 2.65);
      nSrc.connect(lp);
      lp.connect(nGain);
      nGain.connect(this.masterGain);
      nSrc.start(t);
      nSrc.stop(t + 2.7);
    }
  }

  public playCountdown(go: boolean) {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = go ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(go ? 784 : 440, t);
    if (go) {
      osc.frequency.exponentialRampToValueAtTime(1046.5, t + 0.18);
    }
    gain.gain.setValueAtTime(0.28, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + (go ? 0.42 : 0.22));
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.45);
  }

  public playImpact(intensity = 0.7) {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(135, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.22);
    gain.gain.setValueAtTime(0.28 * Math.min(1, intensity), t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  public playBoostPad() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, t);
    osc.frequency.exponentialRampToValueAtTime(880, t + 0.26);
    gain.gain.setValueAtTime(0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.34);
  }

  public playSectorChime(ahead: boolean) {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = ahead ? [587.33, 880] : [440, 392];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + idx * 0.08);
      gain.gain.setValueAtTime(0.14, t + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.08 + 0.28);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t + idx * 0.08);
      osc.stop(t + idx * 0.08 + 0.3);
    });
  }

  public playLapChime() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const freqs = [528, 792, 1056];
    freqs.forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.14 / (i + 1), t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.85 + i * 0.15);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 1.15);
    });
  }

  public playFinishFanfare(won: boolean) {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = won ? [523.25, 659.25, 783.99, 1046.5] : [392, 440, 523.25];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const start = t + idx * 0.11;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.18, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.65);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.7);
    });
  }

  public playCoinPickup(combo = 1) {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const base = Math.min(1800, 880 + Math.min(combo, 12) * 58);
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.setValueAtTime(base * 1.498, t + 0.048);
    osc2.frequency.setValueAtTime(base * 2, t);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.14, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc2.start(t);
    osc.stop(t + 0.22);
    osc2.stop(t + 0.22);
  }

  public playMissionComplete() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = [587.33, 739.99, 880, 1174.66];
    notes.forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const st = t + i * 0.075;
      osc.frequency.setValueAtTime(f, st);
      gain.gain.setValueAtTime(0.18, st);
      gain.gain.exponentialRampToValueAtTime(0.001, st + 0.45);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(st);
      osc.stop(st + 0.48);
    });
  }

  public dispose() {
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      this.engineSubOsc?.stop();
      this.ctx?.close();
    } catch {
      // Ignore cleanup issues
    }
    this.initialized = false;
  }
}

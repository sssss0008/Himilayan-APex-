import type { VehicleClass } from '../data/nepalCities';

export type MusicTrack =
  | 'off'
  | 'bansuri'
  | 'selo'
  | 'dhime'
  | 'tharu'
  | 'sherpa'
  | 'dohori'
  | 'thamel';

function makeDriveCurve(amount: number) {
  const n = 256;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}

export class RallyAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private jetFilter: BiquadFilterNode | null = null;
  private jetGain: GainNode | null = null;
  private turbineOsc: OscillatorNode | null = null;
  private turbineGain: GainNode | null = null;
  private rotorFilter: BiquadFilterNode | null = null;
  private rotorGain: GainNode | null = null;
  private rotorLfo: OscillatorNode | null = null;
  private rotorLfoGain: GainNode | null = null;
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
  private voiceLang: 'en' | 'ne' | 'both' | 'off' = 'both';
  private lastVoiceTs = 0;
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private initialized = false;
  private lastGear = 1;
  private lastVehicleClass: VehicleClass = 'bike';
  private musicTrack: MusicTrack = 'off';
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicGain: GainNode | null = null;
  private lastBirdTs = 0;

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

      // Multi-oscillator piston/exhaust stack (dynamically shaped per vehicle class)
      this.engineOsc1 = this.ctx.createOscillator();
      this.engineOsc2 = this.ctx.createOscillator();
      this.engineSubOsc = this.ctx.createOscillator();
      this.engineOsc1.type = 'sawtooth';
      this.engineOsc2.type = 'triangle';
      this.engineSubOsc.type = 'triangle';
      this.engineOsc1.frequency.value = 54;
      this.engineOsc2.frequency.value = 108;
      this.engineSubOsc.frequency.value = 27;

      const subGain = this.ctx.createGain();
      subGain.gain.value = 0.34;

      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 340;
      this.engineFilter.Q.value = 2.6;

      // Subtle exhaust harmonic saturation so engines sound punchy & mechanical instead of raw synths
      const exhaustDrive = this.ctx.createWaveShaper();
      exhaustDrive.curve = makeDriveCurve(14);
      exhaustDrive.oversample = '2x';

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;

      this.engineOsc1.connect(exhaustDrive);
      this.engineOsc2.connect(exhaustDrive);
      this.engineSubOsc.connect(subGain);
      subGain.connect(this.engineFilter);
      exhaustDrive.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.masterGain);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.24;
      this.musicGain.connect(this.masterGain);

      this.engineOsc1.start();
      this.engineOsc2.start();
      this.engineSubOsc.start();

      // Shared white noise buffer for wind, rain, tire screech, jet roar, rotor thump & nitro
      const bufferSize = this.ctx.sampleRate * 2;
      const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = noiseBuffer;

      // Turbojet / Afterburner roaring air-rush stack (F-16 Viper & Twin Otter airframe)
      const jetSource = this.ctx.createBufferSource();
      jetSource.buffer = noiseBuffer;
      jetSource.loop = true;
      this.jetFilter = this.ctx.createBiquadFilter();
      this.jetFilter.type = 'bandpass';
      this.jetFilter.frequency.value = 460;
      this.jetFilter.Q.value = 0.65;
      this.jetGain = this.ctx.createGain();
      this.jetGain.gain.value = 0;
      jetSource.connect(this.jetFilter);
      this.jetFilter.connect(this.jetGain);
      this.jetGain.connect(this.masterGain);
      jetSource.start();

      // High-pitched jet compressor / helicopter turbine whine
      this.turbineOsc = this.ctx.createOscillator();
      this.turbineOsc.type = 'sine';
      this.turbineOsc.frequency.value = 980;
      this.turbineGain = this.ctx.createGain();
      this.turbineGain.gain.value = 0;
      this.turbineOsc.connect(this.turbineGain);
      this.turbineGain.connect(this.masterGain);
      this.turbineOsc.start();

      // Helicopter main-rotor & turboprop rhythmic blade-slap pulse (lowpass noise modulated by LFO)
      const rotorSource = this.ctx.createBufferSource();
      rotorSource.buffer = noiseBuffer;
      rotorSource.loop = true;
      this.rotorFilter = this.ctx.createBiquadFilter();
      this.rotorFilter.type = 'lowpass';
      this.rotorFilter.frequency.value = 185;
      this.rotorFilter.Q.value = 2.1;
      this.rotorGain = this.ctx.createGain();
      this.rotorGain.gain.value = 0;
      const rotorModGain = this.ctx.createGain();
      rotorModGain.gain.value = 0.55;
      this.rotorLfo = this.ctx.createOscillator();
      this.rotorLfo.type = 'sine';
      this.rotorLfo.frequency.value = 13;
      this.rotorLfoGain = this.ctx.createGain();
      this.rotorLfoGain.gain.value = 0.45;
      this.rotorLfo.connect(this.rotorLfoGain);
      this.rotorLfoGain.connect(rotorModGain.gain);
      rotorSource.connect(this.rotorFilter);
      this.rotorFilter.connect(rotorModGain);
      rotorModGain.connect(this.rotorGain);
      this.rotorGain.connect(this.masterGain);
      rotorSource.start();
      this.rotorLfo.start();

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

      // Procedural Nepal Police patrol siren (two-tone wail when Wanted Level >= 1)
      this.sirenOsc = this.ctx.createOscillator();
      this.sirenOsc.type = 'triangle';
      this.sirenOsc.frequency.value = 660;
      this.sirenGain = this.ctx.createGain();
      this.sirenGain.gain.value = 0;
      this.sirenOsc.connect(this.sirenGain);
      this.sirenGain.connect(this.masterGain);
      this.sirenOsc.start();

      this.initialized = true;
      if (this.musicTrack !== 'off') {
        this.startMusicLoop();
      }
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
    if (!enabled) this.voiceLang = 'off';
    else if (this.voiceLang === 'off') this.voiceLang = 'both';
    if (!enabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  public setVoiceLang(lang: 'en' | 'ne' | 'both' | 'off') {
    this.voiceLang = lang;
    this.voiceEnabled = lang !== 'off';
    if (lang === 'off' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  public getVoiceLang() {
    return this.voiceLang;
  }

  public isVoiceEnabled() {
    return this.voiceEnabled && this.voiceLang !== 'off';
  }

  private speakSingle(text: string, langPref: 'en' | 'ne', rate: number, cancelFirst: boolean) {
    if (this.muted || !this.voiceEnabled || this.voiceLang === 'off' || typeof window === 'undefined') return;
    if (!('speechSynthesis' in window)) return;
    try {
      if (cancelFirst) window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = langPref === 'ne' ? Math.max(0.9, rate * 0.94) : rate;
      utter.pitch = 1.0;
      utter.volume = 0.88;
      utter.lang = langPref === 'ne' ? 'ne-NP' : 'en-IN';
      const voices = window.speechSynthesis.getVoices();
      const preferred =
        langPref === 'ne'
          ? voices.find((v) => /^ne/i.test(v.lang)) ??
            voices.find((v) => /^hi/i.test(v.lang)) ??
            voices.find((v) => /en-IN/i.test(v.lang)) ??
            voices.find((v) => /^en/i.test(v.lang))
          : voices.find((v) => /en-IN|en-GB/i.test(v.lang)) ??
            voices.find((v) => /^en/i.test(v.lang));
      if (preferred) utter.voice = preferred;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore speech synthesis errors on restricted browsers
    }
  }

  /** Spoken race commentary & Nepali co-driver callouts via Web Speech API (zero external MP3/404s) */
  public speak(text: string, minGapMs = 3400, rate = 1.04) {
    this.speakBilingual(text, '', minGapMs, rate);
  }

  /** Bilingual Nepali + English voice commentary respecting player's selected voice language */
  public speakBilingual(enText: string, neText: string, minGapMs = 3400, rate = 1.04) {
    if (this.muted || !this.voiceEnabled || this.voiceLang === 'off' || typeof window === 'undefined') return;
    if (!('speechSynthesis' in window)) return;
    const now = performance.now();
    if (now - this.lastVoiceTs < minGapMs) return;
    this.lastVoiceTs = now;
    if (this.voiceLang === 'ne') {
      this.speakSingle(neText || enText, 'ne', rate, true);
    } else if (this.voiceLang === 'en') {
      this.speakSingle(enText || neText, 'en', rate, true);
    } else {
      // 'both': speak Nepali naturally followed immediately by English
      if (neText) {
        this.speakSingle(neText, 'ne', rate, true);
        if (enText) this.speakSingle(enText, 'en', rate, false);
      } else {
        this.speakSingle(enText, 'en', rate, true);
      }
    }
  }

  /** Two-tone oscillating Nepal Police cruiser siren when chasing wanted player */
  public updateSiren(active: boolean, timeSec: number) {
    if (!this.initialized || !this.ctx || !this.sirenOsc || !this.sirenGain) return;
    const t = this.ctx.currentTime;
    if (!active || this.muted) {
      this.sirenGain.gain.setTargetAtTime(0, t, 0.12);
      return;
    }
    const wail = Math.sin(timeSec * 5.2) * 0.5 + 0.5;
    this.sirenOsc.frequency.setTargetAtTime(590 + wail * 390, t, 0.05);
    this.sirenGain.gain.setTargetAtTime(0.065, t, 0.08);
  }

  /** Sharp Nepal Traffic Police whistle burst on red-light or speed infractions */
  public playWhistle() {
    this.unlock();
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2620, t);
    lfo.type = 'sine';
    lfo.frequency.value = 34;
    lfoGain.gain.value = 140;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.14, t + 0.03);
    gain.gain.setValueAtTime(0.12, t + 0.34);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.44);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    lfo.start(t);
    osc.stop(t + 0.46);
    lfo.stop(t + 0.46);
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
    timeScale = 1,
    vehicleClass: VehicleClass = 'bike',
    isElectric = false
  ) {
    if (
      !this.initialized ||
      !this.ctx ||
      !this.engineGain ||
      !this.engineOsc1 ||
      !this.engineOsc2 ||
      !this.engineSubOsc ||
      !this.engineFilter ||
      !this.jetFilter ||
      !this.jetGain ||
      !this.turbineOsc ||
      !this.turbineGain ||
      !this.rotorFilter ||
      !this.rotorGain ||
      !this.rotorLfo ||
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
      this.jetGain.gain.setTargetAtTime(0, t, 0.12);
      this.turbineGain.gain.setTargetAtTime(0, t, 0.12);
      this.rotorGain.gain.setTargetAtTime(0, t, 0.12);
      this.windGain.gain.setTargetAtTime(Math.min(0.08, (windKmh / 60 + altWindBoost) * 0.05 * gustWave), t, 0.25);
      this.nitroGain.gain.setTargetAtTime(0, t, 0.08);
      this.screechGain.gain.setTargetAtTime(0, t, 0.05);
      this.splashGain.gain.setTargetAtTime(0, t, 0.08);
      this.rainGain.gain.setTargetAtTime(rainLevel * 0.065, t, 0.25);
      this.lastGear = gear;
      return;
    }

    const isAir = vehicleClass === 'plane' || vehicleClass === 'heli' || vehicleClass === 'jet';
    if (!isAir && !isElectric && gear !== this.lastGear && speedRatio > 0.1 && vehicleClass === this.lastVehicleClass) {
      this.playExhaustPop(gear > this.lastGear);
    }
    this.lastGear = gear;
    this.lastVehicleClass = vehicleClass;

    const pitchScale = Math.max(0.38, Math.min(1.25, timeScale));
    const gearPitch = 1 + (gear - 1) * 0.14;

    if (vehicleClass === 'jet') {
      // Roaring F-16 Turbojet: powerful swept bandpass roar + supersonic turbine whine + sub rumble
      this.engineOsc1.type = 'triangle';
      this.engineOsc2.type = 'sine';
      this.engineSubOsc.type = 'triangle';
      this.engineOsc1.frequency.setTargetAtTime((82 + speedRatio * 105) * pitchScale, t, 0.06);
      this.engineOsc2.frequency.setTargetAtTime((164 + speedRatio * 210) * pitchScale, t, 0.06);
      this.engineOsc3FreqSafe((42 + speedRatio * 48) * pitchScale, t);
      this.engineFilter.frequency.setTargetAtTime((220 + speedRatio * 480 + (boosting ? 340 : 0)) * pitchScale, t, 0.08);
      this.engineGain.gain.setTargetAtTime(0.055 + speedRatio * 0.055, t, 0.08);

      this.jetFilter.frequency.setTargetAtTime((480 + speedRatio * 960 + (boosting ? 680 : 0)) * pitchScale, t, 0.07);
      this.jetFilter.Q.setTargetAtTime(boosting ? 0.55 : 0.72, t, 0.08);
      this.jetGain.gain.setTargetAtTime(0.16 + speedRatio * 0.16 + (boosting ? 0.14 : 0), t, 0.08);

      this.turbineOsc.frequency.setTargetAtTime((1050 + speedRatio * 1350 + (boosting ? 520 : 0)) * pitchScale, t, 0.06);
      this.turbineGain.gain.setTargetAtTime(0.04 + speedRatio * 0.055, t, 0.07);

      this.rotorGain.gain.setTargetAtTime(0, t, 0.1);
    } else if (vehicleClass === 'heli') {
      // Authentic Alpine Helicopter: deep rhythmic main-rotor blade slap + turbine shaft whine
      this.engineGain.gain.setTargetAtTime(0.025 + speedRatio * 0.02, t, 0.09);
      this.engineOsc1.type = 'triangle';
      this.engineOsc1.frequency.setTargetAtTime((44 + speedRatio * 18) * pitchScale, t, 0.08);
      this.engineOsc3FreqSafe(28 * pitchScale, t);

      this.rotorLfo.frequency.setTargetAtTime((9.5 + speedRatio * 7.2 + (boosting ? 2.5 : 0)) * pitchScale, t, 0.08);
      this.rotorFilter.frequency.setTargetAtTime((140 + speedRatio * 160 + (boosting ? 90 : 0)) * pitchScale, t, 0.08);
      this.rotorGain.gain.setTargetAtTime(0.28 + speedRatio * 0.18, t, 0.08);

      this.turbineOsc.frequency.setTargetAtTime((760 + speedRatio * 480) * pitchScale, t, 0.09);
      this.turbineGain.gain.setTargetAtTime(0.032 + speedRatio * 0.035, t, 0.09);

      this.jetFilter.frequency.setTargetAtTime((320 + speedRatio * 280) * pitchScale, t, 0.1);
      this.jetGain.gain.setTargetAtTime(0.04 + speedRatio * 0.06, t, 0.09);
    } else if (vehicleClass === 'plane') {
      // Twin Otter Turboprop: smooth prop beat pulse + warm dual-turbine hum + rushing airflow
      this.engineOsc1.type = 'sawtooth';
      this.engineOsc2.type = 'triangle';
      const propFreq = (68 + speedRatio * 76) * (boosting ? 1.1 : 1) * pitchScale;
      this.engineOsc1.frequency.setTargetAtTime(propFreq, t, 0.06);
      this.engineOsc2.frequency.setTargetAtTime(propFreq * 1.498, t, 0.06);
      this.engineOsc3FreqSafe(propFreq * 0.5, t);
      this.engineFilter.frequency.setTargetAtTime((240 + speedRatio * 440) * pitchScale, t, 0.08);
      this.engineGain.gain.setTargetAtTime(0.085 + speedRatio * 0.06, t, 0.08);

      this.rotorLfo.frequency.setTargetAtTime((18 + speedRatio * 14) * pitchScale, t, 0.08);
      this.rotorFilter.frequency.setTargetAtTime((260 + speedRatio * 240) * pitchScale, t, 0.08);
      this.rotorGain.gain.setTargetAtTime(0.16 + speedRatio * 0.1, t, 0.08);

      this.jetFilter.frequency.setTargetAtTime((380 + speedRatio * 540) * pitchScale, t, 0.09);
      this.jetGain.gain.setTargetAtTime(0.06 + speedRatio * 0.1, t, 0.08);

      this.turbineOsc.frequency.setTargetAtTime((620 + speedRatio * 480) * pitchScale, t, 0.08);
      this.turbineGain.gain.setTargetAtTime(0.025 + speedRatio * 0.028, t, 0.09);
    } else if (isElectric) {
      // Quiet futuristic Sajha EV electric motor whine + smooth low hum
      this.engineOsc1.type = 'sine';
      this.engineOsc2.type = 'triangle';
      this.engineOsc1.frequency.setTargetAtTime((110 + speedRatio * 260) * pitchScale, t, 0.05);
      this.engineOsc2.frequency.setTargetAtTime((220 + speedRatio * 540) * pitchScale, t, 0.05);
      this.engineOsc3FreqSafe((55 + speedRatio * 40) * pitchScale, t);
      this.engineFilter.frequency.setTargetAtTime((480 + speedRatio * 1400) * pitchScale, t, 0.06);
      this.engineGain.gain.setTargetAtTime(0.032 + speedRatio * 0.048, t, 0.07);
      this.jetGain.gain.setTargetAtTime(0, t, 0.1);
      this.rotorGain.gain.setTargetAtTime(0, t, 0.1);
      this.turbineOsc.frequency.setTargetAtTime((420 + speedRatio * 1080) * pitchScale, t, 0.06);
      this.turbineGain.gain.setTargetAtTime(0.015 + speedRatio * 0.038, t, 0.08);
    } else if (vehicleClass === 'truck' || vehicleClass === 'bus' || vehicleClass === 'suv') {
      // Deep low-RPM diesel growl + subtle turbo whistle
      this.engineOsc1.type = 'sawtooth';
      this.engineOsc2.type = 'triangle';
      this.engineSubOsc.type = 'triangle';
      const dieselMult = vehicleClass === 'bus' ? 0.56 : vehicleClass === 'truck' ? 0.62 : 0.72;
      const baseFreq =
        (34 + speedRatio * 68 * (0.72 + gearPitch * 0.2)) *
        dieselMult *
        (boosting ? 1.12 : 1) *
        pitchScale;
      this.engineOsc1.frequency.setTargetAtTime(baseFreq, t, 0.055);
      this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.5, t, 0.055);
      this.engineOsc3FreqSafe(baseFreq * 0.5, t);
      this.engineFilter.frequency.setTargetAtTime(
        (170 + speedRatio * 540 + (boosting ? 260 : 0)) * (0.65 + pitchScale * 0.35),
        t,
        0.06
      );
      this.engineGain.gain.setTargetAtTime(0.12 + speedRatio * 0.11, t, 0.06);
      this.turbineOsc.frequency.setTargetAtTime((920 + speedRatio * 1120) * pitchScale, t, 0.08);
      this.turbineGain.gain.setTargetAtTime(speedRatio > 0.25 ? (speedRatio - 0.25) * 0.025 : 0, t, 0.09);
      this.jetGain.gain.setTargetAtTime(0, t, 0.1);
      this.rotorGain.gain.setTargetAtTime(0, t, 0.1);
    } else if (vehicleClass === 'car') {
      // Throaty V8/V10 Supercar & Rally Coupe harmonic exhaust
      this.engineOsc1.type = 'sawtooth';
      this.engineOsc2.type = 'sawtooth';
      this.engineSubOsc.type = 'triangle';
      const baseFreq =
        (48 + speedRatio * 118 * (0.7 + gearPitch * 0.22)) *
        (boosting ? 1.15 : 1) *
        pitchScale;
      this.engineOsc1.frequency.setTargetAtTime(baseFreq, t, 0.04);
      this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.25, t, 0.04); // V-angle harmonic growl
      this.engineOsc3FreqSafe(baseFreq * 0.5, t);
      this.engineFilter.frequency.setTargetAtTime(
        (280 + speedRatio * 1380 + (boosting ? 620 : 0)) * (0.55 + pitchScale * 0.45),
        t,
        0.05
      );
      this.engineGain.gain.setTargetAtTime(0.095 + speedRatio * 0.115, t, 0.05);
      this.turbineGain.gain.setTargetAtTime(boosting ? 0.032 : 0, t, 0.08);
      this.turbineOsc.frequency.setTargetAtTime((1200 + speedRatio * 900) * pitchScale, t, 0.07);
      this.jetGain.gain.setTargetAtTime(0, t, 0.1);
      this.rotorGain.gain.setTargetAtTime(0, t, 0.1);
    } else {
      // Crisp high-revving 4-stroke motorcycle twin/inline-4
      this.engineOsc1.type = 'sawtooth';
      this.engineOsc2.type = 'triangle';
      this.engineSubOsc.type = 'triangle';
      const baseFreq =
        (58 + speedRatio * 168 * (0.72 + gearPitch * 0.26)) *
        (boosting ? 1.18 : 1) *
        pitchScale;
      this.engineOsc1.frequency.setTargetAtTime(baseFreq, t, 0.03);
      this.engineOsc2.frequency.setTargetAtTime(baseFreq * 2.0, t, 0.03);
      this.engineOsc3FreqSafe(baseFreq * 0.5, t);
      this.engineFilter.frequency.setTargetAtTime(
        (300 + speedRatio * 1500 + (boosting ? 560 : 0)) * (0.55 + pitchScale * 0.45),
        t,
        0.045
      );
      this.engineGain.gain.setTargetAtTime(0.08 + speedRatio * 0.11, t, 0.05);
      this.jetGain.gain.setTargetAtTime(0, t, 0.1);
      this.rotorGain.gain.setTargetAtTime(0, t, 0.1);
      this.turbineGain.gain.setTargetAtTime(0, t, 0.1);
    }

    const windFactor = Math.min(1.25, (speedRatio * (isAir ? 1.05 : 0.72) + windKmh / 55 + altWindBoost) * gustWave);
    this.windFilter.frequency.setTargetAtTime((240 + windFactor * 940) * pitchScale, t, 0.12);
    this.windGain.gain.setTargetAtTime(Math.min(0.2, windFactor * 0.14), t, 0.12);

    this.rainGain.gain.setTargetAtTime(Math.min(0.12, rainLevel * 0.105), t, 0.22);
    this.splashFilter.frequency.setTargetAtTime((750 + speedRatio * 950) * pitchScale, t, 0.06);
    this.splashGain.gain.setTargetAtTime(isAir ? 0 : Math.min(0.16, splashLevel * 0.155), t, 0.06);
    this.screechFilter?.frequency.setTargetAtTime(1520 * pitchScale, t, 0.04);
    this.screechGain.gain.setTargetAtTime(isAir ? 0 : Math.min(0.11, screechLevel * 0.11), t, 0.04);
    this.nitroGain.gain.setTargetAtTime(boosting ? (vehicleClass === 'jet' ? 0.3 : 0.2) : 0, t, 0.04);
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

  /** Authentic vehicle-specific horn (dual-tone bike/car vs booming Nepali bus/truck pressure horn) */
  public playHorn(vehicleClass: VehicleClass = 'bike') {
    this.unlock();
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const freqs =
      vehicleClass === 'bus' || vehicleClass === 'truck'
        ? [185, 233, 277] // deep triple air-horn typical of Nepali highway coaches & trucks!
        : vehicleClass === 'suv' || vehicleClass === 'car'
        ? [349, 440]
        : [392, 494];
    const dur = vehicleClass === 'bus' || vehicleClass === 'truck' ? 0.46 : 0.3;
    freqs.forEach((freq) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      filter.type = 'bandpass';
      filter.frequency.value = freq * 2.1;
      filter.Q.value = vehicleClass === 'bus' || vehicleClass === 'truck' ? 1.4 : 1.8;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(vehicleClass === 'bus' || vehicleClass === 'truck' ? 0.16 : 0.14, t + 0.02);
      gain.gain.setValueAtTime(vehicleClass === 'bus' || vehicleClass === 'truck' ? 0.15 : 0.13, t + dur - 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + dur + 0.02);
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

  /** Procedural Nepali Folk Music Radio (Bansuri flute + Madal hand drum + acoustic chords) */
  public setMusicTrack(track: MusicTrack) {
    this.musicTrack = track;
    if (track === 'off') {
      this.stopMusicLoop();
      return;
    }
    this.unlock();
    this.musicStep = 0;
    this.stopMusicLoop();
    if (this.initialized) {
      this.startMusicLoop();
    }
  }

  public getMusicTrack(): MusicTrack {
    return this.musicTrack;
  }

  private stopMusicLoop() {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private playMadalHit(type: 'dhin' | 'ta' | 'ka', when: number, vol = 0.24) {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
    if (type === 'dhin') {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(148, when);
      osc.frequency.exponentialRampToValueAtTime(68, when + 0.16);
      g.gain.setValueAtTime(0.001, when);
      g.gain.linearRampToValueAtTime(vol, when + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, when + 0.22);
      osc.connect(g);
      g.connect(this.musicGain);
      osc.start(when);
      osc.stop(when + 0.24);
    } else {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(type === 'ta' ? 1280 : 2100, when);
      bp.Q.value = type === 'ta' ? 2.8 : 4.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, when);
      g.gain.linearRampToValueAtTime(vol * (type === 'ta' ? 0.52 : 0.34), when + 0.005);
      g.gain.exponentialRampToValueAtTime(0.001, when + 0.085);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.musicGain);
      src.start(when);
      src.stop(when + 0.1);
    }
  }

  private playBansuriNote(freq: number, when: number, dur: number, vol = 0.14) {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const vib = this.ctx.createOscillator();
    const vibG = this.ctx.createGain();
    const lp = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 0.98, when);
    osc.frequency.exponentialRampToValueAtTime(freq, when + 0.06);
    vib.type = 'sine';
    vib.frequency.value = 5.4;
    vibG.gain.value = freq * 0.011;
    vib.connect(vibG);
    vibG.connect(osc.frequency);
    lp.type = 'lowpass';
    lp.frequency.value = 1850;
    g.gain.setValueAtTime(0.001, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.06);
    g.gain.setValueAtTime(vol * 0.84, when + Math.max(0.08, dur - 0.12));
    g.gain.exponentialRampToValueAtTime(0.001, when + dur);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.musicGain);
    osc.start(when);
    vib.start(when);
    osc.stop(when + dur + 0.02);
    vib.stop(when + dur + 0.02);
  }

  private playPluckNote(freq: number, when: number, dur = 0.36, vol = 0.11) {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, when);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(freq * 4.2, when);
    lp.frequency.exponentialRampToValueAtTime(freq * 1.1, when + dur);
    g.gain.setValueAtTime(0.001, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.009);
    g.gain.exponentialRampToValueAtTime(0.001, when + dur);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.musicGain);
    osc.start(when);
    osc.stop(when + dur + 0.02);
  }

  private playCymbal(when: number, vol = 0.08) {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 4600;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.004);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.14);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.musicGain);
    src.start(when);
    src.stop(when + 0.16);
  }

  private playChime(freq: number, when: number, vol = 0.1) {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, when);
    g.gain.setValueAtTime(0.001, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, when + 1.1);
    osc.connect(g);
    g.connect(this.musicGain);
    osc.start(when);
    osc.stop(when + 1.15);
  }

  private startMusicLoop() {
    const track = this.musicTrack;
    if (track === 'off' || !this.ctx) return;
    const intervalMs =
      track === 'dhime'
        ? 165
        : track === 'dohori'
        ? 185
        : track === 'selo'
        ? 195
        : track === 'tharu'
        ? 200
        : track === 'thamel'
        ? 240
        : track === 'sherpa'
        ? 360
        : 310;
    // Original copyright-safe melodies inspired by Nepal's diverse regional folk scales
    const bansuriMel = [587.3, 0, 659.3, 740, 880, 0, 740, 659.3, 587.3, 0, 440, 493.9, 587.3, 0, 659.3, 0];
    const seloMel = [523.25, 659.25, 784, 784, 880, 784, 659.25, 0, 587.3, 659.25, 784, 659.25, 523.25, 0, 440, 523.25];
    const dhimeMel = [659.25, 0, 784, 880, 987.8, 0, 880, 784, 659.25, 784, 659.25, 523.25, 587.3, 0, 659.25, 0];
    const tharuMel = [440, 523.25, 587.3, 659.25, 587.3, 523.25, 440, 0, 392, 440, 523.25, 587.3, 523.25, 440, 392, 0];
    const sherpaMel = [587.3, 0, 0, 784, 880, 0, 1046.5, 0, 880, 0, 784, 0, 659.25, 0, 587.3, 0];
    const dohoriMel = [587.3, 659.3, 740, 880, 987.8, 880, 740, 0, 659.3, 740, 880, 740, 659.3, 587.3, 493.9, 587.3];
    const thamelChords = [
      [293.66, 369.99, 440],
      [246.94, 329.63, 392],
      [220.0, 277.18, 329.63],
      [293.66, 369.99, 440],
    ];
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || this.muted || this.musicTrack === 'off') return;
      const t = this.ctx.currentTime + 0.02;
      const s = this.musicStep % 16;
      const curr = this.musicTrack;
      if (curr === 'bansuri') {
        if (s % 4 === 0) this.playMadalHit('dhin', t, 0.16);
        if (s % 4 === 2) this.playMadalHit('ka', t, 0.11);
        const f = bansuriMel[s];
        if (f > 0) this.playBansuriNote(f, t, 0.56, 0.16);
        if (s === 0 || s === 8) this.playBansuriNote(146.83, t, 2.2, 0.045);
      } else if (curr === 'selo') {
        // Joyful Tamang Selo Damphu hand-drum gallop!
        if (s % 4 === 0 || s % 4 === 3) this.playMadalHit('dhin', t, 0.24);
        if (s % 4 === 2) this.playMadalHit('ta', t, 0.2);
        if (s % 2 === 1) this.playCymbal(t, 0.045);
        const f = seloMel[s];
        if (f > 0) this.playBansuriNote(f, t, 0.26, 0.15);
      } else if (curr === 'dhime') {
        // Festive Newari Kathmandu Dhime drum + brass Bhusya cymbals!
        if (s % 4 === 0 || s % 8 === 3 || s % 8 === 5) this.playMadalHit('dhin', t, 0.28);
        if (s % 2 === 0) this.playCymbal(t, 0.09);
        if (s % 4 === 2) this.playMadalHit('ta', t, 0.22);
        const f = dhimeMel[s];
        if (f > 0) this.playBansuriNote(f, t, 0.2, 0.14);
      } else if (curr === 'tharu') {
        // Energetic Terai Tharu Dholki celebration groove!
        if (s % 8 === 0 || s % 8 === 2 || s % 8 === 5) this.playMadalHit('dhin', t, 0.26);
        if (s % 8 === 1 || s % 8 === 4 || s % 8 === 6) this.playMadalHit('ta', t, 0.2);
        if (s % 4 === 3) this.playMadalHit('ka', t, 0.16);
        const f = tharuMel[s];
        if (f > 0) this.playPluckNote(f, t, 0.24, 0.13);
      } else if (curr === 'sherpa') {
        // High-altitude Sherpa / Mustang Himalayan singing bowl & serene flute
        if (s % 8 === 0) this.playChime(293.66, t, 0.12);
        if (s % 8 === 4) this.playChime(440, t, 0.08);
        if (s === 0 || s === 10) this.playMadalHit('dhin', t, 0.14);
        const f = sherpaMel[s];
        if (f > 0) this.playBansuriNote(f, t, 0.78, 0.15);
      } else if (curr === 'dohori') {
        if (s % 8 === 0 || s % 8 === 3 || s % 8 === 6) this.playMadalHit('dhin', t, 0.25);
        if (s % 8 === 2 || s % 8 === 5) this.playMadalHit('ta', t, 0.22);
        if (s % 8 === 1 || s % 8 === 4 || s % 8 === 7) this.playMadalHit('ka', t, 0.14);
        const f = dohoriMel[s];
        if (f > 0) this.playBansuriNote(f, t, 0.22, 0.15);
      } else {
        if (s % 4 === 0) this.playMadalHit('dhin', t, 0.15);
        if (s % 4 === 2) this.playMadalHit('ta', t, 0.13);
        const chord = thamelChords[Math.floor(s / 4) % thamelChords.length];
        if (s % 2 === 0) this.playPluckNote(chord[s % 3], t, 0.42, 0.12);
        if (s % 4 === 0) this.playPluckNote(chord[0] * 0.5, t, 0.65, 0.1);
      }
      this.musicStep++;
    }, intervalMs);
  }

  /** Natural melodic Himalayan birdsong (ambient valley chirps & eagles) */
  public maybePlayBirdsong(rainLevel: number) {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted || rainLevel > 0.45) return;
    const now = performance.now();
    if (now - this.lastBirdTs < 4200 + Math.random() * 4800) return;
    this.lastBirdTs = now;
    const t = this.ctx.currentTime;
    const chirps = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < chirps; i++) {
      const start = t + i * (0.14 + Math.random() * 0.08);
      const base = 2400 + Math.random() * 1400;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base, start);
      osc.frequency.exponentialRampToValueAtTime(base * (1.28 + Math.random() * 0.25), start + 0.045);
      osc.frequency.exponentialRampToValueAtTime(base * 0.92, start + 0.11);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.028, start + 0.018);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.12);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.14);
    }
  }

  /** Crisp Himalayan shop brass bell + warm purchase chime */
  public playShopBell() {
    this.unlock();
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    [1046.5, 1318.5, 1568].forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + i * 0.06);
      g.gain.setValueAtTime(0.001, t + i * 0.06);
      g.gain.linearRampToValueAtTime(0.14 / (i * 0.5 + 1), t + i * 0.06 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.06 + 0.48);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t + i * 0.06);
      osc.stop(t + i * 0.06 + 0.52);
    });
  }

  /** Distinct ignition / spool-up sound when switching vehicles at the airport */
  public playVehicleSwitch(vehicleClass: VehicleClass) {
    this.unlock();
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    if (vehicleClass === 'jet' || vehicleClass === 'heli' || vehicleClass === 'plane') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, t);
      osc.frequency.exponentialRampToValueAtTime(vehicleClass === 'jet' ? 1480 : 780, t + 0.55);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.14);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(62, t);
      osc.frequency.exponentialRampToValueAtTime(vehicleClass === 'bike' ? 210 : 125, t + 0.16);
      osc.frequency.exponentialRampToValueAtTime(56, t + 0.36);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.16, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    }
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.7);
  }

  public dispose() {
    this.stopMusicLoop();
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      this.engineSubOsc?.stop();
      this.turbineOsc?.stop();
      this.rotorLfo?.stop();
      this.sirenOsc?.stop();
      this.ctx?.close();
    } catch {
      // Ignore cleanup issues
    }
    this.initialized = false;
  }
}

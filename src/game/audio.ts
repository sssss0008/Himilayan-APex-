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
  const n = 512;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    // Soft tube-like asymmetric warmth (no harsh square clipping)
    curve[i] = Math.tanh(x * (1 + amount * 0.08) + 0.04 * x * x);
  }
  return curve;
}

/** Generate a warm, natural stereo Himalayan Valley / Acoustic Hall impulse response */
function createValleyReverbImpulse(ctx: AudioContext, durationSec = 1.65): AudioBuffer {
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * durationSec);
  const impulse = ctx.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      // Smooth exponential decay with gentle early reflection bloom
      const env = Math.pow(1 - t, 2.75) * (0.25 + 0.75 * Math.min(1, i / (rate * 0.025)));
      const white = Math.random() * 2 - 1;
      // Simple one-pole low-pass to keep reverb warm and natural like wooden/mountain acoustics
      lp = lp * 0.72 + white * 0.28;
      data[i] = lp * env * 0.65;
    }
  }
  return impulse;
}

/** Generate organic pink/brown noise for realistic tire roar, exhaust rumble & flute breath */
function createColoredNoiseBuffer(ctx: AudioContext, durationSec = 2.5): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const out = buffer.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.950 * b2 + white * 0.048;
    out[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.45));
  }
  return buffer;
}

/** Generate a warm, realistic physical Karplus-Strong plucked acoustic string (Tungna / Folk Guitar / Sarangi pizzicato) */
function createKarplusStrongBuffer(
  ctx: AudioContext,
  freq: number,
  durationSec = 0.75,
  damping = 0.992
): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.max(128, Math.floor(sr * durationSec));
  const buf = ctx.createBuffer(1, len, sr);
  const out = buf.getChannelData(0);
  const period = Math.max(8, Math.round(sr / Math.max(55, freq)));
  const ring = new Float32Array(period);
  // Warm finger-plucked initial excitation (low-passed noise burst)
  let prevNoise = 0;
  for (let i = 0; i < period; i++) {
    const n = Math.random() * 2 - 1;
    prevNoise = prevNoise * 0.55 + n * 0.45;
    ring[i] = prevNoise;
  }
  let idx = 0;
  let prev = ring[period - 1];
  for (let i = 0; i < len; i++) {
    const cur = ring[idx];
    const nextVal = damping * 0.5 * (cur + prev);
    ring[idx] = nextVal;
    prev = cur;
    // Gentle fade-out at tail to avoid clicks
    const env = i < 64 ? i / 64 : i > len - 400 ? (len - i) / 400 : 1;
    out[i] = nextVal * env * 0.85;
    idx = (idx + 1) % period;
  }
  return buf;
}

/** Build authentic custom harmonic PeriodicWaves so engines & instruments never sound like buzzing synths */
function createEngineWave(ctx: AudioContext, kind: 'bike' | 'car' | 'heavy' | 'sarangi'): PeriodicWave {
  const harmonics = 16;
  const real = new Float32Array(harmonics);
  const imag = new Float32Array(harmonics);
  if (kind === 'bike') {
    // Smooth 4-stroke motorcycle combustion harmonics (rich lower harmonics, gentle upper rolloff)
    const amps = [0, 1.0, 0.72, 0.42, 0.28, 0.14, 0.16, 0.08, 0.07, 0.04, 0.03, 0.02, 0.015, 0.01, 0.008, 0.005];
    for (let i = 1; i < harmonics; i++) imag[i] = amps[i];
  } else if (kind === 'car') {
    // Deep warm sports/SUV exhaust spectrum
    const amps = [0, 1.0, 0.82, 0.38, 0.45, 0.18, 0.2, 0.08, 0.08, 0.04, 0.03, 0.02, 0.01, 0.008, 0.005, 0.004];
    for (let i = 1; i < harmonics; i++) imag[i] = amps[i];
  } else if (kind === 'heavy') {
    // Heavy Himalayan Tata diesel truck/bus deep low-end purr
    const amps = [0, 1.0, 0.62, 0.56, 0.28, 0.28, 0.14, 0.14, 0.08, 0.06, 0.04, 0.03, 0.02, 0.015, 0.01, 0.008];
    for (let i = 1; i < harmonics; i++) imag[i] = amps[i];
  } else {
    // Warm bowed Nepali Sarangi string (soft rounded harmonic rolloff)
    for (let i = 1; i < harmonics; i++) {
      imag[i] = (1 / Math.pow(i, 1.45)) * (i % 2 === 0 ? 0.62 : 1.0);
    }
  }
  return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
}

export class RallyAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;

  // Physical multi-layer engine synthesis
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineBodyFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private engineWaves: Record<'bike' | 'car' | 'heavy' | 'sarangi', PeriodicWave> | null = null;

  // Mechanical exhaust rumble + tire-on-asphalt rolling roar
  private rumbleFilter: BiquadFilterNode | null = null;
  private rumbleGain: GainNode | null = null;
  private tireFilter: BiquadFilterNode | null = null;
  private tireGain: GainNode | null = null;

  // Aircraft / Helicopter propulsion
  private jetFilter: BiquadFilterNode | null = null;
  private jetGain: GainNode | null = null;
  private turbineOsc: OscillatorNode | null = null;
  private turbineGain: GainNode | null = null;
  private rotorFilter: BiquadFilterNode | null = null;
  private rotorGain: GainNode | null = null;
  private rotorLfo: OscillatorNode | null = null;
  private rotorLfoGain: GainNode | null = null;

  // Ambient weather & road interaction
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private splashFilter: BiquadFilterNode | null = null;
  private splashGain: GainNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private screechGain: GainNode | null = null;
  private nitroGain: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private coloredNoiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private voiceEnabled = true;
  private voiceLang: 'en' | 'ne' | 'both' | 'off' = 'both';
  private lastVoiceTs = 0;
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private initialized = false;
  private lastGear = 1;
  private lastVehicleClass: VehicleClass = 'bike';

  // Authentic Nepali folk music radio engine (off by default for clean realistic sound)
  private musicTrack: MusicTrack = 'off';
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicGain: GainNode | null = null;
  private musicDryGain: GainNode | null = null;
  private lastMelodyFreq = 587.33;
  private lastBirdTs = 0;

  // Native Nepali & English Gemini TTS playback queue + audio cache
  private ttsUrlCache = new Map<string, string>();
  private ttsAudioEl: HTMLAudioElement | null = null;
  private ttsGeneration = 0;
  private pluckCache = new Map<string, AudioBuffer>();

  public unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      if (this.musicTrack !== 'off' && this.musicTimer === null) {
        this.startMusicLoop();
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.42;

      // Gentle master dynamics compressor to keep engines + Nepali folk music lush and punchy without distortion
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 4;
      comp.attack.value = 0.008;
      comp.release.value = 0.18;
      master.connect(comp);
      comp.connect(ctx.destination);
      this.masterGain = master;

      // Warm Himalayan valley acoustic reverb bus (for Bansuri, Sarangi, Madal, Singing Bowl & Temple Bells)
      const reverb = ctx.createConvolver();
      reverb.buffer = createValleyReverbImpulse(ctx, 1.75);
      const revReturn = ctx.createGain();
      revReturn.gain.value = 0.36;
      reverb.connect(revReturn);
      revReturn.connect(master);
      this.reverbNode = reverb;

      const revSend = ctx.createGain();
      revSend.gain.value = 0.55;
      revSend.connect(reverb);
      this.reverbSend = revSend;

      // Custom PeriodicWaves
      this.engineWaves = {
        bike: createEngineWave(ctx, 'bike'),
        car: createEngineWave(ctx, 'car'),
        heavy: createEngineWave(ctx, 'heavy'),
        sarangi: createEngineWave(ctx, 'sarangi'),
      };

      // Shared white & warm pink/brown noise buffers
      const whiteBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const wData = whiteBuf.getChannelData(0);
      for (let i = 0; i < wData.length; i++) {
        wData[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = whiteBuf;
      this.coloredNoiseBuffer = createColoredNoiseBuffer(ctx, 2.5);

      // Physical multi-cylinder engine bank (warm tube drive + resonant exhaust body filter!)
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const subOsc = ctx.createOscillator();
      osc1.setPeriodicWave(this.engineWaves.bike);
      osc2.setPeriodicWave(this.engineWaves.bike);
      subOsc.type = 'sine';
      osc1.frequency.value = 64;
      osc2.frequency.value = 96;
      subOsc.frequency.value = 32;

      const osc1G = ctx.createGain();
      const osc2G = ctx.createGain();
      const subG = ctx.createGain();
      osc1G.gain.value = 0.55;
      osc2G.gain.value = 0.34;
      subG.gain.value = 0.52;

      const shaper = ctx.createWaveShaper();
      shaper.curve = makeDriveCurve(16);
      shaper.oversample = '2x';

      // Exhaust pipe resonant peak (adds mechanical throatiness instead of buzz!)
      const bodyFilter = ctx.createBiquadFilter();
      bodyFilter.type = 'peaking';
      bodyFilter.frequency.value = 185;
      bodyFilter.Q.value = 1.6;
      bodyFilter.gain.value = 6.5;

      const engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 420;
      engFilter.Q.value = 1.1;

      const engGain = ctx.createGain();
      engGain.gain.value = 0.0001;

      osc1.connect(osc1G);
      osc2.connect(osc2G);
      subOsc.connect(subG);
      osc1G.connect(shaper);
      osc2G.connect(shaper);
      subG.connect(shaper);
      shaper.connect(bodyFilter);
      bodyFilter.connect(engFilter);
      engFilter.connect(engGain);
      engGain.connect(master);

      osc1.start();
      osc2.start();
      subOsc.start();
      this.engineOsc1 = osc1;
      this.engineOsc2 = osc2;
      this.engineSubOsc = subOsc;
      this.engineBodyFilter = bodyFilter;
      this.engineFilter = engFilter;
      this.engineGain = engGain;

      // Mechanical combustion & intake air rumble layer (colored noise modulated by RPM!)
      const rumbleSrc = ctx.createBufferSource();
      rumbleSrc.buffer = this.coloredNoiseBuffer;
      rumbleSrc.loop = true;
      const rumbleF = ctx.createBiquadFilter();
      rumbleF.type = 'bandpass';
      rumbleF.frequency.value = 190;
      rumbleF.Q.value = 1.3;
      const rumbleG = ctx.createGain();
      rumbleG.gain.value = 0.0001;
      rumbleSrc.connect(rumbleF);
      rumbleF.connect(rumbleG);
      rumbleG.connect(master);
      rumbleSrc.start();
      this.rumbleFilter = rumbleF;
      this.rumbleGain = rumbleG;

      // Realistic Tire-on-Asphalt rolling hum (scales naturally with road speed!)
      const tireSrc = ctx.createBufferSource();
      tireSrc.buffer = this.coloredNoiseBuffer;
      tireSrc.loop = true;
      const tireF = ctx.createBiquadFilter();
      tireF.type = 'bandpass';
      tireF.frequency.value = 260;
      tireF.Q.value = 0.75;
      const tireG = ctx.createGain();
      tireG.gain.value = 0.0001;
      tireSrc.connect(tireF);
      tireF.connect(tireG);
      tireG.connect(master);
      tireSrc.start();
      this.tireFilter = tireF;
      this.tireGain = tireG;

      // Jet / Turboprop broadband afterburner + compressor spool whine
      const jetSrc = ctx.createBufferSource();
      jetSrc.buffer = this.coloredNoiseBuffer;
      jetSrc.loop = true;
      const jetF = ctx.createBiquadFilter();
      jetF.type = 'bandpass';
      jetF.frequency.value = 520;
      jetF.Q.value = 0.6;
      const jetG = ctx.createGain();
      jetG.gain.value = 0.0001;
      jetSrc.connect(jetF);
      jetF.connect(jetG);
      jetG.connect(master);
      jetSrc.start();
      this.jetFilter = jetF;
      this.jetGain = jetG;

      const turbOsc = ctx.createOscillator();
      turbOsc.type = 'sine';
      turbOsc.frequency.value = 920;
      const turbG = ctx.createGain();
      turbG.gain.value = 0.0001;
      turbOsc.connect(turbG);
      turbG.connect(master);
      turbOsc.start();
      this.turbineOsc = turbOsc;
      this.turbineGain = turbG;

      // Helicopter main rotor thump (lowpass noise AM-modulated at ~10–14 Hz blade pass rate)
      const rotorSrc = ctx.createBufferSource();
      rotorSrc.buffer = this.coloredNoiseBuffer;
      rotorSrc.loop = true;
      const rotorF = ctx.createBiquadFilter();
      rotorF.type = 'lowpass';
      rotorF.frequency.value = 220;
      rotorF.Q.value = 1.6;
      const rotorModGain = ctx.createGain();
      rotorModGain.gain.value = 0.65;
      const rotorLfo = ctx.createOscillator();
      rotorLfo.type = 'sine';
      rotorLfo.frequency.value = 11.5;
      const rotorLfoG = ctx.createGain();
      rotorLfoG.gain.value = 0.45;
      rotorLfo.connect(rotorLfoG);
      rotorLfoG.connect(rotorModGain.gain);
      const rotorMasterG = ctx.createGain();
      rotorMasterG.gain.value = 0.0001;
      rotorSrc.connect(rotorF);
      rotorF.connect(rotorModGain);
      rotorModGain.connect(rotorMasterG);
      rotorMasterG.connect(master);
      rotorSrc.start();
      rotorLfo.start();
      this.rotorFilter = rotorF;
      this.rotorGain = rotorMasterG;
      this.rotorLfo = rotorLfo;
      this.rotorLfoGain = rotorLfoG;

      // Mountain wind airflow noise
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = this.coloredNoiseBuffer;
      windSrc.loop = true;
      const windF = ctx.createBiquadFilter();
      windF.type = 'bandpass';
      windF.frequency.value = 420;
      windF.Q.value = 0.7;
      const windG = ctx.createGain();
      windG.gain.value = 0.0001;
      windSrc.connect(windF);
      windF.connect(windG);
      windG.connect(master);
      windSrc.start();
      this.windFilter = windF;
      this.windGain = windG;

      // Monsoon rain hiss
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = whiteBuf;
      rainSrc.loop = true;
      const rainF = ctx.createBiquadFilter();
      rainF.type = 'bandpass';
      rainF.frequency.value = 2600;
      rainF.Q.value = 0.55;
      const rainG = ctx.createGain();
      rainG.gain.value = 0.0001;
      rainSrc.connect(rainF);
      rainF.connect(rainG);
      rainG.connect(master);
      rainSrc.start();
      this.rainGain = rainG;

      // Wet road tire spray roar
      const splashSrc = ctx.createBufferSource();
      splashSrc.buffer = whiteBuf;
      splashSrc.loop = true;
      const splashF = ctx.createBiquadFilter();
      splashF.type = 'bandpass';
      splashF.frequency.value = 1450;
      splashF.Q.value = 0.85;
      const splashG = ctx.createGain();
      splashG.gain.value = 0.0001;
      splashSrc.connect(splashF);
      splashF.connect(splashG);
      splashG.connect(master);
      splashSrc.start();
      this.splashFilter = splashF;
      this.splashGain = splashG;

      // Tire drift / hard braking screech
      const screechSrc = ctx.createBufferSource();
      screechSrc.buffer = whiteBuf;
      screechSrc.loop = true;
      const screechF = ctx.createBiquadFilter();
      screechF.type = 'bandpass';
      screechF.frequency.value = 1750;
      screechF.Q.value = 8.5;
      const screechG = ctx.createGain();
      screechG.gain.value = 0.0001;
      screechSrc.connect(screechF);
      screechF.connect(screechG);
      screechG.connect(master);
      screechSrc.start();
      this.screechFilter = screechF;
      this.screechGain = screechG;

      // Nitro jet wash
      const nitroSrc = ctx.createBufferSource();
      nitroSrc.buffer = this.coloredNoiseBuffer;
      nitroSrc.loop = true;
      const nitroF = ctx.createBiquadFilter();
      nitroF.type = 'bandpass';
      nitroF.frequency.value = 880;
      nitroF.Q.value = 0.9;
      const nitroG = ctx.createGain();
      nitroG.gain.value = 0.0001;
      nitroSrc.connect(nitroF);
      nitroF.connect(nitroG);
      nitroG.connect(master);
      nitroSrc.start();
      this.nitroGain = nitroG;

      // Nepal Traffic Police cruiser siren
      const sirenOsc = ctx.createOscillator();
      sirenOsc.type = 'triangle';
      sirenOsc.frequency.value = 680;
      const sirenLp = ctx.createBiquadFilter();
      sirenLp.type = 'lowpass';
      sirenLp.frequency.value = 1800;
      const sirenG = ctx.createGain();
      sirenG.gain.value = 0.0001;
      sirenOsc.connect(sirenLp);
      sirenLp.connect(sirenG);
      sirenG.connect(master);
      sirenOsc.start();
      this.sirenOsc = sirenOsc;
      this.sirenGain = sirenG;

      // Dedicated Nepali Folk Music Radio bus (dry + warm Himalayan valley reverb send!)
      const mGain = ctx.createGain();
      mGain.gain.value = 0.36;
      const mDry = ctx.createGain();
      mDry.gain.value = 0.78;
      mGain.connect(mDry);
      mDry.connect(master);
      mGain.connect(revSend);
      this.musicGain = mGain;
      this.musicDryGain = mDry;

      this.initialized = true;
      if (this.musicTrack !== 'off') {
        this.startMusicLoop();
      }
    } catch {
      // Web Audio unavailable
    }
  }

  private stopTtsPlayback() {
    this.ttsGeneration++;
    if (this.ttsAudioEl) {
      try {
        this.ttsAudioEl.pause();
        this.ttsAudioEl.currentTime = 0;
      } catch {
        // Ignore media reset errors
      }
      this.ttsAudioEl = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.05);
    }
    if (muted) {
      this.stopTtsPlayback();
    }
  }

  public setVoiceEnabled(enabled: boolean) {
    this.voiceEnabled = enabled;
    if (!enabled) this.voiceLang = 'off';
    else if (this.voiceLang === 'off') this.voiceLang = 'both';
    if (!enabled) {
      this.stopTtsPlayback();
    }
  }

  public setVoiceLang(lang: 'en' | 'ne' | 'both' | 'off') {
    this.voiceLang = lang;
    this.voiceEnabled = lang !== 'off';
    if (lang === 'off') {
      this.stopTtsPlayback();
    }
  }

  public getVoiceLang() {
    return this.voiceLang;
  }

  public isVoiceEnabled() {
    return this.voiceEnabled;
  }

  /** Fetch native Nepali / English speech audio from server Gemini TTS endpoint (cached as blob URLs) */
  private async fetchNativeTtsUrl(text: string, lang: 'en-US' | 'ne-NP'): Promise<string | null> {
    const clean = text.trim();
    if (!clean) return null;
    const cacheKey = `${lang}:${clean}`;
    const cached = this.ttsUrlCache.get(cacheKey);
    if (cached) return cached;

    try {
      const resp = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: clean, lang }),
      });
      if (!resp.ok) return null;
      const blob = await resp.blob();
      if (!blob || blob.size < 256) return null;
      const url = URL.createObjectURL(blob);
      if (this.ttsUrlCache.size > 64) {
        const oldestKey = this.ttsUrlCache.keys().next().value;
        if (oldestKey) {
          const oldUrl = this.ttsUrlCache.get(oldestKey);
          if (oldUrl) URL.revokeObjectURL(oldUrl);
          this.ttsUrlCache.delete(oldestKey);
        }
      }
      this.ttsUrlCache.set(cacheKey, url);
      return url;
    } catch {
      return null;
    }
  }

  /** Play a single blob URL and wait until finished or cancelled */
  private playAudioUrl(url: string, gen: number): Promise<boolean> {
    return new Promise((resolve) => {
      if (this.muted || gen !== this.ttsGeneration) {
        resolve(false);
        return;
      }
      try {
        const audio = new Audio(url);
        audio.volume = 0.88;
        this.ttsAudioEl = audio;
        const finish = (ok: boolean) => {
          if (this.ttsAudioEl === audio) this.ttsAudioEl = null;
          resolve(ok);
        };
        audio.onended = () => finish(true);
        audio.onerror = () => finish(false);
        void audio.play().catch(() => finish(false));
      } catch {
        resolve(false);
      }
    });
  }

  /** Browser fallback ONLY if server Gemini TTS is temporarily unreachable */
  private speakBrowserFallback(text: string, lang: 'en-US' | 'ne-NP', rate: number) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const synth = window.speechSynthesis;
      const voices = synth.getVoices();
      const u = new SpeechSynthesisUtterance(text);
      if (lang === 'ne-NP') {
        const neVoice =
          voices.find((v) => v.lang.toLowerCase().startsWith('ne')) ??
          voices.find((v) => v.lang.toLowerCase().startsWith('hi'));
        if (neVoice) {
          u.voice = neVoice;
          u.lang = neVoice.lang;
        } else {
          u.lang = 'ne-NP';
        }
      } else {
        const enVoice = voices.find((v) => v.lang.toLowerCase().startsWith('en'));
        if (enVoice) u.voice = enVoice;
        u.lang = 'en-US';
      }
      u.rate = rate;
      u.pitch = 1.0;
      u.volume = 0.82;
      synth.speak(u);
    } catch {
      // Speech synthesis blocked
    }
  }

  public speak(text: string, minGapMs = 3400, rate = 1.04) {
    if (this.voiceLang === 'ne') return;
    this.speakBilingual(text, '', minGapMs, rate);
  }

  public speakBilingual(enText: string, neText: string, minGapMs = 3400, rate = 1.04) {
    if (this.muted || !this.voiceEnabled || this.voiceLang === 'off') return;
    if (typeof window === 'undefined') return;
    const now = performance.now();
    if (now - this.lastVoiceTs < minGapMs) return;
    this.lastVoiceTs = now;

    this.stopTtsPlayback();
    const gen = this.ttsGeneration;

    const items: Array<{ text: string; lang: 'en-US' | 'ne-NP'; useServerTts: boolean }> = [];
    if (this.voiceLang === 'en') {
      if (enText) items.push({ text: enText, lang: 'en-US', useServerTts: false });
    } else if (this.voiceLang === 'ne') {
      // Always use authentic native Nepali Gemini TTS for Nepali voice!
      if (neText) items.push({ text: neText, lang: 'ne-NP', useServerTts: true });
      else if (enText) items.push({ text: enText, lang: 'en-US', useServerTts: false });
    } else {
      // Bilingual: authentic native Nepali Gemini TTS first, followed by crisp English!
      if (neText) items.push({ text: neText, lang: 'ne-NP', useServerTts: true });
      if (enText) items.push({ text: enText, lang: 'en-US', useServerTts: false });
    }

    if (items.length === 0) return;

    void (async () => {
      for (const item of items) {
        if (this.muted || gen !== this.ttsGeneration) return;
        if (item.useServerTts) {
          const url = await this.fetchNativeTtsUrl(item.text, item.lang);
          if (this.muted || gen !== this.ttsGeneration) return;
          if (url) {
            const played = await this.playAudioUrl(url, gen);
            if (played) continue;
          }
          // Fallback only if server TTS failed
          if (gen === this.ttsGeneration && !this.muted) {
            this.speakBrowserFallback(item.text, item.lang, rate * 0.94);
          }
        } else {
          // English: crisp low-latency native voice (user praised English voice as already great!)
          this.speakBrowserFallback(item.text, 'en-US', rate);
        }
      }
    })();
  }

  public updateSiren(active: boolean, timeSec: number) {
    if (!this.initialized || !this.ctx || !this.sirenOsc || !this.sirenGain) return;
    const now = this.ctx.currentTime;
    if (!active || this.muted) {
      this.sirenGain.gain.setTargetAtTime(0.0001, now, 0.08);
      return;
    }
    const wail = 640 + Math.sin(timeSec * 5.8) * 260;
    this.sirenOsc.frequency.setTargetAtTime(wail, now, 0.03);
    this.sirenGain.gain.setTargetAtTime(0.11, now, 0.06);
  }

  public playWhistle() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2850, now);
    osc.frequency.linearRampToValueAtTime(3020, now + 0.16);
    lfo.frequency.value = 34;
    lfoGain.gain.value = 105;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.13, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.38);
    lfo.stop(now + 0.38);
  }

  public playCrowdCheer() {
    if (!this.initialized || !this.ctx || !this.masterGain || !this.coloredNoiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.coloredNoiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(920, now);
    bp.frequency.exponentialRampToValueAtTime(1450, now + 0.4);
    bp.Q.value = 1.6;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.95);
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
    elevationM = 1400,
    timeScale = 1.0,
    vehicleClass: VehicleClass = 'bike',
    isElectric = false,
    isBicycle = false
  ) {
    if (
      !this.initialized ||
      !this.ctx ||
      !this.engineOsc1 ||
      !this.engineOsc2 ||
      !this.engineSubOsc ||
      !this.engineFilter ||
      !this.engineBodyFilter ||
      !this.engineGain ||
      !this.rumbleFilter ||
      !this.rumbleGain ||
      !this.tireFilter ||
      !this.tireGain ||
      !this.windFilter ||
      !this.windGain ||
      !this.nitroGain
    ) {
      return;
    }

    const now = this.ctx.currentTime;
    const clamped = Math.max(0, Math.min(1, speedRatio));
    const clampedScale = Math.max(0.32, Math.min(1.15, timeScale));

    // Swap physical combustion PeriodicWave when switching vehicle classes!
    if (vehicleClass !== this.lastVehicleClass && this.engineWaves) {
      this.lastVehicleClass = vehicleClass;
      if (isElectric) {
        this.engineOsc1.type = 'sine';
        this.engineOsc2.type = 'triangle';
      } else if (vehicleClass === 'car' || vehicleClass === 'suv') {
        this.engineOsc1.setPeriodicWave(this.engineWaves.car);
        this.engineOsc2.setPeriodicWave(this.engineWaves.car);
      } else if (vehicleClass === 'truck' || vehicleClass === 'bus') {
        this.engineOsc1.setPeriodicWave(this.engineWaves.heavy);
        this.engineOsc2.setPeriodicWave(this.engineWaves.heavy);
      } else {
        this.engineOsc1.setPeriodicWave(this.engineWaves.bike);
        this.engineOsc2.setPeriodicWave(this.engineWaves.bike);
      }
    }

    // Authentic gear-shift exhaust backfire burble (filtered combustion noise pop, NOT a raw synth beep!)
    const isGround = vehicleClass !== 'plane' && vehicleClass !== 'jet' && vehicleClass !== 'heli';
    if (active && isGround && !isElectric && !isBicycle && gear !== this.lastGear) {
      if (gear > this.lastGear && clamped > 0.16) {
        this.playExhaustPop(vehicleClass);
      }
      this.lastGear = gear;
    }

    // Smooth within-gear RPM curve (drops naturally on upshift then climbs!)
    const gearMin = (gear - 1) / 6;
    const gearMax = gear / 6;
    const inGearFrac = Math.max(0, Math.min(1, (clamped - gearMin * 0.72) / Math.max(0.14, gearMax - gearMin * 0.72)));
    const rpmNorm = Math.min(1, 0.14 + inGearFrac * 0.74 + clamped * 0.18 + (boosting ? 0.12 : 0));

    if (vehicleClass === 'plane' || vehicleClass === 'jet') {
      // Twin-engine jet / Himalayan STOL turboprop
      this.engineGain.gain.setTargetAtTime(0.0001, now, 0.08);
      this.rumbleGain.gain.setTargetAtTime(0.0001, now, 0.08);
      this.tireGain.gain.setTargetAtTime(0.0001, now, 0.08);
      if (this.rotorGain) this.rotorGain.gain.setTargetAtTime(0.0001, now, 0.08);

      if (this.jetFilter && this.jetGain && this.turbineOsc && this.turbineGain) {
        const thrust = active ? 0.24 + clamped * 0.76 + (boosting ? 0.26 : 0) : 0.06;
        this.jetFilter.frequency.setTargetAtTime((280 + clamped * 820 + (boosting ? 340 : 0)) * clampedScale, now, 0.08);
        this.jetGain.gain.setTargetAtTime(active ? 0.1 + thrust * 0.2 : 0.0001, now, 0.09);
        this.turbineOsc.frequency.setTargetAtTime((520 + clamped * 860 + (boosting ? 260 : 0)) * clampedScale, now, 0.07);
        this.turbineGain.gain.setTargetAtTime(active ? 0.012 + clamped * 0.032 : 0.0001, now, 0.09);
      }
    } else if (vehicleClass === 'heli') {
      // Deep Himalayan Rescue Helicopter rotor chop + turboshaft whine
      this.engineGain.gain.setTargetAtTime(0.0001, now, 0.08);
      this.rumbleGain.gain.setTargetAtTime(0.0001, now, 0.08);
      this.tireGain.gain.setTargetAtTime(0.0001, now, 0.08);
      if (this.jetGain) this.jetGain.gain.setTargetAtTime(0.0001, now, 0.08);

      if (this.rotorFilter && this.rotorGain && this.rotorLfo && this.turbineOsc && this.turbineGain) {
        const bladeHz = (9.5 + clamped * 5.2 + (boosting ? 2.2 : 0)) * clampedScale;
        this.rotorLfo.frequency.setTargetAtTime(bladeHz, now, 0.06);
        this.rotorFilter.frequency.setTargetAtTime(150 + clamped * 120, now, 0.08);
        this.rotorGain.gain.setTargetAtTime(active ? 0.24 + clamped * 0.14 : 0.0001, now, 0.08);
        this.turbineOsc.frequency.setTargetAtTime((680 + clamped * 380) * clampedScale, now, 0.08);
        this.turbineGain.gain.setTargetAtTime(active ? 0.018 : 0.0001, now, 0.08);
      }
    } else if (isBicycle) {
      // Silent eco Himalayan Mountain Bicycle — zero engine sound, only soft tire roll & wind!
      this.engineGain.gain.setTargetAtTime(0.0001, now, 0.06);
      this.rumbleGain.gain.setTargetAtTime(0.0001, now, 0.06);
      if (this.jetGain) this.jetGain.gain.setTargetAtTime(0.0001, now, 0.06);
      if (this.turbineGain) this.turbineGain.gain.setTargetAtTime(0.0001, now, 0.06);
      if (this.rotorGain) this.rotorGain.gain.setTargetAtTime(0.0001, now, 0.06);

      const tireVol = active && clamped > 0.02 ? Math.min(0.09, clamped * 0.085) : 0.0001;
      this.tireFilter.frequency.setTargetAtTime((320 + clamped * 540) * clampedScale, now, 0.07);
      this.tireGain.gain.setTargetAtTime(tireVol, now, 0.08);
    } else {
      // Ground vehicles: Bike / Car / SUV / Truck / Bus / EV Tempo
      if (this.jetGain) this.jetGain.gain.setTargetAtTime(0.0001, now, 0.08);
      if (this.turbineGain) this.turbineGain.gain.setTargetAtTime(0.0001, now, 0.08);
      if (this.rotorGain) this.rotorGain.gain.setTargetAtTime(0.0001, now, 0.08);

      let baseFreq = 52 + rpmNorm * 112;
      let harmRatio = 1.5;
      let filterHz = 210 + rpmNorm * 720 + (boosting ? 280 : 0);
      let bodyHz = 155 + rpmNorm * 95;
      let targetVol = active ? 0.072 + rpmNorm * 0.085 + (boosting ? 0.032 : 0) : 0.0001;

      if (isElectric) {
        // Sajha EV Bus & Kathmandu Safa Tempo — gentle silky electric motor hum
        baseFreq = 165 + clamped * 340;
        harmRatio = 2.004;
        filterHz = 620 + clamped * 920;
        bodyHz = 360;
        targetVol = active ? 0.028 + clamped * 0.048 : 0.0001;
      } else if (vehicleClass === 'car' || vehicleClass === 'suv') {
        // Deep warm sports/SUV exhaust purr
        baseFreq = 44 + rpmNorm * 96;
        harmRatio = 1.498;
        filterHz = 185 + rpmNorm * 640 + (boosting ? 240 : 0);
        bodyHz = 130 + rpmNorm * 75;
        targetVol = active ? 0.08 + rpmNorm * 0.09 + (boosting ? 0.038 : 0) : 0.0001;
      } else if (vehicleClass === 'truck' || vehicleClass === 'bus') {
        // Heavy Tata / Nepali mountain diesel rig
        baseFreq = 32 + rpmNorm * 52;
        harmRatio = 1.333;
        filterHz = 150 + rpmNorm * 410;
        bodyHz = 92 + rpmNorm * 45;
        targetVol = active ? 0.095 + rpmNorm * 0.085 : 0.0001;
      }

      const f1 = baseFreq * clampedScale;
      this.engineOsc1.frequency.setTargetAtTime(f1, now, 0.045);
      this.engineOsc2.frequency.setTargetAtTime(f1 * harmRatio, now, 0.045);
      this.engineSubOsc.frequency.setTargetAtTime(Math.max(24, f1 * 0.5), now, 0.045);
      this.engineBodyFilter.frequency.setTargetAtTime(bodyHz * clampedScale, now, 0.055);
      this.engineFilter.frequency.setTargetAtTime(filterHz * clampedScale, now, 0.055);
      this.engineGain.gain.setTargetAtTime(targetVol, now, 0.06);

      // Mechanical combustion & exhaust roar (deep & warm, never synthetic!)
      const rumbleVol = active && !isElectric ? 0.035 + rpmNorm * 0.075 + (boosting ? 0.04 : 0) : 0.0001;
      this.rumbleFilter.frequency.setTargetAtTime((120 + rpmNorm * 290) * clampedScale, now, 0.055);
      this.rumbleGain.gain.setTargetAtTime(rumbleVol, now, 0.06);

      // Tire-on-asphalt rolling road hum
      const tireVol = active && clamped > 0.03 ? Math.min(0.15, clamped * 0.14) : 0.0001;
      this.tireFilter.frequency.setTargetAtTime((185 + clamped * 400) * clampedScale, now, 0.07);
      this.tireGain.gain.setTargetAtTime(tireVol, now, 0.08);
    }

    // Wind rush scales with altitude, vehicle speed & weather gusts
    const altWindBoost = 1 + Math.max(0, (elevationM - 1500) / 4500) * 0.45;
    const windVol = active
      ? Math.min(0.24, (0.015 + clamped * 0.12 + (windKmh / 95) * 0.07) * altWindBoost)
      : 0.0001;
    this.windFilter.frequency.setTargetAtTime((300 + clamped * 920 + windKmh * 9) * clampedScale, now, 0.09);
    this.windGain.gain.setTargetAtTime(windVol, now, 0.1);

    this.nitroGain.gain.setTargetAtTime(active && boosting ? 0.16 : 0.0001, now, 0.07);

    if (this.screechGain && this.screechFilter) {
      const sVol = active && screechLevel > 0.05 ? Math.min(0.15, screechLevel * 0.15) : 0.0001;
      this.screechFilter.frequency.setTargetAtTime(1550 + clamped * 520, now, 0.05);
      this.screechGain.gain.setTargetAtTime(sVol, now, 0.05);
    }
    if (this.rainGain) {
      const rVol = rainLevel > 0.05 ? Math.min(0.11, rainLevel * 0.1) : 0.0001;
      this.rainGain.gain.setTargetAtTime(rVol, now, 0.25);
    }
    if (this.splashGain && this.splashFilter) {
      const spVol = active && splashLevel > 0.05 ? Math.min(0.15, splashLevel * 0.14) : 0.0001;
      this.splashFilter.frequency.setTargetAtTime(1150 + clamped * 820, now, 0.08);
      this.splashGain.gain.setTargetAtTime(spVol, now, 0.08);
    }
  }

  /** Realistic mechanical exhaust burble / intake bark on upshift */
  private playExhaustPop(vehicleClass: VehicleClass) {
    if (!this.ctx || !this.masterGain || !this.coloredNoiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.coloredNoiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(vehicleClass === 'bike' ? 280 : vehicleClass === 'car' ? 210 : 140, now);
    bp.frequency.exponentialRampToValueAtTime(85, now + 0.09);
    bp.Q.value = 2.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.12);
  }

  public playTurboSpool() {
    if (!this.initialized || !this.ctx || !this.masterGain || !this.coloredNoiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1350, now);
    osc.frequency.exponentialRampToValueAtTime(3400, now + 0.42);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.065, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.48);

    const src = this.ctx.createBufferSource();
    src.buffer = this.coloredNoiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1200, now);
    bp.frequency.exponentialRampToValueAtTime(2400, now + 0.35);
    bp.Q.value = 2.0;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.linearRampToValueAtTime(0.11, now + 0.06);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.42);
  }

  public playBlowOff() {
    if (!this.initialized || !this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3100, now);
    bp.frequency.exponentialRampToValueAtTime(1200, now + 0.19);
    bp.Q.value = 3.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.24);
  }

  /** Realistic vehicle horn + authentic Nepali bus air-horn + Tempo/Rickshaw chirp + Brass Bicycle Bell! */
  public playHorn(vehicleClass: VehicleClass = 'bike', vehicleStyle?: string) {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    if (vehicleStyle === 'cycle') {
      // Crisp metallic double-ring Himalayan MTB brass bicycle bell ("tring-tring!")
      this.playBronzeBell(1760, now, 0.34, 0.13, false);
      this.playBronzeBell(2349, now + 0.012, 0.28, 0.09, false);
      this.playBronzeBell(1760, now + 0.145, 0.42, 0.14, false);
      this.playBronzeBell(2349, now + 0.158, 0.34, 0.1, false);
      return;
    }

    if (vehicleStyle === 'tempo' || vehicleStyle === 'rickshaw') {
      // Friendly Kathmandu Safa Tempo / Pokhara Auto-Rickshaw quick double-beep!
      for (const offset of [0, 0.15]) {
        const st = now + offset;
        for (const freq of [466, 587]) {
          const osc = this.ctx.createOscillator();
          const lp = this.ctx.createBiquadFilter();
          const g = this.ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.value = freq;
          lp.type = 'lowpass';
          lp.frequency.value = 1350;
          g.gain.setValueAtTime(0.001, st);
          g.gain.linearRampToValueAtTime(0.11, st + 0.014);
          g.gain.exponentialRampToValueAtTime(0.001, st + 0.11);
          osc.connect(lp);
          lp.connect(g);
          g.connect(this.masterGain);
          osc.start(st);
          osc.stop(st + 0.13);
        }
      }
      return;
    }

    if (vehicleClass === 'truck' || vehicleClass === 'bus') {
      // Iconic Nepali mountain highway musical air-horn (Sa–Ga–Pa warm brass cadence!)
      const notes = [293.66, 369.99, 440.0, 587.33];
      notes.forEach((f, idx) => {
        if (!this.ctx || !this.masterGain) return;
        const st = now + idx * 0.095;
        const osc = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        const bp = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc2.type = 'triangle';
        osc.frequency.value = f;
        osc2.frequency.value = f * 1.004;
        bp.type = 'bandpass';
        bp.frequency.value = f * 2.1;
        bp.Q.value = 1.8;
        g.gain.setValueAtTime(0.001, st);
        g.gain.linearRampToValueAtTime(0.14, st + 0.018);
        g.gain.exponentialRampToValueAtTime(0.001, st + (idx === 3 ? 0.34 : 0.14));
        osc.connect(bp);
        osc2.connect(bp);
        bp.connect(g);
        g.connect(this.masterGain);
        if (this.reverbSend) g.connect(this.reverbSend);
        osc.start(st);
        osc2.start(st);
        osc.stop(st + 0.36);
        osc2.stop(st + 0.36);
      });
      return;
    }

    // Dual-tone automotive / motorcycle horn (warm filtered harmonic pair)
    const pair = vehicleClass === 'bike' ? [425, 535] : [349, 440];
    pair.forEach((freq) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const lp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      lp.type = 'lowpass';
      lp.frequency.value = 1400;
      lp.Q.value = 1.8;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.018);
      g.gain.setValueAtTime(0.1, now + 0.22);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.36);
    });
  }

  public playThunder() {
    if (!this.initialized || !this.ctx || !this.masterGain || !this.coloredNoiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.coloredNoiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(220, now);
    lp.frequency.exponentialRampToValueAtTime(48, now + 2.1);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.42, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 2.3);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 2.35);
  }

  /** Authentic Nepali Bronze Temple Bell / Tibetan Singing Bowl harmonic partial synthesizer */
  private playBronzeBell(fundamental: number, when: number, dur = 1.4, vol = 0.14, toMusicBus = false) {
    if (!this.ctx || !this.masterGain) return;
    const target = toMusicBus && this.musicGain ? this.musicGain : this.masterGain;
    // Real cast-bronze bell inharmonic overtone ratios (fundamental + minor 10th + fifth shimmer)
    const partials: Array<[number, number, number]> = [
      [1.0, 1.0, dur],
      [2.003, 0.42, dur * 0.72],
      [2.756, 0.28, dur * 0.56],
      [5.404, 0.12, dur * 0.34],
    ];
    for (const [ratio, weight, pDur] of partials) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(fundamental * ratio, when);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(vol * weight, when + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, when + pDur);
      osc.connect(g);
      g.connect(target);
      if (!toMusicBus && this.reverbSend) g.connect(this.reverbSend);
      osc.start(when);
      osc.stop(when + pDur + 0.03);
    }
  }

  /** Motorsport starting-grid light tone + brassy green-flag launch */
  public playCountdown(go: boolean) {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (go) {
      this.playBronzeBell(587.33, now, 0.85, 0.18, false);
      this.playBronzeBell(880.0, now + 0.04, 0.9, 0.14, false);
    } else {
      const osc = this.ctx.createOscillator();
      const lp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, now);
      lp.type = 'lowpass';
      lp.frequency.value = 1100;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.16, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.26);
    }
  }

  /** Realistic physical impact thud + metallic chassis scrape */
  public playImpact(intensity = 0.7) {
    if (!this.initialized || !this.ctx || !this.masterGain || !this.coloredNoiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const clamped = Math.max(0.2, Math.min(1, intensity));

    // Deep sub-bass body thud
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(115, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.19);
    sg.gain.setValueAtTime(0.001, now);
    sg.gain.linearRampToValueAtTime(0.32 * clamped, now + 0.006);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    sub.connect(sg);
    sg.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.24);

    // Metallic crunch burst
    const src = this.ctx.createBufferSource();
    src.buffer = this.coloredNoiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(680, now);
    bp.frequency.exponentialRampToValueAtTime(220, now + 0.2);
    bp.Q.value = 1.1;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.linearRampToValueAtTime(0.26 * clamped, now + 0.008);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.26);
  }

  public playBoostPad() {
    if (!this.initialized || !this.ctx || !this.masterGain || !this.coloredNoiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.coloredNoiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(360, now);
    bp.frequency.exponentialRampToValueAtTime(1850, now + 0.28);
    bp.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.2, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.36);
  }

  public playSectorChime(ahead: boolean) {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = ahead ? [587.33, 739.99, 880.0] : [587.33, 493.88];
    notes.forEach((f, idx) => this.playBronzeBell(f, now + idx * 0.08, 0.72, 0.11, false));
  }

  public playLapChime() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [587.33, 739.99, 880.0, 1174.66].forEach((f, idx) =>
      this.playBronzeBell(f, now + idx * 0.085, 0.95, 0.12, false)
    );
  }

  public playFinishFanfare(won: boolean) {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Authentic Nepali Pahadi pentatonic victory chime + warm bronze temple bell chord
    const notes = won ? [587.33, 659.25, 739.99, 880.0, 1174.66] : [587.33, 493.88, 440.0];
    notes.forEach((f, idx) => this.playBronzeBell(f, now + idx * 0.11, 1.45, 0.15, false));
  }

  /** Warm metallic bronze coin chime (Nepali Mohar coin clink — never a harsh beep!) */
  public playCoinPickup(combo = 1) {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Climb through the Nepali Bhupali pentatonic scale as combo grows!
    const scale = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66, 1318.51];
    const base = scale[Math.min(scale.length - 1, Math.max(0, combo - 1))];
    this.playBronzeBell(base, now, 0.42, 0.1, false);
  }

  public playMissionComplete() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [587.33, 739.99, 880.0, 1174.66].forEach((f, idx) =>
      this.playBronzeBell(f, now + idx * 0.1, 1.3, 0.15, false)
    );
  }

  // =========================================================================
  // AUTHENTIC NEPALESE FOLK INSTRUMENT SYNTHESIZER
  // (Breathy Bansuri, Bowed Nepali Sarangi, Two-Headed Madal, Tungna, Singing Bowl)
  // =========================================================================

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

  /** Authentic Two-Headed Nepali Madal (Bhale bass with khari paste + Pothi high treble + muted Ka slap) */
  private playMadalHit(type: 'dhin' | 'ta' | 'ka', when: number, vol = 0.24) {
    if (!this.ctx || !this.musicGain || !this.coloredNoiseBuffer) return;

    if (type === 'dhin') {
      // Open bass head (Bhale) with black khari tuning paste resonance (fundamental + pitched overtone!)
      const fund = this.ctx.createOscillator();
      const over = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const og = this.ctx.createGain();

      fund.type = 'sine';
      fund.frequency.setValueAtTime(144, when);
      fund.frequency.exponentialRampToValueAtTime(98, when + 0.065);
      fund.frequency.exponentialRampToValueAtTime(86, when + 0.24);

      over.type = 'triangle';
      over.frequency.setValueAtTime(226, when);
      over.frequency.exponentialRampToValueAtTime(196, when + 0.14);

      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(vol, when + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.27);

      og.gain.setValueAtTime(0.0001, when);
      og.gain.linearRampToValueAtTime(vol * 0.28, when + 0.005);
      og.gain.exponentialRampToValueAtTime(0.0001, when + 0.14);

      fund.connect(g);
      over.connect(og);
      g.connect(this.musicGain);
      og.connect(this.musicGain);
      fund.start(when);
      over.start(when);
      fund.stop(when + 0.29);
      over.stop(when + 0.16);

      // Soft warm palm attack transient
      const skin = this.ctx.createBufferSource();
      skin.buffer = this.coloredNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 340;
      bp.Q.value = 1.6;
      const sg = this.ctx.createGain();
      sg.gain.setValueAtTime(0.0001, when);
      sg.gain.linearRampToValueAtTime(vol * 0.42, when + 0.004);
      sg.gain.exponentialRampToValueAtTime(0.0001, when + 0.038);
      skin.connect(bp);
      bp.connect(sg);
      sg.connect(this.musicGain);
      skin.start(when);
      skin.stop(when + 0.045);
    } else if (type === 'ta') {
      // High resonant treble head (Pothi / Tang) — signature bright Nepali Madal ring!
      const tone = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      tone.type = 'triangle';
      tone.frequency.setValueAtTime(328, when);
      tone.frequency.exponentialRampToValueAtTime(268, when + 0.09);
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 540;
      bp.Q.value = 1.2;

      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(vol * 0.72, when + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.13);

      tone.connect(bp);
      bp.connect(g);
      g.connect(this.musicGain);
      tone.start(when);
      tone.stop(when + 0.15);

      // Crisp finger rim tap
      const tap = this.ctx.createBufferSource();
      tap.buffer = this.coloredNoiseBuffer;
      const tbp = this.ctx.createBiquadFilter();
      tbp.type = 'bandpass';
      tbp.frequency.value = 1480;
      tbp.Q.value = 2.6;
      const tg = this.ctx.createGain();
      tg.gain.setValueAtTime(0.0001, when);
      tg.gain.linearRampToValueAtTime(vol * 0.45, when + 0.003);
      tg.gain.exponentialRampToValueAtTime(0.0001, when + 0.045);
      tap.connect(tbp);
      tbp.connect(tg);
      tg.connect(this.musicGain);
      tap.start(when);
      tap.stop(when + 0.055);
    } else {
      // Crisp muted woody hand slap (Ka / Chhak)
      const slap = this.ctx.createBufferSource();
      slap.buffer = this.coloredNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1120;
      bp.Q.value = 3.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(vol * 0.56, when + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.055);
      slap.connect(bp);
      bp.connect(g);
      g.connect(this.musicGain);
      slap.start(when);
      slap.stop(when + 0.065);
    }
  }

  /** Authentic Breathy Himalayan Bamboo Bansuri with expressive Meend glide & delayed natural vibrato */
  private playBansuriNote(freq: number, when: number, dur: number, vol = 0.16) {
    if (!this.ctx || !this.musicGain || !this.coloredNoiseBuffer) return;

    const fund = this.ctx.createOscillator();
    const harm2 = this.ctx.createOscillator();
    fund.type = 'sine';
    harm2.type = 'sine';

    // Expressive Nepali meend (smooth pitch glide from approaching grace tone)
    const startFreq =
      Math.abs(this.lastMelodyFreq - freq) < freq * 0.45 && Math.abs(this.lastMelodyFreq - freq) > 5
        ? this.lastMelodyFreq * 0.35 + freq * 0.65
        : freq * 0.965;
    this.lastMelodyFreq = freq;

    fund.frequency.setValueAtTime(startFreq, when);
    fund.frequency.exponentialRampToValueAtTime(freq, when + Math.min(0.095, dur * 0.25));
    harm2.frequency.setValueAtTime(startFreq * 2, when);
    harm2.frequency.exponentialRampToValueAtTime(freq * 2, when + Math.min(0.095, dur * 0.25));

    // Natural delayed breath vibrato (blooms gently after attack!)
    const vib = this.ctx.createOscillator();
    const vibG = this.ctx.createGain();
    vib.type = 'sine';
    vib.frequency.value = 5.1;
    vibG.gain.setValueAtTime(0.001, when);
    vibG.gain.linearRampToValueAtTime(0.001, when + Math.min(0.14, dur * 0.3));
    vibG.gain.linearRampToValueAtTime(freq * 0.011, when + Math.min(0.32, dur * 0.72));
    vib.connect(vibG);
    vibG.connect(fund.frequency);

    const h2G = this.ctx.createGain();
    h2G.gain.value = 0.16;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2400;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(vol, when + Math.min(0.075, dur * 0.22));
    env.gain.setValueAtTime(vol * 0.86, when + Math.max(0.09, dur * 0.72));
    env.gain.exponentialRampToValueAtTime(0.0001, when + dur);

    fund.connect(lp);
    harm2.connect(h2G);
    h2G.connect(lp);
    lp.connect(env);
    env.connect(this.musicGain);

    // Authentic bamboo air-jet breathiness (bandpass breath noise tracking flute register!)
    const breath = this.ctx.createBufferSource();
    breath.buffer = this.coloredNoiseBuffer;
    const bFilter = this.ctx.createBiquadFilter();
    bFilter.type = 'bandpass';
    bFilter.frequency.value = Math.min(3600, freq * 3.1);
    bFilter.Q.value = 3.6;
    const bEnv = this.ctx.createGain();
    bEnv.gain.setValueAtTime(0.0001, when);
    bEnv.gain.linearRampToValueAtTime(vol * 0.26, when + 0.045);
    bEnv.gain.exponentialRampToValueAtTime(0.0001, when + dur * 0.88);
    breath.connect(bFilter);
    bFilter.connect(bEnv);
    bEnv.connect(this.musicGain);

    fund.start(when);
    harm2.start(when);
    vib.start(when);
    breath.start(when);
    fund.stop(when + dur + 0.04);
    harm2.stop(when + dur + 0.04);
    vib.stop(when + dur + 0.04);
    breath.stop(when + dur + 0.04);
  }

  /** Iconic Nepali Gandharva Sarangi (four-string carved wooden bowed folk fiddle!) */
  private playSarangiNote(freq: number, when: number, dur: number, vol = 0.14) {
    if (!this.ctx || !this.musicGain || !this.engineWaves) return;

    const osc = this.ctx.createOscillator();
    osc.setPeriodicWave(this.engineWaves.sarangi);

    // Expressive folk fiddle slide into the note
    osc.frequency.setValueAtTime(freq * 0.955, when);
    osc.frequency.exponentialRampToValueAtTime(freq, when + Math.min(0.085, dur * 0.24));

    const vib = this.ctx.createOscillator();
    const vibG = this.ctx.createGain();
    vib.type = 'sine';
    vib.frequency.value = 5.8;
    vibG.gain.setValueAtTime(0.001, when);
    vibG.gain.linearRampToValueAtTime(freq * 0.013, when + Math.min(0.24, dur * 0.6));
    vib.connect(vibG);
    vibG.connect(osc.frequency);

    // Dual wooden Sarangi soundbox body formants (warm woody nasal Nepali timbre!)
    const f1 = this.ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.value = 460;
    f1.Q.value = 2.1;

    const f2 = this.ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.frequency.value = 1340;
    f2.Q.value = 2.4;

    const mix = this.ctx.createGain();
    mix.gain.setValueAtTime(0.0001, when);
    mix.gain.linearRampToValueAtTime(vol * 1.35, when + Math.min(0.07, dur * 0.22));
    mix.gain.setValueAtTime(vol * 1.05, when + Math.max(0.08, dur * 0.72));
    mix.gain.exponentialRampToValueAtTime(0.0001, when + dur);

    osc.connect(f1);
    osc.connect(f2);
    f1.connect(mix);
    f2.connect(mix);
    mix.connect(this.musicGain);

    osc.start(when);
    vib.start(when);
    osc.stop(when + dur + 0.04);
    vib.stop(when + dur + 0.04);
  }

  /** Physical Karplus-Strong Himalayan Tungna / Acoustic Guitar pluck (true acoustic string tone!) */
  private playPluckNote(freq: number, when: number, dur = 0.65, vol = 0.15) {
    if (!this.ctx || !this.musicGain) return;
    const key = `${Math.round(freq * 2)}:${Math.round(dur * 10)}`;
    let buf = this.pluckCache.get(key);
    if (!buf) {
      buf = createKarplusStrongBuffer(this.ctx, freq, Math.max(0.45, dur), 0.993);
      if (this.pluckCache.size > 96) this.pluckCache.clear();
      this.pluckCache.set(key, buf);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = Math.min(2600, freq * 4.5);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, when);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.musicGain);
    src.start(when);
  }

  /** Warm Tanpura / Himalayan open Sa–Pa folk drone (gives instant deep Nepalese grounding) */
  private playTanpuraDrone(rootHz: number, when: number, dur = 3.2, vol = 0.036) {
    if (!this.ctx || !this.musicGain) return;
    for (const ratio of [1.0, 1.5]) {
      const osc = this.ctx.createOscillator();
      const lp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(rootHz * ratio, when);
      lp.type = 'lowpass';
      lp.frequency.value = 420;
      const w = ratio === 1.0 ? 1.0 : 0.52;
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(vol * w, when + 0.45);
      g.gain.setValueAtTime(vol * w * 0.85, when + dur - 0.6);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.musicGain);
      osc.start(when);
      osc.stop(when + dur + 0.05);
    }
  }

  /** Traditional Newari Bhusya / Jhyali bronze hand cymbals */
  private playCymbal(when: number, vol = 0.055) {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 4800;
    bp.Q.value = 2.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.14);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.musicGain);
    src.start(when);
    src.stop(when + 0.16);
  }

  /** Authentic Himalayan Bronze Singing Bowl / Temple Ghanta */
  private playChime(freq: number, when: number, vol = 0.11) {
    this.playBronzeBell(freq, when, 2.4, vol, true);
  }

  private startMusicLoop() {
    const track = this.musicTrack;
    if (track === 'off' || !this.ctx) return;

    // Warm natural acoustic tempos (spacious & organic, never frenetic MIDI!)
    const intervalMs =
      track === 'dhime'
        ? 195
        : track === 'dohori'
        ? 215
        : track === 'selo'
        ? 210
        : track === 'tharu'
        ? 215
        : track === 'thamel'
        ? 250
        : track === 'sherpa'
        ? 360
        : 245;

    // Original copyright-safe Nepali Raga Pahadi & Bhupali melodies (spacious acoustic phrasing!)
    const bansuriJhyaure = [
      587.33, 0, 0, 659.25, 739.99, 0, 880.0, 0, 739.99, 659.25, 0, 0,
      587.33, 0, 493.88, 440.0, 0, 0, 493.88, 587.33, 0, 659.25, 0, 0,
    ];
    const dohoriPluck = [
      293.66, 0, 440.0, 369.99, 0, 440.0, 329.63, 0, 440.0, 293.66, 0, 369.99,
      246.94, 0, 369.99, 329.63, 0, 369.99, 293.66, 0, 440.0, 293.66, 0, 0,
    ];
    const dohoriLead = [
      587.33, 0, 659.25, 739.99, 0, 880.0, 739.99, 0, 659.25, 587.33, 0, 0,
      0, 0, 587.33, 659.25, 739.99, 0, 659.25, 587.33, 493.88, 587.33, 0, 0,
    ];
    const seloMel = [
      523.25, 0, 659.25, 783.99, 0, 659.25, 587.33, 0,
      523.25, 0, 587.33, 659.25, 523.25, 0, 440.0, 0,
    ];
    const dhimeMel = [
      659.25, 0, 783.99, 880.0, 0, 783.99, 659.25, 0,
      587.33, 0, 659.25, 783.99, 659.25, 0, 523.25, 0,
    ];
    const tharuMel = [
      440.0, 0, 523.25, 587.33, 0, 523.25, 440.0, 0,
      392.0, 0, 440.0, 523.25, 440.0, 0, 392.0, 0,
    ];
    const sherpaMel = [
      587.33, 0, 0, 783.99, 880.0, 0, 1046.5, 0,
      880.0, 0, 783.99, 0, 659.25, 0, 587.33, 0,
    ];
    const thamelChords = [
      [293.66, 369.99, 440.0],
      [246.94, 329.63, 392.0],
      [220.0, 293.66, 369.99],
      [293.66, 369.99, 440.0],
    ];

    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || this.muted || this.musicTrack === 'off') return;
      const humanOffset = (Math.random() - 0.5) * 0.008;
      const t = this.ctx.currentTime + 0.025 + humanOffset;
      const curr = this.musicTrack;

      if (curr === 'bansuri') {
        // Serene 6/8 Himalayan Bansuri + Acoustic Tungna Pluck + Warm Madal
        const s24 = this.musicStep % 24;
        const j6 = this.musicStep % 6;
        if (j6 === 0) this.playMadalHit('dhin', t, 0.16);
        if (j6 === 3) this.playMadalHit('ta', t, 0.11);
        if (j6 === 5) this.playMadalHit('ka', t, 0.09);

        if (s24 === 0 || s24 === 12) this.playTanpuraDrone(146.83, t, 3.1, 0.036);
        const pf = dohoriPluck[s24];
        if (pf > 0) this.playPluckNote(pf, t, 0.85, 0.13);
        const bf = bansuriJhyaure[s24];
        if (bf > 0) this.playBansuriNote(bf, t, 0.68, 0.12);
      } else if (curr === 'dohori') {
        // Warm Acoustic Nepali Lok Dohori — Karplus-Strong Folk Guitar/Tungna + Mellow Madal + Gentle Flute
        const s24 = this.musicStep % 24;
        const j6 = this.musicStep % 6;
        if (j6 === 0) this.playMadalHit('dhin', t, 0.2);
        if (j6 === 2) this.playMadalHit('ka', t, 0.1);
        if (j6 === 3) this.playMadalHit('dhin', t, 0.15);
        if (j6 === 5) this.playMadalHit('ta', t, 0.14);
        if (s24 === 0 || s24 === 12) this.playTanpuraDrone(146.83, t, 2.7, 0.032);

        const pf = dohoriPluck[s24];
        if (pf > 0) this.playPluckNote(pf, t, 0.72, 0.16);
        const f = dohoriLead[s24];
        if (f > 0) {
          if (s24 < 12) this.playBansuriNote(f, t, 0.44, 0.11);
          else this.playPluckNote(f, t, 0.62, 0.14);
        }
      } else if (curr === 'selo') {
        // Acoustic Tamang Selo Damphu + Karplus-Strong Tungna Lute + Bansuri
        const s = this.musicStep % 16;
        if (s % 4 === 0 || s % 4 === 3) this.playMadalHit('dhin', t, 0.2);
        if (s % 4 === 2) this.playMadalHit('ta', t, 0.15);
        if (s === 0 || s === 8) this.playTanpuraDrone(130.81, t, 2.2, 0.032);
        const f = seloMel[s];
        if (f > 0) {
          this.playPluckNote(f * 0.5, t, 0.65, 0.16);
          if (s % 2 === 0) this.playBansuriNote(f, t, 0.38, 0.1);
        }
      } else if (curr === 'dhime') {
        // Kathmandu Newari Dhime drum + soft bronze cymbals + acoustic melody
        const s = this.musicStep % 16;
        if (s % 4 === 0 || s % 8 === 3 || s % 8 === 5) this.playMadalHit('dhin', t, 0.23);
        if (s % 2 === 0) this.playCymbal(t, 0.048);
        if (s % 4 === 2) this.playMadalHit('ta', t, 0.16);
        const f = dhimeMel[s];
        if (f > 0) this.playBansuriNote(f, t, 0.32, 0.11);
      } else if (curr === 'tharu') {
        // Terai Tharu Dholki + warm acoustic string plucks
        const s = this.musicStep % 16;
        if (s % 8 === 0 || s % 8 === 2 || s % 8 === 5) this.playMadalHit('dhin', t, 0.21);
        if (s % 8 === 1 || s % 8 === 4 || s % 8 === 6) this.playMadalHit('ta', t, 0.15);
        const f = tharuMel[s];
        if (f > 0) {
          this.playPluckNote(f, t, 0.55, 0.16);
          if (s % 4 === 0) this.playBansuriNote(f * 2, t, 0.45, 0.08);
        }
      } else if (curr === 'sherpa') {
        // High-altitude Everest / Mustang Singing Bowl + Serene Bansuri
        const s = this.musicStep % 16;
        if (s === 0) {
          this.playChime(293.66, t, 0.12);
          this.playTanpuraDrone(146.83, t, 5.4, 0.042);
        }
        if (s === 8) this.playChime(440.0, t, 0.09);
        const f = sherpaMel[s];
        if (f > 0) this.playBansuriNote(f, t, 0.96, 0.12);
      } else {
        // Thamel Acoustic Unplugged Folk Guitar + Gentle Madal
        const s = this.musicStep % 16;
        if (s % 4 === 0) this.playMadalHit('dhin', t, 0.14);
        if (s % 4 === 2) this.playMadalHit('ta', t, 0.1);
        const chord = thamelChords[Math.floor(s / 4) % thamelChords.length];
        if (s % 2 === 0) this.playPluckNote(chord[s % 3], t, 0.85, 0.15);
        if (s % 4 === 0) this.playPluckNote(chord[0] * 0.5, t, 1.0, 0.14);
      }

      this.musicStep++;
    }, intervalMs);
  }

  /** Natural melodic Himalayan birdsong (ambient valley chirps & eagles) */
  public maybePlayBirdsong(rainLevel: number) {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted || rainLevel > 0.45) return;
    const nowMs = performance.now();
    if (nowMs - this.lastBirdTs < 4200 + Math.random() * 4800) return;
    this.lastBirdTs = nowMs;

    const t = this.ctx.currentTime;
    const notes = 2 + Math.floor(Math.random() * 3);
    const base = 1850 + Math.random() * 900;
    for (let i = 0; i < notes; i++) {
      const st = t + i * 0.13;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base + i * 160, st);
      osc.frequency.exponentialRampToValueAtTime(base + 340 + i * 120, st + 0.085);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(0.04, st + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.11);
      osc.connect(g);
      g.connect(this.masterGain);
      if (this.reverbSend) g.connect(this.reverbSend);
      osc.start(st);
      osc.stop(st + 0.12);
    }
  }

  /** Authentic Nepali Brass Temple / Shop Door Ghanta Bell */
  public playShopBell() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playBronzeBell(880, now, 0.9, 0.12, false);
    this.playBronzeBell(1174.66, now + 0.09, 0.95, 0.1, false);
  }

  /** Realistic mechanical ignition crank / turbine start on vehicle switch */
  public playVehicleSwitch(vehicleClass: VehicleClass) {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (vehicleClass === 'plane' || vehicleClass === 'jet' || vehicleClass === 'heli') {
      this.playTurboSpool();
      return;
    }
    const osc = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    const startF = vehicleClass === 'truck' || vehicleClass === 'bus' ? 58 : vehicleClass === 'car' || vehicleClass === 'suv' ? 86 : 112;
    osc.frequency.setValueAtTime(startF, now);
    osc.frequency.exponentialRampToValueAtTime(startF * 2.1, now + 0.16);
    osc.frequency.exponentialRampToValueAtTime(startF * 1.15, now + 0.36);
    lp.type = 'lowpass';
    lp.frequency.value = 540;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  public dispose() {
    this.stopMusicLoop();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.initialized = false;
  }
}

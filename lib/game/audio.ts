import { AudioSettings, DEFAULT_AUDIO_SETTINGS, SpeciesId, WeaponId } from './types';

export type AnimalSoundKind = 'call' | 'mating' | 'grunt' | 'eat' | 'alert' | 'step';

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

export class SoundSynth {
  private ctx: AudioContext | null = null;
  private rainGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private rainStarted = false;
  private lastRainLevel = 0;
  private lastWindSpeed = 2.0;
  private bikeStarted = false;
  private bikeMasterGain: GainNode | null = null;
  private bikeFilter: BiquadFilterNode | null = null;
  private bikeOscSub: OscillatorNode | null = null;
  private bikeOscHarm: OscillatorNode | null = null;
  private bikeOscAir: OscillatorNode | null = null;
  private lastBikeActive = false;
  private lastBikeSpeedRatio = 0;
  private lastBikeProximity = 0;
  private lastBikeBank = 0;
  private lastSoundPlayAt: Record<AnimalSoundKind, number> = {
    call: -99,
    mating: -99,
    grunt: -99,
    eat: -99,
    alert: -99,
    step: -99,
  };
  private audio: AudioSettings = { ...DEFAULT_AUDIO_SETTINGS };

  public setAudioSettings(next: Partial<AudioSettings>): void {
    this.audio = {
      master: clamp01(next.master ?? this.audio.master),
      sfx: clamp01(next.sfx ?? this.audio.sfx),
      ambient: clamp01(next.ambient ?? this.audio.ambient),
      wildlife: clamp01(next.wildlife ?? this.audio.wildlife),
      footsteps: clamp01(next.footsteps ?? this.audio.footsteps),
    };
    this.setRainVolume(this.lastRainLevel);
    this.setWindSpeed(this.lastWindSpeed);
    this.updateHoverBikeHum(
      this.lastBikeActive,
      this.lastBikeSpeedRatio,
      this.lastBikeProximity,
      this.lastBikeBank
    );
  }

  private gainFor(channel: keyof Omit<AudioSettings, 'master'>): number {
    return clamp01(this.audio.master) * clamp01(this.audio[channel]);
  }

  private ensureCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private connectPanned(
    ctx: AudioContext,
    node: AudioNode,
    pan: number
  ): AudioNode {
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(panner);
      panner.connect(ctx.destination);
      return panner;
    }
    node.connect(ctx.destination);
    return node;
  }

  public initRainLoop(): void {
    const ctx = this.ensureCtx();
    if (!ctx || this.rainStarted) return;
    this.rainStarted = true;

    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.45;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1150;
    filter.Q.value = 0.7;

    const gain = ctx.createGain();
    gain.gain.value = 0;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
    this.rainGain = gain;
    this.rainFilter = filter;

    // Continuous wind loop (low-mid filtered noise modulated by windSpeed)
    const windBuf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const wData = windBuf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < wData.length; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.03 * white) / 1.03;
      wData[i] = lastOut * 2.2;
    }
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = windBuf;
    windSrc.loop = true;

    const windFilt = ctx.createBiquadFilter();
    windFilt.type = 'bandpass';
    windFilt.frequency.value = 280;
    windFilt.Q.value = 0.85;

    const windG = ctx.createGain();
    windG.gain.value = 0;

    windSrc.connect(windFilt);
    windFilt.connect(windG);
    windG.connect(ctx.destination);
    windSrc.start();
    this.windFilter = windFilt;
    this.windGain = windG;
  }

  public setRainVolume(volume: number, isHeavy = false): void {
    this.lastRainLevel = clamp01(volume);
    const ctx = this.ctx;
    if (!ctx || !this.rainGain) return;
    const target = this.lastRainLevel * (isHeavy ? 0.12 : 0.075) * this.gainFor('ambient');
    this.rainGain.gain.setTargetAtTime(target, ctx.currentTime, 0.35);
    if (this.rainFilter) {
      this.rainFilter.frequency.setTargetAtTime(isHeavy ? 1480 : 1080, ctx.currentTime, 0.5);
    }
  }

  public setWindSpeed(windSpeed: number): void {
    this.lastWindSpeed = Math.max(0, windSpeed);
    const ctx = this.ctx;
    if (!ctx || !this.windGain || !this.windFilter) return;
    const norm = Math.min(1, this.lastWindSpeed / 14);
    const target = (0.015 + norm * 0.095) * this.gainFor('ambient');
    this.windGain.gain.setTargetAtTime(target, ctx.currentTime, 0.5);
    this.windFilter.frequency.setTargetAtTime(190 + norm * 390, ctx.currentTime, 0.6);
  }

  public playThunder(): void {
    const volMul = this.gainFor('ambient');
    if (volMul <= 0.001) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 3.2;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) {
      const t = i / ch.length;
      const env = Math.sin(Math.min(1, t * 7) * (Math.PI / 2)) * Math.pow(1 - t, 1.8);
      ch[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(190, now);
    filt.frequency.exponentialRampToValueAtTime(52, now + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.28 * volMul, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filt);
    filt.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  public playWeaponFire(weaponId: WeaponId): void {
    const volMul = this.gainFor('sfx');
    if (volMul <= 0.001) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (weaponId === 'solstice_bow') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.16);
      gain.gain.setValueAtTime(0.2 * volMul, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.19);
      return;
    }

    // Multi-layered realistic firearm synthesis:
    // 1. Soft-clip saturation curve so transients crack/pop crisply like a real shot
    const isHeavy = weaponId === 'thumper_carbine';
    const isRifle = weaponId === 'viper7';
    const isMagnum = weaponId === 'obsidian_magnum';
    const dur = isHeavy ? 0.92 : isRifle ? 0.78 : isMagnum ? 0.62 : 0.65;

    const makeSoftClip = (drive: number): WaveShaperNode => {
      const shaper = ctx.createWaveShaper();
      const samples = 256;
      const curve = new Float32Array(samples);
      for (let i = 0; i < samples; i++) {
        const x = (i * 2) / samples - 1;
        curve[i] = Math.tanh(x * drive);
      }
      shaper.curve = curve;
      return shaper;
    };

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime((isHeavy ? 0.95 : isRifle ? 0.88 : 0.84) * volMul, now);
    const clip = makeSoftClip(isHeavy ? 3.2 : 2.8);
    clip.connect(masterGain);
    masterGain.connect(ctx.destination);

    // Layer 1: Razor-sharp supersonic muzzle crack / pop (first ~28ms)
    const crackDur = isMagnum ? 0.032 : 0.026;
    const crackBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * crackDur), ctx.sampleRate);
    const cData = crackBuf.getChannelData(0);
    for (let i = 0; i < cData.length; i++) {
      const t = i / cData.length;
      cData[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.6);
    }
    const crackSrc = ctx.createBufferSource();
    crackSrc.buffer = crackBuf;
    const crackHp = ctx.createBiquadFilter();
    crackHp.type = 'bandpass';
    crackHp.frequency.setValueAtTime(isMagnum ? 2400 : isRifle ? 2100 : 1600, now);
    crackHp.Q.setValueAtTime(0.65, now);
    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(1.15, now);
    crackGain.gain.exponentialRampToValueAtTime(0.01, now + crackDur);
    crackSrc.connect(crackHp);
    crackHp.connect(crackGain);
    crackGain.connect(clip);
    crackSrc.start(now);

    // Layer 2: Primary muzzle blast / bang (shaped broadband roar)
    const blastDur = isHeavy ? 0.34 : isRifle ? 0.28 : 0.22;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * blastDur), ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) {
      const t = i / ch.length;
      const env = Math.exp(-t * (isHeavy ? 6.2 : 7.8));
      ch[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(isRifle ? 5200 : isHeavy ? 3800 : 4600, now);
    filter.frequency.exponentialRampToValueAtTime(isHeavy ? 180 : 280, now + blastDur);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.95, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + blastDur);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(clip);
    noise.start(now);

    // Layer 3: Low-end chest punch / boom
    const punch = ctx.createOscillator();
    const pGain = ctx.createGain();
    punch.type = 'triangle';
    punch.frequency.setValueAtTime(isHeavy ? 165 : isRifle ? 195 : 230, now);
    punch.frequency.exponentialRampToValueAtTime(isHeavy ? 32 : 42, now + (isHeavy ? 0.19 : 0.14));
    pGain.gain.setValueAtTime(isHeavy ? 0.85 : 0.72, now);
    pGain.gain.exponentialRampToValueAtTime(0.001, now + (isHeavy ? 0.2 : 0.15));
    punch.connect(pGain);
    pGain.connect(clip);
    punch.start(now);
    punch.stop(now + 0.22);

    // Layer 4: Rolling outdoor canyon echo tail
    const echoBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const eData = echoBuf.getChannelData(0);
    for (let i = 0; i < eData.length; i++) {
      const t = i / eData.length;
      const swell = Math.min(1, t * 14) * Math.exp(-t * 3.8);
      eData[i] = (Math.random() * 2 - 1) * swell;
    }
    const echoSrc = ctx.createBufferSource();
    echoSrc.buffer = echoBuf;
    const echoLp = ctx.createBiquadFilter();
    echoLp.type = 'lowpass';
    echoLp.frequency.setValueAtTime(isHeavy ? 950 : 1200, now);
    echoLp.frequency.exponentialRampToValueAtTime(220, now + dur);
    const echoGain = ctx.createGain();
    echoGain.gain.setValueAtTime(0.001, now);
    echoGain.gain.linearRampToValueAtTime(0.24 * volMul, now + 0.045);
    echoGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    echoSrc.connect(echoLp);
    echoLp.connect(echoGain);
    echoGain.connect(ctx.destination);
    echoSrc.start(now);
  }

  public playFootstep(volume = 0.08): void {
    const volMul = this.gainFor('footsteps');
    if (volMul <= 0.001) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(95 + Math.random() * 25, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.07);
    gain.gain.setValueAtTime(Math.min(0.18, volume) * volMul, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  /**
   * Procedural 3D-attenuated wildlife vocals & footsteps matched to Earthly counterparts:
   * - sporewalker: elk/moose bugle & nasal bleat
   * - gloomboar: wild hog grunts & snorts
   * - voidhare: rabbit chirp/squeak & foot thumps
   * - rimeprowler: panther growl/chuff
   * - miredrake: alligator low bellow & hiss
   */
  public playAnimalSound(
    speciesId: SpeciesId,
    isMale: boolean,
    kind: AnimalSoundKind,
    distance: number,
    pan: number,
    rainMask = 1.0
  ): void {
    // Distinct sound travel distance (meters) per vocalization/action type
    const travelDist =
      kind === 'mating'
        ? speciesId === 'sporewalker'
          ? 300
          : 240
        : kind === 'alert'
          ? 200
          : kind === 'call' || kind === 'grunt'
            ? 185
            : kind === 'eat'
              ? 48
              : speciesId === 'sporewalker'
                ? 68
                : speciesId === 'voidhare'
                  ? 32
                  : 52;
    if (distance > travelDist) return;

    const channel = kind === 'step' ? 'footsteps' : 'wildlife';
    const volMul = this.gainFor(channel);
    if (volMul <= 0.001) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;

    // Natural acoustic distance falloff (carried clearly across valleys instead of dying off steeply)
    const distRatio = 1 - Math.min(1, distance / travelDist);
    const distAtten = Math.pow(distRatio, 1.2);
    const isVocal = kind === 'call' || kind === 'mating' || kind === 'alert' || kind === 'grunt';
    const peakBase = isVocal ? 0.48 : 0.28;
    const finalGain = Math.min(peakBase, volMul * distAtten * rainMask * peakBase);
    if (finalGain < 0.012) return;

    // Global anti-spam cooldowns so overlapping animals never overwhelm the player
    // (Checked AFTER distance attenuation so faint far-away calls never mute closer animals!)
    const cooldown =
      kind === 'mating'
        ? 4.2
        : kind === 'alert'
          ? 2.6
          : kind === 'call' || kind === 'grunt'
            ? 2.8
            : kind === 'eat'
              ? 2.4
              : 0.28;
    const nowRaw = ctx.currentTime;
    if (nowRaw - this.lastSoundPlayAt[kind] < cooldown) return;
    if (finalGain >= 0.025 || kind === 'step') {
      this.lastSoundPlayAt[kind] = nowRaw;
    }

    // Subtle speed-of-sound propagation delay (343 m/s) capped for responsiveness
    const travelDelay = Math.min(0.65, distance / 343);
    const now = nowRaw + travelDelay;

    if (kind === 'step') {
      const heavy = speciesId === 'sporewalker' ? 0.85 : speciesId === 'voidhare' ? 0.45 : 0.65;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const baseF = speciesId === 'sporewalker' ? 68 : speciesId === 'voidhare' ? 145 : 92;
      osc.frequency.setValueAtTime(baseF + Math.random() * 18, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.075);
      gain.gain.setValueAtTime(finalGain * heavy, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(gain);
      this.connectPanned(ctx, gain, pan);
      osc.start(now);
      osc.stop(now + 0.085);
      return;
    }

    if (kind === 'eat') {
      // Soft rhythmic forage crunch / snuffle
      const dur = 0.14;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < ch.length; i++) {
        ch[i] = (Math.random() * 2 - 1) * Math.sin((i / ch.length) * Math.PI);
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.value = speciesId === 'voidhare' ? 1900 : 760;
      filt.Q.value = 1.6;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(finalGain * 0.48, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      noise.connect(filt);
      filt.connect(gain);
      this.connectPanned(ctx, gain, pan);
      noise.start(now);
      return;
    }

    // Species-specific vocalization synthesis
    const osc = ctx.createOscillator();
    const filt = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    let dur = 0.35;

    if (speciesId === 'sporewalker') {
      // Elk / Moose: male bugle (low-high-low) vs female soft bleat
      osc.type = 'sawtooth';
      filt.type = 'bandpass';
      if (kind === 'mating' && isMale) {
        dur = 1.15;
        osc.frequency.setValueAtTime(160, now);
        osc.frequency.exponentialRampToValueAtTime(490, now + 0.35);
        osc.frequency.exponentialRampToValueAtTime(210, now + dur);
        filt.frequency.value = 640;
      } else if (kind === 'alert') {
        dur = 0.28;
        osc.frequency.setValueAtTime(isMale ? 220 : 340, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + dur);
        filt.frequency.value = 720;
      } else {
        dur = 0.52;
        osc.frequency.setValueAtTime(isMale ? 150 : 285, now);
        osc.frequency.exponentialRampToValueAtTime(isMale ? 115 : 225, now + dur);
        filt.frequency.value = 520;
      }
      filt.Q.value = 2.4;
    } else if (speciesId === 'gloomboar') {
      // Wild boar: throaty grunts & snorts
      osc.type = 'sawtooth';
      filt.type = 'lowpass';
      dur = kind === 'mating' ? 0.5 : 0.24;
      osc.frequency.setValueAtTime(isMale ? 115 : 155, now);
      osc.frequency.exponentialRampToValueAtTime(isMale ? 68 : 98, now + dur);
      filt.frequency.value = kind === 'alert' ? 680 : 420;
    } else if (speciesId === 'voidhare') {
      // Rabbit / Hare: quiet high chirp / squeak
      osc.type = 'triangle';
      filt.type = 'highpass';
      dur = kind === 'alert' ? 0.22 : 0.16;
      osc.frequency.setValueAtTime(isMale ? 680 : 860, now);
      osc.frequency.exponentialRampToValueAtTime(isMale ? 480 : 620, now + dur);
      filt.frequency.value = 420;
    } else if (speciesId === 'veilwing') {
      // Glider: airy high melodic chirp/whistle
      osc.type = 'sine';
      filt.type = 'bandpass';
      dur = kind === 'alert' ? 0.28 : 0.34;
      osc.frequency.setValueAtTime(isMale ? 1120 : 1380, now);
      osc.frequency.exponentialRampToValueAtTime(isMale ? 780 : 980, now + dur);
      filt.frequency.value = 1250;
      filt.Q.value = 2.2;
    } else if (speciesId === 'rimeprowler') {
      // Big cat: low growl / cough-roar
      osc.type = 'sawtooth';
      filt.type = 'lowpass';
      dur = kind === 'mating' ? 0.85 : 0.48;
      osc.frequency.setValueAtTime(isMale ? 84 : 112, now);
      osc.frequency.exponentialRampToValueAtTime(isMale ? 56 : 74, now + dur);
      filt.frequency.value = kind === 'alert' ? 580 : 340;
    } else {
      // miredrake (Alligator): deep sub-bass bellow / hiss
      osc.type = 'sawtooth';
      filt.type = 'lowpass';
      dur = kind === 'mating' ? 1.05 : 0.55;
      osc.frequency.setValueAtTime(isMale ? 58 : 78, now);
      osc.frequency.exponentialRampToValueAtTime(isMale ? 38 : 54, now + dur);
      filt.frequency.value = kind === 'alert' ? 900 : 210;
    }

    const peak =
      finalGain * (kind === 'mating' ? 1.0 : kind === 'alert' ? 0.92 : 0.65);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + Math.min(0.08, dur * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(filt);
    filt.connect(gain);
    this.connectPanned(ctx, gain, pan);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  public playChime(freq = 640): void {
    const volMul = this.gainFor('sfx');
    if (volMul <= 0.001) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.28, now + 0.14);
    gain.gain.setValueAtTime(0.11 * volMul, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public initHoverBikeLoop(): void {
    const ctx = this.ensureCtx();
    if (!ctx || this.bikeStarted) return;
    this.bikeStarted = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    filter.Q.value = 2.6;

    const master = ctx.createGain();
    master.gain.value = 0;

    // 1. Deep weightless magnetic hum
    const oscSub = ctx.createOscillator();
    const gSub = ctx.createGain();
    oscSub.type = 'sine';
    oscSub.frequency.value = 62;
    gSub.gain.value = 0.55;
    oscSub.connect(gSub);
    gSub.connect(filter);

    // 2. Silky TRON light-cycle harmonic glide
    const oscHarm = ctx.createOscillator();
    const gHarm = ctx.createGain();
    oscHarm.type = 'triangle';
    oscHarm.frequency.value = 124;
    oscHarm.detune.value = 4;
    gHarm.gain.value = 0.24;
    oscHarm.connect(gHarm);
    gHarm.connect(filter);

    // 3. Very faint glassy turbine shimmer overtone
    const oscAir = ctx.createOscillator();
    const gAir = ctx.createGain();
    oscAir.type = 'sine';
    oscAir.frequency.value = 372;
    gAir.gain.value = 0.065;
    oscAir.connect(gAir);
    gAir.connect(filter);

    // Subtle slow LFO pulse for breathing hover energy
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 3.6;
    lfoGain.gain.value = 4.5;
    lfo.connect(lfoGain);
    lfoGain.connect(oscHarm.frequency);

    filter.connect(master);
    master.connect(ctx.destination);

    oscSub.start();
    oscHarm.start();
    oscAir.start();
    lfo.start();

    this.bikeFilter = filter;
    this.bikeMasterGain = master;
    this.bikeOscSub = oscSub;
    this.bikeOscHarm = oscHarm;
    this.bikeOscAir = oscAir;
  }

  /**
   * Smoothly updates the very light TRON-style hover bike hum.
   * - `mounted`: true while riding the bike
   * - `speedRatio`: 0..1 fraction of max speed
   * - `proximity`: 0..1 when standing near the parked bike (1 = right next to it, 0 = >=16m away)
   * - `bankAmt`: 0..1 steering lean intensity for subtle cornering shimmer
   */
  public updateHoverBikeHum(
    mounted: boolean,
    speedRatio: number,
    proximity: number,
    bankAmt = 0
  ): void {
    this.lastBikeActive = mounted;
    this.lastBikeSpeedRatio = clamp01(speedRatio);
    this.lastBikeProximity = clamp01(proximity);
    this.lastBikeBank = clamp01(bankAmt);

    if (!this.bikeStarted && (mounted || proximity > 0.02)) {
      if (!this.ctx || this.ctx.state !== 'running') return;
      this.initHoverBikeLoop();
    }
    if (
      !this.ctx ||
      !this.bikeMasterGain ||
      !this.bikeFilter ||
      !this.bikeOscSub ||
      !this.bikeOscHarm ||
      !this.bikeOscAir
    ) {
      return;
    }

    const volMul = this.gainFor('sfx');
    const now = this.ctx.currentTime;
    const sr = this.lastBikeSpeedRatio;
    const prox = this.lastBikeProximity;
    const bank = this.lastBikeBank;

    if (volMul <= 0.001 || (!mounted && prox <= 0.01)) {
      this.bikeMasterGain.gain.setTargetAtTime(0, now, 0.09);
      return;
    }

    // Keep volume intentionally very light & airy
    const targetGain = mounted
      ? volMul * (0.042 + sr * 0.056 + bank * 0.012)
      : volMul * (0.024 * prox * prox);
    const subHz = mounted ? 62 + sr * 56 + bank * 8 : 58;
    const harmHz = mounted ? 124 + sr * 168 + bank * 22 : 116;
    const airHz = mounted ? 372 + sr * 310 + bank * 40 : 348;
    const cutoff = mounted ? 320 + sr * 760 + bank * 140 : 250;

    this.bikeMasterGain.gain.setTargetAtTime(targetGain, now, 0.08);
    this.bikeOscSub.frequency.setTargetAtTime(subHz, now, 0.07);
    this.bikeOscHarm.frequency.setTargetAtTime(harmHz, now, 0.07);
    this.bikeOscAir.frequency.setTargetAtTime(airHz, now, 0.07);
    this.bikeFilter.frequency.setTargetAtTime(cutoff, now, 0.09);
  }

  public playVitalHit(isVital: boolean): void {
    const volMul = this.gainFor('sfx');
    if (volMul <= 0.001) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isVital ? 520 : 280, now);
    osc.frequency.exponentialRampToValueAtTime(isVital ? 880 : 190, now + 0.11);
    gain.gain.setValueAtTime(0.14 * volMul, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }
}

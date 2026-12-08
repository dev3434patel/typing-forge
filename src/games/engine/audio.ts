export interface ArcadeAudioSettings {
  muted: boolean;
  volume: number;
  masterVolume?: number;
  musicVolume?: number;
  sfxVolume?: number;
}

export const AUDIO_STORAGE_KEY = 'sparowtype.arcade.audio.v1';

/** §7: Strictly <= 8 core procedural SFX covering all 10 gameplay feedback events. */
export const CORE_SFX_IDS = [
  'key-tick',
  'key-thunk',
  'lock-click',
  'word-explosion',
  'combo-chime',
  'damage-impact',
  'phase-warning',
  'fanfare-sting',
] as const;

export type CoreSfxId = (typeof CORE_SFX_IDS)[number];

export const MAX_STREAK_SEMITONES = 7;
export const MUSIC_DUCK_DB = -6;
export type MusicIntensity = 0 | 1 | 2;
export const MUSIC_DEFAULT_BPM = 112;
const MUSIC_LOOKAHEAD_SEC = 0.25;
const MUSIC_TICK_MS = 60;
/** Bar roots in semitones: i – VI – III – VII, a common driving minor loop. */
const MUSIC_PROGRESSION = [0, 8, 3, 10] as const;
const MUSIC_ARP = [0, 3, 7, 10, 12, 10, 7, 3] as const;
export const MUSIC_DUCK_LINEAR = Math.pow(10, MUSIC_DUCK_DB / 20); // ~0.501187

const SFX_COMP_THRESHOLD_DB = -14;
const SFX_COMP_KNEE_DB = 8;
const SFX_COMP_RATIO = 12;
const MAX_ACTIVE_VOICES = 24;
const ENVELOPE_SLOTS = 32;

function clampUnit(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(1, value))
    : fallback;
}

export function readAudioSettings(storage?: Pick<Storage, 'getItem'>): ArcadeAudioSettings {
  try {
    const value = JSON.parse(storage?.getItem(AUDIO_STORAGE_KEY) ?? '{}');
    const base: ArcadeAudioSettings = {
      muted: value.muted !== false,
      volume: clampUnit(value.volume, 0.25),
    };
    if (typeof value.masterVolume === 'number' && Number.isFinite(value.masterVolume)) {
      base.masterVolume = clampUnit(value.masterVolume, base.volume);
    }
    if (typeof value.musicVolume === 'number' && Number.isFinite(value.musicVolume)) {
      base.musicVolume = clampUnit(value.musicVolume, 0.6);
    }
    if (typeof value.sfxVolume === 'number' && Number.isFinite(value.sfxVolume)) {
      base.sfxVolume = clampUnit(value.sfxVolume, 0.85);
    }
    return base;
  } catch {
    return { muted: true, volume: 0.25 };
  }
}

/** §7: Pitch rises +1 semitone per 10-streak, capped at +7 semitones. */
export function computeStreakSemitones(streak: number): number {
  if (!Number.isFinite(streak) || streak <= 0) return 0;
  return Math.min(MAX_STREAK_SEMITONES, Math.floor(streak / 10));
}

export function semitonesToPlaybackRate(semitones: number): number {
  return Math.pow(2, semitones / 12);
}

/**
 * Analytic soft-knee compressor transfer curve matching our SFX `DynamicsCompressorNode`
 * (`threshold = -14 dB`, `knee = 8 dB`, `ratio = 12:1`).
 */
export function computeCompressedSfxAmplitude(rawLinearSum: number): number {
  const amp = Math.max(0, rawLinearSum);
  if (amp <= 1e-6) return 0;
  const inputDb = 20 * Math.log10(amp);
  const halfKnee = SFX_COMP_KNEE_DB * 0.5;
  let outputDb: number;
  if (inputDb <= SFX_COMP_THRESHOLD_DB - halfKnee) {
    outputDb = inputDb;
  } else if (inputDb >= SFX_COMP_THRESHOLD_DB + halfKnee) {
    outputDb = SFX_COMP_THRESHOLD_DB + (inputDb - SFX_COMP_THRESHOLD_DB) / SFX_COMP_RATIO;
  } else {
    const x = inputDb - SFX_COMP_THRESHOLD_DB + halfKnee;
    outputDb = inputDb + ((1 / SFX_COMP_RATIO - 1) * x * x) / (2 * SFX_COMP_KNEE_DB);
  }
  return Math.pow(10, outputDb / 20);
}

interface EnvelopeSlot {
  active: boolean;
  startSec: number;
  durationSec: number;
  peakAmp: number;
}

/** Original oscillator & pre-decoded buffer motifs only. Context creation requires an explicit gesture. */
export class ArcadeAudio {
  private context: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicBusGain: GainNode | null = null;
  private sfxBusGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private predecoded: { hit: AudioBuffer; miss: AudioBuffer; click: AudioBuffer } | null = null;
  private active = new Set<AudioScheduledSourceNode>();

  /** Preallocated voice envelope ring buffer for deterministic peak/clip verification. */
  private readonly voiceEnvelopes: EnvelopeSlot[] = Array.from({ length: ENVELOPE_SLOTS }, () => ({
    active: false,
    startSec: 0,
    durationSec: 0,
    peakAmp: 0,
  }));
  private envelopeCursor = 0;
  private _peakEnvelope = 0;
  private _clipCount = 0;
  private _scheduledBeatCount = 0;
  private duckStartSec = -1;
  private duckEndSec = -1;
  private fallbackClockSec = 0;

  constructor(public settings: ArcadeAudioSettings) {}

  get masterVolume(): number {
    return clampUnit(this.settings.masterVolume ?? this.settings.volume, 0.25);
  }

  get musicVolume(): number {
    return clampUnit(this.settings.musicVolume, 0.6);
  }

  get sfxVolume(): number {
    return clampUnit(this.settings.sfxVolume, 0.85);
  }

  get peakEnvelope(): number {
    return this._peakEnvelope;
  }

  get clipCount(): number {
    return this._clipCount;
  }

  get hasCompressor(): boolean {
    return this.compressor !== null;
  }

  get scheduledBeatCount(): number {
    return this._scheduledBeatCount;
  }

  setMasterVolume(value: number): void {
    const clamped = clampUnit(value, this.masterVolume);
    this.settings = { ...this.settings, volume: clamped, masterVolume: clamped };
    this.syncBusGains();
  }

  setMusicVolume(value: number): void {
    const clamped = clampUnit(value, this.musicVolume);
    this.settings = { ...this.settings, musicVolume: clamped };
    this.syncBusGains();
  }

  setSfxVolume(value: number): void {
    const clamped = clampUnit(value, this.sfxVolume);
    this.settings = { ...this.settings, sfxVolume: clamped };
    this.syncBusGains();
  }

  /** §7: `M` toggles mute without losing volume slider values. */
  toggleMute(): boolean {
    const nextMuted = !this.settings.muted;
    this.settings = { ...this.settings, muted: nextMuted };
    this.syncBusGains();
    return nextMuted;
  }

  /** Advance internal fallback clock when testing audio envelopes at deterministic timestamps. */
  setReferenceTimeSec(timeSec: number): void {
    if (Number.isFinite(timeSec) && timeSec >= 0) {
      this.fallbackClockSec = timeSec;
    }
  }

  private nowSec(): number {
    if (this.context && typeof this.context.currentTime === 'number' && Number.isFinite(this.context.currentTime)) {
      return Math.max(this.context.currentTime, this.fallbackClockSec);
    }
    return this.fallbackClockSec;
  }

  private syncBusGains(): void {
    if (!this.context) return;
    const t = this.context.currentTime || 0;
    const master = this.settings.muted ? 0 : this.masterVolume;
    if (this.masterGain) {
      this.masterGain.gain.value = master;
    }
    if (this.sfxBusGain) {
      this.sfxBusGain.gain.value = this.sfxVolume;
    }
    if (this.musicBusGain) {
      const duckFactor = this.isMusicDuckedAt(t) ? MUSIC_DUCK_LINEAR : 1;
      this.musicBusGain.gain.setValueAtTime?.(this.musicVolume * duckFactor, t);
      this.musicBusGain.gain.value = this.musicVolume * duckFactor;
    }
  }

  private ensureGraph(ctx: AudioContext): void {
    if (!this.masterGain && typeof ctx.createGain === 'function') {
      const master = ctx.createGain();
      master.gain.value = this.settings.muted ? 0 : this.masterVolume;
      master.connect(ctx.destination);
      this.masterGain = master;
    }

    if (!this.compressor && typeof ctx.createDynamicsCompressor === 'function') {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = SFX_COMP_THRESHOLD_DB;
      comp.knee.value = SFX_COMP_KNEE_DB;
      comp.ratio.value = SFX_COMP_RATIO;
      comp.attack.value = 0.001;
      comp.release.value = 0.06;
      comp.connect(this.masterGain ?? ctx.destination);
      this.compressor = comp;
    }

    if (!this.sfxBusGain && typeof ctx.createGain === 'function') {
      const sfx = ctx.createGain();
      sfx.gain.value = this.sfxVolume;
      sfx.connect(this.compressor ?? this.masterGain ?? ctx.destination);
      this.sfxBusGain = sfx;
    }

    if (!this.musicBusGain && typeof ctx.createGain === 'function') {
      const music = ctx.createGain();
      music.gain.value = this.musicVolume;
      music.connect(this.masterGain ?? ctx.destination);
      this.musicBusGain = music;
    }

    if (!this.predecoded && typeof ctx.createBuffer === 'function') {
      const buildBuffer = (freq: number, dur: number, harmonic = 0) => {
        const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const ch = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          const t = i / ctx.sampleRate;
          const env = Math.min(1, t / 0.0025) * Math.exp(-t / (dur * 0.34));
          const wave =
            Math.sin(2 * Math.PI * freq * t) +
            (harmonic > 0 ? harmonic * Math.sin(4 * Math.PI * freq * t) : 0);
          ch[i] = (wave / (1 + harmonic)) * env;
        }
        return buf;
      };
      this.predecoded = {
        hit: buildBuffer(540, 0.032, 0.18),
        miss: buildBuffer(118, 0.048, 0.1),
        click: buildBuffer(880, 0.016, 0.12),
      };
    }
  }

  private sfxDestination(ctx: AudioContext): AudioNode {
    return this.sfxBusGain ?? this.compressor ?? this.masterGain ?? ctx.destination;
  }

  private recordVoiceEnvelope(startSec: number, durationSec: number, rawVoiceGain: number): void {
    const slot = this.voiceEnvelopes[this.envelopeCursor % ENVELOPE_SLOTS];
    this.envelopeCursor++;
    slot.active = true;
    slot.startSec = startSec;
    slot.durationSec = Math.max(0.005, durationSec);
    slot.peakAmp = Math.max(0, rawVoiceGain) * this.sfxVolume;

    const sampleOut = this.sampleOutputEnvelopeAt(startSec + 0.003);
    if (sampleOut > this._peakEnvelope) {
      this._peakEnvelope = sampleOut;
    }
    if (sampleOut > 1.0) {
      this._clipCount++;
    }
  }

  /** Evaluate post-compressor master output amplitude [0..1] at `timeSec`. */
  sampleOutputEnvelopeAt(timeSec: number): number {
    if (this.settings.muted) return 0;
    let rawSum = 0;
    for (let i = 0; i < ENVELOPE_SLOTS; i++) {
      const slot = this.voiceEnvelopes[i];
      if (!slot.active) continue;
      const elapsed = timeSec - slot.startSec;
      if (elapsed < 0 || elapsed > slot.durationSec) continue;
      const attack = Math.min(1, elapsed / 0.003);
      const decay = Math.exp(-elapsed / (slot.durationSec * 0.42));
      rawSum += slot.peakAmp * attack * decay;
    }
    const compressedSfx = computeCompressedSfxAmplitude(rawSum);
    const out = compressedSfx * this.masterVolume;
    return out;
  }

  resetPeakMeter(): void {
    this._peakEnvelope = 0;
    this._clipCount = 0;
    for (let i = 0; i < ENVELOPE_SLOTS; i++) {
      this.voiceEnvelopes[i].active = false;
    }
  }

  async unlock(): Promise<void> {
    if (this.settings.muted) return;
    try {
      this.context ??= new AudioContext({ latencyHint: 'interactive' });
      this.ensureGraph(this.context);
      if (this.context.state === 'suspended') await this.context.resume();
      this.syncBusGains();
    } catch {
      this.context = null;
    }
  }

  private getActiveContext(): AudioContext | null {
    if (
      this.context &&
      !this.settings.muted &&
      this.context.state === 'running' &&
      this.active.size < MAX_ACTIVE_VOICES
    ) {
      return this.context;
    }
    return null;
  }

  private playBuffer(
    buffer: AudioBuffer,
    rawGain: number,
    playbackRate = 1,
    atSec?: number,
    durationHintSec = 0.035,
  ): void {
    const context = this.getActiveContext();
    if (!context) return;
    this.ensureGraph(context);
    const startAt = Math.max(context.currentTime, atSec ?? this.nowSec());
    this.recordVoiceEnvelope(startAt, durationHintSec / Math.max(0.5, playbackRate), rawGain);

    if (typeof context.createBufferSource === 'function') {
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      if (source.playbackRate) {
        source.playbackRate.value = playbackRate;
      }
      gain.gain.value = Math.max(0.0001, rawGain);
      source.connect(gain).connect(this.sfxDestination(context));
      this.active.add(source);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        this.active.delete(source);
      };
      source.start(startAt);
    }
  }

  private scheduleSynthTone(
    frequency: number,
    lengthSec: number,
    rawGain: number,
    offsetSec = 0,
    waveType: OscillatorType = 'sine',
    endFrequency?: number,
  ): void {
    const context = this.getActiveContext();
    if (!context) return;
    this.ensureGraph(context);
    const at = Math.max(context.currentTime, this.nowSec()) + Math.max(0, offsetSec);
    this.recordVoiceEnvelope(at, lengthSec, rawGain);

    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = waveType;
    oscillator.frequency.value = frequency;
    if (endFrequency && oscillator.frequency.exponentialRampToValueAtTime) {
      oscillator.frequency.setValueAtTime?.(frequency, at);
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), at + lengthSec);
    }
    const peak = Math.max(0.0002, rawGain);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + Math.min(0.008, lengthSec * 0.35));
    gain.gain.exponentialRampToValueAtTime(0.0001, at + lengthSec);
    oscillator.connect(gain).connect(this.sfxDestination(context));
    this.active.add(oscillator);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
      this.active.delete(oscillator);
    };
    oscillator.start(at);
    oscillator.stop(at + lengthSec + 0.01);
  }

  /** Backward-compatible key feedback; optional `streak` applies +1 semitone per 10-streak (cap +7). */
  keyFeedback(correct: boolean, streak = 0): void {
    if (correct) {
      this.playKeyTick(streak);
    } else {
      this.playWrongThunk(false);
    }
  }

  /**Backward-compatible success cue. */
  success(): void {
    this.playComboChime(10);
  }

  /** Backward-compatible miss cue. */
  miss(): void {
    this.playWrongThunk(false);
  }

  /** Backward-compatible raw tone helper. */
  tone(frequency: number, length = 0.06, offset = 0): void {
    this.scheduleSynthTone(frequency, length, 0.14, offset, 'sine');
  }

  /** Backward-compatible arpeggio motif helper. */
  motif(notes: readonly number[]): void {
    notes.forEach((note, index) => this.tone(note, 0.1, index * 0.09));
  }

  // --- §7 Core Procedural SFX (8 core synthesis patches) ---

  /** Core SFX #1 (`key-tick`): short tick; +1 semitone per 10-streak, capped at +7. */
  playKeyTick(streak = 0): void {
    const context = this.getActiveContext();
    if (!context) return;
    this.ensureGraph(context);
    const semitones = computeStreakSemitones(streak);
    const rate = semitonesToPlaybackRate(semitones);
    if (this.predecoded) {
      this.playBuffer(this.predecoded.hit, 0.16, rate, undefined, 0.032);
      return;
    }
    this.scheduleSynthTone(540 * rate, 0.032, 0.16, 0, 'triangle');
  }

  /** Core SFX #2 (`key-thunk`): soft low thunk, quieter than tick; stray is lower still. */
  playWrongThunk(stray = false): void {
    const context = this.getActiveContext();
    if (!context) return;
    this.ensureGraph(context);
    const gain = stray ? 0.07 : 0.105; // Strictly quieter than key-tick (0.16)
    if (this.predecoded) {
      this.playBuffer(this.predecoded.miss, gain, stray ? 0.92 : 1, undefined, 0.048);
      return;
    }
    this.scheduleSynthTone(stray ? 108 : 118, 0.048, gain, 0, 'sine', 82);
  }

  /** Core SFX #3 (`lock-click`): subtle high-precision reticle lock click. */
  playLockClick(): void {
    const context = this.getActiveContext();
    if (!context) return;
    this.ensureGraph(context);
    if (this.predecoded) {
      this.playBuffer(this.predecoded.click, 0.09, 1, undefined, 0.016);
      return;
    }
    this.scheduleSynthTone(880, 0.018, 0.09, 0, 'triangle');
  }

  /** Core SFX #4 (`word-explosion`): layered low + harmonic burst scaled by word length. */
  playWordExplosion(wordLength = 5): void {
    const clampedLen = Math.max(2, Math.min(16, wordLength));
    const scale = 0.8 + (clampedLen / 16) * 0.4;
    this.scheduleSynthTone(96, 0.09 * scale, 0.18, 0, 'triangle', 44);
    this.scheduleSynthTone(220 + clampedLen * 8, 0.065 * scale, 0.11, 0.008, 'sine', 110);
    if (clampedLen >= 8) {
      this.scheduleSynthTone(392, 0.075, 0.085, 0.018, 'triangle');
    }
  }

  /** Core SFX #5 (`combo-chime`): rising harmonic chime at 10 / 25 / 50+ milestones. */
  playComboChime(combo = 10): void {
    const base = combo >= 50 ? 523.25 : combo >= 25 ? 440 : 392;
    this.scheduleSynthTone(base, 0.075, 0.12, 0, 'triangle');
    this.scheduleSynthTone(base * 1.5, 0.095, 0.13, 0.055, 'sine');
  }

  /** Core SFX #6 (`damage-impact`): damped low hull impact. */
  playDamageImpact(): void {
    this.scheduleSynthTone(82, 0.14, 0.2, 0, 'triangle', 42);
  }

  /** Core SFX #7 (`phase-warning`): boss telegraph warning tone + -6 dB music ducking. */
  playBossWarning(telegraphDurationMs = 1000): void {
    this.duckMusic(telegraphDurationMs);
    this.scheduleSynthTone(330, 0.11, 0.14, 0, 'sawtooth', 311);
    this.scheduleSynthTone(330, 0.11, 0.14, 0.16, 'sawtooth', 294);
  }

  /** Core SFX #8a (`fanfare-sting` — wave variant): compact major triad sting. */
  playWaveSting(): void {
    this.scheduleSynthTone(392, 0.08, 0.12, 0, 'triangle');
    this.scheduleSynthTone(493.88, 0.08, 0.12, 0.065, 'triangle');
    this.scheduleSynthTone(587.33, 0.12, 0.13, 0.13, 'sine');
  }

  /** Core SFX #8b (`fanfare-sting` — personal-best variant, results screen only). */
  playPersonalBestSting(): void {
    this.scheduleSynthTone(440, 0.085, 0.13, 0, 'triangle');
    this.scheduleSynthTone(554.37, 0.085, 0.13, 0.07, 'triangle');
    this.scheduleSynthTone(659.25, 0.095, 0.14, 0.14, 'triangle');
    this.scheduleSynthTone(880, 0.18, 0.15, 0.21, 'sine');
  }

  /**
   * §7: Duck music bus by -6 dB (`~0.501x`) during boss telegraphs.
   */
  duckMusic(durationMs = 1000, startAtSec?: number): void {
    const durSec = Math.max(0.05, durationMs / 1000);
    const t0 = startAtSec ?? this.nowSec();
    const t1 = t0 + durSec;
    this.duckStartSec = t0;
    this.duckEndSec = Math.max(this.duckEndSec, t1);

    if (this.context && this.musicBusGain && !this.settings.muted) {
      const param = this.musicBusGain.gain;
      const base = this.musicVolume;
      const ducked = base * MUSIC_DUCK_LINEAR;
      param.cancelScheduledValues?.(t0);
      param.setValueAtTime?.(base, t0);
      param.linearRampToValueAtTime?.(ducked, t0 + 0.025);
      param.setValueAtTime?.(ducked, Math.max(t0 + 0.025, t1 - 0.05));
      param.linearRampToValueAtTime?.(base, t1);
      param.value = ducked;
    }
  }

  isMusicDuckedAt(timeSec = this.nowSec()): boolean {
    return this.duckEndSec > this.duckStartSec && timeSec >= this.duckStartSec && timeSec < this.duckEndSec;
  }

  getEffectiveMusicGain(timeSec = this.nowSec()): number {
    if (this.settings.muted) return 0;
    return this.musicVolume * (this.isMusicDuckedAt(timeSec) ? MUSIC_DUCK_LINEAR : 1);
  }

  /**
   * §8.4 & §7: Schedule beat click strictly on `AudioContext.currentTime` (never `setTimeout`).
   * Returns scheduled `AudioContext` timestamp in seconds, or `null` when muted/locked.
   */
  scheduleBeatClick(audioTimeSec: number, accented = false): number | null {
    const context = this.getActiveContext();
    if (!context) return null;
    this.ensureGraph(context);
    const scheduledAt = Math.max(context.currentTime, audioTimeSec);
    this._scheduledBeatCount++;

    const rawGain = accented ? 0.15 : 0.1;
    if (this.predecoded) {
      this.playBuffer(
        accented ? this.predecoded.hit : this.predecoded.click,
        rawGain,
        accented ? 1.25 : 1,
        scheduledAt,
        accented ? 0.032 : 0.016,
      );
      return scheduledAt;
    }

    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = 'triangle';
    osc.frequency.value = accented ? 960 : 640;
    gain.gain.setValueAtTime(0.0001, scheduledAt);
    gain.gain.exponentialRampToValueAtTime(rawGain, scheduledAt + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, scheduledAt + (accented ? 0.035 : 0.02));
    osc.connect(gain).connect(this.sfxDestination(context));
    this.active.add(osc);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
      this.active.delete(osc);
    };
    osc.start(scheduledAt);
    osc.stop(scheduledAt + (accented ? 0.045 : 0.03));
    this.recordVoiceEnvelope(scheduledAt, accented ? 0.035 : 0.02, rawGain);
    return scheduledAt;
  }

  // ---------------------------------------------------------------------------
  // Procedural background music: a lookahead step sequencer on the music bus.
  // Three stems fade in with intensity: 0 = bass pulse, 1 = + arpeggio, 2 = + hats.
  // ---------------------------------------------------------------------------
  private musicTimer: ReturnType<typeof setTimeout> | null = null;
  private musicStep = 0;
  private musicNextSec = 0;
  private musicRootHz = 110;
  private musicBpm = MUSIC_DEFAULT_BPM;
  private _musicIntensity: MusicIntensity = 0;
  private musicPaused = false;

  get musicPlaying(): boolean {
    return this.musicTimer !== null;
  }

  get musicIntensity(): MusicIntensity {
    return this._musicIntensity;
  }

  /** Start (or restart) the loop. `motif[0]` sets the key; pure data, no assets. */
  startMusic(motif: readonly number[], bpm = MUSIC_DEFAULT_BPM): void {
    const context = this.getActiveContext();
    if (!context || typeof context.createOscillator !== 'function') return;
    this.ensureGraph(context);
    this.stopMusic();
    const root = motif.length && Number.isFinite(motif[0]) ? motif[0] : 220;
    // Drop the motif's first note into the bass register (55–110 Hz).
    let bass = root;
    while (bass > 110) bass /= 2;
    this.musicRootHz = bass;
    this.musicBpm = Math.max(60, Math.min(180, bpm));
    this.musicStep = 0;
    this.musicPaused = false;
    this.musicNextSec = context.currentTime + 0.08;
    this.tickMusic();
  }

  setMusicIntensity(level: number): void {
    this._musicIntensity = (level >= 2 ? 2 : level >= 1 ? 1 : 0) as MusicIntensity;
  }

  pauseMusic(paused: boolean): void {
    this.musicPaused = paused;
    if (!paused && this.context) this.musicNextSec = Math.max(this.musicNextSec, this.context.currentTime + 0.05);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) clearTimeout(this.musicTimer);
    this.musicTimer = null;
  }

  private tickMusic = (): void => {
    const context = this.context;
    if (!context || !this.musicBusGain) {
      this.musicTimer = null;
      return;
    }
    const stepSec = 60 / this.musicBpm / 4; // sixteenth notes
    const horizon = context.currentTime + MUSIC_LOOKAHEAD_SEC;
    if (this.musicPaused || this.settings.muted) {
      this.musicNextSec = Math.max(this.musicNextSec, context.currentTime + 0.05);
    } else {
      // Never schedule into the past after a tab sleep; skip ahead instead.
      if (this.musicNextSec < context.currentTime - stepSec) this.musicNextSec = context.currentTime + 0.02;
      let guard = 0;
      while (this.musicNextSec < horizon && guard++ < 64) {
        this.scheduleMusicStep(context, this.musicStep % 32, this.musicNextSec, stepSec);
        this.musicStep++;
        this.musicNextSec += stepSec;
      }
    }
    this.musicTimer = setTimeout(this.tickMusic, MUSIC_TICK_MS);
  };

  private scheduleMusicStep(context: AudioContext, step: number, at: number, stepSec: number): void {
    const bus = this.musicBusGain;
    if (!bus) return;
    const voice = (freq: number, len: number, gainPeak: number, type: OscillatorType) => {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(gainPeak, at + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + len);
      osc.connect(gain).connect(bus);
      this.active.add(osc);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
        this.active.delete(osc);
      };
      osc.start(at);
      osc.stop(at + len + 0.02);
    };
    const bar = Math.floor(step / 16);
    const progression = MUSIC_PROGRESSION[bar % MUSIC_PROGRESSION.length];
    const root = this.musicRootHz * Math.pow(2, progression / 12);
    // Stem 0: driving eighth-note bass.
    if (step % 2 === 0) voice(step % 8 === 0 ? root : root * 2, stepSec * 1.6, step % 8 === 0 ? 0.16 : 0.09, 'triangle');
    // Stem 1: minor-pentatonic arpeggio.
    if (this._musicIntensity >= 1 && step % 2 === 1) {
      const semis = MUSIC_ARP[(step >> 1) % MUSIC_ARP.length];
      voice(root * 4 * Math.pow(2, semis / 12), stepSec * 0.9, 0.035, 'square');
    }
    // Stem 2: noise-free "hat" made from a high, very short sine tick.
    if (this._musicIntensity >= 2 && step % 2 === 1) voice(7200, 0.025, 0.018, 'sine');
  }

  dispose(): void {
    this.stopMusic();
    for (const node of this.active) {
      try {
        node.stop();
      } catch {
        /* An ended node is already silent. */
      }
    }
    this.active.clear();
    this.sfxBusGain?.disconnect();
    this.musicBusGain?.disconnect();
    this.compressor?.disconnect();
    this.masterGain?.disconnect();
    this.sfxBusGain = null;
    this.musicBusGain = null;
    this.compressor = null;
    this.masterGain = null;
    this.predecoded = null;
    void this.context?.close();
    this.context = null;
  }
}

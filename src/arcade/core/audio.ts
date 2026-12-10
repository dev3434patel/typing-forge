/**
 * Synthesized game sounds. No audio files: every sound is a short envelope on
 * an oscillator or a noise burst, so the bundle stays small and nothing loads.
 */
type Wave = OscillatorType;

export class GameAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  enabled = false;

  private ensure(): AudioContext | null {
    if (!this.enabled) return null;
    if (!this.context) {
      const Ctor = globalThis.AudioContext ?? (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      try { this.context = new Ctor(); } catch { return null; }
      this.master = this.context.createGain();
      this.master.gain.value = 0.32;
      this.master.connect(this.context.destination);
      const length = this.context.sampleRate * 0.5;
      this.noise = this.context.createBuffer(1, length, this.context.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let index = 0; index < length; index++) data[index] = Math.random() * 2 - 1;
    }
    if (this.context.state === 'suspended') void this.context.resume().catch(() => undefined);
    return this.context;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled) this.ensure();
  }

  private tone(frequency: number, duration: number, wave: Wave, volume: number, slideTo?: number, delay = 0): void {
    const context = this.ensure();
    if (!context || !this.master) return;
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain).connect(this.master);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  }

  private burst(duration: number, volume: number, filterFrom: number, filterTo: number): void {
    const context = this.ensure();
    if (!context || !this.master || !this.noise) return;
    const start = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = this.noise;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFrom, start);
    filter.frequency.exponentialRampToValueAtTime(filterTo, start + duration);
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter).connect(gain).connect(this.master);
    source.start(start);
    source.stop(start + duration);
  }

  /** A correct letter. Pitch climbs a little with the combo. */
  shot(combo = 0): void { this.tone(880 + Math.min(combo, 30) * 14, 0.06, 'square', 0.05, 520); }
  hit(): void { this.burst(0.05, 0.12, 4000, 900); }
  kill(size = 1): void {
    this.burst(0.28 + size * 0.1, 0.4, 2400, 120);
    this.tone(160, 0.25, 'sine', 0.22, 50);
  }
  miss(): void { this.tone(140, 0.09, 'sawtooth', 0.07, 90); }
  damage(): void {
    this.burst(0.5, 0.55, 1400, 60);
    this.tone(90, 0.45, 'triangle', 0.3, 35);
  }
  shatter(): void { this.burst(0.18, 0.25, 6000, 1400); this.tone(1320, 0.08, 'triangle', 0.05, 1900); }
  wave(): void { [523, 659, 784].forEach((note, index) => this.tone(note, 0.16, 'triangle', 0.09, undefined, index * 0.09)); }
  best(): void { [523, 659, 784, 1047].forEach((note, index) => this.tone(note, 0.22, 'triangle', 0.1, undefined, index * 0.1)); }
  over(): void { [392, 311, 247].forEach((note, index) => this.tone(note, 0.3, 'triangle', 0.1, undefined, index * 0.16)); }
  step(): void { this.tone(220, 0.03, 'sine', 0.03); }
  close(): void { void this.context?.close().catch(() => undefined); this.context = null; }
}

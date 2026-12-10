/**
 * Run statistics shared by every game.
 * WPM follows MacKenzie: (correct characters - 1) / seconds * 60 / 5, timed
 * from the first correct keystroke. Accuracy is correct / all keystrokes.
 */
export interface RunSummary {
  wpm: number;
  accuracy: number;
  consistency: number;
  correct: number;
  errors: number;
  keystrokes: number;
  bestCombo: number;
  seconds: number;
}

export class RunStats {
  correct = 0;
  errors = 0;
  combo = 0;
  bestCombo = 0;
  private firstAt: number | null = null;
  private lastAt: number | null = null;
  private buckets: number[] = [];
  /** Recent correct keystroke times for the live (rolling) WPM. */
  private recent: number[] = [];

  hit(at: number): void {
    this.correct++;
    this.combo++;
    if (this.combo > this.bestCombo) this.bestCombo = this.combo;
    if (this.firstAt === null) this.firstAt = at;
    this.lastAt = at;
    const bucket = Math.floor((at - this.firstAt) / 1000);
    while (this.buckets.length <= bucket) this.buckets.push(0);
    this.buckets[bucket]++;
    this.recent.push(at);
    if (this.recent.length > 60) this.recent.shift();
  }

  miss(): void {
    this.errors++;
    this.combo = 0;
  }

  get keystrokes(): number { return this.correct + this.errors; }

  accuracy(): number {
    return this.keystrokes === 0 ? 1 : this.correct / this.keystrokes;
  }

  /** Average WPM over the run so far. `now` extends the clock while playing. */
  wpm(now?: number): number {
    if (this.firstAt === null || this.correct < 2) return 0;
    const end = Math.max(now ?? this.lastAt ?? this.firstAt, this.lastAt ?? this.firstAt);
    const seconds = (end - this.firstAt) / 1000;
    if (seconds < 0.5) return 0;
    return ((this.correct - 1) / seconds) * 12;
  }

  /** Live WPM over the last five seconds; silent for the first two seconds. */
  liveWpm(now: number): number {
    if (this.firstAt === null || now - this.firstAt < 2000) return 0;
    const window = this.recent.filter(time => now - time <= 5000);
    if (window.length < 2) return 0;
    const span = Math.max(1000, now - window[0]);
    return ((window.length - 1) / (span / 1000)) * 12;
  }

  /** 100 = perfectly even pace per second, lower = bursty. */
  consistency(): number {
    const full = this.buckets.slice(0, -1);
    if (full.length < 3) return 0;
    const mean = full.reduce((sum, value) => sum + value, 0) / full.length;
    if (mean === 0) return 0;
    const variance = full.reduce((sum, value) => sum + (value - mean) ** 2, 0) / full.length;
    const cv = Math.sqrt(variance) / mean;
    return Math.max(0, Math.round(100 * (1 - Math.tanh(cv))));
  }

  seconds(now?: number): number {
    if (this.firstAt === null) return 0;
    return ((now ?? this.lastAt ?? this.firstAt) - this.firstAt) / 1000;
  }

  summary(now?: number): RunSummary {
    return {
      wpm: Math.round(this.wpm(now)),
      accuracy: Math.round(this.accuracy() * 1000) / 10,
      consistency: this.consistency(),
      correct: this.correct,
      errors: this.errors,
      keystrokes: this.keystrokes,
      bestCombo: this.bestCombo,
      seconds: Math.round(this.seconds(now) * 10) / 10,
    };
  }
}

/** Score multiplier from the current combo: x1, x1.5 ... up to x4. */
export const comboMultiplier = (combo: number) => Math.min(4, 1 + Math.floor(combo / 10) * 0.5);

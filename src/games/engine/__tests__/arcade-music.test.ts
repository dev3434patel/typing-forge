import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ArcadeAudio } from '../audio';

interface FakeOsc {
  type: string;
  frequency: { value: number };
  startAt: number;
  connect: (n: unknown) => unknown;
  disconnect: () => void;
  start: (t: number) => void;
  stop: () => void;
  onended: (() => void) | null;
}

const param = () => ({
  value: 1,
  setValueAtTime: vi.fn(),
  exponentialRampToValueAtTime: vi.fn(),
  linearRampToValueAtTime: vi.fn(),
  cancelScheduledValues: vi.fn(),
  setTargetAtTime: vi.fn(),
});

let oscillators: FakeOsc[] = [];
let ctx: FakeContext;

class FakeContext {
  currentTime = 0;
  state = 'running';
  destination = {};
  constructor() {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    ctx = this;
  }
  resume = vi.fn(async () => undefined);
  close = vi.fn(async () => undefined);
  createGain() {
    const node = { gain: param(), connect: (n: unknown) => n, disconnect: vi.fn() };
    return node;
  }
  createDynamicsCompressor() {
    return {
      threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(),
      connect: (n: unknown) => n, disconnect: vi.fn(),
    };
  }
  createOscillator() {
    const osc: FakeOsc = {
      type: 'sine',
      frequency: { value: 0, ...param() } as unknown as { value: number },
      startAt: -1,
      connect: (n) => n,
      disconnect: vi.fn(),
      start(t) { this.startAt = t; },
      stop: vi.fn(),
      onended: null,
    };
    oscillators.push(osc);
    return osc;
  }
}

describe('ArcadeAudio procedural music', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    oscillators = [];
    vi.stubGlobal('AudioContext', FakeContext);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const started = async () => {
    const audio = new ArcadeAudio({ muted: false, volume: 0.5 });
    await audio.unlock();
    audio.startMusic([440, 660, 880], 120);
    return audio;
  };

  it('schedules a bass-only loop at intensity 0 and stops cleanly', async () => {
    const audio = await started();
    expect(audio.musicPlaying).toBe(true);
    const bass = oscillators.filter((o) => o.type === 'triangle');
    expect(bass.length).toBeGreaterThan(0);
    expect(oscillators.every((o) => o.type === 'triangle')).toBe(true);
    // 440 Hz motif root drops into the bass register.
    expect(Math.min(...bass.map((o) => o.frequency.value))).toBeLessThanOrEqual(110);
    audio.stopMusic();
    expect(audio.musicPlaying).toBe(false);
    const count = oscillators.length;
    ctx.currentTime = 2;
    vi.advanceTimersByTime(500);
    expect(oscillators.length).toBe(count);
    audio.dispose();
  });

  it('adds arpeggio and hat stems as intensity rises', async () => {
    const audio = await started();
    audio.setMusicIntensity(2);
    expect(audio.musicIntensity).toBe(2);
    ctx.currentTime = 1;
    vi.advanceTimersByTime(120);
    expect(oscillators.some((o) => o.type === 'square')).toBe(true);
    expect(oscillators.some((o) => o.type === 'sine' && o.frequency.value === 7200)).toBe(true);
    audio.setMusicIntensity(-3);
    expect(audio.musicIntensity).toBe(0);
    audio.dispose();
    expect(audio.musicPlaying).toBe(false);
  });

  it('never schedules in the past and holds while paused', async () => {
    const audio = await started();
    audio.pauseMusic(true);
    const count = oscillators.length;
    ctx.currentTime = 5;
    vi.advanceTimersByTime(300);
    expect(oscillators.length).toBe(count);
    audio.pauseMusic(false);
    vi.advanceTimersByTime(70);
    const fresh = oscillators.slice(count);
    expect(fresh.length).toBeGreaterThan(0);
    expect(fresh.every((o) => o.startAt >= 5)).toBe(true);
    audio.dispose();
  });

  it('does nothing while muted', async () => {
    const audio = new ArcadeAudio({ muted: true, volume: 0.5 });
    await audio.unlock();
    audio.startMusic([440]);
    expect(audio.musicPlaying).toBe(false);
    expect(oscillators.length).toBe(0);
  });
});

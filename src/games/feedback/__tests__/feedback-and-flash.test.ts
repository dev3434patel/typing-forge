import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ArcadeAudio,
  CORE_SFX_IDS,
  MAX_STREAK_SEMITONES,
  MUSIC_DUCK_LINEAR,
  computeStreakSemitones,
} from '../../engine/audio';
import {
  BOSS_HIT_STOP_MS,
  FEEDBACK_EVENT_KINDS,
  GameFeedbackBus,
  MAX_WORLD_SHAKE_DEG,
  MAX_WORLD_SHAKE_PX,
  MIN_PARTICLE_POOL_CAPACITY,
} from '../bus';
import {
  FLASH_WINDOW_MS,
  FlashLimiter,
  MAX_FLASHES_PER_WINDOW,
  MAX_RED_FLASH_AREA,
} from '../flash-limiter';

function installMockAudioContext(initialTimeSec = 0) {
  let currentTime = initialTimeSec;

  const paramFactory = (initial = 1) => {
    const p = {
      value: initial,
      setValueAtTime: vi.fn((v: number) => {
        p.value = v;
      }),
      linearRampToValueAtTime: vi.fn((v: number) => {
        p.value = v;
      }),
      exponentialRampToValueAtTime: vi.fn((v: number) => {
        p.value = v;
      }),
      cancelScheduledValues: vi.fn(),
    };
    return p;
  };

  class MockAudioContext {
    state: AudioContextState = 'running';
    sampleRate = 44100;
    destination = {} as AudioDestinationNode;

    get currentTime() {
      return currentTime;
    }

    resume = vi.fn(async () => {
      this.state = 'running';
    });

    close = vi.fn(async () => {
      this.state = 'closed';
    });

    createGain() {
      const node = {
        gain: paramFactory(1),
        connect: vi.fn((dest: unknown) => dest),
        disconnect: vi.fn(),
      };
      return node;
    }

    createDynamicsCompressor() {
      return {
        threshold: paramFactory(-14),
        knee: paramFactory(8),
        ratio: paramFactory(12),
        attack: paramFactory(0.001),
        release: paramFactory(0.06),
        connect: vi.fn((dest: unknown) => dest),
        disconnect: vi.fn(),
      };
    }

    createBuffer(_channels: number, length: number, sampleRate: number) {
      const data = new Float32Array(length);
      return {
        length,
        sampleRate,
        duration: length / sampleRate,
        numberOfChannels: 1,
        getChannelData: () => data,
      };
    }

    createBufferSource() {
      const source = {
        buffer: null as unknown,
        playbackRate: paramFactory(1),
        onended: null as null | (() => void),
        connect: vi.fn((dest: unknown) => dest),
        disconnect: vi.fn(),
        start: vi.fn(() => {
          // Immediately complete transient in mock so active voice set stays bounded across 750 keys
          source.onended?.();
        }),
        stop: vi.fn(),
      };
      return source;
    }

    createOscillator() {
      const osc = {
        type: 'sine' as OscillatorType,
        frequency: paramFactory(440),
        onended: null as null | (() => void),
        connect: vi.fn((dest: unknown) => dest),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(() => {
          osc.onended?.();
        }),
      };
      return osc;
    }
  }

  vi.stubGlobal('AudioContext', MockAudioContext);
  return {
    setTimeSec(t: number) {
      currentTime = t;
    },
    getTimeSec() {
      return currentTime;
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('FlashLimiter photosensitivity safety (§3.8 & §7)', () => {
  it('is always active, blocks > 2 guarded flashes per rolling 1,000 ms window, and clamps red area <= 10%', () => {
    const limiter = new FlashLimiter();
    expect(limiter.alwaysActive).toBe(true);
    expect(limiter.isActive).toBe(true);

    const d1 = limiter.requestFlash({ timestampMs: 100, areaFraction: 1.0, opacity: 0.4 });
    const d2 = limiter.requestFlash({ timestampMs: 450, areaFraction: 0.25, isRed: true, opacity: 0.35 });
    const d3 = limiter.requestFlash({ timestampMs: 900, areaFraction: 0.3, opacity: 0.3 });
    // Exact 1,000 ms boundary from d1 (100 -> 1100 is 1,000 ms inclusive, still blocked!)
    const d4 = limiter.requestFlash({ timestampMs: 1100, areaFraction: 0.5 });
    // 1,101 ms -> d1 (100) has aged past 1,000 ms, so 1 slot opens!
    const d5 = limiter.requestFlash({ timestampMs: 1101, areaFraction: 0.8, colorHex: '#FF2030' });

    expect(d1.approved).toBe(true);
    expect(d2.approved).toBe(true);
    expect(d2.clampedRedArea).toBe(true);
    expect(d2.effectiveArea).toBeLessThanOrEqual(MAX_RED_FLASH_AREA);

    expect(d3.approved).toBe(false);
    expect(d3.reason).toBe('rate-limit-exceeded');
    expect(d4.approved).toBe(false);

    expect(d5.approved).toBe(true);
    expect(d5.effectiveArea).toBeLessThanOrEqual(MAX_RED_FLASH_AREA);
    expect(limiter.approvedCount).toBe(3);
    expect(limiter.blockedCount).toBe(2);
  });
});

describe('ArcadeAudio §7 procedural synthesis, ducking & beat scheduling', () => {
  it('caps core SFX at <= 8, caps streak pitch at +7 semitones, ducks music -6 dB, and schedules beats on AudioContext.currentTime', async () => {
    expect(CORE_SFX_IDS.length).toBeLessThanOrEqual(8);
    expect(computeStreakSemitones(0)).toBe(0);
    expect(computeStreakSemitones(19)).toBe(1);
    expect(computeStreakSemitones(25)).toBe(2);
    expect(computeStreakSemitones(70)).toBe(MAX_STREAK_SEMITONES);
    expect(computeStreakSemitones(240)).toBe(7);

    const clock = installMockAudioContext(2.0);
    const audio = new ArcadeAudio({ muted: false, volume: 0.8, masterVolume: 0.8, musicVolume: 0.6, sfxVolume: 0.9 });
    await audio.unlock();
    expect(audio.hasCompressor).toBe(true);

    // Boss warning ducks music by -6 dB (~0.501x) for 1,000 ms
    expect(audio.getEffectiveMusicGain(2.0)).toBeCloseTo(0.6, 5);
    audio.playBossWarning(1000);
    expect(audio.isMusicDuckedAt(2.5)).toBe(true);
    expect(audio.getEffectiveMusicGain(2.5)).toBeCloseTo(0.6 * MUSIC_DUCK_LINEAR, 5);
    expect(audio.isMusicDuckedAt(3.1)).toBe(false);
    expect(audio.getEffectiveMusicGain(3.1)).toBeCloseTo(0.6, 5);

    // Beat click scheduled strictly via AudioContext.currentTime
    clock.setTimeSec(4.0);
    const scheduled = audio.scheduleBeatClick(4.125, true);
    expect(scheduled).toBeCloseTo(4.125, 6);
    expect(audio.scheduledBeatCount).toBe(1);

    // Mute toggle preserves configured volumes
    expect(audio.toggleMute()).toBe(true);
    expect(audio.getEffectiveMusicGain(4.2)).toBe(0);
    expect(audio.toggleMute()).toBe(false);
    expect(audio.masterVolume).toBeCloseTo(0.8, 5);

    audio.dispose();
  });
});

describe('GameFeedbackBus §7 table & Gate 4 150-WPM 60-second stress test', () => {
  it('handles all 10 events with exact hit-stop, world-only shake, particle pool >= 256, and results-only PB rule', () => {
    expect(FEEDBACK_EVENT_KINDS).toHaveLength(10);
    const limiter = new FlashLimiter();
    const bus = new GameFeedbackBus({ flashLimiter: limiter, seed: 'unit-bus' });
    expect(bus.particles.length).toBeGreaterThanOrEqual(MIN_PARTICLE_POOL_CAPACITY);

    // Keystrokes never trigger camera shake or hit-stop
    bus.emit({ kind: 'correct-key', t: 10, streak: 12 });
    expect(bus.trauma).toBe(0);
    expect(bus.hitStopRemainingMs).toBe(0);
    expect(bus.targetRecoilPx).toBeGreaterThan(0);

    bus.emit({ kind: 'wrong-key', t: 20 });
    expect(bus.dockNudgePx).toBeGreaterThan(0);
    expect(bus.trauma).toBe(0);

    bus.emit({ kind: 'stray-key', t: 30 });
    bus.emit({ kind: 'lock-on', t: 40, targetId: 1 });
    expect(bus.reticleScale).toBeCloseTo(1.08, 4);

    // Short word (< 8 letters): 12–24 additive particles, score pop, shake > 0, hit-stop = 0
    bus.emit({ kind: 'word-destroyed', t: 50, x: 300, y: 200, wordLength: 5, scoreDelta: 50 });
    expect(bus.activeParticleCount).toBeGreaterThanOrEqual(12);
    expect(bus.activeParticleCount).toBeLessThanOrEqual(24);
    expect(bus.activeScorePopCount).toBe(1);
    expect(bus.hitStopRemainingMs).toBe(0);
    expect(bus.trauma).toBeGreaterThanOrEqual(0.1);

    // Long word (>= 8 letters): triggers 40–60 ms hit-stop
    bus.emit({ kind: 'word-destroyed', t: 100, x: 320, y: 180, wordLength: 10, scoreDelta: 120 });
    expect(bus.hitStopRemainingMs).toBeGreaterThanOrEqual(40);
    expect(bus.hitStopRemainingMs).toBeLessThanOrEqual(60);

    // Clear hit-stop, then test boss-phase 80 ms hit-stop
    bus.step(100);
    bus.emit({ kind: 'boss-phase', t: 200, phase: 2, cueText: 'REVERSE ORDER' });
    expect(bus.hitStopRemainingMs).toBe(BOSS_HIT_STOP_MS);
    expect(bus.bossCueText).toBe('REVERSE ORDER');

    // Combo milestone & wave clear
    bus.emit({ kind: 'combo-milestone', t: 300, combo: 25 });
    expect(bus.lastComboMilestone).toBe(25);
    bus.emit({ kind: 'wave-clear', t: 1500, wave: 1 });
    expect(bus.waveInterstitialRemainingMs).toBe(1200);

    // Personal best: ignored mid-run, celebrated on results screen only
    bus.emit({ kind: 'personal-best', t: 1600, newBest: 9500, isResultsScreen: false });
    expect(bus.personalBestCelebrated).toBe(false);
    bus.emit({ kind: 'personal-best', t: 2000, newBest: 9500, isResultsScreen: true });
    expect(bus.personalBestCelebrated).toBe(true);

    // HUD and word label transforms are strictly untouched by world shake
    expect(bus.hudTransform).toEqual({ offsetX: 0, offsetY: 0, rotationDeg: 0, rotationRad: 0 });
    expect(bus.wordLabelTransform).toEqual({ offsetX: 0, offsetY: 0, rotationDeg: 0, rotationRad: 0 });
  });

  it('GATE 4 stress test: 150 WPM (12.5 keys/sec * 60 s = 750 keys) + word clears + boss telegraphs stays within flash, shake, and audio peak limits', async () => {
    const clock = installMockAudioContext(0);
    const audio = new ArcadeAudio({
      muted: false,
      volume: 1.0,
      masterVolume: 1.0,
      musicVolume: 0.7,
      sfxVolume: 1.0,
    });
    await audio.unlock();

    const limiter = new FlashLimiter(4096);
    const bus = new GameFeedbackBus({
      audio,
      flashLimiter: limiter,
      seed: 'gate4-150wpm-stress',
      effectsIntensity: 'full',
      reducedMotion: false,
    });

    // 150 WPM = 750 chars / 60 s = 12.5 keys/sec -> 1 keystroke every 80 ms.
    // Step simulation at 60 Hz (16.6667 ms) for 60,000 ms (3,600 frames).
    const totalDurationMs = 60_000;
    const keyIntervalMs = 80; // 60,000 / 80 = 750 exact keystrokes
    const frameDtMs = 1000 / 60;

    let nextKeyAtMs = 0;
    let keysDriven = 0;
    let streak = 0;
    let wordChars = 0;
    let currentWordLen = 5;
    let wordsCleared = 0;

    for (let simMs = 0; simMs < totalDurationMs - 1e-6; simMs += frameDtMs) {
      clock.setTimeSec(simMs / 1000);

      while (nextKeyAtMs <= simMs + 1e-6 && keysDriven < 750) {
        const keyIndex = keysDriven++;
        nextKeyAtMs += keyIntervalMs;
        clock.setTimeSec(nextKeyAtMs / 1000);

        if (wordChars === 0) {
          bus.emit({ kind: 'lock-on', t: nextKeyAtMs, targetId: wordsCleared + 1, x: 420, y: 210 });
        }

        // Inject realistic wrong/stray keys (~3%) + burst damage stress every 10 seconds
        if (keyIndex % 37 === 36) {
          streak = 0;
          bus.emit({ kind: 'wrong-key', t: nextKeyAtMs, x: 420, y: 210 });
        } else if (keyIndex % 89 === 88) {
          streak = 0;
          bus.emit({ kind: 'stray-key', t: nextKeyAtMs, x: 640, y: 660 });
        } else {
          streak++;
          wordChars++;
          bus.emit({ kind: 'correct-key', t: nextKeyAtMs, streak, x: 420, y: 210 });

          if (streak === 10 || streak === 25 || streak === 50) {
            bus.emit({ kind: 'combo-milestone', t: nextKeyAtMs, combo: streak });
          }

          if (wordChars >= currentWordLen) {
            wordsCleared++;
            bus.emit({
              kind: 'word-destroyed',
              t: nextKeyAtMs,
              x: 200 + ((wordsCleared * 97) % 880),
              y: 120 + ((wordsCleared * 53) % 360),
              wordLength: currentWordLen,
              scoreDelta: currentWordLen * 15,
              colorHex: '#A99BFF',
            });
            wordChars = 0;
            currentWordLen = 4 + (wordsCleared % 7); // cycles 4..10 letters (exercises >= 8 hit-stop!)

            if (wordsCleared % 18 === 0) {
              bus.emit({ kind: 'wave-clear', t: nextKeyAtMs, wave: wordsCleared / 18 });
            }
          }
        }

        // Deliberate high-pressure burst: triple flash-producing events inside < 300 ms every ~125 keys
        if (keyIndex > 0 && keyIndex % 125 === 0) {
          bus.emit({ kind: 'damage-taken', t: nextKeyAtMs });
          bus.emit({ kind: 'boss-phase', t: nextKeyAtMs + 40, phase: (keyIndex / 125) | 0, cueText: 'ARMOR LOCK' });
          bus.emit({ kind: 'damage-taken', t: nextKeyAtMs + 80 });
        }
      }

      bus.step(frameDtMs);

      // Frame-by-frame world shake invariants
      const transPx = Math.hypot(bus.worldTransform.offsetX, bus.worldTransform.offsetY);
      expect(transPx).toBeLessThanOrEqual(MAX_WORLD_SHAKE_PX + 1e-6);
      expect(Math.abs(bus.worldTransform.rotationDeg)).toBeLessThanOrEqual(MAX_WORLD_SHAKE_DEG + 1e-6);
      expect(bus.hudTransform.offsetX).toBe(0);
      expect(bus.hudTransform.offsetY).toBe(0);
      expect(bus.wordLabelTransform.offsetX).toBe(0);
      expect(bus.wordLabelTransform.offsetY).toBe(0);

      // Red flash area never exceeds 10%
      expect(bus.damageVignetteArea).toBeLessThanOrEqual(MAX_RED_FLASH_AREA);
    }

    expect(keysDriven).toBe(750);
    expect(wordsCleared).toBeGreaterThan(80);

    // 1. Verify FlashLimiter blocked excess burst flashes and NEVER approved > 2 flashes in any 1,000 ms sliding window
    expect(limiter.blockedCount).toBeGreaterThan(0);
    const audit = limiter.getAuditSnapshot();
    expect(audit.length).toBeGreaterThan(0);

    for (let i = 0; i < audit.length; i++) {
      if (audit[i].isRed) {
        expect(audit[i].effectiveArea).toBeLessThanOrEqual(MAX_RED_FLASH_AREA + 1e-6);
      }
      let countIn1000Ms = 0;
      const windowStart = audit[i].timestampMs;
      for (let j = i; j < audit.length; j++) {
        if (audit[j].timestampMs - windowStart <= FLASH_WINDOW_MS) {
          countIn1000Ms++;
        } else {
          break;
        }
      }
      expect(countIn1000Ms).toBeLessThanOrEqual(MAX_FLASHES_PER_WINDOW);
    }

    // 2. Verify peak shake bounds across the whole 60 s run
    expect(bus.peakShakeTranslationPx).toBeGreaterThan(0);
    expect(bus.peakShakeTranslationPx).toBeLessThanOrEqual(MAX_WORLD_SHAKE_PX + 1e-6);
    expect(bus.peakShakeRotationDeg).toBeLessThanOrEqual(MAX_WORLD_SHAKE_DEG + 1e-6);
    expect(bus.peakRedFlashArea).toBeLessThanOrEqual(MAX_RED_FLASH_AREA + 1e-6);

    // 3. Verify audio peak envelope > 0 and <= 1.0 with 0 clipping
    expect(audio.peakEnvelope).toBeGreaterThan(0);
    expect(audio.peakEnvelope).toBeLessThanOrEqual(1.0);
    expect(audio.clipCount).toBe(0);

    audio.dispose();
  });

  it('strictly enforces reducedMotion: 0 shake, 0 hit-stop, and 0 particles across 750 keystrokes at 150 WPM', () => {
    const limiter = new FlashLimiter();
    const bus = new GameFeedbackBus({
      flashLimiter: limiter,
      reducedMotion: true,
      effectsIntensity: 'full',
      seed: 'reduced-motion-150wpm',
    });

    for (let i = 0; i < 750; i++) {
      const t = i * 80;
      bus.emit({ kind: 'correct-key', t, streak: i });
      if (i % 6 === 5) {
        bus.emit({ kind: 'word-destroyed', t, x: 400, y: 240, wordLength: 10, scoreDelta: 100 });
      }
      if (i % 150 === 0) {
        bus.emit({ kind: 'damage-taken', t });
        bus.emit({ kind: 'boss-phase', t, phase: 1, cueText: 'GLITCH' });
      }
      bus.step(16.67);

      expect(bus.activeParticleCount).toBe(0);
      expect(bus.hitStopRemainingMs).toBe(0);
      expect(bus.trauma).toBe(0);
      expect(bus.worldTransform.offsetX).toBe(0);
      expect(bus.worldTransform.offsetY).toBe(0);
      expect(bus.worldTransform.rotationDeg).toBe(0);
    }

    expect(bus.peakShakeTranslationPx).toBe(0);
    expect(bus.peakShakeRotationDeg).toBe(0);
  });
});

describe('GameFeedbackBus kill shockwave rings', () => {
  it('spawns a pooled ring per destroyed word that expires and clears on reset', () => {
    const bus = new GameFeedbackBus({ seed: 'unit-shockwave' });
    const live = () => bus.shockwaves.filter((ring) => ring.active).length;
    expect(live()).toBe(0);
    bus.emit({ kind: 'word-destroyed', t: 10, x: 100, y: 80, wordLength: 4, scoreDelta: 40 });
    expect(live()).toBe(1);
    const ring = bus.shockwaves.find((r) => r.active)!;
    expect(ring.maxRadiusPx).toBeGreaterThanOrEqual(26);
    expect(ring.maxRadiusPx).toBeLessThanOrEqual(64);
    for (let i = 0; i < 40; i++) {
      bus.emit({ kind: 'word-destroyed', t: 20 + i, x: 100, y: 80, wordLength: 30, scoreDelta: 40 });
    }
    // Fixed pool: a burst never allocates beyond capacity.
    expect(bus.shockwaves.length).toBe(16);
    expect(bus.shockwaves.every((r) => r.maxRadiusPx <= 64)).toBe(true);
    bus.step(400);
    expect(live()).toBe(0);
    bus.emit({ kind: 'word-destroyed', t: 500, x: 10, y: 10, wordLength: 5, scoreDelta: 10 });
    bus.reset();
    expect(live()).toBe(0);
  });
});

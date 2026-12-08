import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CALIBRATION_BEAT_SEC,
  MAX_RHYTHM_OFFSET_MS,
  MIN_RHYTHM_OFFSET_MS,
  REQUIRED_CALIBRATION_TAPS,
  clampRhythmOffsetMs,
  computeBeatTapDeltaMs,
  summarizeCalibrationTaps,
  writeRhythmOffsetMs,
} from './game-presentation';

export interface RhythmCalibrationProps {
  readonly valueMs: number;
  readonly reducedMotion?: boolean;
  readonly onChange: (offsetMs: number) => void;
  readonly onClose: () => void;
}

/**
 * §8.4 & §10 — AudioContext.currentTime Tap-Along Latency Calibration (`RhythmCalibration`)
 */
export function RhythmCalibration({
  valueMs,
  reducedMotion = false,
  onChange,
  onClose,
}: RhythmCalibrationProps) {
  const [draftOffsetMs, setDraftOffsetMs] = useState(() => clampRhythmOffsetMs(valueMs));
  const [running, setRunning] = useState(false);
  const [tapDeltas, setTapDeltas] = useState<number[]>([]);
  const [beatPhase, setBeatPhase] = useState(0);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const originSecRef = useRef(0);
  const nextBeatIndexRef = useRef(0);
  const rafRef = useRef<number | null>(null);

  const stopMetronome = useCallback(() => {
    setRunning(false);
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, []);

  useEffect(() => () => stopMetronome(), [stopMetronome]);

  const scheduleClickAt = (ctx: AudioContext, timeSec: number, accented: boolean) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = accented ? 920 : 640;
    gain.gain.setValueAtTime(0.0001, timeSec);
    gain.gain.exponentialRampToValueAtTime(accented ? 0.16 : 0.1, timeSec + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, timeSec + (accented ? 0.032 : 0.02));
    osc.connect(gain).connect(ctx.destination);
    osc.start(timeSec);
    osc.stop(timeSec + 0.04);
  };

  const startMetronome = async () => {
    stopMetronome();
    setTapDeltas([]);
    try {
      const ctx = new AudioContext({ latencyHint: 'interactive' });
      if (ctx.state === 'suspended') await ctx.resume();
      audioCtxRef.current = ctx;
      originSecRef.current = ctx.currentTime + 0.08;
      nextBeatIndexRef.current = 0;
      setRunning(true);

      const tick = () => {
        const activeCtx = audioCtxRef.current;
        if (!activeCtx) return;
        const nowSec = activeCtx.currentTime;
        while (
          originSecRef.current + nextBeatIndexRef.current * CALIBRATION_BEAT_SEC <
          nowSec + 0.12
        ) {
          const beatTime = originSecRef.current + nextBeatIndexRef.current * CALIBRATION_BEAT_SEC;
          if (beatTime >= nowSec - 0.01) {
            scheduleClickAt(activeCtx, beatTime, nextBeatIndexRef.current % 4 === 0);
          }
          nextBeatIndexRef.current += 1;
        }
        const rawPhase = ((nowSec - originSecRef.current) / CALIBRATION_BEAT_SEC) % 1;
        setBeatPhase(rawPhase < 0 ? rawPhase + 1 : rawPhase);
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      setRunning(false);
    }
  };

  const recordTap = useCallback(() => {
    const ctx = audioCtxRef.current;
    if (!ctx || !running) return;
    const delta = computeBeatTapDeltaMs(ctx.currentTime, originSecRef.current);
    setTapDeltas((prev) => {
      const next = [...prev, Math.round(delta)].slice(-REQUIRED_CALIBRATION_TAPS);
      const median = summarizeCalibrationTaps(next);
      setDraftOffsetMs(median);
      return next;
    });
  }, [running]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        stopMetronome();
        onClose();
        return;
      }
      if (running && (event.key === ' ' || event.code === 'Space')) {
        if (
          event.target instanceof HTMLInputElement ||
          event.target instanceof HTMLButtonElement
        ) {
          return;
        }
        event.preventDefault();
        recordTap();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [running, recordTap, stopMetronome, onClose]);

  const applyAndClose = () => {
    const saved = writeRhythmOffsetMs(draftOffsetMs);
    onChange(saved);
    stopMetronome();
    onClose();
  };

  const ringScale = reducedMotion ? 1 : 1 + (1 - beatPhase) * 0.22;

  return (
    <div
      className="arcade-calibration-panel"
      role="dialog"
      aria-modal="false"
      aria-label="Rhythm audio latency calibration"
    >
      <div className="arcade-calibration-header">
        <div>
          <span className="arcade-scope">AUDIO / INPUT SYNC · 110 BPM</span>
          <h3>Latency calibration</h3>
        </div>
        <span className="arcade-calibration-readout">
          {draftOffsetMs >= 0 ? `+${draftOffsetMs}` : draftOffsetMs} ms
        </span>
      </div>

      <p className="arcade-calibration-copy">
        Start the AudioContext pulse, then tap Space or the beat pad 8 times in rhythm with the
        center ring. Positive values compensate late audio output.
      </p>

      <div className="arcade-calibration-stage">
        <div className="arcade-calibration-visualizer" aria-hidden="true">
          <span
            className="arcade-calibration-ring"
            style={{ transform: `scale(${ringScale.toFixed(3)})` }}
            data-active={running ? 'true' : 'false'}
          />
          <span className="arcade-calibration-core" />
        </div>
        <div className="arcade-calibration-tap-controls">
          {!running ? (
            <button
              type="button"
              className="forge-button-secondary"
              onClick={() => void startMetronome()}
            >
              Start 110 BPM pulse
            </button>
          ) : (
            <button type="button" className="forge-button" onClick={recordTap}>
              Tap on beat [Space] ({tapDeltas.length}/{REQUIRED_CALIBRATION_TAPS})
            </button>
          )}
          {running && (
            <button type="button" className="forge-button-secondary" onClick={stopMetronome}>
              Stop pulse
            </button>
          )}
        </div>
      </div>

      <label className="arcade-calibration-slider">
        <span>
          Manual offset ({MIN_RHYTHM_OFFSET_MS}ms to +{MAX_RHYTHM_OFFSET_MS}ms)
        </span>
        <input
          aria-label="Audio offset milliseconds"
          type="range"
          min={MIN_RHYTHM_OFFSET_MS}
          max={MAX_RHYTHM_OFFSET_MS}
          step="5"
          value={draftOffsetMs}
          onChange={(event) => setDraftOffsetMs(clampRhythmOffsetMs(Number(event.target.value)))}
        />
      </label>

      <div className="arcade-calibration-footer">
        <button
          type="button"
          className="forge-button-secondary"
          onClick={() => {
            setTapDeltas([]);
            setDraftOffsetMs(0);
          }}
        >
          Reset 0ms
        </button>
        <button
          type="button"
          className="forge-button-secondary"
          onClick={() => {
            stopMetronome();
            onClose();
          }}
        >
          Cancel
        </button>
        <button type="button" className="forge-button" onClick={applyAndClose}>
          Save offset
        </button>
      </div>
    </div>
  );
}

export default RhythmCalibration;

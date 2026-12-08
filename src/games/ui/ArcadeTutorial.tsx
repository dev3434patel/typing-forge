import { useEffect, useState } from 'react';
import type { GameId } from '../engine/types';
import {
  GAME_PRESENTATION,
  TUTORIAL_DURATION_MS,
  resolveTutorialStepIndex,
} from './game-presentation';

export interface ArcadeTutorialProps {
  readonly gameId: GameId;
  readonly active: boolean;
  readonly paused: boolean;
  readonly locked: boolean;
  readonly wordsCompleted: number;
  readonly replayNonce?: number;
  readonly onComplete: () => void;
  readonly onSkip: () => void;
}

/**
 * §8 & §10 — 20-Second Interactive First-Play Coach Strip (`ArcadeTutorial`)
 *
 * Renders inside `.arcade-scene-shell` top perimeter (`position: absolute; top: 0`) so it
 * adds 0 px to page height and never pushes `.arcade-canvas` or `#arcade-native-input`
 * outside the viewport.
 */
export function ArcadeTutorial({
  gameId,
  active,
  paused,
  locked,
  wordsCompleted,
  replayNonce = 0,
  onComplete,
  onSkip,
}: ArcadeTutorialProps) {
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    setElapsedMs(0);
  }, [gameId, replayNonce]);

  useEffect(() => {
    if (!active || paused) return;
    let lastTick = performance.now();
    const interval = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.max(0, Math.min(250, now - lastTick));
      lastTick = now;
      setElapsedMs((prev) => {
        const next = prev + dt;
        return next >= TUTORIAL_DURATION_MS ? TUTORIAL_DURATION_MS : next;
      });
    }, 100);
    return () => window.clearInterval(interval);
  }, [active, paused]);

  useEffect(() => {
    if (active && elapsedMs >= TUTORIAL_DURATION_MS) {
      onComplete();
    }
  }, [active, elapsedMs, onComplete]);

  if (!active) return null;

  const steps = GAME_PRESENTATION[gameId].tutorialSteps;
  const stepIndex = resolveTutorialStepIndex(elapsedMs, locked, wordsCompleted);
  const secondsLeft = Math.max(0, Math.ceil((TUTORIAL_DURATION_MS - elapsedMs) / 1000));

  return (
    <div
      className="arcade-tutorial-strip"
      role="region"
      aria-label="Interactive tutorial"
      data-step={stepIndex + 1}
    >
      <span className="arcade-tutorial-badge">COACH {stepIndex + 1}/3</span>
      <p className="arcade-tutorial-text">{steps[stepIndex]}</p>
      <div className="arcade-tutorial-actions">
        <span className="arcade-tutorial-timer" aria-hidden="true">
          {secondsLeft}s
        </span>
        <button
          type="button"
          className="arcade-tutorial-skip"
          onClick={() => {
            onSkip();
            requestAnimationFrame(() => {
              document.getElementById('arcade-native-input')?.focus({ preventScroll: true });
            });
          }}
        >
          Skip
        </button>
      </div>
    </div>
  );
}

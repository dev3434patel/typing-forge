import { useEffect, useRef } from 'react';
import { GameRunner } from '../core/runner';
import type { GameId } from '../games/types';

/** A live demo of a game, played by a bot, for the hub cards. Runs only while visible. */
export function GamePreview({ id, reduced, variant }: { id: GameId; reduced: boolean; variant: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const runner = new GameRunner(element, { id, variant, seed: `preview:${id}`, focus: [], best: null, reduced, demo: true, fps: 30 });
    runner.paused = false;
    // Advance a little so the first frame already shows play.
    for (let step = 0; step < 90; step++) runner.game.update(1 / 30, performance.now());
    runner.draw();
    if (reduced) return () => runner.destroy();
    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting && document.visibilityState === 'visible') runner.start();
        else runner.stop();
      }
    }, { threshold: 0.15 });
    if (observer) observer.observe(element);
    else runner.start();
    const visibility = () => { if (document.visibilityState !== 'visible') runner.stop(); };
    document.addEventListener('visibilitychange', visibility);
    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', visibility);
      runner.destroy();
    };
  }, [id, reduced, variant]);
  return <canvas ref={canvas} className="sg-preview-canvas" aria-hidden="true" />;
}

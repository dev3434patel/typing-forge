import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { calmKeys } from '@/lib/calm-keys';
import { useAuth } from '@/hooks/useAuth';
import { usePreferences } from '@/contexts/PreferencesContext';
import { GameAudio } from '../core/audio';
import { GameRunner } from '../core/runner';
import { utcDay } from '../core/random';
import { bestFor, readGames, saveRun, setSound, type RunOutcome } from '../core/records';
import type { RunSummary } from '../core/metrics';
import { DAILY_VARIANT, type GameInfo } from '../catalog';
import type { GameHud } from '../games/types';
import { finished } from '@/lib/finished';
import { MAX_EVENT_STAMP_AGE_MS } from '@/lib/key-timing-capture';
import { focusLetters, formatNumber, prefersReducedMotion } from './shared';

type Phase = 'ready' | 'playing' | 'paused' | 'results';

interface Result {
  score: number;
  summary: RunSummary;
  outcome: RunOutcome;
  line: string;
}

/** Full-screen play surface: canvas, a slim HUD, and ready, pause and results overlays. */
/** Game time runs on performance.now(). Some engines (WebKit under automation,
 * older Safari) report KeyboardEvent.timeStamp from another clock, so an
 * out-of-range stamp falls back to now, as the typing core does. */
function keyEventTime(stamp: number): number {
  const now = performance.now();
  return Number.isFinite(stamp) && stamp > 0 && stamp <= now && now - stamp <= MAX_EVENT_STAMP_AGE_MS ? stamp : now;
}

export function GameScreen({ info }: { info: GameInfo }) {
  const { user } = useAuth();
  const owner = user?.id ?? 'guest';
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { preferences } = usePreferences();
  const reduced = prefersReducedMotion(preferences.reducedMotion);
  const daily = info.id === 'sky-strike' && params.get('mode') === DAILY_VARIANT;
  const requested = params.get('variant');
  const variant = daily ? DAILY_VARIANT : info.variants.some(item => item.id === requested) ? requested! : info.defaultVariant;
  const recordVariant = variant;
  const canvas = useRef<HTMLCanvasElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const runner = useRef<GameRunner | null>(null);
  const audio = useMemo(() => new GameAudio(), []);
  const [phase, setPhase] = useState<Phase>('ready');
  const phaseRef = useRef<Phase>('ready');
  const [sound, setSoundState] = useState(() => readGames(owner).sound);
  const [hud, setHud] = useState<{ game: GameHud; wpm: number; accuracy: number; combo: number } | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [best, setBest] = useState(() => bestFor(owner, info.id, recordVariant));
  const [viewportHeight, setViewportHeight] = useState<number | null>(null);
  const runCount = useRef(0);
  const hudKey = useRef('');

  const seedFor = useCallback(() => daily ? `daily:${utcDay()}` : `${info.id}:${Date.now()}:${runCount.current}`, [daily, info.id]);

  const go = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
    if (runner.current) runner.current.paused = next !== 'playing';
  }, []);

  useEffect(() => { audio.setEnabled(sound); }, [audio, sound]);

  // Build the runner for this game and variant.
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const currentBest = bestFor(owner, info.id, recordVariant);
    setBest(currentBest);
    const instance = new GameRunner(element, { id: info.id, variant, seed: seedFor(), focus: daily ? [] : focusLetters(owner), best: currentBest, reduced, audio });
    runner.current = instance;
    // Automated browsers (end-to-end tests) can read the next demo key.
    if (globalThis.navigator?.webdriver) (globalThis as unknown as { __sparowGame?: GameRunner }).__sparowGame = instance;
    instance.start();
    go('ready');
    setResult(null);
    input.current?.focus({ preventScroll: true });
    return () => { instance.destroy(); runner.current = null; };
  }, [audio, daily, go, info.id, owner, recordVariant, reduced, seedFor, variant]);

  useEffect(() => () => audio.close(), [audio]);

  // Track the visible viewport so the phone keyboard never covers the scene.
  useEffect(() => {
    const viewport = globalThis.visualViewport;
    if (!viewport) return;
    const update = () => setViewportHeight(Math.round(viewport.height));
    update();
    viewport.addEventListener('resize', update);
    return () => viewport.removeEventListener('resize', update);
  }, []);

  // HUD and end-of-run detection, ten times a second.
  useEffect(() => {
    const timer = window.setInterval(() => {
      const active = runner.current;
      if (!active) return;
      const now = active.clock();
      const next = { game: active.game.hud(now), wpm: Math.round(active.game.finalWpm?.() ?? active.stats.liveWpm(now)), accuracy: Math.round(active.stats.accuracy() * 1000) / 10, combo: active.stats.combo };
      // Re-render the bar only when a number on it changed (not ten times a second while idle).
      const key = JSON.stringify(next);
      if (key !== hudKey.current) { hudKey.current = key; setHud(next); }
      if (phaseRef.current === 'playing' && active.game.over) finishRef.current(active);
    }, 100);
    return () => window.clearInterval(timer);
  }, []);

  const finish = (active: GameRunner) => {
    const summary = active.stats.summary();
    if (active.game.finalWpm) summary.wpm = active.game.finalWpm();
    const score = active.game.score;
    const outcome = saveRun(owner, info.id, recordVariant, score, summary, { daily, timeline: active.game.timeline?.() });
    if (outcome.isBest && outcome.previousBest) audio.best();
    setBest(outcome.record.best ?? null);
    if (summary.keystrokes > 0) finished('make', { kind: 'game', name: `${info.name}, ${info.variants.find((x) => x.id === variant)?.label ?? variant}`, score, wpm: summary.wpm, accuracy: summary.accuracy });
    setResult({ score, summary, outcome, line: active.game.resultLine() });
    calmKeys();
    go('results');
  };

  // The interval above outlives renders, so it calls the latest finish (current variant and daily flag).
  const finishRef = useRef(finish);
  finishRef.current = finish;

  const focusInput = () => input.current?.focus({ preventScroll: true });

  const start = useCallback(() => {
    if (phaseRef.current === 'results') {
      runCount.current++;
      runner.current?.restart(seedFor(), bestFor(owner, info.id, recordVariant));
      setResult(null);
    }
    go('playing');
    focusInput();
  }, [go, info.id, owner, recordVariant, seedFor]);

  const togglePause = useCallback(() => {
    if (phaseRef.current === 'playing') go('paused');
    else if (phaseRef.current === 'paused') { go('playing'); focusInput(); }
  }, [go]);

  // Pause when the tab or window loses focus.
  useEffect(() => {
    const blur = () => { if (phaseRef.current === 'playing') go('paused'); };
    const visibility = () => { if (document.visibilityState !== 'visible') blur(); };
    window.addEventListener('blur', blur);
    document.addEventListener('visibilitychange', visibility);
    return () => { window.removeEventListener('blur', blur); document.removeEventListener('visibilitychange', visibility); };
  }, [go]);

  const typeChar = (char: string, time: number) => {
    const active = runner.current;
    if (!active) return;
    if (phaseRef.current === 'ready' || phaseRef.current === 'paused') {
      const wasReady = phaseRef.current === 'ready';
      go('playing');
      // Text games take the first key as typing; scene games use it only to start.
      if (char === ' ' || (wasReady && info.id !== 'ghost-sprint' && info.id !== 'high-wire')) return;
    }
    if (phaseRef.current !== 'playing') return;
    active.game.type(char, active.clock(time));
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.key === 'Process' || event.key === 'Unidentified') return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const phaseNow = phaseRef.current;
    if (event.key === 'Escape') {
      event.preventDefault();
      if (phaseNow === 'results') navigate('/games');
      else if (phaseNow === 'ready') navigate('/games');
      else togglePause();
      return;
    }
    if (event.key === 'Enter' || event.key === 'Tab') {
      event.preventDefault();
      if (phaseNow === 'results' || phaseNow === 'ready' || phaseNow === 'paused') start();
      else if (event.key === 'Enter') runner.current?.game.enter?.(runner.current.clock());
      return;
    }
    if (event.key === 'Backspace') {
      event.preventDefault();
      if (phaseNow === 'playing') runner.current?.game.backspace?.(runner.current.clock());
      return;
    }
    if (event.key.length === 1) {
      event.preventDefault();
      if (phaseNow === 'results') return;
      typeChar(event.key, keyEventTime(event.timeStamp));
    }
  };

  // Phone keyboards: Android reports "Unidentified" keys, so read the text instead.
  const onInput = (event: React.FormEvent<HTMLInputElement>) => {
    const element = event.currentTarget;
    const native = event.nativeEvent as InputEvent;
    if (native.isComposing) return;
    if (native.inputType === 'deleteContentBackward') {
      if (phaseRef.current === 'playing') runner.current?.game.backspace?.(runner.current.clock());
    } else {
      for (const char of element.value) typeChar(char, performance.now());
    }
    element.value = '';
  };

  const onCompositionEnd = (event: React.CompositionEvent<HTMLInputElement>) => {
    for (const char of event.data ?? '') typeChar(char, performance.now());
    event.currentTarget.value = '';
  };

  const toggleSound = () => {
    const next = !sound;
    setSoundState(next);
    setSound(owner, next);
    audio.setEnabled(next);
    if (next) audio.wave();
    focusInput();
  };

  const chooseVariant = (id: string) => {
    const next = new URLSearchParams(params);
    next.delete('mode');
    next.set('variant', id);
    setParams(next, { replace: true });
  };

  const style = viewportHeight ? { height: `${viewportHeight}px` } : undefined;
  const danger = hud?.game.danger ?? 0;
  const delta = result && result.outcome.previousBest ? result.score - result.outcome.previousBest.score : null;
  // Read saved records only for the results card, not on every HUD refresh.
  const store = phase === 'results' ? readGames(owner) : null;

  return (
    <main id="main-content" className="sg-play" style={style} data-game={info.id} data-phase={phase}>
      <div className="sg-bar">
        <Link to="/games" className="sg-bar-back" aria-label="Back to all games"><ArrowLeft size={18} aria-hidden="true" /><span>Games</span></Link>
        <h1 className="sg-bar-title">{info.name}{daily ? <span className="sg-bar-tag">Daily {utcDay()}</span> : null}</h1>
        <dl className="sg-hud" aria-live="off">
          <div><dt>Score</dt><dd data-testid="game-score">{formatNumber(hud?.game.score ?? 0)}</dd></div>
          <div><dt>WPM</dt><dd>{hud?.wpm ?? 0}</dd></div>
          <div><dt>Acc</dt><dd>{hud ? `${hud.accuracy}%` : '100%'}</dd></div>
          {hud?.game.items.map(item => <div key={item.label} className="sg-hud-extra"><dt>{item.label}</dt><dd>{item.value}</dd></div>)}
          {hud && hud.combo >= 10 ? <div className="sg-hud-combo"><dt>Combo</dt><dd>{hud.combo}</dd></div> : null}
        </dl>
        <div className="sg-bar-actions">
          <button type="button" className="sg-icon" onClick={toggleSound} aria-pressed={sound} aria-label={sound ? 'Turn sound off' : 'Turn sound on'}>{sound ? <Volume2 size={18} /> : <VolumeX size={18} />}</button>
          {phase === 'playing' || phase === 'paused' ? (
            <button type="button" className="sg-icon" onClick={togglePause} aria-label={phase === 'playing' ? 'Pause' : 'Resume'}>{phase === 'playing' ? <Pause size={18} /> : <Play size={18} />}</button>
          ) : null}
        </div>
      </div>
      <div className="sg-meter" aria-hidden="true"><span style={{ width: `${Math.round(danger * 100)}%` }} data-level={danger > 0.66 ? 'high' : danger > 0.33 ? 'mid' : 'low'} /><em>{hud?.game.dangerLabel}</em></div>
      <div className="sg-stage" onPointerDown={() => { if (phaseRef.current === 'playing') focusInput(); }}>
        <canvas ref={canvas} className="sg-canvas" role="img" aria-label={`${info.name} game scene`} />
        <input
          ref={input}
          className="sg-input"
          aria-label={`${info.name} typing input`}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          inputMode="text"
          enterKeyHint="go"
          data-testid="game-input"
          onKeyDown={onKeyDown}
          onInput={onInput}
          onCompositionEnd={onCompositionEnd}
          onBlur={() => { if (phaseRef.current === 'playing' && !document.hasFocus()) go('paused'); }}
        />
        {phase === 'ready' ? (
          <div className="sg-overlay" role="dialog" aria-label={`${info.name}: get ready`}>
            <div className="sg-card">
              <p className="sg-kicker">{info.skill}</p>
              <h2>{daily ? 'Daily run' : info.name}</h2>
              <p className="sg-lead">{daily ? 'Same waves and words for everyone today. One best score per day.' : info.tagline}</p>
              <ol className="sg-howto">{info.howTo.map(step => <li key={step}>{step}</li>)}</ol>
              {!daily ? (
                <div className="sg-variants" role="radiogroup" aria-label="Mode">
                  {info.variants.map(item => (
                    <button key={item.id} type="button" role="radio" aria-checked={item.id === variant} className="sg-variant" onClick={() => chooseVariant(item.id)}>{item.label}</button>
                  ))}
                </div>
              ) : null}
              <p className="sg-best">{best ? <>Your best <strong>{formatNumber(best.score)}</strong> · {best.wpm} wpm · {best.accuracy}%</> : 'No best yet. Your first run sets it.'}</p>
              <button type="button" className="sg-primary" onClick={start} data-testid="game-start">Start <kbd>Enter</kbd></button>
              <p className="sg-hint">On a phone, tap Start to open the keyboard.</p>
            </div>
          </div>
        ) : null}
        {phase === 'paused' ? (
          <div className="sg-overlay" role="dialog" aria-label="Paused">
            <div className="sg-card sg-card-small">
              <h2>Paused</h2>
              <button type="button" className="sg-primary" onClick={start}>Resume <kbd>Enter</kbd></button>
              <Link className="sg-secondary" to="/games">Quit to games</Link>
            </div>
          </div>
        ) : null}
        {phase === 'results' && result ? (
          <div className="sg-overlay" role="dialog" aria-label="Run results" data-testid="game-results">
            <div className="sg-card sg-results">
              <p className="sg-kicker">{result.line}</p>
              <h2 className={result.outcome.isBest ? 'sg-newbest' : undefined}>{result.outcome.isBest ? (result.outcome.previousBest ? 'New best' : 'First best set') : 'Run over'}</h2>
              <p className="sg-score">{formatNumber(result.score)}</p>
              <p className="sg-delta">
                {result.outcome.isBest && delta !== null ? `+${formatNumber(delta)} over your old best` : null}
                {!result.outcome.isBest && result.outcome.previousBest ? `${formatNumber(result.outcome.previousBest.score - result.score)} short of your best (${formatNumber(result.outcome.previousBest.score)})` : null}
              </p>
              <dl className="sg-stats">
                <div><dt>WPM</dt><dd>{result.summary.wpm}</dd></div>
                <div><dt>Accuracy</dt><dd>{result.summary.accuracy}%</dd></div>
                <div><dt>Best combo</dt><dd>{result.summary.bestCombo}</dd></div>
                <div><dt>Errors</dt><dd>{result.summary.errors}</dd></div>
              </dl>
              <p className="sg-streak">{result.outcome.streakDays > 1 ? `${result.outcome.streakDays}-day streak. Play tomorrow to make it ${result.outcome.streakDays + 1}.` : 'Day 1 of your streak. Play tomorrow to make it 2.'}{daily && store?.daily ? ` Today's daily best: ${formatNumber(store.daily.best)}.` : ''}</p>
              <div className="sg-actions">
                <button type="button" className="sg-primary" onClick={start} data-testid="game-again"><RotateCcw size={16} aria-hidden="true" /> Play again <kbd>Enter</kbd></button>
                <Link className="sg-secondary" to="/games">All games</Link>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </main>
  );
}

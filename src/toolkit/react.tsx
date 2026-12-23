/** Public entry of @sparowtype/core/react: a hook and small, unstyled, accessible components. */
import {
  useCallback, useEffect, useMemo, useRef, useState,
  type ChangeEvent, type ComponentPropsWithoutRef, type CompositionEvent, type SyntheticEvent, type TextareaHTMLAttributes,
} from 'react';
import {
  createTypingSession, editFromText, sessionStatistics, splitPendingCluster,
  type CharacterSlot, type SessionResult, type SessionSnapshot, type SessionStatistics, type TypingSessionOptions,
} from './core.ts';

export interface UseTypingSessionOptions extends TypingSessionOptions {
  /** Called once, when the session ends. */
  onFinish?: (result: SessionResult, statistics: SessionStatistics) => void;
  /** How often the clock and speed refresh while typing. */
  refreshMs?: number;
}
type InputProps = Pick<TextareaHTMLAttributes<HTMLTextAreaElement>,
  'value' | 'onChange' | 'onCompositionStart' | 'onCompositionEnd' | 'onPaste' | 'onDrop' | 'disabled' |
  'autoCapitalize' | 'autoComplete' | 'autoCorrect' | 'spellCheck'>;
export interface TypingSession {
  snapshot: SessionSnapshot;
  /** Null until the session ends. */
  statistics: SessionStatistics | null;
  /** Spread on a <textarea>, or pass the whole session to <TypingInput>. */
  inputProps: InputProps;
  pause: () => void;
  resume: () => void;
  finish: () => void;
  /** Begin again with the same options. */
  restart: () => void;
}
const block = (event: SyntheticEvent) => event.preventDefault();

/**
 * One typing session. It starts again when `text` or another setting changes.
 * Pasting and dropping text are blocked. Text from an input method editor counts when
 * it is committed, and a Hindi or Gujarati letter counts once its vowel sign is typed.
 */
export function useTypingSession({ onFinish, refreshMs = 200, clock, ...config }: UseTypingSessionOptions): TypingSession {
  const settings = JSON.stringify(config);
  const [run, setRun] = useState(0);
  const controller = useMemo(
    () => createTypingSession({ ...JSON.parse(settings) as TypingSessionOptions, clock }),
    // `run` asks for a fresh controller with the same settings.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings, clock, run],
  );
  const [view, setView] = useState(() => ({ controller, snapshot: controller.snapshot(), draft: null as string | null }));
  const composition = useRef(0);
  const composing = useRef(false);
  const callback = useRef(onFinish);
  const reported = useRef<unknown>(null);
  useEffect(() => { callback.current = onFinish; });

  // After a restart, show the new controller at once instead of one stale frame.
  const current = view.controller === controller ? view : { controller, snapshot: controller.snapshot(), draft: null };
  const { snapshot, draft } = current;
  const show = useCallback((next: SessionSnapshot, text: string | null = null) => {
    setView({ controller, snapshot: next, draft: text });
  }, [controller]);

  useEffect(() => {
    composing.current = false;
  }, [controller]);
  useEffect(() => {
    if (snapshot.status !== 'running') return;
    const timer = setInterval(() => {
      const next = controller.tick();
      setView(previous => ({ controller, snapshot: next, draft: previous.controller === controller && next.status === 'running' ? previous.draft : null }));
    }, refreshMs);
    return () => clearInterval(timer);
  }, [controller, snapshot.status, refreshMs]);

  const result = controller.result;
  const statistics = useMemo(() => result ? sessionStatistics(result) : null, [result]);
  useEffect(() => {
    if (!result || !statistics || reported.current === result) return;
    reported.current = result;
    callback.current?.(result, statistics);
  }, [result, statistics]);

  const commit = (text: string, compositionId?: string) => {
    const policy = controller.configuration.scoringPolicy;
    const { committed, pending } = splitPendingCluster(text, snapshot.targetText, policy);
    const edit = editFromText(controller.currentText, committed, { policy, compositionId });
    const next = edit ? controller.input(edit) : controller.snapshot();
    show(next, pending && next.status !== 'finished' ? next.finalText + pending : null);
  };
  /** Score a letter that is still waiting for its vowel sign, then end. Unfinished composition text never counts. */
  const finish = () => {
    if (draft !== null && !composing.current) {
      if (snapshot.status === 'paused') controller.resume();
      const edit = editFromText(controller.currentText, draft, { policy: controller.configuration.scoringPolicy });
      if (edit) controller.input(edit);
    }
    show(controller.finish('manual'));
  };
  return {
    snapshot,
    statistics,
    inputProps: {
      value: draft ?? snapshot.finalText,
      onChange: (event: ChangeEvent<HTMLTextAreaElement>) => {
        const native = event.nativeEvent as InputEvent;
        // Unfinished composition text is shown but not scored.
        if (composing.current || native.isComposing) show(controller.snapshot(), event.target.value);
        else commit(event.target.value);
      },
      onCompositionStart: () => { composing.current = true; },
      onCompositionEnd: (event: CompositionEvent<HTMLTextAreaElement>) => {
        composing.current = false;
        commit(event.currentTarget.value, `composition-${++composition.current}`);
      },
      onPaste: block,
      onDrop: block,
      disabled: snapshot.status === 'finished' || snapshot.status === 'paused',
      autoCapitalize: 'off',
      autoComplete: 'off',
      autoCorrect: 'off',
      spellCheck: false,
    },
    pause: () => show(controller.pause(), draft),
    resume: () => show(controller.resume(), draft),
    finish,
    restart: () => setRun(value => value + 1),
  };
}

interface SessionProps { session: TypingSession }

/** The text to type. Each character carries `data-status`, and the next one `data-current`. */
export function TypingPassage({ session, ...props }: SessionProps & ComponentPropsWithoutRef<'p'>) {
  const { characters, cursor, targetText } = session.snapshot;
  return (
    <p {...props} style={{ whiteSpace: 'pre-wrap', ...props.style }}>
      {/* Screen readers get the plain passage; one element per letter would be read letter by letter. */}
      <span style={visuallyHidden}>{targetText}</span>
      <span aria-hidden="true">
        {characters.filter((slot): slot is CharacterSlot & { expected: string } => slot.expected !== null).map(slot => (
          <span key={slot.index} data-status={slot.status} data-current={slot.index === cursor || undefined}>{slot.expected}</span>
        ))}
      </span>
    </p>
  );
}
/** A text area wired to the session. Give it a visible <label>, or keep the default name. */
export function TypingInput({ session, ...props }: SessionProps & Omit<ComponentPropsWithoutRef<'textarea'>, keyof InputProps>) {
  const named = props.id || props['aria-label'] || props['aria-labelledby'];
  return <textarea rows={3} {...(named ? {} : { 'aria-label': 'Type the passage' })} {...props} {...session.inputProps} />;
}
export function TypingProgress({ session, ...props }: SessionProps & ComponentPropsWithoutRef<'progress'>) {
  return <progress aria-label="Passage completed" {...props} max={100} value={session.snapshot.metrics.progress} />;
}
const shown = (value: number | null, unit = '') => value === null ? 'Not measured' : `${Math.floor(value * 10) / 10}${unit}`;
/** Results after the session ends, announced to screen readers. Renders nothing visible before that. */
export function TypingResults({ session, ...props }: SessionProps & ComponentPropsWithoutRef<'div'>) {
  const { statistics } = session;
  return (
    <div role="status" {...props}>
      {statistics && (
        <dl>
          <div><dt>Speed</dt><dd>{shown(statistics.wpm, ' WPM')}</dd></div>
          <div><dt>Accuracy</dt><dd>{shown(statistics.accuracy, '%')}</dd></div>
          <div><dt>Mistakes corrected</dt><dd>{statistics.mistakes.corrected}</dd></div>
          <div><dt>Wrong or missing</dt><dd>{statistics.mistakes.uncorrected}</dd></div>
        </dl>
      )}
    </div>
  );
}
const visuallyHidden = {
  position: 'absolute', width: 1, height: 1, margin: -1, padding: 0, overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap', border: 0,
} as const;

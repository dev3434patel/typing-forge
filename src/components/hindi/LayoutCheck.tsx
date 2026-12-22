import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { committedText, displayText, replay } from '@/domain/indic/engine';
import type { IndicLayout, KeyStroke } from '@/domain/indic/types';
import { classifyKey } from '@/components/indic/useIndicTest';
import { t, type HindiUiLocale } from './i18n';
import { layoutName } from './labels';
import { HINDI_LAYOUTS } from './setup-model';

/** The word has a short i, a conjunct-free consonant run and a matra, so the five layouts type it differently. */
const CHECK_WORD = 'किताब';

interface Props {
  locale: HindiUiLocale;
  layout: IndicLayout;
  fontStack: string;
  onSwitch: (layoutId: string) => void;
  onDone: () => void;
}

/**
 * Before the first test on a layout, the visitor types one word "the exam way". Replaying the same key
 * presses on every Hindi layout shows whether they actually know a different one, which is the most
 * common reason for a disappointing first result.
 */
export function LayoutCheck({ locale, layout, fontStack, onSwitch, onDone }: Props) {
  const [strokes, setStrokes] = useState<KeyStroke[]>([]);
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => boxRef.current?.focus({ preventScroll: true }), []);

  const shown = useMemo(() => displayText(replay(layout, strokes)), [layout, strokes]);
  const matches = useMemo(
    () => HINDI_LAYOUTS.filter((candidate) => strokes.length > 0 && committedText(replay(candidate, strokes)) === CHECK_WORD),
    [strokes],
  );
  const ok = matches.some((candidate) => candidate.id === layout.id);
  const other = !ok ? matches[0] : undefined;
  const tooLong = strokes.length > 12 && !matches.length;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const action = classifyKey({
      code: event.code,
      key: event.key,
      shiftKey: event.shiftKey,
      ctrlKey: event.ctrlKey,
      altKey: event.altKey,
      metaKey: event.metaKey,
      isComposing: event.nativeEvent.isComposing,
      altGraph: event.getModifierState('AltGraph'),
      mac: false,
    });
    if (action.type === 'pass' || action.type === 'ime') return;
    event.preventDefault();
    if (event.code === 'Enter' && ok) {
      onDone();
      return;
    }
    if (action.type === 'swallow') return;
    if (action.type === 'backspace') {
      setStrokes((current) => current.slice(0, -1));
      return;
    }
    setStrokes((current) => [...current, { code: event.code, shift: action.shift, altGraph: action.altGraph }]);
  };

  return (
    <section className="hx-check" aria-labelledby="hx-check-title">
      <p className="text-xs text-muted-foreground">{layoutName(layout, locale)}</p>
      <h2 id="hx-check-title" className="mt-1 text-xl font-semibold">
        {t('layoutCheckTitle', locale)}
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">{t('layoutCheckBody', locale)}</p>
      <p className="hx-check-word" lang="hi" style={{ fontFamily: fontStack }}>
        {CHECK_WORD}
      </p>
      <div
        ref={boxRef}
        className="hx-check-input"
        role="textbox"
        tabIndex={0}
        aria-label={t('typingPane', locale)}
        lang="hi"
        onKeyDown={onKeyDown}
        style={{ fontFamily: fontStack }}
      >
        {shown || <span className="text-sm text-muted-foreground">{t('typingPane', locale)}</span>}
      </div>
      <div className="mt-4 min-h-[4.5rem]" aria-live="polite">
        {ok ? (
          <p className="text-sm font-medium" style={{ color: 'hsl(var(--ui-success))' }}>
            {t('layoutCheckOk', locale)}
          </p>
        ) : other ? (
          <div className="space-y-2 text-sm">
            <p>
              {t('layoutCheckOther', locale)} <strong>{layoutName(other, locale)}</strong>
            </p>
            <button type="button" className="forge-button-secondary" onClick={() => onSwitch(other.id)}>
              {t('layoutCheckSwitch', locale)}
            </button>
          </div>
        ) : tooLong ? (
          <p className="text-sm text-muted-foreground">{t('layoutCheckRetry', locale)}</p>
        ) : null}
      </div>
      <div className="mt-2 flex flex-wrap justify-center gap-3">
        <button type="button" className="forge-button" onClick={onDone} disabled={!ok}>
          {t('continue', locale)}
        </button>
        <button type="button" className="forge-button-secondary" onClick={onDone}>
          {t('layoutCheckSkip', locale)}
        </button>
      </div>
    </section>
  );
}

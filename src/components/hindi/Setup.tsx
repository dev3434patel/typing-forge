import { PASSAGE_STYLES } from '@/domain/indic/passages/bank/model';
import type { ExamPreset } from '@/domain/indic/presets';
import type { IndicLayout } from '@/domain/indic/types';
import { Link } from 'react-router-dom';
import { formatNumber, localPath, t, type HindiUiLocale } from './i18n';
import { ProBadge, ProNote } from './ProNote';
import { PRO_OFFERED } from './useEntitlement';
import { layoutName, layoutUsedFor, passMark, presetName, presetSummary } from './labels';
import { HINDI_EXAM_PRESETS, HINDI_LAYOUTS, PRACTICE_MINUTES, newSeed, type HindiTestSetup, type ResolvedPassage } from './setup-model';

interface Props {
  locale: HindiUiLocale;
  setup: HindiTestSetup;
  preset: ExamPreset;
  layout: IndicLayout;
  allowedLayouts: readonly IndicLayout[];
  /** Null while the passage loads. */
  passage: ResolvedPassage | null;
  /** The passage could not be loaded, for example without a connection. */
  passageFailed: boolean;
  onRetryPassage: () => void;
  backspace: boolean;
  /** Hindi Pro: custom length and own passage. */
  pro: boolean;
  signedIn: boolean;
  onChange: (patch: Partial<HindiTestSetup>) => void;
  onStart: () => void;
  /** Set on a phone or tablet: opens the practice that the touch keyboard can type. */
  onTouchPractice?: () => void;
}

const PRACTICE_NOTE: Record<(typeof PRACTICE_MINUTES)[number], Record<HindiUiLocale, string>> = {
  2: { en: 'Warm-up', hi: 'शुरुआती' },
  5: { en: 'Quick check', hi: 'त्वरित जाँच' },
  10: { en: 'Most exams', hi: 'अधिकांश परीक्षाएँ' },
  15: { en: 'Endurance', hi: 'धैर्य परीक्षण' },
};

const DIFFICULTIES = [
  { value: 0, id: 'random' },
  { value: 1, id: 'easy' },
  { value: 2, id: 'medium' },
  { value: 3, id: 'hard' },
] as const;

/**
 * Three-step setup: exam, layout, passage. Every step has a sensible default, so the Start button works
 * straight away; the summary on the right always says exactly what the test will be.
 */
export function Setup({ locale, setup, preset, layout, allowedLayouts, passage, passageFailed, onRetryPassage, backspace, pro, signedIn, onChange, onStart, onTouchPractice }: Props) {
  const tr = (id: Parameters<typeof t>[0]) => t(id, locale);
  const isPractice = !preset.exam;
  return (
    <section className="hx-composer" aria-label={locale === 'hi' ? 'टेस्ट सेटअप' : 'Test setup'}>
      <div className="hx-steps">
        <div className="hx-step">
          <div className="hx-step-head">
            <span className="hx-step-num">1</span>
            <h2 className="hx-step-title">{tr('chooseExam')}</h2>
          </div>
          <p className="hx-group-label">{tr('practice')}</p>
          <div className="hx-choices hx-choices-tight" role="group" aria-label={tr('practice')}>
            {PRACTICE_MINUTES.map((minutes) => {
              const id = `practice-${minutes}`;
              return (
                <button key={id} type="button" className="hx-choice" aria-pressed={setup.presetId === id} onClick={() => onChange({ presetId: id })}>
                  <span className="hx-choice-name">
                    {minutes} {tr('minutes')}
                  </span>
                  <span className="hx-choice-meta">{PRACTICE_NOTE[minutes][locale]}</span>
                </button>
              );
            })}
            {pro || PRO_OFFERED ? (
              <button type="button" className="hx-choice" aria-pressed={setup.presetId === 'custom'} disabled={!pro} onClick={() => onChange({ presetId: 'custom' })}>
                <span className="hx-choice-name">
                  {tr('custom')} {!pro ? <ProBadge locale={locale} /> : null}
                </span>
                <span className="hx-choice-meta">1–60 {tr('minutes')}</span>
              </button>
            ) : null}
          </div>
          {!pro && PRO_OFFERED ? <div className="mt-2"><ProNote feature="custom-test" locale={locale} signedIn={signedIn} /></div> : null}
          {setup.presetId === 'custom' ? (
            <label className="mt-3 flex items-center gap-3 text-sm">
              <span>{locale === 'hi' ? 'अवधि (मिनट)' : 'Duration (minutes)'}</span>
              <input
                type="number"
                min={1}
                max={60}
                className="forge-input w-24"
                value={setup.customMinutes}
                onChange={(event) => onChange({ customMinutes: Math.min(60, Math.max(1, Number(event.target.value) || 1)) })}
              />
            </label>
          ) : null}
          <p className="hx-group-label">{tr('examPattern')}</p>
          <div className="hx-choices" role="group" aria-label={tr('examPattern')}>
            {HINDI_EXAM_PRESETS.map((candidate) => (
              <button key={candidate.id} type="button" className="hx-choice" aria-pressed={setup.presetId === candidate.id} onClick={() => onChange({ presetId: candidate.id })}>
                <span className="hx-choice-name">{presetName(candidate, locale)}</span>
                <span className="hx-choice-meta">{presetSummary(candidate, locale)}</span>
                <span className="hx-choice-facts">
                  <span>
                    {candidate.durationMinutes} {tr('minutes')}
                  </span>
                  <span>{passMark(candidate, locale)}</span>
                  <span>{candidate.backspaceAllowed ? tr('backspaceOn') : tr('backspaceOff')}</span>
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="hx-step">
          <div className="hx-step-head">
            <span className="hx-step-num">2</span>
            <h2 className="hx-step-title">{tr('chooseLayout')}</h2>
            {allowedLayouts.length < HINDI_LAYOUTS.length ? (
              <span className="hx-step-sub">
                {locale === 'hi' ? `${presetName(preset, locale)} में मान्य` : `Allowed in ${presetName(preset, locale)}`}
              </span>
            ) : null}
          </div>
          <div className="hx-choices" role="group" aria-label={tr('chooseLayout')}>
            {HINDI_LAYOUTS.map((candidate) => {
              const allowed = allowedLayouts.some((option) => option.id === candidate.id);
              return (
                <button
                  key={candidate.id}
                  type="button"
                  className="hx-choice"
                  aria-pressed={layout.id === candidate.id}
                  disabled={!allowed}
                  onClick={() => onChange({ layoutId: candidate.id })}
                >
                  <span className="hx-choice-name">
                    {candidate.name.replace(' (Mangal)', '')}
                    <span className="hx-choice-native">{candidate.nativeName}</span>
                    {candidate.beta ? <span className="hx-badge">{tr('beta')}</span> : null}
                    {candidate.legacy ? <span className="hx-badge hx-badge-quiet">{locale === 'hi' ? 'पुराना फ़ॉन्ट' : 'Legacy font'}</span> : null}
                  </span>
                  <span className="hx-choice-meta">{layoutUsedFor(candidate, locale)}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="hx-step">
          <div className="hx-step-head">
            <span className="hx-step-num">3</span>
            <h2 className="hx-step-title">{tr('choosePassage')}</h2>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="hx-segment" role="group" aria-label={tr('style')}>
              <button type="button" aria-pressed={setup.style === 'any' && !setup.ownText} onClick={() => onChange({ style: 'any', ownText: null, seed: newSeed() })}>
                {tr('random')}
              </button>
              {PASSAGE_STYLES.map((style) => (
                <button key={style.id} type="button" aria-pressed={setup.style === style.id && !setup.ownText} onClick={() => onChange({ style: style.id, ownText: null, seed: newSeed() })}>
                  {locale === 'hi' ? style.hi : style.en}
                </button>
              ))}
            </div>
            <div className="hx-segment" role="group" aria-label={tr('difficulty')}>
              {DIFFICULTIES.map((option) => (
                <button key={option.value} type="button" aria-pressed={setup.difficulty === option.value} onClick={() => onChange({ difficulty: option.value, seed: newSeed() })} disabled={Boolean(setup.ownText)}>
                  {tr(option.id)}
                </button>
              ))}
            </div>
            <button type="button" className="forge-button-secondary" onClick={() => onChange({ seed: newSeed(), ownText: null })}>
              {tr('newPassage')}
            </button>
          </div>
          {passageFailed ? (
            <div className="hx-notice mt-3 flex-col" role="alert">
              <p>{tr('passageFailed')}</p>
              <button type="button" className="forge-button-secondary" onClick={onRetryPassage}>
                {tr('tryAgain')}
              </button>
            </div>
          ) : (
            <p className="hx-preview" lang="hi" aria-busy={!passage}>
              <span>{passage ? passage.text : locale === 'hi' ? 'अनुच्छेद लोड हो रहा है…' : 'Loading the passage…'}</span>
            </p>
          )}
          <p className="mt-2 text-xs text-muted-foreground">
            {passage ? `${setup.ownText ? (locale === 'hi' ? 'आपका पाठ' : 'Your text') : passage.title} · ${formatNumber(passage.words)} ${locale === 'hi' ? 'शब्द' : 'words'}` : '\u00a0'}
          </p>
          {pro ? (
            <details className="hx-own mt-3" open={Boolean(setup.ownText)}>
              <summary className="cursor-pointer text-sm font-medium">{tr('pasteOwn')}</summary>
              <textarea
                lang="hi"
                placeholder={tr('pastePlaceholder')}
                value={setup.ownText ?? ''}
                onChange={(event) => onChange({ ownText: event.target.value || null })}
                aria-label={tr('pasteOwn')}
              />
            </details>
          ) : PRO_OFFERED ? (
            <div className="mt-3">
              <ProNote feature="own-passage" locale={locale} signedIn={signedIn} />
            </div>
          ) : null}
          {isPractice ? (
            <label className="hx-toggle mt-3">
              <input type="checkbox" checked={setup.backspace} onChange={(event) => onChange({ backspace: event.target.checked })} />
              <span>{locale === 'hi' ? 'बैकस्पेस की अनुमति दें' : 'Allow backspace'}</span>
            </label>
          ) : null}
        </div>
      </div>

      <aside className="hx-summary" aria-label={locale === 'hi' ? 'आपका टेस्ट' : 'Your test'}>
        <h2>{locale === 'hi' ? 'आपका टेस्ट' : 'Your test'}</h2>
        <p className="hx-summary-name">{presetName(preset, locale)}</p>
        <dl>
          <dt>{tr('step2')}</dt>
          <dd>{layoutName(layout, locale)}</dd>
          <dt>{locale === 'hi' ? 'समय' : 'Time'}</dt>
          <dd>
            {preset.durationMinutes} {tr('minutes')}
          </dd>
          <dt>{tr('passMark')}</dt>
          <dd>{passMark(preset, locale)}</dd>
          {preset.maxErrorPercent !== undefined ? (
            <>
              <dt>{locale === 'hi' ? 'अधिकतम त्रुटि' : 'Error limit'}</dt>
              <dd>{preset.maxErrorPercent}%</dd>
            </>
          ) : null}
          <dt>{locale === 'hi' ? 'बैकस्पेस' : 'Backspace'}</dt>
          <dd>{backspace ? (locale === 'hi' ? 'चालू' : 'On') : locale === 'hi' ? 'बंद' : 'Off'}</dd>
          <dt>{locale === 'hi' ? 'जाँच नियम' : 'Rules'}</dt>
          <dd>{locale === 'hi' && preset.rules.nameHi ? preset.rules.nameHi : preset.rules.name}</dd>
        </dl>
        {onTouchPractice ? (
          <>
            <button type="button" className="hx-start" onClick={onTouchPractice}>
              {tr('touchPractice')}
              <span aria-hidden="true">→</span>
            </button>
            <Link className="forge-button-secondary" to={localPath('/hindi-typing', locale)}>{tr('touchLearn')}</Link>
            <button type="button" className="forge-button-secondary" onClick={onStart} disabled={!passage}>{tr('touchStart')}</button>
          </>
        ) : (
          <button type="button" className="hx-start" onClick={onStart} disabled={!passage}>
            {tr('start')}
            <span aria-hidden="true">→</span>
          </button>
        )}
        <p className="hx-note">{tr('startHint')}</p>
        {preset.exam ? (
          <p className="hx-note">
            {tr('verifyNote')}{' '}
            {preset.sourceUrl ? (
              <a href={preset.sourceUrl} target="_blank" rel="noopener noreferrer">
                {locale === 'hi' ? 'स्रोत' : 'Source'}
              </a>
            ) : null}
            {preset.lastVerified ? ` · ${locale === 'hi' ? 'जाँचा गया' : 'Checked'} ${preset.lastVerified}` : ''}
          </p>
        ) : null}
        {layout.beta ? (
          <p className="hx-note">
            <span className="hx-badge">{tr('beta')}</span>{' '}
            {locale === 'hi' ? 'यह लेआउट अभी परीक्षा सॉफ़्टवेयर से मिलाया जा रहा है।' : 'This layout is still being checked against exam software.'}
          </p>
        ) : null}
      </aside>
    </section>
  );
}

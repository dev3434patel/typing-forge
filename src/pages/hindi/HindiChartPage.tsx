import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { keyLabel } from '@/components/hindi/keyboard-model';
import { LazyAdSlot } from '@/components/ads/LazyAdSlot';
import { HindiHero, HindiLanding } from '@/components/hindi/HindiLanding';
import { alternatePath, localeFromPath, localPath } from '@/components/hindi/i18n';
import { KeyboardView } from '@/components/hindi/KeyboardView';
import { landingCopy } from '@/components/hindi/landing';
import { finished } from '@/lib/finished';
import { layoutName, layoutUsedFor } from '@/components/hindi/labels';
import { HINDI_LAYOUTS } from '@/components/hindi/setup-model';
import { getLanguage, getLayout } from '@/domain/indic/layouts';
import { planKeystrokes } from '@/domain/indic/inverse';
import { KRUTI_ALT_CHART } from '@/domain/indic/layouts/kruti-chart';
import '@/components/hindi/hindi.css';

/** What a typewriter layout does differently, each rule once: half letters, ि, joined vowels, reph and conjuncts. */
const RULE_WORDS = ['ख', 'श', 'कि', 'आ', 'ओ', 'औ', 'ई', 'ऊ', 'ऐ', 'क्ष', 'प्र', 'र्म', 'ज़'];

/** Printable keyboard charts for every Hindi layout (/hindi-keyboard-chart), with finger colours and Alt codes. */
export default function HindiChartPage() {
  const { pathname } = useLocation();
  const locale = localeFromPath(pathname);
  const copy = landingCopy('/hindi-keyboard-chart', locale)!;
  const fontStack = getLanguage('hi').fontStack;
  const [layoutId, setLayoutId] = useState('remington-gail');
  const [fingers, setFingers] = useState(true);
  const layout = getLayout(layoutId);
  const hi = locale === 'hi';

  return (
    <div className="forge-shell hx-page" data-locale={locale} lang={locale}>
      <Header />
      <main id="main-content" className="forge-main max-w-7xl space-y-8">
        <div className="hx-noprint">
          <HindiHero copy={copy} locale={locale} alternate={alternatePath(pathname, hi ? 'en' : 'hi')} />
        </div>
        <div className="hx-noprint flex flex-wrap items-center gap-3">
          <div className="hx-segment" role="group" aria-label={hi ? 'लेआउट' : 'Layout'}>
            {HINDI_LAYOUTS.map((candidate) => (
              <button key={candidate.id} type="button" aria-pressed={candidate.id === layout.id} onClick={() => setLayoutId(candidate.id)}>
                {layoutName(candidate, locale).replace(' (Mangal)', '')}
              </button>
            ))}
          </div>
          <label className="hx-toggle">
            <input type="checkbox" checked={fingers} onChange={(event) => setFingers(event.target.checked)} />
            <span>{hi ? 'उँगलियों के रंग' : 'Finger colours'}</span>
          </label>
          <button type="button" className="forge-button-secondary ml-auto" onClick={() => { window.print(); finished('print', { kind: 'chart', name: layoutName(layout, 'en'), nameHi: layoutName(layout, 'hi') }); }}>
            {hi ? 'चार्ट प्रिंट करें' : 'Print this chart'}
          </button>
        </div>

        <section className="hx-card" aria-labelledby="hx-chart-title">
          <header>
            <h2 id="hx-chart-title">
              {layout.name} <span className="hx-dev text-muted-foreground">{layout.nativeName}</span>
            </h2>
            {layout.beta ? <span className="hx-badge">{hi ? 'बीटा' : 'Beta'}</span> : null}
          </header>
          <p className="mt-1 text-sm text-muted-foreground">{layoutUsedFor(layout, locale)}</p>
          <div className="hk-scroll mt-6">
            <KeyboardView layout={layout} fingers={fingers} showAltGr={layout.family === 'inscript'} label={`${layout.name} keyboard chart`} fontStack={fontStack} />
          </div>
          {fingers ? (
            <p className="hx-print-dots mt-4 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
              {[
                ['#a78bfa', hi ? 'छोटी उँगली' : 'Little finger'],
                ['#60a5fa', hi ? 'अनामिका' : 'Ring finger'],
                ['#34d399', hi ? 'मध्यमा' : 'Middle finger'],
                ['#fbbf24', hi ? 'तर्जनी' : 'Index finger'],
              ].map(([colour, label]) => (
                <span key={colour} className="inline-flex items-center gap-1.5">
                  <i aria-hidden="true" style={{ width: 14, height: 3, background: colour, display: 'inline-block' }} />
                  {label}
                </span>
              ))}
            </p>
          ) : null}
          <p className="mt-2 hx-note">
            {hi
              ? 'हर कुंजी पर: बीच में सामान्य अक्षर, ऊपर दाएँ शिफ़्ट वाला अक्षर, नीचे बाएँ अंग्रेज़ी कुंजी। इनस्क्रिप्ट में नीला अक्षर AltGr से आता है।'
              : 'On each key: the normal character in the middle, the Shift character top right, the English key bottom left. On InScript the blue character needs AltGr.'}
          </p>
        </section>

        {layout.contextRules.length ? (
          <section className="hx-card">
            <h2 className="text-lg font-semibold">{hi ? 'टाइपराइटर के नियम' : 'Typewriter rules'}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {layout.typewriter?.preBaseShortI !== false
                ? hi
                  ? 'छोटी इ की मात्रा (ि) व्यंजन से पहले टाइप करें, और रेफ (र्) उस अक्षर के बाद जिस पर वह लगता है। आधा अक्षर टाइप करके ा दबाने से पूरा अक्षर बनता है।'
                  : 'Type the short i matra (ि) before its consonant, and the reph (र्) after the letter it sits on. A half letter followed by ा makes the full letter.'
                : hi
                  ? 'इस लेआउट में छोटी इ की मात्रा (ि) और रेफ (र्), दोनों व्यंजन के बाद टाइप होते हैं। आधा अक्षर टाइप करके ा दबाने से पूरा अक्षर बनता है।'
                  : 'On this layout both the short i matra (ि) and the reph (र्) are typed after their consonant. A half letter followed by ा makes the full letter.'}
            </p>
            <div className="hx-alt-table">
              {RULE_WORDS.map((word) => (
                <div key={word} className="hx-rule">
                  <code>{planKeystrokes(layout, word).keys.map(keyLabel).join(', ')}</code>
                  <span lang="hi">{word}</span>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {layout.altCodes ? (
          <section className="hx-card">
            <h2 className="text-lg font-semibold">{hi ? 'ऑल्ट कोड' : 'Alt codes'}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {layout.legacy
                ? hi
                  ? 'Alt दबाए रखें, न्यूमेरिक कीपैड पर कोड टाइप करें, फिर Alt छोड़ें।'
                  : 'Hold Alt, type the code on the numeric keypad, then release Alt.'
                : hi
                  ? 'यूनिकोड लेआउट में Alt के साथ अक्षर का यूनिकोड नंबर (जैसे Alt 2305 = ँ) भी चलता है।'
                  : 'On Unicode layouts Alt with the Unicode number of a letter works too (for example Alt 2305 = ँ).'}
            </p>
            {layout.legacy ? (
              <div className="hx-alt-table">
                {Object.entries(KRUTI_ALT_CHART).map(([code, glyph]) => (
                  <div key={code}>
                    <code>Alt {code}</code>
                    <span lang="hi">{glyph}</span>
                  </div>
                ))}
              </div>
            ) : null}
          </section>
        ) : null}

        <div className="hx-noprint flex flex-wrap gap-3">
          <Link className="forge-button" to={`${localPath('/hindi-typing', locale)}?layout=${layout.id}`}>
            {hi ? 'इस लेआउट के पाठ शुरू करें' : 'Start lessons on this layout'}
          </Link>
          <Link className="forge-button-secondary" to={localPath('/hindi-typing-test', locale)}>
            {hi ? 'टाइपिंग टेस्ट दें' : 'Take a typing test'}
          </Link>
        </div>
        <div className="hx-noprint space-y-8">
          <LazyAdSlot placement="inContent" />
          <HindiLanding copy={copy} locale={locale} path="/hindi-keyboard-chart" />
        </div>
      </main>
      <Footer />
    </div>
  );
}

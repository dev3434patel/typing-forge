import { Link } from 'react-router-dom';
import { localPath, t, type HindiUiLocale } from './i18n';
import { LANDING_PATHS, landingCopy, type LandingCopy } from './landing';

/** Hero, guide sections, FAQ and related pages for a Hindi page. The same copy is pre-rendered for crawlers. */
export function HindiHero({ copy, locale, alternate, facts }: { copy: LandingCopy; locale: HindiUiLocale; alternate: string; facts?: { label: string; value: string }[] }) {
  return (
    <header className="hx-hero">
      <div>
        <nav className="hx-crumbs" aria-label={locale === 'hi' ? 'आप यहाँ हैं' : 'You are here'}>
          <Link to={locale === 'hi' ? '/hi/hindi-typing-test' : '/'}>{locale === 'hi' ? 'SparowTyping' : t('home', locale)}</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{copy.breadcrumb}</span>
        </nav>
        <h1 className="hx-title" lang={locale}>
          {copy.h1}
        </h1>
        <p className="hx-lede" lang={locale}>
          {copy.intro}
        </p>
      </div>
      <div className="grid gap-3 justify-items-start lg:justify-items-end">
        <Link className="hx-lang-switch" to={alternate} hrefLang={locale === 'hi' ? 'en' : 'hi'} lang={locale === 'hi' ? 'en' : 'hi'}>
          <span aria-hidden="true">{locale === 'hi' ? 'EN' : 'हि'}</span>
          {t('langSwitch', locale)}
        </Link>
        {facts?.length ? (
          <dl className="hx-facts w-full">
            {facts.map((fact) => (
              <div key={fact.label}>
                <dt>{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>
    </header>
  );
}

export function HindiLanding({ copy, locale, path }: { copy: LandingCopy; locale: HindiUiLocale; path: string }) {
  const related = LANDING_PATHS.filter((candidate) => candidate !== path)
    .map((candidate) => ({ path: candidate, copy: landingCopy(candidate, locale) }))
    .filter((entry): entry is { path: string; copy: LandingCopy } => Boolean(entry.copy));
  return (
    <>
      <section className="hx-card hx-prose" lang={locale}>
        {copy.sections.map((section) => (
          <div key={section.h2}>
            <h2>{section.h2}</h2>
            {section.paragraphs?.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
            {section.bullets?.length ? (
              <ul>
                {section.bullets.map((bullet) => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ))}
      </section>
      {copy.faq.length ? (
        <section className="hx-card" aria-labelledby="hx-faq-title" lang={locale}>
          <h2 id="hx-faq-title" className="text-lg font-semibold">
            {t('faq', locale)}
          </h2>
          <div className="hx-faq mt-3">
            {copy.faq.map((item) => (
              <details key={item.q}>
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>
      ) : null}
      <nav aria-labelledby="hx-related-title" className="space-y-3">
        <h2 id="hx-related-title" className="text-lg font-semibold">
          {t('related', locale)}
        </h2>
        <div className="hx-links" lang={locale}>
          {related.map((entry) => (
            <Link key={entry.path} to={localPath(entry.path, locale)}>
              {entry.copy.breadcrumb}
            </Link>
          ))}
          <Link to="/typing-test" lang="en">
            {locale === 'hi' ? 'अंग्रेज़ी टाइपिंग टेस्ट' : 'English typing test'}
          </Link>
        </div>
      </nav>
    </>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { drawCertificate, downloadCertificatePdf, downloadCertificatePng, NAME_LIMIT, verifyUrl, type CertificateDrawing } from '@/components/hindi/certificate-draw';
import { LazyAdSlot } from '@/components/ads/LazyAdSlot';
import { HindiHero, HindiLanding } from '@/components/hindi/HindiLanding';
import { listResults, type HindiResultRecord } from '@/components/hindi/history-store';
import { alternatePath, formatNumber, formatSpeed, localeFromPath, localPath, type HindiUiLocale } from '@/components/hindi/i18n';
import { landingCopy } from '@/components/hindi/landing';
import { layoutName, presetName } from '@/components/hindi/labels';
import { checkCertificateEligibility } from '@/domain/indic/certificate-rules';
import { getLayout } from '@/domain/indic/layouts';
import { getPreset } from '@/domain/indic/presets';
import { finished } from '@/lib/finished';
import { useAuth } from '@/hooks/useAuth';
import { isBackendConfigured } from '@/services/php-api';
import { certificatePassageId, createCertificate, type HindiFailure, type HindiFailureReason } from '@/services/hindi-api';
import '@/components/hindi/hindi.css';

const FAILURE_TEXT: Partial<Record<HindiFailureReason, Record<HindiUiLocale, string>>> = {
  offline: { en: 'You are offline. Connect to the internet to issue a verifiable certificate.', hi: 'आप ऑफ़लाइन हैं। जाँच योग्य प्रमाणपत्र के लिए इंटरनेट से जुड़ें।' },
  unavailable: { en: 'The certificate service is not available on this copy of SparowTyping.', hi: 'SparowTyping की इस प्रति पर प्रमाणपत्र सेवा उपलब्ध नहीं है।' },
  'not-installed': { en: 'The certificate service is not set up on this server yet.', hi: 'इस सर्वर पर प्रमाणपत्र सेवा अभी सेट नहीं है।' },
  'rate-limited': { en: 'Too many certificates from this network in the last hour. Try again later.', hi: 'पिछले एक घंटे में इस नेटवर्क से बहुत प्रमाणपत्र बने। बाद में प्रयास करें।' },
  ineligible: { en: 'This result does not meet the certificate rules.', hi: 'यह परिणाम प्रमाणपत्र के नियम पूरे नहीं करता।' },
  invalid: { en: 'This result can no longer be certified. Certificates are issued within 24 hours of the test.', hi: 'इस परिणाम का प्रमाणपत्र अब नहीं बन सकता। प्रमाणपत्र टेस्ट के 24 घंटे के भीतर बनता है।' },
};

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

/** /hindi-typing-certificate: turn a qualifying local result into a PDF certificate with a QR verification code. */
export default function HindiCertificatePage() {
  const { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  const locale = localeFromPath(pathname);
  const hi = locale === 'hi';
  const copy = landingCopy('/hindi-typing-certificate', locale)!;
  const { user } = useAuth();
  const [records, setRecords] = useState<HindiResultRecord[] | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drawing, setDrawing] = useState<CertificateDrawing | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    void listResults().then(setRecords);
  }, []);

  const eligible = useMemo(
    () => (records ?? []).filter((record) => checkCertificateEligibility({ duration_seconds: record.durationSeconds, net_wpm: record.netWpm, accuracy: record.accuracy }).ok),
    [records],
  );
  const record = eligible.find((candidate) => candidate.id === params.get('result')) ?? null;

  useEffect(() => {
    if (drawing && canvasRef.current) void drawCertificate(canvasRef.current, drawing);
  }, [drawing]);

  const base = (id: string | null): CertificateDrawing | null =>
    record
      ? {
          id,
          holderName: name.trim(),
          exam: safe(() => presetName(getPreset(record.presetId), 'en'), 'Custom test'),
          layout: safe(() => getLayout(record.layoutId).name, record.layoutId),
          netWpm: record.netWpm,
          grossWpm: record.grossWpm,
          accuracy: record.accuracy,
          kdph: record.kdph,
          durationSeconds: record.durationSeconds,
          takenAt: new Date(record.at).toISOString(),
        }
      : null;

  const save = (draw: typeof downloadCertificatePdf | typeof downloadCertificatePng) => {
    if (!canvasRef.current || !drawing) return;
    void draw(canvasRef.current, drawing);
    finished('download', { kind: 'certificate', name: drawing.exam, nameHi: record ? safe(() => presetName(getPreset(record.presetId), 'hi'), 'कस्टम टेस्ट') : undefined, wpm: drawing.netWpm, accuracy: drawing.accuracy, ...(drawing.id ? { open: `/verify/${drawing.id}` } : {}) });
  };

  const issue = async () => {
    if (!record || name.trim().length < 2) return;
    // Without the server there is no ID to ask for, so the certificate is made here at once.
    if (!isBackendConfigured) {
      setDrawing(base(null));
      return;
    }
    setBusy(true);
    setError(null);
    const result = await createCertificate(
      {
        holder_name: name.trim(),
        preset_id: record.presetId,
        layout_id: record.layoutId,
        passage_id: certificatePassageId(record.passageId),
        duration_seconds: record.durationSeconds,
        gross_wpm: record.grossWpm,
        net_wpm: record.netWpm,
        accuracy: record.accuracy,
        error_percent: record.errorPercent,
        kdph: record.kdph,
        full_mistakes: record.fullMistakes,
        half_mistakes: record.halfMistakes,
        typed_words: record.typedWords,
        taken_at: new Date(record.at).toISOString(),
      },
      user?.id,
    );
    setBusy(false);
    if (result.ok) setDrawing(base(result.value.id));
    else setError(FAILURE_TEXT[(result as HindiFailure).reason]?.[locale] ?? (hi ? 'प्रमाणपत्र नहीं बन सका। बाद में प्रयास करें।' : 'The certificate could not be issued. Try again later.'));
  };

  return (
    <div className="forge-shell hx-page" data-locale={locale} lang={locale}>
      <Header />
      <main id="main-content" className="forge-main max-w-7xl space-y-8">
        <HindiHero copy={copy} locale={locale} alternate={alternatePath(pathname, hi ? 'en' : 'hi') + (params.toString() ? `?${params}` : '')} />

        {drawing ? (
          <section className="hx-card space-y-4" aria-labelledby="hx-cert-ready">
            <header>
              <h2 id="hx-cert-ready">{drawing.id || !isBackendConfigured ? (hi ? 'आपका प्रमाणपत्र तैयार है' : 'Your certificate is ready') : hi ? 'बिना जाँच वाली प्रति' : 'Unverified copy'}</h2>
              {drawing.id ? (
                <Link className="text-sm underline" to={`/verify/${drawing.id}`}>
                  {verifyUrl(drawing.id)}
                </Link>
              ) : null}
            </header>
            <canvas ref={canvasRef} className="w-full rounded-md border border-border" style={{ aspectRatio: '1754 / 1240', height: 'auto' }} aria-label={hi ? 'प्रमाणपत्र का पूर्वावलोकन' : 'Certificate preview'} />
            <div className="flex flex-wrap gap-3">
              <button type="button" className="forge-button" onClick={() => save(downloadCertificatePdf)}>
                {hi ? 'पीडीएफ डाउनलोड करें' : 'Download PDF'}
              </button>
              <button type="button" className="forge-button-secondary" onClick={() => save(downloadCertificatePng)}>
                {hi ? 'चित्र डाउनलोड करें' : 'Download image'}
              </button>
            </div>
            <p className="hx-note">
              {hi
                ? isBackendConfigured
                  ? 'प्रमाणपत्र आपके ब्राउज़र में बनता है। सर्वर पर केवल नाम, परिणाम का सारांश और आईडी रहती है, ताकि क्यूआर कोड से जाँच हो सके।'
                  : 'प्रमाणपत्र आपके ब्राउज़र में बनता है। आपका नाम कहीं नहीं भेजा जाता। यह अभ्यास का प्रमाणपत्र है, इसकी ऑनलाइन जाँच नहीं हो सकती।'
                : isBackendConfigured
                  ? 'The certificate is drawn in your browser. The server keeps only the name, the result summary and the ID, so the QR code can be checked.'
                  : 'The certificate is made in your browser and your name is sent nowhere. It is a practice certificate and cannot be checked online.'}
            </p>
          </section>
        ) : record ? (
          <section className="hx-card space-y-4" aria-labelledby="hx-cert-form">
            <header>
              <h2 id="hx-cert-form">{hi ? 'प्रमाणपत्र पर नाम' : 'Name on the certificate'}</h2>
              <span className="text-xs text-muted-foreground">
                {safe(() => presetName(getPreset(record.presetId), locale), '')} · {safe(() => layoutName(getLayout(record.layoutId), locale), '')} · {formatSpeed(record.netWpm)} WPM ·{' '}
                {formatNumber(record.accuracy, 1)}%
              </span>
            </header>
            <input className="forge-input max-w-xl" value={name} maxLength={NAME_LIMIT} aria-describedby="hx-name-limit" onChange={(event) => setName(event.target.value)} placeholder={hi ? 'पूरा नाम' : 'Full name'} aria-label={hi ? 'पूरा नाम' : 'Full name'} />
            <p id="hx-name-limit" className="hx-note" role="status">
              {name.length >= NAME_LIMIT
                ? hi ? `${NAME_LIMIT} अक्षरों की जगह भर गई। नाम का अंत कट गया हो तो उसे छोटा लिखें।` : `All ${NAME_LIMIT} letters are used. Shorten the name if its end is missing.`
                : hi ? `ज़्यादा से ज़्यादा ${NAME_LIMIT} अक्षर।` : `Up to ${NAME_LIMIT} letters.`}
            </p>
            <div className="flex flex-wrap gap-3">
              <button type="button" className="forge-button" disabled={busy || name.trim().length < 2} onClick={() => void issue()}>
                {busy ? (hi ? 'बन रहा है…' : 'Issuing…') : isBackendConfigured ? (hi ? 'जाँच योग्य प्रमाणपत्र बनाएँ' : 'Issue a verifiable certificate') : hi ? 'मेरा प्रमाणपत्र बनाएँ' : 'Make my certificate'}
              </button>
              {error ? (
                <button type="button" className="forge-button-secondary" disabled={name.trim().length < 2} onClick={() => setDrawing(base(null))}>
                  {hi ? 'बिना जाँच वाली प्रति लें' : 'Get an unverified copy'}
                </button>
              ) : null}
            </div>
            {error ? <p className="hx-notice">{error}</p> : null}
          </section>
        ) : (
          <section className="hx-card space-y-3">
            <h2 className="text-lg font-semibold">{hi ? 'प्रमाणपत्र योग्य परिणाम' : 'Results that qualify'}</h2>
            <p className="text-sm text-muted-foreground">
              {hi
                ? 'कम से कम 10 मिनट का टेस्ट, 25 शुद्ध WPM और 90% शुद्धता। परिणाम इसी ब्राउज़र में सहेजे होने चाहिए।'
                : 'A test of at least 10 minutes, 25 net WPM and 90% accuracy, saved in this browser.'}
            </p>
            {records === null ? null : eligible.length ? (
              <div className="hx-links">
                {eligible.slice(0, 12).map((candidate) => (
                  <button key={candidate.id} type="button" className="hx-choice" onClick={() => setParams({ result: candidate.id })}>
                    <span className="hx-choice-name">
                      {formatSpeed(candidate.netWpm)} WPM · {formatNumber(candidate.accuracy, 1)}%
                    </span>
                    <span className="hx-choice-meta">
                      {safe(() => presetName(getPreset(candidate.presetId), locale), '')} · {new Date(candidate.at).toLocaleDateString('en-IN', { dateStyle: 'medium' })}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <Link className="forge-button" to={`${localPath('/hindi-typing-test', locale)}`}>
                {hi ? '10 मिनट का टेस्ट दें' : 'Take a 10-minute test'}
              </Link>
            )}
          </section>
        )}

        <LazyAdSlot placement="inContent" />
        <HindiLanding copy={copy} locale={locale} path="/hindi-typing-certificate" />
      </main>
      <Footer />
    </div>
  );
}

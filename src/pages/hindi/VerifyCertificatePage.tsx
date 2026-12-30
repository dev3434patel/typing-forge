import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { formatNumber, formatSpeed } from '@/components/hindi/i18n';
import { getLayout } from '@/domain/indic/layouts';
import { getPreset } from '@/domain/indic/presets';
import { getCertificate, type HindiCertificate, type HindiFailure } from '@/services/hindi-api';
import '@/components/hindi/hindi.css';

function safe(fn: () => string, fallback: string): string {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

/** Public check for a certificate's QR code: /verify/<id>. Shows only what the certificate itself shows. */
export default function VerifyCertificatePage() {
  const { id = '' } = useParams();
  const [state, setState] = useState<{ certificate?: HindiCertificate; failure?: HindiFailure } | null>(null);

  useEffect(() => {
    let live = true;
    void getCertificate(id).then((result) => live && setState(result.ok ? { certificate: result.value } : { failure: result as HindiFailure }));
    return () => {
      live = false;
    };
  }, [id]);

  const certificate = state?.certificate;
  const valid = certificate && !certificate.revoked;
  return (
    <div className="forge-shell hx-page">
      <Header />
      <main id="main-content" className="forge-main max-w-3xl space-y-6">
        <p className="eyebrow">Certificate check · प्रमाणपत्र जाँच</p>
        {state === null ? (
          <p className="text-muted-foreground">Checking…</p>
        ) : certificate ? (
          <section className="hx-verdict" data-passed={String(Boolean(valid))}>
            <div>
              <p className="hx-verdict-label font-mono">{certificate.id.replace(/(.{5})(?=.)/gu, '$1-')}</p>
              <h1 className="hx-verdict-title">{valid ? 'Valid certificate' : 'Revoked certificate'}</h1>
              <p className="hx-verdict-reason" lang="hi">
                {valid ? 'यह प्रमाणपत्र मान्य है।' : 'यह प्रमाणपत्र रद्द कर दिया गया है।'}
              </p>
              <dl className="mt-6 grid gap-x-8 gap-y-3 sm:grid-cols-2 text-sm">
                <div>
                  <dt className="text-muted-foreground">Name</dt>
                  <dd className="text-lg font-semibold">{certificate.holderName}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Test</dt>
                  <dd>
                    {safe(() => getPreset(certificate.presetId).name, certificate.presetId)} · {safe(() => getLayout(certificate.layoutId).name, certificate.layoutId)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Net speed · Accuracy</dt>
                  <dd className="font-mono">
                    {formatSpeed(certificate.netWpm)} WPM · {formatNumber(certificate.accuracy, 1)}%
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Duration · Test date</dt>
                  <dd>
                    {Math.round(certificate.durationSeconds / 60)} min · {new Date(certificate.takenAt).toLocaleDateString('en-IN', { dateStyle: 'long' })}
                  </dd>
                </div>
              </dl>
              <p className="mt-6 hx-note">
                A practice certificate from SparowTyping. The speed was measured in the test-taker&apos;s browser and the server checked it against the certificate rules. It is not issued by
                any examining body.
              </p>
            </div>
          </section>
        ) : (
          <section className="hx-verdict" data-passed="false">
            <div>
              <h1 className="hx-verdict-title">{state.failure?.reason === 'not-found' ? 'No certificate has this ID' : 'The check could not be completed'}</h1>
              <p className="hx-verdict-reason">
                {state.failure?.reason === 'not-found'
                  ? 'Check the ID on the certificate. IDs have 20 letters and digits.'
                  : 'The verification service is not reachable from here. Try again later or open the link printed on the certificate.'}
              </p>
            </div>
          </section>
        )}
        <Link className="forge-button-secondary" to="/hindi-typing-certificate">
          About Hindi typing certificates
        </Link>
      </main>
      <Footer />
    </div>
  );
}

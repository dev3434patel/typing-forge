/**
 * Certificate eligibility for the Hindi typing test. Mirrors HindiRules::certificateEligibility in
 * backend/src/HindiRules.php exactly; both are checked against backend/tests/fixtures/hindi-eligibility.json.
 * Keys are snake_case because they are the same fields the certificate API receives.
 */

export interface CertificateThresholds {
  min_duration_seconds: number;
  min_net_wpm: number;
  min_accuracy: number;
}

export const DEFAULT_CERTIFICATE_THRESHOLDS: Readonly<CertificateThresholds> = Object.freeze({
  min_duration_seconds: 600,
  min_net_wpm: 25,
  min_accuracy: 90,
});

export type CertificateIneligibleReason = 'duration-too-short' | 'net-wpm-too-low' | 'accuracy-too-low';

export interface CertificateEligibility {
  ok: boolean;
  reasons: CertificateIneligibleReason[];
}

/** The metrics eligibility looks at. Values are `unknown` because they may come from stored or remote data. */
export interface CertificateMetrics {
  duration_seconds?: unknown;
  net_wpm?: unknown;
  accuracy?: unknown;
}

/** Same shape as the PHP config: `{ hindi_certificate: { min_duration_seconds, min_net_wpm, min_accuracy } }`. */
export interface CertificateConfig {
  hindi_certificate?: Partial<Record<keyof CertificateThresholds, unknown>> | null;
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function atLeast(value: unknown, minimum: number): boolean {
  return isNumber(value) && value >= minimum;
}

/** Overrides apply only when they are finite, non-negative numbers; anything else keeps the default. */
export function certificateThresholds(config: CertificateConfig = {}): CertificateThresholds {
  const overrides = config.hindi_certificate ?? {};
  const thresholds: CertificateThresholds = { ...DEFAULT_CERTIFICATE_THRESHOLDS };
  for (const key of Object.keys(thresholds) as (keyof CertificateThresholds)[]) {
    const value = overrides[key];
    if (isNumber(value) && value >= 0) thresholds[key] = value;
  }
  return thresholds;
}

/** Whether a finished test may receive a certificate. Reasons are listed in a fixed order. */
export function checkCertificateEligibility(
  summary: CertificateMetrics,
  config: CertificateConfig = {},
): CertificateEligibility {
  const thresholds = certificateThresholds(config);
  const reasons: CertificateIneligibleReason[] = [];
  if (!atLeast(summary.duration_seconds, thresholds.min_duration_seconds)) reasons.push('duration-too-short');
  if (!atLeast(summary.net_wpm, thresholds.min_net_wpm)) reasons.push('net-wpm-too-low');
  if (!atLeast(summary.accuracy, thresholds.min_accuracy)) reasons.push('accuracy-too-low');
  return { ok: reasons.length === 0, reasons };
}

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CERTIFICATE_THRESHOLDS,
  certificateThresholds,
  checkCertificateEligibility,
  type CertificateConfig,
  type CertificateEligibility,
  type CertificateMetrics,
} from '../certificate-rules';

interface EligibilityCase {
  name: string;
  summary: CertificateMetrics;
  config?: CertificateConfig;
  expected: CertificateEligibility;
}

// The PHP contract (backend/tests/hindi-contract.php) runs the same fixture through HindiRules.
const fixture = JSON.parse(
  readFileSync(new URL('../../../../backend/tests/fixtures/hindi-eligibility.json', import.meta.url), 'utf8'),
) as { defaults: Record<string, number>; cases: EligibilityCase[] };

describe('certificate eligibility parity with HindiRules::certificateEligibility', () => {
  it('uses the same default thresholds as the PHP rules', () => {
    expect({ ...DEFAULT_CERTIFICATE_THRESHOLDS }).toEqual(fixture.defaults);
  });

  it('has cases at, below and above every threshold', () => {
    expect(fixture.cases.length).toBeGreaterThanOrEqual(10);
  });

  it.each(fixture.cases.map((testCase) => [testCase.name, testCase] as const))('%s', (_name, testCase) => {
    expect(checkCertificateEligibility(testCase.summary, testCase.config)).toEqual(testCase.expected);
  });
});

describe('certificate thresholds', () => {
  it('cannot be mutated through the exported defaults', () => {
    expect(Object.isFrozen(DEFAULT_CERTIFICATE_THRESHOLDS)).toBe(true);
    const thresholds = certificateThresholds();
    thresholds.min_net_wpm = 1;
    expect(certificateThresholds().min_net_wpm).toBe(25);
  });

  it('ignores non-finite overrides', () => {
    expect(certificateThresholds({ hindi_certificate: { min_accuracy: Number.NaN, min_net_wpm: Infinity } })).toEqual(
      DEFAULT_CERTIFICATE_THRESHOLDS,
    );
  });

  it('rejects non-finite metrics', () => {
    const summary = { duration_seconds: Infinity, net_wpm: Number.NaN, accuracy: 95 };
    expect(checkCertificateEligibility(summary).reasons).toEqual(['duration-too-short', 'net-wpm-too-low']);
  });
});

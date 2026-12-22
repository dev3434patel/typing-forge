import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CertificateSummaryInput, LeaderboardSubmission } from '../hindi-api';

const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } });
const apiError = (code: string, status: number) => json({ error: { code, message: code } }, status);

const summary: CertificateSummaryInput = {
  holder_name: 'राहुल कुमार',
  preset_id: 'ssc-chsl-hindi',
  layout_id: 'inscript-hindi',
  passage_id: 'hi-42',
  duration_seconds: 600,
  gross_wpm: 34.5,
  net_wpm: 31.2,
  accuracy: 94.1,
  error_percent: 5.9,
  kdph: 10350,
  full_mistakes: 6,
  half_mistakes: 3,
  typed_words: 345,
  taken_at: '2026-12-22T10:00:00.000Z',
};
const run: LeaderboardSubmission = {
  preset_id: 'cpct-hindi',
  layout_id: 'remington-gail',
  net_wpm: 42.5,
  gross_wpm: 45,
  accuracy: 95.5,
  correct_words: 420,
  duration_seconds: 600,
  paste_events: 0,
  focus_lost: false,
  median_interkey_ms: 180,
  min_interkey_ms: 40,
};
const certificateId = '0123456789ABCDEFGHJK';

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('VITE_API_BASE_URL', '/api');
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('Hindi API on builds without a backend', () => {
  it('returns unavailable without calling fetch on frontend-only deployments', async () => {
    vi.stubEnv('VITE_DEPLOYMENT_TARGET', 'github-pages');
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    const api = await import('../hindi-api');
    const results = await Promise.all([
      api.createCertificate(summary),
      api.getCertificate(certificateId),
      api.getLeaderboard({ preset: 'cpct-hindi', layout: 'remington-gail' }),
      api.getEntitlement(),
      api.submitLeaderboard('alice', run),
    ]);
    for (const result of results) expect(result).toMatchObject({ ok: false, reason: 'unavailable' });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('reports offline when the network fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const { getEntitlement } = await import('../hindi-api');
    expect(await getEntitlement()).toMatchObject({ ok: false, reason: 'offline', code: 'network' });
  });

  it('reports unavailable when a static host answers with HTML', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<!doctype html>', { status: 200 })));
    const { getEntitlement } = await import('../hindi-api');
    expect(await getEntitlement()).toMatchObject({ ok: false, reason: 'unavailable' });
  });

  it('reports not-installed when the migration has not been applied', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(apiError('hindi-schema', 503)));
    const { getLeaderboard } = await import('../hindi-api');
    const result = await getLeaderboard({ preset: 'cpct-hindi', layout: 'remington-gail' });
    expect(result).toMatchObject({ ok: false, reason: 'not-installed' });
  });
});

describe('Hindi API requests', () => {
  it('creates a certificate with CSRF and validates the response', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(json({ user: null, csrfToken: 'guest-token' }))
      .mockResolvedValueOnce(json({ id: certificateId, verifyPath: `/verify/${certificateId}` }, 201));
    vi.stubGlobal('fetch', fetcher);
    const { createCertificate } = await import('../hindi-api');
    expect(await createCertificate(summary)).toEqual({
      ok: true,
      value: { id: certificateId, verifyPath: `/verify/${certificateId}` },
    });
    expect(fetcher.mock.calls[1][0]).toBe('/api/hindi/certificates');
    expect(fetcher.mock.calls[1][1].headers['X-CSRF-Token']).toBe('guest-token');
    expect(JSON.parse(fetcher.mock.calls[1][1].body)).toEqual(summary);
  });

  it('treats a malformed success response as unavailable', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(json({ user: null, csrfToken: 'guest-token' }))
      .mockResolvedValueOnce(json({ id: '../admin', verifyPath: '/verify/../admin' }, 201));
    vi.stubGlobal('fetch', fetcher);
    const { createCertificate } = await import('../hindi-api');
    expect(await createCertificate(summary)).toMatchObject({ ok: false, code: 'invalid-response' });
  });

  it('maps ineligible results and rate limits', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(json({ user: null, csrfToken: 'token' }))
      .mockResolvedValueOnce(apiError('leaderboard-ineligible', 422))
      .mockResolvedValueOnce(apiError('rate-limit', 429));
    vi.stubGlobal('fetch', fetcher);
    const { submitLeaderboard } = await import('../hindi-api');
    expect(await submitLeaderboard('alice', run)).toMatchObject({ ok: false, reason: 'ineligible' });
    expect(await submitLeaderboard('alice', run)).toMatchObject({ ok: false, reason: 'rate-limited' });
    expect(JSON.parse(fetcher.mock.calls[1][1].body)).toEqual({ ...run, expectedOwner: 'alice' });
  });

  it('normalizes hand-typed certificate ids and never requests an invalid one', async () => {
    const fetcher = vi.fn().mockResolvedValue(apiError('certificate-not-found', 404));
    vi.stubGlobal('fetch', fetcher);
    const { getCertificate } = await import('../hindi-api');
    expect(await getCertificate('../../etc/passwd')).toMatchObject({ ok: false, reason: 'not-found' });
    expect(fetcher).not.toHaveBeenCalled();
    expect(await getCertificate('o123-4567-89ab-cdef-ghjk')).toMatchObject({ ok: false, reason: 'not-found' });
    expect(fetcher.mock.calls[0][0]).toBe(`/api/hindi/certificates/${certificateId}`);
  });

  it('builds the leaderboard query and checks the board shape', async () => {
    const board = {
      presetId: 'cpct-hindi',
      layoutId: 'remington-gail',
      period: 'all',
      weekStart: null,
      entries: [{ rank: 1, handle: 'ravi', netWpm: 42.5, grossWpm: 45, accuracy: 95.5, correctWords: 420,
        durationSeconds: 600, isYou: false }],
    };
    const fetcher = vi.fn().mockResolvedValue(json({ board }));
    vi.stubGlobal('fetch', fetcher);
    const { getLeaderboard } = await import('../hindi-api');
    const result = await getLeaderboard({ preset: 'cpct-hindi', layout: 'remington-gail', period: 'all', limit: 10 });
    expect(result).toEqual({ ok: true, value: board });
    expect(fetcher.mock.calls[0][0]).toBe(
      '/api/hindi/leaderboard?preset=cpct-hindi&layout=remington-gail&period=all&limit=10',
    );
    expect(await getLeaderboard({ preset: 'cpct-hindi', layout: 'remington-gail', limit: 51 })).toMatchObject({
      ok: false,
      reason: 'invalid',
    });
  });

  it('validates admin input before sending and maps a non-admin to forbidden', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(json({ user: null, csrfToken: 'token' }))
      .mockResolvedValueOnce(apiError('admin-required', 403));
    vi.stubGlobal('fetch', fetcher);
    const { adminGrant, adminRevoke } = await import('../hindi-api');
    expect(await adminGrant('alice', { target: { userEmail: 'b@example.com' }, days: 0 })).toMatchObject({
      reason: 'invalid',
    });
    expect(await adminRevoke('alice', '../../users')).toMatchObject({ reason: 'invalid' });
    expect(fetcher).not.toHaveBeenCalled();
    expect(await adminGrant('alice', { target: { userEmail: 'b@example.com' }, days: 30 })).toMatchObject({
      reason: 'forbidden',
    });
    expect(JSON.parse(fetcher.mock.calls[1][1].body)).toEqual({
      userEmail: 'b@example.com',
      days: 30,
      expectedOwner: 'alice',
    });
  });
});

describe('certificatePassageId', () => {
  it('keeps the first passage of a joined bank passage and fits the backend slug rule', async () => {
    const { certificatePassageId } = await import('../hindi-api');
    expect(certificatePassageId('gen-045+gen-001+gen-044')).toBe('gen-045');
    expect(certificatePassageId('own')).toBe('own');
    expect(certificatePassageId('Custom Text_1')).toBe('custom-text-1');
    expect(certificatePassageId('+')).toBe('passage');
    for (const id of ['adm-001+adm-002', 'x'.repeat(80), 'हिंदी']) expect(certificatePassageId(id)).toMatch(/^[a-z0-9-]{1,32}$/);
  });
});

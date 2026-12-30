import { ApiError, apiRequest } from './php-api';

/**
 * Hindi typing test backend: certificates, the leaderboard and Pro entitlements (backend/src/HindiService.php).
 * Every call resolves to a result instead of throwing, so frontend-only builds (no PHP backend) and offline
 * visitors keep a working local test.
 */

/**
 * The passage id the certificate service stores: lowercase letters, digits and hyphens, at most 32
 * characters (backend HindiRules::validateSummary). Long tests join bank passages as "gen-045+gen-001";
 * the certificate records the passage the test started from.
 */
export function certificatePassageId(passageId: string): string {
  const first = passageId.split('+')[0].toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32);
  return first || 'passage';
}

export type HindiFailureReason =
  | 'offline'
  | 'unavailable'
  | 'not-installed'
  | 'auth-required'
  | 'forbidden'
  | 'not-found'
  | 'invalid'
  | 'ineligible'
  | 'rate-limited'
  | 'conflict'
  | 'server';

export interface HindiFailure {
  ok: false;
  reason: HindiFailureReason;
  /** Server error code (for example `leaderboard-ineligible`) or a client code such as `network`. */
  code: string;
  message: string;
  status: number;
}

export type HindiResult<T> = { ok: true; value: T } | HindiFailure;

/** Request body for POST /hindi/certificates. Only these fields are sent and stored. */
export interface CertificateSummaryInput {
  holder_name: string;
  preset_id: string;
  layout_id: string;
  passage_id: string;
  duration_seconds: number;
  gross_wpm: number;
  net_wpm: number;
  accuracy: number;
  error_percent: number;
  kdph: number;
  full_mistakes: number;
  half_mistakes: number;
  typed_words: number;
  /** ISO-8601 with a time zone, within the last 24 hours. */
  taken_at: string;
}

/** Request body for POST /hindi/leaderboard. */
export interface LeaderboardSubmission {
  preset_id: string;
  layout_id: string;
  net_wpm: number;
  gross_wpm: number;
  accuracy: number;
  correct_words: number;
  duration_seconds: number;
  paste_events: number;
  focus_lost: boolean;
  median_interkey_ms: number;
  min_interkey_ms: number;
}

export interface CreatedCertificate {
  id: string;
  verifyPath: string;
}

export interface HindiCertificate {
  id: string;
  holderName: string;
  presetId: string;
  layoutId: string;
  passageId: string;
  durationSeconds: number;
  grossWpm: number;
  netWpm: number;
  accuracy: number;
  errorPercent: number;
  kdph: number;
  fullMistakes: number;
  halfMistakes: number;
  typedWords: number;
  takenAt: string;
  createdAt: string;
  revoked: boolean;
  /** Metrics are measured in the browser; the server checks ranges and eligibility only. */
  evidence: 'self-reported';
}

export interface LeaderboardAccepted {
  presetId: string;
  layoutId: string;
  netWpm: number;
  grossWpm: number;
  accuracy: number;
  correctWords: number;
  durationSeconds: number;
  weekStart: string;
}

export interface HindiBoardEntry {
  rank: number;
  handle: string;
  netWpm: number;
  grossWpm: number;
  accuracy: number;
  correctWords: number;
  durationSeconds: number;
  isYou: boolean;
}

export interface HindiBoard {
  presetId: string;
  layoutId: string;
  period: 'week' | 'all';
  weekStart: string | null;
  entries: HindiBoardEntry[];
}

export interface HindiBoardQuery {
  preset: string;
  layout: string;
  period?: 'week' | 'all';
  limit?: number;
}

export interface HindiEntitlement {
  pro: boolean;
  validUntil: string | null;
}

export interface AdminEntitlement {
  userId: string;
  email: string;
  handle: string;
  plan: string;
  validUntil: string;
  active: boolean;
  grantedBy: string | null;
  note: string | null;
  updatedAt: string;
}

export type AdminGrantTarget = { userEmail: string } | { userId: string };

export interface AdminGrantInput {
  target: AdminGrantTarget;
  /** 1 to 3660. */
  days: number;
  note?: string;
}

const CERTIFICATE_ID = /^[0-9A-HJKMNP-TV-Z]{20}$/;
const PRESET_ID = /^[a-z0-9-]{1,48}$/;
const LAYOUT_ID = /^[a-z0-9-]{1,32}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Accept ids typed by hand, like the server: any case, hyphens, and Crockford's O/I/L look-alikes. */
export function normalizeCertificateId(id: string): string | null {
  if (id.length > 40) return null;
  const upper = id.replaceAll('-', '').toUpperCase();
  const normalized = upper.replaceAll('O', '0').replaceAll('I', '1').replaceAll('L', '1');
  return CERTIFICATE_ID.test(normalized) ? normalized : null;
}

function failure(reason: HindiFailureReason, code: string, message: string, status = 0): HindiFailure {
  return { ok: false, reason, code, message, status };
}

function reasonFor(error: ApiError): HindiFailureReason {
  if (error.code === 'network' || error.code === 'request-aborted') return 'offline';
  if (error.code === 'backend-unavailable' || error.code === 'invalid-response') return 'unavailable';
  // A backend without the Hindi routes answers with the generic endpoint 404.
  if (error.code === 'not-found') return 'unavailable';
  if (error.code === 'hindi-schema') return 'not-installed';
  if (error.code === 'certificate-ineligible' || error.code === 'leaderboard-ineligible') return 'ineligible';
  if (error.status === 401) return 'auth-required';
  if (error.status === 403) return 'forbidden';
  if (error.status === 404) return 'not-found';
  if (error.status === 409) return 'conflict';
  if (error.status === 429) return 'rate-limited';
  if (error.status === 400 || error.status === 413 || error.status === 415 || error.status === 422) return 'invalid';
  if (error.status === 503) return 'unavailable';
  return 'server';
}

const invalidResponse = () =>
  failure('unavailable', 'invalid-response', 'The answer from our server could not be read. Please try again.', 502);

/** Run a request, check the response shape, and turn every failure into a HindiFailure. */
async function call<T>(run: () => Promise<unknown>, parse: (payload: unknown) => T | null): Promise<HindiResult<T>> {
  try {
    const value = parse(await run());
    return value === null ? invalidResponse() : { ok: true, value };
  } catch (cause) {
    if (cause instanceof ApiError) return failure(reasonFor(cause), cause.code, cause.message, cause.status);
    return failure('unavailable', 'client', 'Our server could not be reached. Please try again.');
  }
}

function record(value: unknown): Record<string, unknown> | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

const isString = (value: unknown): value is string => typeof value === 'string';
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isNullableString = (value: unknown): value is string | null => value === null || isString(value);

function hasFields(value: Record<string, unknown>, strings: string[], numbers: string[] = []): boolean {
  return strings.every((key) => isString(value[key])) && numbers.every((key) => isNumber(value[key]));
}

function parseCreated(payload: unknown): CreatedCertificate | null {
  const value = record(payload);
  if (!value || !isString(value.id) || !CERTIFICATE_ID.test(value.id)) return null;
  return value.verifyPath === `/verify/${value.id}` ? { id: value.id, verifyPath: value.verifyPath } : null;
}

function parseCertificate(payload: unknown): HindiCertificate | null {
  const value = record(record(payload)?.certificate);
  if (!value || typeof value.revoked !== 'boolean' || value.evidence !== 'self-reported') return null;
  const strings = ['id', 'holderName', 'presetId', 'layoutId', 'passageId', 'takenAt', 'createdAt'];
  const numbers = ['durationSeconds', 'grossWpm', 'netWpm', 'accuracy', 'errorPercent', 'kdph', 'fullMistakes',
    'halfMistakes', 'typedWords'];
  return hasFields(value, strings, numbers) ? (value as unknown as HindiCertificate) : null;
}

function parseAccepted(payload: unknown): LeaderboardAccepted | null {
  const value = record(record(payload)?.accepted);
  const numbers = ['netWpm', 'grossWpm', 'accuracy', 'correctWords', 'durationSeconds'];
  return value && hasFields(value, ['presetId', 'layoutId', 'weekStart'], numbers)
    ? (value as unknown as LeaderboardAccepted)
    : null;
}

function parseBoard(payload: unknown): HindiBoard | null {
  const value = record(record(payload)?.board);
  if (!value || !Array.isArray(value.entries) || !isNullableString(value.weekStart)) return null;
  if (value.period !== 'week' && value.period !== 'all') return null;
  if (!hasFields(value, ['presetId', 'layoutId'])) return null;
  const numbers = ['rank', 'netWpm', 'grossWpm', 'accuracy', 'correctWords', 'durationSeconds'];
  const entriesValid = value.entries.every((entry) => {
    const row = record(entry);
    return row !== null && typeof row.isYou === 'boolean' && hasFields(row, ['handle'], numbers);
  });
  return entriesValid ? (value as unknown as HindiBoard) : null;
}

function parseEntitlement(payload: unknown): HindiEntitlement | null {
  const value = record(payload);
  if (!value || typeof value.pro !== 'boolean' || !isNullableString(value.validUntil)) return null;
  return { pro: value.pro, validUntil: value.validUntil };
}

function parseAdminRow(payload: unknown): AdminEntitlement | null {
  const value = record(payload);
  if (!value || typeof value.active !== 'boolean') return null;
  if (!isNullableString(value.grantedBy) || !isNullableString(value.note)) return null;
  const strings = ['userId', 'email', 'handle', 'plan', 'validUntil', 'updatedAt'];
  return hasFields(value, strings) ? (value as unknown as AdminEntitlement) : null;
}

function parseAdminList(payload: unknown): AdminEntitlement[] | null {
  const rows = record(payload)?.entitlements;
  if (!Array.isArray(rows)) return null;
  const parsed = rows.map(parseAdminRow);
  return parsed.every((row) => row !== null) ? (parsed as AdminEntitlement[]) : null;
}

function parseAdminEntitlement(payload: unknown): AdminEntitlement | null {
  return parseAdminRow(record(payload)?.entitlement);
}

/** Issue a shareable certificate. Signed-in users pass their id so an account switch is detected. */
export function createCertificate(
  summary: CertificateSummaryInput,
  owner?: string,
): Promise<HindiResult<CreatedCertificate>> {
  return call(
    () => apiRequest('/hindi/certificates', { method: 'POST', body: summary, expectedOwner: owner }),
    parseCreated,
  );
}

/** Public verification lookup for /verify/<id>. */
export async function getCertificate(id: string): Promise<HindiResult<HindiCertificate>> {
  const normalized = normalizeCertificateId(id);
  if (normalized === null) return failure('not-found', 'certificate-not-found', 'No certificate has that id.', 404);
  return call(() => apiRequest(`/hindi/certificates/${encodeURIComponent(normalized)}`), parseCertificate);
}

export function submitLeaderboard(
  owner: string,
  entry: LeaderboardSubmission,
): Promise<HindiResult<LeaderboardAccepted>> {
  return call(
    () => apiRequest('/hindi/leaderboard', { method: 'POST', body: entry, expectedOwner: owner }),
    parseAccepted,
  );
}

export async function getLeaderboard(query: HindiBoardQuery): Promise<HindiResult<HindiBoard>> {
  const limit = query.limit ?? 50;
  const validLimit = Number.isInteger(limit) && limit >= 1 && limit <= 50;
  if (!PRESET_ID.test(query.preset) || !LAYOUT_ID.test(query.layout) || !validLimit) {
    return failure('invalid', 'hindi-query', 'Choose a valid preset, layout and limit (1 to 50).', 422);
  }
  const params = new URLSearchParams({
    preset: query.preset,
    layout: query.layout,
    period: query.period ?? 'week',
    limit: String(limit),
  });
  return call(() => apiRequest(`/hindi/leaderboard?${params}`), parseBoard);
}

export function getEntitlement(): Promise<HindiResult<HindiEntitlement>> {
  return call(() => apiRequest('/hindi/entitlement'), parseEntitlement);
}

export function adminListEntitlements(owner: string): Promise<HindiResult<AdminEntitlement[]>> {
  return call(() => apiRequest('/hindi/admin/entitlements', { expectedOwner: owner }), parseAdminList);
}

export async function adminGrant(owner: string, input: AdminGrantInput): Promise<HindiResult<AdminEntitlement>> {
  if (!Number.isInteger(input.days) || input.days < 1 || input.days > 3660) {
    return failure('invalid', 'hindi-days', 'days must be a whole number from 1 to 3660.', 422);
  }
  const body = { ...input.target, days: input.days, ...(input.note ? { note: input.note } : {}) };
  return call(
    () => apiRequest('/hindi/admin/entitlements', { method: 'POST', body, expectedOwner: owner }),
    parseAdminEntitlement,
  );
}

export async function adminRevoke(owner: string, userId: string): Promise<HindiResult<AdminEntitlement>> {
  if (!UUID.test(userId)) return failure('invalid', 'hindi-user', 'userId must be an account id.', 422);
  return call(
    () => apiRequest(`/hindi/admin/entitlements/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
      expectedOwner: owner,
    }),
    parseAdminEntitlement,
  );
}

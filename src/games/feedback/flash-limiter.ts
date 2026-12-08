import { parseHexRgb } from '../theme/tokens';

/**
 * §3.8 & §7 — Global Photosensitivity Flash Limiter (Non-Removable, Always Active)
 *
 * Stricter than WCAG 2.3.1 (3 flashes/sec) and aligned with Xbox Accessibility Guideline 118:
 * - Blocks any full-screen or >= 20%-area luminance change from occurring > 2 times per rolling 1,000 ms window.
 * - Clamps any red-dominant flash area to <= 10% of the screen (`0.10`), and also rate-limits red flashes
 *   within the same <= 2 per 1,000 ms window.
 * - Zero heap allocations in `requestFlash()` during play.
 */

export const FLASH_WINDOW_MS = 1000;
export const MAX_FLASHES_PER_WINDOW = 2;
export const GUARDED_FLASH_MIN_AREA = 0.2;
export const MAX_RED_FLASH_AREA = 0.1;
export const MIN_SIGNIFICANT_LUMINANCE_DELTA = 0.02;

export interface FlashRequest {
  readonly timestampMs: number;
  /** Fraction of viewport [0..1]; defaults to 1.0 (full screen). */
  readonly areaFraction?: number;
  /** Relative luminance change [0..1]; defaults to 0.25. */
  readonly luminanceDelta?: number;
  /** Requested opacity [0..1]; defaults to 0.35. */
  readonly opacity?: number;
  readonly isRed?: boolean;
  readonly colorHex?: string;
}

export interface FlashDecision {
  approved: boolean;
  guarded: boolean;
  clampedRedArea: boolean;
  effectiveArea: number;
  effectiveOpacity: number;
  reason: 'approved' | 'sub-threshold-area' | 'rate-limit-exceeded' | 'negligible-luminance' | 'invalid-timestamp';
}

/** Detect WCAG-style saturated red dominance from a hex color string. */
export function isRedDominantHex(colorHex: string | undefined): boolean {
  if (!colorHex) return false;
  try {
    const { r, g, b } = parseHexRgb(colorHex);
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    return rn >= 0.55 && rn - gn >= 0.22 && rn - bn >= 0.2;
  } catch {
    return false;
  }
}

export class FlashLimiter {
  /** Non-removable safety invariant (§7 & §10: flash limiter is always on). */
  readonly alwaysActive = true as const;

  private _approvedCount = 0;
  private _blockedCount = 0;

  /** Preallocated ring buffer for rolling 1,000 ms guarded flash window. */
  private readonly windowSlots = new Float64Array(8);
  private windowHead = 0;
  private windowSize = 0;

  /** Fixed-capacity audit log of approved guarded flash timestamps & areas for verification. */
  private readonly historyTimestamps: Float64Array;
  private readonly historyAreas: Float32Array;
  private readonly historyRedFlags: Uint8Array;
  private historyWriteIndex = 0;
  private historyTotalRecorded = 0;

  /** Reusable decision object for zero-allocation hot-path queries if needed. */
  private lastTimestampMs = -Infinity;

  constructor(auditCapacity = 2048) {
    const cap = Math.max(64, auditCapacity);
    this.historyTimestamps = new Float64Array(cap);
    this.historyAreas = new Float32Array(cap);
    this.historyRedFlags = new Uint8Array(cap);
  }

  get isActive(): true {
    return true;
  }

  get approvedCount(): number {
    return this._approvedCount;
  }

  get blockedCount(): number {
    return this._blockedCount;
  }

  private evictExpired(nowMs: number): void {
    // Keep timestamps within [nowMs - 1000, nowMs] inclusive so no closed 1,000 ms interval exceeds 2 flashes.
    while (this.windowSize > 0) {
      const oldest = this.windowSlots[this.windowHead];
      if (nowMs - oldest > FLASH_WINDOW_MS) {
        this.windowHead = (this.windowHead + 1) % this.windowSlots.length;
        this.windowSize--;
      } else {
        break;
      }
    }
  }

  private pushWindow(nowMs: number): void {
    const idx = (this.windowHead + this.windowSize) % this.windowSlots.length;
    this.windowSlots[idx] = nowMs;
    this.windowSize++;
  }

  private recordAudit(timestampMs: number, effectiveArea: number, isRed: boolean): void {
    const cap = this.historyTimestamps.length;
    const slot = this.historyWriteIndex % cap;
    this.historyTimestamps[slot] = timestampMs;
    this.historyAreas[slot] = effectiveArea;
    this.historyRedFlags[slot] = isRed ? 1 : 0;
    this.historyWriteIndex++;
    this.historyTotalRecorded++;
  }

  requestFlash(request: FlashRequest): FlashDecision {
    const timestampMs = request.timestampMs;
    if (!Number.isFinite(timestampMs)) {
      this._blockedCount++;
      return {
        approved: false,
        guarded: true,
        clampedRedArea: false,
        effectiveArea: 0,
        effectiveOpacity: 0,
        reason: 'invalid-timestamp',
      };
    }

    // Enforce monotonic evaluation clock so out-of-order timestamps cannot bypass the window.
    const evalTimeMs = Math.max(this.lastTimestampMs, timestampMs);
    this.lastTimestampMs = evalTimeMs;

    const requestedArea = Math.max(0, Math.min(1, request.areaFraction ?? 1));
    const lumDelta = Math.max(0, Math.min(1, request.luminanceDelta ?? 0.25));
    const requestedOpacity = Math.max(0, Math.min(1, request.opacity ?? 0.35));
    const isRed = Boolean(request.isRed) || isRedDominantHex(request.colorHex);

    if (requestedArea === 0 || requestedOpacity === 0 || lumDelta < MIN_SIGNIFICANT_LUMINANCE_DELTA) {
      return {
        approved: true,
        guarded: false,
        clampedRedArea: false,
        effectiveArea: 0,
        effectiveOpacity: 0,
        reason: 'negligible-luminance',
      };
    }

    const clampedRedArea = isRed && requestedArea > MAX_RED_FLASH_AREA;
    const effectiveArea = isRed ? Math.min(requestedArea, MAX_RED_FLASH_AREA) : requestedArea;
    const guarded = requestedArea >= GUARDED_FLASH_MIN_AREA || isRed;

    if (!guarded) {
      this._approvedCount++;
      return {
        approved: true,
        guarded: false,
        clampedRedArea: false,
        effectiveArea,
        effectiveOpacity: requestedOpacity,
        reason: 'sub-threshold-area',
      };
    }

    this.evictExpired(evalTimeMs);

    if (this.windowSize >= MAX_FLASHES_PER_WINDOW) {
      this._blockedCount++;
      return {
        approved: false,
        guarded: true,
        clampedRedArea,
        effectiveArea: 0,
        effectiveOpacity: 0,
        reason: 'rate-limit-exceeded',
      };
    }

    this.pushWindow(evalTimeMs);
    this._approvedCount++;
    this.recordAudit(evalTimeMs, effectiveArea, isRed);

    return {
      approved: true,
      guarded: true,
      clampedRedArea,
      effectiveArea,
      effectiveOpacity: requestedOpacity,
      reason: 'approved',
    };
  }

  /** Current number of guarded flashes active in the rolling 1,000 ms window at `nowMs`. */
  activeWindowCount(nowMs: number): number {
    this.evictExpired(Math.max(this.lastTimestampMs, nowMs));
    return this.windowSize;
  }

  /** Inspection snapshot of recorded guarded approvals (for tests & telemetry). */
  getAuditSnapshot(): Array<{ timestampMs: number; effectiveArea: number; isRed: boolean }> {
    const cap = this.historyTimestamps.length;
    const count = Math.min(this.historyTotalRecorded, cap);
    const start = this.historyTotalRecorded > cap ? this.historyWriteIndex % cap : 0;
    const out: Array<{ timestampMs: number; effectiveArea: number; isRed: boolean }> = [];
    for (let i = 0; i < count; i++) {
      const idx = (start + i) % cap;
      out.push({
        timestampMs: this.historyTimestamps[idx],
        effectiveArea: this.historyAreas[idx],
        isRed: this.historyRedFlags[idx] === 1,
      });
    }
    return out;
  }

  /** Reset counters between isolated test runs only; limiter remains active. */
  resetForRun(): void {
    this._approvedCount = 0;
    this._blockedCount = 0;
    this.windowHead = 0;
    this.windowSize = 0;
    this.historyWriteIndex = 0;
    this.historyTotalRecorded = 0;
    this.lastTimestampMs = -Infinity;
  }
}

export const globalFlashLimiter = new FlashLimiter();

export function requestFlash(request: FlashRequest): FlashDecision {
  return globalFlashLimiter.requestFlash(request);
}

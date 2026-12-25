# Canonical Accuracy & Metrics Specification (`CANONICAL_METRICS.md`)

**Status:** Authoritative single source of truth across SparowTyping (`src/domain/metrics/canonical.ts` and `backend/src/Metrics/Canonical.php`)
**Supersedes:** Legacy Feb-2026 `ACCURACY_*.md` documents (archived under `docs/archive/accuracy-legacy-v2/`)

---

## 1. Unified Input Contract

Both the TypeScript (`src/domain/metrics/canonical.ts`) and PHP (`backend/src/Metrics/Canonical.php`) canonical engines consume the identical keystroke event stream and text boundaries:

```ts
export type KeystrokeEvent = {
  t: number;
  kind: 'char' | 'backspace' | 'commit';
  char?: string;
  expected?: string | null;
  code?: string | null;
  targetId?: string;
  holdMs?: number | null;
  stray?: boolean;
  provenance?: string;
  /** Optional number of graphemes deleted by a range delete (defaults to 1). */
  deleteCount?: number;
  /** Optional start index in the retained buffer for range replacements/deletions. */
  deleteStart?: number;
  /** Optional insert position in the retained buffer for non-tail edits. */
  insertAt?: number;
  /** Optional override when an erroneous character was rejected before entering the buffer. */
  buffered?: boolean;
};
```

 alongside `presentedText` and `transcribedText` (normalized to Unicode NFC in prose/target modes—or `\r\n` → `\n` newline normalization without NFC composition rewrite when `codeMode: true`—segmented into extended grapheme clusters via `Intl.Segmenter` / ICU `IntlBreakIterator` with Unicode 15.1 GB9c Indic conjunct merging, and folding curly quotes/apostrophes to ASCII equivalents unless `strictQuotes: true`).

---

## 2. Verbatim Canonical Metric Definitions (§5.2)

Classification follows Soukoreff & MacKenzie (CHI 2003):
- **C** — correct characters in the final transcribed text (`max(|P|, |T|) - INF`).
- **INF** — incorrect-not-fixed: errors remaining in the final text (minimum string distance between presented and transcribed, `MSD(P, T)`).
- **IF** — incorrect-fixed: characters typed and later deleted that were errors.
- **F** — fixes: backspace/delete keystrokes.

Then:
- **Total Error Rate (TER)** = `(INF + IF) / (C + INF + IF) × 100` (`0` when `C + INF + IF = 0`)
- **Corrected Error Rate (CER)** = `IF / (C + INF + IF) × 100` (`0` when `C + INF + IF = 0`)
- **Uncorrected Error Rate (UER)** = `INF / (C + INF + IF) × 100` (so `TER = CER + UER`)
- **KSPC** = `total keystrokes (chars + fixes) / characters in the transcribed text` (`null` when transcribed text length is `0`)
- **Keystroke accuracy** (the headline "Accuracy %" shown to users) = `correct character keystrokes / all character keystrokes × 100`. A character keystroke is correct iff it equals the expected character at that moment. Backspaces are neither correct nor incorrect. (`null` when `all character keystrokes = 0`.)
- **Net WPM** = `(characters in correctly completed words, including the separating spaces) / 5 / minutes`. **Raw WPM** = `all typed characters / 5 / minutes`. `Minutes` = from first character keystroke to last character keystroke of the run (not from page load), excluding paused intervals. (`null` when active duration `< 2,000 ms`.)
- **Consistency** = `100 × (1 − clamp(CV of per-second raw WPM, 0, 1))` where `CV = stdev/mean`, using only full seconds with `≥ 1` keystroke.
- **Burst WPM** = best rolling 5-second raw WPM (window documented below).
- **Arcade additions:** *stray rate* (`stray keystrokes / character keystrokes`), *words completed*, *words missed*, *peak combo*, *time-to-lock* (median ms from spawn to first correct letter), *per-key latency* (median ms from previous keystroke, per `code`).

Display rules: show one decimal for accuracy below 100, never round 99.95 up to `"100%"` (show `"99.9%"` unless all keystrokes were correct). Hide WPM below `2.0 s` active duration showing `"—"`. Show TER/CER/UER and KSPC in the expandable "How was this measured?" panel (`ResultEvidence.tsx`), not on the main card.

---

## 3. Exact Window, Boundary & Display Rules

### 3.1 Active Duration & Minimum WPM Gate (`2.0 s`)
- Every event timestamp `t` is mapped to active session time `activeT = activeOffset(t, pauseIntervals)`. When scalar `pausedMs` is supplied without explicit `pauseIntervals`, `activeDurationMs = max(0, (lastCharT - firstCharT) - pausedMs)`.
- With `< 2` character keystrokes (and no explicit timer span), `activeDurationMs = 0`.
- **Minimum duration rule (`MIN_WPM_ACTIVE_DURATION_MS = 2000`):** Runs with `activeDurationMs < 2000` (`< 2.0 s`) report `netWpm = null` and `rawWpm = null`, and `formatWpmDisplay(wpm, activeDurationMs)` returns `"—"`.

### 3.2 Word Completion Credit for Net WPM
- **Passage / prose mode:** `presentedText` and `transcribedText` are split on literal space `' '` boundaries. Word `i` is credited iff its transcribed grapheme sequence equals the presented word (`exact`) AND the word has been completed (its separating space was typed, a `commit` event submitted it, or it is the final word of `presentedText` and all of its graphemes were typed). Credited characters for word `i` equal `wordLength + (1 if separating space was typed and expected else 0)`.
- **Code mode (`codeMode: true`):** `presentedText` and `transcribedText` normalize `\r\n` to `\n` and split on literal space `' '` boundaries without submit-position gating. Aligned token `i` is credited when `transcribedWord` matches `presentedWord` grapheme-for-grapheme and either `transcribedWord.hasTrailingSpace` or `!presentedWord.hasTrailingSpace`, crediting `presentedWord.length + (1 if both have trailing space else 0)` characters (`wordsCompleted` increments for each non-empty credited token; `wordsMissed = max(0, nonEmptyTargetWords - wordsCompleted)`).
- **Arcade target mode (`arcadeTargets`):** When discrete target metadata is supplied, only targets with `completed: true` contribute their grapheme length to `creditedWordChars` and `wordsCompleted`. Targets cleared externally (e.g., EMP while locked) retain their typed partial characters in `charKeystrokes`, `correctCharKeystrokes`, `keystrokeAccuracy`, and `rawWpm`, while contributing `0` to `wordsCompleted` and `creditedWordChars`.

### 3.3 Per-Second Raw WPM Consistency Mapping
1. Let `relT = charEvent.activeT - firstCharEvent.activeT` for each character keystroke.
2. Partition `[0, floor(activeDurationMs / 1000) * 1000)` into `S = floor(activeDurationMs / 1000)` half-open 1,000 ms buckets `[s * 1000, (s + 1) * 1000)` for `s = 0, 1, ..., S - 1`. (Half-open intervals prevent fencepost double-counting on periodic intervals.)
3. Filter to buckets containing `count_s >= 1` character keystroke. Each qualifying bucket has raw WPM `w_s = (count_s / 5) / (1 / 60) = count_s * 12`.
4. If fewer than `2` qualifying full-second buckets exist, `consistency = null`.
5. Compute population mean `mean = (Σ w_s) / N`, population standard deviation `stdev = sqrt((Σ (w_s - mean)^2) / N)`, and `CV = stdev / mean`.
6. `consistency = 100 * (1 - min(1, max(0, CV)))`.

### 3.4 Rolling 5-Second Burst WPM Window
1. Requires `activeDurationMs >= 5000`; if `activeDurationMs < 5000`, `burstWpm = null`.
2. Evaluate half-open 5,000 ms windows `[startMs, startMs + 5000)` stepped every `1,000 ms` for `startMs = 0, 1000, ..., floor((activeDurationMs - 5000) / 1000) * 1000`, plus the trailing 5,000 ms window `(activeDurationMs - 5000, activeDurationMs]`.
3. Each window with `k` character keystrokes has raw WPM `(k / 5) / (5000 / 60000) = k * 2.4`.
4. `burstWpm` is the maximum window raw WPM across all evaluated 5-second windows.

### 3.5 Arcade Metrics
- **`strayRate`:** `strayKeystrokes / charKeystrokes` in `[0, 1]` (`null` if `charKeystrokes = 0`), where a character keystroke is stray when `event.stray === true` or `event.expected === null` with no locked target.
- **`wordsCompleted` / `wordsMissed`:** Integer counts of completed vs missed words.
- **`peakCombo`:** Maximum consecutive correct character keystrokes achieved during the run (reset to `0` on any incorrect or stray character keystroke or explicit lock release).
- **`medianTimeToLockMs`:** Median active elapsed milliseconds (`firstCorrectCharActiveT - targetSpawnActiveT`) across locked targets that received at least one correct keystroke (`null` if none).
- **`perCodeMedianLatencyMs`:** Map of physical `KeyboardEvent.code` to median active inter-keystroke interval `activeT[i] - activeT[i - 1]` (ms) from the immediately preceding character keystroke when no pause interval lies between `i - 1` and `i`.

### 3.6 Display Formatting Functions
- **`formatAccuracyDisplay(accuracy, options?)`:**
  - Returns `"—"` when `accuracy === null` or non-finite.
  - Returns `"100%"` **only** when `accuracy >= 100` and `options?.allCorrect !== false` (zero incorrect character keystrokes).
  - For any `accuracy < 100` (including `99.95`, `99.99`), formats to one decimal place capped at `99.9`: `min(99.9, round(clamp(accuracy, 0, 100) * 10) / 10).toFixed(1) + "%"`, guaranteeing `< 100` never rounds up to `"100%"`.
- **`formatWpmDisplay(wpm, activeDurationMs, decimals = 0)`:**
  - Returns `"—"` when `wpm === null`, non-finite, or `activeDurationMs < 2000`.
  - Otherwise formats `max(0, wpm)` rounded to `decimals` places.

---

## 4. Required Edge Cases (§5.3) & Golden Fixtures (`fixtures/metrics/*.json`)

Every edge case below is verified identically in TypeScript and PHP via `fixtures/metrics/*.json`:
1. Zero keystrokes (`charKeystrokes = 0`, `keystrokeAccuracy = null`, `KSPC = null`, `netWpm = null`, `rawWpm = null`).
2. Run ended by death mid-word (completed words credited in `netWpm`; partial unfinished word excluded from `wordsCompleted` and reflected in `MSD(P, T)`).
3. Pause/resume mid-word (paused duration excluded from `activeDurationMs`, consistency buckets, burst WPM, and per-key latency).
4. IME multi-char commit (committed graphemes segmented via `Intl.Segmenter` / ICU `IntlBreakIterator`).
5. Error then correct the same position twice (`F = 2`, `IF = 2`, both erroneous attempts reflected in `CER`, `TER`, `KSPC`, and `keystrokeAccuracy`).
6. Backspace past a word boundary in practice mode (deleting correct separator/characters increments `F` without inflating `IF`; deleting the earlier error increments `IF`).
7. Target destroyed by EMP while locked (partial typed letters count in `charKeystrokes`, `correctCharKeystrokes`, `keystrokeAccuracy`, and `rawWpm`, while `wordsCompleted` and `netWpm` exclude the uncompleted target).
8. Stray keystrokes with no lock (counted as incorrect character keystrokes and in `strayRate`, without entering any target buffer).
9. Caps Lock run in case-insensitive mode (`caseSensitive: false` produces `0` errors).
10. Curly vs straight apostrophe/quotes (`\u2019` vs `'` and `\u201C\u201D` vs `"` match cleanly when `strictQuotes: false`, and mismatch when `strictQuotes: true`).
11. Sub-2-second run (e.g., `0.4 s` active duration returns `netWpm = null`, `rawWpm = null`, and displays `"—"`).

---

## 5. Server Replay Plausibility Flags (`backend/src/Metrics/Plausibility.php`, §5.6)

The PHP backend recomputes metrics from the keystroke log and evaluates plausibility flags without auto-banning (`status: 'verified' | 'needs_review'`):
1. `sustained_subhuman_iki` — sustained median inter-key interval `< 35 ms` across `>= 200` individual keyboard character events.
2. `implausibly_low_iki_variance` — inter-key interval standard deviation `< 1.5 ms` or `CV < 0.015` across `>= 20` fast intervals (`median IKI <= 250 ms`).
3. `zero_hold_time_variation` — zero keydown-to-keyup hold-time variation (`stdev < 1e-6 ms`) when hold times are logged (`>= 2` samples).
4. `wpm_above_cap` — recomputed WPM exceeds absolute cap (`> 320 WPM`).
5. `non_monotonic_timestamps` — non-finite, negative, or decreasing event timestamps.
6. `paste_in_ranked_run` — `paste` or `drop` input provenance present in a ranked run.

# Arcade, Input & Accuracy Baseline (`BASELINE.md`)

**Recorded at:** 2026-11-24 (prior to Phase 1 execution)

---

## 1. Ground-Truth Verification Against §1 of `ARCADE_ACCURACY_MEGA_PROMPT.md`

Every statement in §1 was checked directly against the repository files:

1. **Correction to §1 ("Accuracy pipeline: the current 'forge-v3' pipeline in `src/domain/**`"):**
   - The canonical `forge-v3` session/replay/metrics engine actually lives in **`src/lib/typing-core/`** (`session.ts`, `metrics.ts`, `transcript.ts`, `types.ts`, `index.ts`).
   - `src/domain/` contains higher-level domain modules that *consume* `SessionResult`: `analytics/`, `classroom/`, `engagement/`, `progression/`, `training/`, and `arena.ts`.
2. **Confirmed:**
   - **Arcade (8 modes):** `word-invaders`, `ghost-gp`, `daily-gauntlet`, `rhythm-typing`, `key-tower`, `snake-words`, `lava-rise`, `boss-duel` in `src/games/`.
   - **Signal Run & Accuracy Challenge:** `src/components/games/SignalRun.tsx` + `src/lib/typing-game.ts` (`/games`), and `src/lib/accuracy-challenge.ts` + `src/components/typing/AccuracyChallenge.tsx` (in bot Race).
   - **Live keyboard:** `src/components/typing/LiveKeyboard.tsx` + `live-keyboard.css` (`data-expected-key`, `data-pressed-key`, `data-incorrect-key`).
   - **Result explanations:** `src/components/typing/ResultEvidence.tsx` (shows `Input accuracy`, `Final text accuracy`, `Credited WPM`, `Raw WPM`, `Attempt rate`, and `KSPC`).
   - **Legacy files:** The 9 root `ACCURACY_*.md` files describe the superseded `legacy-v2` pipeline (`src/lib/metrics-engine.ts`, `src/lib/professional-accuracy.ts`); `src/components/typing/ProfessionalResultsScreen.tsx` has 0 imports across `src/`.
   - **Backend:** `backend/src/` (`SessionValidator.php`, `CompetitiveInputPolicy.php`, `ArenaRules.php`, `CourseAssessment.php`, `SocialDuelRules.php`, `ChallengeTimingPolicy.php`, `ProgressionEngine.php`, `ClassroomService.php`, `RaceService.php`).

---

## 2. Baseline Test Counts & Bundle Sizes

### 2.1 Measured Test Counts
| Suite | Files / Suites | Passing Checks | Failures |
| --- | --- | --- | --- |
| Vitest unit tests (`npm run test:run`) | 116 test files | 2,890 | 0 |
| PHP canonical differential replay (`npm run test:php`) | 1 (`validation-parity.mjs`) | 560 (522 valid + 38 rejected) | 0 |
| PHP course parity (`npm run test:course-php`) | 1 | 139 (122 accepted + 17 rejected) | 0 |
| PHP progression parity (`npm run test:progression-php`) | 1 | 87 (83 accepted + 4 rejected) | 0 |
| PHP social/duel parity (`npm run test:social-php`) | 1 | 124 (82 accepted + 42 rejected) | 0 |
| PHP arena contract (`npm run test:arena-php`) | 1 | 1,175 | 0 |
| PHP classroom contract (`npm run test:classroom-php`) | 1 | 14 | 0 |
| PHP race-clock contract (`npm run test:race-clock-php`) | 1 | 5 | 0 |
| Playwright gaming E2E (`arcade`, `arcade-data-isolation`, `game-experience`, `games`, `game-data-controls`) | 5 spec files | 31 | 0 |

### 2.2 Measured Bundle Sizes (`npm run check:bundle`)
| Metric | Measured Value | Budget |
| --- | --- | --- |
| `bootstrapJsGzipBytes` | 56,281 B | — |
| `initialPracticeJsGzipBytes` | 165,525 B | 200,000 B |
| `arcadeRouteGzipBytes` | **12,500 B** (12.21 KiB) | 90,000 B |
| `arcadePlayerGzipBytes` | **31,266 B** (30.53 KiB) | 90,000 B |
| `ArcadePage-*.css` | 18,792 B raw / **4,126 B** gzip | — |
| `Games-*.css` | 6,227 B raw / **1,775 B** gzip | — |
| `arcadeAbsentFromInitialPractice` | `true` | `true` |

---

## 3. Baseline Screenshots (All 9 Games × 4 Viewports = 36 Captures)

Stored under `docs/arcade/screenshots/baseline/`:

| Game | 1440×900 | 1280×720 | 390×844 (Portrait) | 844×390 (Landscape) |
| --- | --- | --- | --- | --- |
| Word Invaders | `screenshots/baseline/word-invaders-1440x900.png` | `screenshots/baseline/word-invaders-1280x720.png` | `screenshots/baseline/word-invaders-390x844.png` | `screenshots/baseline/word-invaders-844x390.png` |
| Ghost GP | `screenshots/baseline/ghost-gp-1440x900.png` | `screenshots/baseline/ghost-gp-1280x720.png` | `screenshots/baseline/ghost-gp-390x844.png` | `screenshots/baseline/ghost-gp-844x390.png` |
| Daily Gauntlet | `screenshots/baseline/daily-gauntlet-1440x900.png` | `screenshots/baseline/daily-gauntlet-1280x720.png` | `screenshots/baseline/daily-gauntlet-390x844.png` | `screenshots/baseline/daily-gauntlet-844x390.png` |
| Rhythm Typing | `screenshots/baseline/rhythm-typing-1440x900.png` | `screenshots/baseline/rhythm-typing-1280x720.png` | `screenshots/baseline/rhythm-typing-390x844.png` | `screenshots/baseline/rhythm-typing-844x390.png` |
| Key Tower Defense | `screenshots/baseline/key-tower-1440x900.png` | `screenshots/baseline/key-tower-1280x720.png` | `screenshots/baseline/key-tower-390x844.png` | `screenshots/baseline/key-tower-844x390.png` |
| Snake Words | `screenshots/baseline/snake-words-1440x900.png` | `screenshots/baseline/snake-words-1280x720.png` | `screenshots/baseline/snake-words-390x844.png` | `screenshots/baseline/snake-words-844x390.png` |
| Lava Rise | `screenshots/baseline/lava-rise-1440x900.png` | `screenshots/baseline/lava-rise-1280x720.png` | `screenshots/baseline/lava-rise-390x844.png` | `screenshots/baseline/lava-rise-844x390.png` |
| Boss Duel | `screenshots/baseline/boss-duel-1440x900.png` | `screenshots/baseline/boss-duel-1280x720.png` | `screenshots/baseline/boss-duel-390x844.png` | `screenshots/baseline/boss-duel-844x390.png` |
| Signal Run | `screenshots/baseline/signal-run-1440x900.png` | `screenshots/baseline/signal-run-1280x720.png` | `screenshots/baseline/signal-run-390x844.png` | `screenshots/baseline/signal-run-844x390.png` |

---

## 4. Complete Inventory of Accuracy, WPM, Error & Score Computations

Every location in the repository that computes accuracy, WPM, error counts/rates, consistency, KSPC, or game score:

| File | Function / Method | Metric(s) | Exact Formula as Written |
| --- | --- | --- | --- |
| `src/lib/typing-core/metrics.ts` | `rate(units, elapsedMs)` | WPM / Raw WPM / Attempt rate / Correct-char WPM | `Math.max(0, units) * 12000 / elapsedMs` (`= (units / 5) / (elapsedMs / 60000)`), `null` if `elapsedMs <= 0` |
| `src/lib/typing-core/metrics.ts` | `rhythm(attempts, elapsedMs)` | `consistency`, `peakFiveSecondWpm` | Duration-weighted 1s buckets: `100 * (1 - Math.sqrt(variance) / mean)` clamped `[0, 100]` (`null` if `elapsedMs < 5000`, `attempts.length < 5`, or `mean === 0`); 5s sliding grid `rate(count, 5000)` |
| `src/lib/typing-core/metrics.ts` | `calculateMetrics(...)` | `inputAccuracy`, `finalTextAccuracy`, `wpm`, `rawWpm`, `attemptRate`, `correctCharacterWpm`, `progress` | `inputAccuracy = correctAttempts / state.attempts.length * 100`; `finalTextAccuracy = correct / (correct + incorrect + extra + missed) * 100`; `progress = Math.min(100, aligned.processed / targetGraphemes(targetText).length * 100)` |
| `src/lib/typing-core/transcript.ts` | `alignTranscript(...)` | `creditedUnits`, character `status` (`correct`/`incorrect`/`extra`/`missed`/`untyped`) | Prose: whole-word exact match + typed separator (`word.end - word.start + separatorCredit`), plus partial leading correct prefix on unfinished final word when `!finiteFinal`. Code: `characters.filter(c => c.status === 'correct').length` |
| `backend/src/SessionValidator.php` | `rate()`, `rhythm()`, `metrics()`, `align()` | PHP mirror of all `forge-v3` metrics | Exact 1:1 mirror of `src/lib/typing-core/metrics.ts` & `transcript.ts` (`$state['correctAttemptCount'] / $attemptCount * 100`, `$counts['correct'] / $totalFinal * 100`) |
| `src/games/engine/canonical-bridge.ts` | `CanonicalGameBridge.currentWordAccuracy` | Active arcade word accuracy | `this.wordAttempts ? this.wordCorrect / this.wordAttempts * 100 : 0` (session-wide WPM & accuracy come directly from `SessionController`) |
| `src/games/engine/arcade-machine.ts` | `ArcadeMachine.step()` (`lava-rise`) | Rolling 60s accuracy & lava speed | `accuracy = recentAttempts.length ? recentAttempts.filter(a => a.correct).length / recentAttempts.length : 1`; `lava += (0.018 + (1 - accuracy) * 0.08 + level * 0.004) * dt / 1000` |
| `src/games/engine/arcade-machine.ts` | `ArcadeMachine.completeWord()` | Arcade display `score` | `score += (entity.word.length * 10 + this.combo * 2) * (this.elapsed < this.comboUntil ? 2 : 1)` |
| `src/games/engine/arcade-machine.ts` | `ArcadeMachine.usePowerup('bomb')` | Bomb display score | `this.score += 10` per cleared short non-boss word (0 typing credit) |
| `src/games/engine/arcade-machine.ts` | `ArcadeMachine.view()` | `instantWpm`, `bossUnits` | `instantWpm = recentAttempts.filter(a => elapsed - a.at <= 3000 && a.correct).length * 4`; `bossUnits = (medianWpm ?? 35) * 1.05 * elapsed / 12000` |
| `src/games/ui/ArcadePage.tsx` | `medianWpm`, `averageAccuracy` | Practice baseline for arcade pacing/word length | Median of non-arcade `wpm` (`[5..500]`); mean of non-arcade `inputAccuracy` |
| `src/games/ui/ArcadePlayer.tsx` & `src/components/typing/ResultEvidence.tsx` | KSPC display | Keystrokes Per Character | `(metrics.insertionAttempts + metrics.deletionActions) / metrics.retainedUnits` |
| `src/lib/typing-game.ts` | `editTypingGame()`, `typingGameAccuracy()` | Signal Run `attempts`, `correctAttempts`, `gateMistakes`, `accuracy` | `state.attempts ? (state.correctAttempts / state.attempts) * 100 : null` |
| `src/lib/accuracy-challenge.ts` | `advanceAccuracyChallenge()` | Consecutive correct grapheme streak | Increments `current` up to `25` on `attempt.correct`, resets to `0` on `false` |
| `src/lib/learning-evidence.ts` & `src/lib/keybr-engine.ts` | `learningEvidenceFromResult()`, per-key confidence | Per-key accuracy & transition WPM | `correct / total * 100` over recent window (`50`); key WPM estimated from qualified inter-key latency (`12000 / avgTimeMs`) |
| `src/domain/analytics/key-map.ts` & `session-insights.ts` | Per-key weighted accuracy & session insights | Key map accuracy, problem keys | Weighted `(correctAttempts / totalAttempts) * 100` across observed key attempts |
| `src/domain/analytics/error-classifier.ts` | `classifyErrors()` | Adjacent-key, transposition, doubling, omission, case/shift error taxonomy | Classifies canonical `SessionEvent` / character alignment discrepancies |
| `src/domain/classroom/model.ts` | `aggregateAccuracy()` | Classroom aggregate input accuracy | `item.totalAttempts > 0 ? item.correctAttempts / item.totalAttempts * 100 : null` |
| `src/domain/progression/engine.ts` | `accuracyMultiplier()`, `baseXp()` | Progression XP from session facts | Scales XP by `accuracy` tier and active duration (does not modify typing metrics) |
| `backend/src/ProgressionEngine.php` | `accuracyMultiplier()`, `baseXp()` | PHP mirror of progression XP | Exact mirror of `src/domain/progression/engine.ts` |
| `src/lib/typing-course.ts` & `backend/src/CourseAssessment.php` | `assessCourseResult()` / `CourseAssessment::assess()` | Lesson pass/fail checks | Replays canonical session and checks `inputAccuracy >= lesson.minAccuracy`, `finalTextAccuracy === 100`, `wpm >= lesson.targetWpm` |
| `src/pages/Stats.tsx` | Matched cohort average accuracy | Historical cohort average | `accuracy.reduce((sum, v) => sum + v.accuracy!, 0) / accuracy.length` |
| `src/lib/metrics-engine.ts` *(legacy-v2 adapter)* | `calculateWpm`, `calculateRawWpm`, `calculateAccuracy`, `calculateConsistency`, `computeSessionMetrics` | Legacy v2 final-text metrics | `Math.round(((correct / (correct + incorrect + missed + extra)) * 100) * 100) / 100`; `Math.round((correctChars / 5) / (elapsedMs / 60000))` |
| `src/lib/professional-accuracy.ts` *(legacy-v2 adapter)* | `generateProfessionalAccuracyReport()` | Legacy v2 breakdown (`typed`, `target`, `adjusted`, `final`, `errorRate`) | Same denominator as `metrics-engine.ts` (`adjusted` uses `correctChars / totalTypedChars * 100`; `errorRate = totalErrors / totalTypedChars * 100`) |
| `src/lib/typing-engine.ts` *(legacy-v2 wrapper)* | `calculateWPM`, `calculateAccuracy` | Legacy wrapper over `metrics-engine.ts` | Delegates to `metrics-engine.ts` |
| `src/lib/bot-engine.ts` | `stepBot()` | Local race bot live WPM | Calls `calculateWpm(next.correctChars, elapsed)` |

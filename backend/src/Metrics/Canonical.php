<?php
declare(strict_types=1);

namespace SparowType\Metrics;

require_once __DIR__ . '/../UnicodeGraphemes.php';

use SparowType\UnicodeGraphemes;

/**
 * Canonical accuracy & typing metrics engine (§5.1–§5.3).
 * Exact 1:1 PHP twin of `src/domain/metrics/canonical.ts`.
 */
final class Canonical
{
    public const MIN_WPM_ACTIVE_DURATION_MS = 2000;
    public const BURST_WINDOW_MS = 5000;

    private const CURLY_SINGLE_QUOTES = '/[\x{2018}\x{2019}\x{201B}\x{2032}\x{02BC}]/u';
    private const CURLY_DOUBLE_QUOTES = '/[\x{201C}\x{201D}\x{201F}\x{2033}]/u';

    public static function normalizeMetricText(string $value, bool $strictQuotes = false, bool $codeMode = false): string
    {
        if (!mb_check_encoding($value, 'UTF-8')) {
            throw new \InvalidArgumentException('Input must be valid UTF-8.');
        }
        if ($codeMode) {
            $base = str_replace("\r\n", "\n", $value);
        } else {
            if (!class_exists(\Normalizer::class)) {
                throw new \RuntimeException('The PHP intl extension is required for Unicode scoring.');
            }
            $normalized = \Normalizer::normalize($value, \Normalizer::FORM_C);
            if ($normalized === false) {
                throw new \InvalidArgumentException('Unicode normalization failed.');
            }
            $base = $normalized;
        }
        if ($strictQuotes) {
            return $base;
        }
        $foldedSingle = preg_replace(self::CURLY_SINGLE_QUOTES, "'", $base);
        $foldedDouble = preg_replace(self::CURLY_DOUBLE_QUOTES, '"', $foldedSingle ?? $base);
        return $foldedDouble ?? $base;
    }

    /** @return list<string> */
    public static function graphemes(string $text): array
    {
        if ($text === '') {
            return [];
        }
        if (!str_contains($text, "\r") && preg_match('/[^\x00-\x7F]/', $text) === 0) {
            return str_split($text);
        }
        if (!class_exists(\IntlBreakIterator::class)) {
            throw new \RuntimeException('The PHP intl extension is required for grapheme scoring.');
        }
        $iterator = \IntlBreakIterator::createCharacterInstance('und');
        $iterator->setText($text);
        $units = [];
        $start = $iterator->first();
        foreach ($iterator as $end) {
            if ($end > $start) {
                $units[] = substr($text, $start, $end - $start);
            }
            $start = $end;
        }
        $merged = [];
        foreach ($units as $unit) {
            $prev = count($merged) - 1;
            if ($prev >= 0 && UnicodeGraphemes::joinsIndicConjunct($merged[$prev], $unit)) {
                $merged[$prev] .= $unit;
            } else {
                $merged[] = $unit;
            }
        }
        return $merged;
    }

    private static function foldCase(string $unit, bool $caseSensitive): string
    {
        return $caseSensitive ? $unit : mb_strtolower($unit, 'UTF-8');
    }

    /**
     * @param list<string> $presented
     * @param list<string> $transcribed
     */
    public static function levenshteinGraphemes(array $presented, array $transcribed): int
    {
        $start = 0;
        $pEnd = count($presented);
        $tEnd = count($transcribed);
        while ($start < $pEnd && $start < $tEnd && $presented[$start] === $transcribed[$start]) {
            $start++;
        }
        while ($pEnd > $start && $tEnd > $start && $presented[$pEnd - 1] === $transcribed[$tEnd - 1]) {
            $pEnd--;
            $tEnd--;
        }
        $m = $pEnd - $start;
        $n = $tEnd - $start;
        if ($m === 0) {
            return $n;
        }
        if ($n === 0) {
            return $m;
        }
        if ($m < $n) {
            return self::levenshteinGraphemes(
                array_slice($transcribed, $start, $n),
                array_slice($presented, $start, $m)
            );
        }
        $prev = range(0, $n);
        $curr = array_fill(0, $n + 1, 0);
        for ($i = 1; $i <= $m; $i++) {
            $curr[0] = $i;
            $pChar = $presented[$start + $i - 1];
            for ($j = 1; $j <= $n; $j++) {
                $cost = $pChar === $transcribed[$start + $j - 1] ? 0 : 1;
                $del = $prev[$j] + 1;
                $ins = $curr[$j - 1] + 1;
                $sub = $prev[$j - 1] + $cost;
                $curr[$j] = $del < $ins ? ($del < $sub ? $del : $sub) : ($ins < $sub ? $ins : $sub);
            }
            $tmp = $prev;
            $prev = $curr;
            $curr = $tmp;
        }
        return $prev[$n];
    }

    /**
     * @param list<string> $presentedUnits
     * @param list<string> $transcribedUnits
     */
    public static function soukoreffRates(
        array $presentedUnits,
        array $transcribedUnits,
        int $incorrectFixed,
        int $fixes,
        int $charKeystrokes
    ): array {
        $inf = self::levenshteinGraphemes($presentedUnits, $transcribedUnits);
        $c = max(count($presentedUnits), count($transcribedUnits)) - $inf;
        $if = max(0, $incorrectFixed);
        $f = max(0, $fixes);
        $denom = $c + $inf + $if;
        $cer = $denom === 0 ? 0.0 : ($if / $denom) * 100.0;
        $uer = $denom === 0 ? 0.0 : ($inf / $denom) * 100.0;
        $ter = $denom === 0 ? 0.0 : (($inf + $if) / $denom) * 100.0;
        $kspc = count($transcribedUnits) === 0
            ? null
            : (max(0, $charKeystrokes) + $f) / count($transcribedUnits);
        return [
            'C' => $c,
            'INF' => $inf,
            'IF' => $if,
            'F' => $f,
            'TER' => $ter,
            'CER' => $cer,
            'UER' => $uer,
            'KSPC' => $kspc,
        ];
    }

    public static function activeOffset(float|int $offsetMs, array $pauses = []): float
    {
        if (!is_finite((float)$offsetMs) || $offsetMs < 0) {
            throw new \InvalidArgumentException('Event time must be finite and non-negative.');
        }
        $paused = 0.0;
        foreach ($pauses as $pause) {
            $paused += max(0.0, min((float)$offsetMs, (float)$pause['endMs']) - (float)$pause['startMs']);
        }
        return max(0.0, (float)$offsetMs - $paused);
    }

    /** @param list<float|int> $values */
    public static function computeMedian(array $values): ?float
    {
        $n = count($values);
        if ($n === 0) {
            return null;
        }
        $sorted = array_map(static fn($v): float => (float)$v, $values);
        sort($sorted, SORT_NUMERIC);
        $mid = intdiv($n, 2);
        return ($n % 2 === 1) ? $sorted[$mid] : ($sorted[$mid - 1] + $sorted[$mid]) / 2.0;
    }

    public static function computeWpmRate(float|int $units, float|int $elapsedMs, float|int $minDurationMs = 0): ?float
    {
        $u = (float)$units;
        $e = (float)$elapsedMs;
        if (!is_finite($u) || !is_finite($e) || $e <= 0.0 || $e < (float)$minDurationMs) {
            return null;
        }
        $val = max(0.0, $u) * 12000.0 / $e;
        return is_finite($val) ? $val : null;
    }

    /** @param list<float|int> $samples */
    public static function computeSeriesConsistency(array $samples): ?float
    {
        $valid = [];
        foreach ($samples as $v) {
            $fv = (float)$v;
            if (is_finite($fv) && $fv >= 0.0) {
                $valid[] = $fv;
            }
        }
        $n = count($valid);
        if ($n < 2) {
            return null;
        }
        $mean = array_sum($valid) / $n;
        if ($mean <= 0.0) {
            return 0.0;
        }
        $variance = 0.0;
        foreach ($valid as $v) {
            $diff = $v - $mean;
            $variance += $diff * $diff;
        }
        $variance /= $n;
        $cv = sqrt($variance) / $mean;
        $clampedCv = min(1.0, max(0.0, $cv));
        return 100.0 * (1.0 - $clampedCv);
    }

    public static function formatAccuracyDisplay(?float $accuracy, bool $allCorrect = true): string
    {
        if ($accuracy === null || !is_finite($accuracy)) {
            return '—';
        }
        $clamped = min(100.0, max(0.0, $accuracy));
        if ($clamped >= 100.0 && $allCorrect) {
            return '100%';
        }
        // Match ECMAScript Math.round(x * 10) / 10 half-towards-+Infinity for positive values
        $scaled = $clamped * 10.0;
        $jsRounded = floor($scaled + 0.5) / 10.0;
        $capped = min(99.9, $jsRounded);
        return number_format($capped, 1, '.', '') . '%';
    }

    public static function formatWpmDisplay(?float $wpm, float|int $activeDurationMs, int $decimals = 0): string
    {
        $dur = (float)$activeDurationMs;
        if ($wpm === null || !is_finite($wpm) || !is_finite($dur) || $dur < self::MIN_WPM_ACTIVE_DURATION_MS) {
            return '—';
        }
        $safe = max(0.0, $wpm);
        if ($decimals <= 0) {
            return (string)(int)floor($safe + 0.5);
        }
        return number_format($safe, $decimals, '.', '');
    }

    /**
     * @param list<string> $units
     * @param list<int> $submissions
     * @return list<array{chars: list<string>, hasTrailingSpace: bool, submitted: bool}>
     */
    private static function splitWords(array $units, array $submissions = []): array
    {
        $n = count($units);
        if ($n === 0 && count($submissions) === 0) {
            return [];
        }
        // Count submissions per position: two submits at one index (an arcade target
        // abandoned with nothing typed, then the next one) are two word boundaries.
        $subCount = [];
        foreach ($submissions as $pos) {
            $subCount[(int)$pos] = ($subCount[(int)$pos] ?? 0) + 1;
        }
        $tokens = [];
        $current = [];
        $flush = static function (int $pos) use (&$tokens, &$current, $subCount): void {
            for ($k = 0, $count = $subCount[$pos] ?? 0; $k < $count; $k++) {
                $tokens[] = ['chars' => $current, 'hasTrailingSpace' => false, 'submitted' => true];
                $current = [];
            }
        };
        for ($i = 0; $i < $n; $i++) {
            if (isset($subCount[$i])) {
                $flush($i);
            }
            if ($units[$i] === ' ') {
                $tokens[] = ['chars' => $current, 'hasTrailingSpace' => true, 'submitted' => false];
                $current = [];
            } else {
                $current[] = $units[$i];
            }
        }
        if (isset($subCount[$n])) {
            $flush($n);
        } elseif (count($current) > 0) {
            $tokens[] = ['chars' => $current, 'hasTrailingSpace' => false, 'submitted' => false];
        }
        return $tokens;
    }

    /**
     * @param list<float> $timestamps
     * @return array{adjusted: list<float>, pausedGapIndices: array<int, bool>}
     */
    private static function compressScalarPause(array $timestamps, float $pausedMs): array
    {
        $n = count($timestamps);
        $pausedGapIndices = [];
        if ($n < 2 || $pausedMs <= 0.0) {
            return ['adjusted' => $timestamps, 'pausedGapIndices' => $pausedGapIndices];
        }
        $gaps = [];
        for ($i = 1; $i < $n; $i++) {
            $gaps[] = max(0.0, $timestamps[$i] - $timestamps[$i - 1]);
        }
        $remaining = $pausedMs;
        $gapCount = count($gaps);
        while ($remaining > 1e-9) {
            $bestIdx = -1;
            $bestGap = 0.0;
            for ($i = 0; $i < $gapCount; $i++) {
                if ($gaps[$i] > $bestGap) {
                    $bestGap = $gaps[$i];
                    $bestIdx = $i;
                }
            }
            if ($bestIdx === -1 || $bestGap <= 0.0) {
                break;
            }
            $deduct = min($remaining, $bestGap);
            $gaps[$bestIdx] -= $deduct;
            $remaining -= $deduct;
            $pausedGapIndices[$bestIdx + 1] = true;
        }
        $adjusted = [$timestamps[0]];
        for ($i = 1; $i < $n; $i++) {
            $adjusted[] = $adjusted[$i - 1] + $gaps[$i - 1];
        }
        return ['adjusted' => $adjusted, 'pausedGapIndices' => $pausedGapIndices];
    }

    private static function crossesAnyPause(float $prevRawT, float $currRawT, array $pauses): bool
    {
        foreach ($pauses as $pause) {
            $start = (float)$pause['startMs'];
            $end = (float)$pause['endMs'];
            if ($start < $currRawT && $end >= $prevRawT && $end > $start) {
                return true;
            }
        }
        return false;
    }

    public static function compute(array $input): array
    {
        $caseSensitive = array_key_exists('caseSensitive', $input) ? (bool)$input['caseSensitive'] : true;
        $strictQuotes = array_key_exists('strictQuotes', $input) ? (bool)$input['strictQuotes'] : false;
        $codeMode = array_key_exists('codeMode', $input) ? (bool)$input['codeMode'] : false;
        $rejectIncorrect = array_key_exists('rejectIncorrect', $input) ? (bool)$input['rejectIncorrect'] : false;
        $minWpmDurationMs = array_key_exists('minWpmDurationMs', $input) && $input['minWpmDurationMs'] !== null
            ? (float)$input['minWpmDurationMs']
            : (float)self::MIN_WPM_ACTIVE_DURATION_MS;
        $pauses = is_array($input['pauseIntervals'] ?? null) ? $input['pauseIntervals'] : [];

        $presentedText = (string)($input['presentedText'] ?? '');
        $normPresented = self::normalizeMetricText($presentedText, $strictQuotes, $codeMode);
        $presentedRaw = self::graphemes($normPresented);
        $presentedCmp = array_map(static fn(string $u): string => self::foldCase($u, $caseSensitive), $presentedRaw);

        $buffer = [];
        $F = 0;
        $IF = 0;
        $charKeystrokes = 0;
        $correctCharKeystrokes = 0;
        $strayKeystrokes = 0;
        $currentCombo = 0;
        $peakCombo = 0;

        $charActiveTimestamps = [];
        $charRawTimestamps = [];
        $charCodes = [];
        $submittedPositions = [];
        $firstCorrectByTarget = [];

        $lockReleases = is_array($input['lockReleaseTimestamps'] ?? null) ? array_map('floatval', $input['lockReleaseTimestamps']) : [];
        sort($lockReleases, SORT_NUMERIC);
        $lockReleaseIdx = 0;
        $lockReleaseCount = count($lockReleases);

        $events = is_array($input['events'] ?? null) ? $input['events'] : [];
        foreach ($events as $event) {
            $eventT = (float)($event['t'] ?? 0.0);
            while ($lockReleaseIdx < $lockReleaseCount && $lockReleases[$lockReleaseIdx] <= $eventT) {
                $currentCombo = 0;
                $lockReleaseIdx++;
            }
            $activeT = count($pauses) > 0 ? self::activeOffset($eventT, $pauses) : $eventT;
            $kind = $event['kind'] ?? '';

            if ($kind === 'backspace') {
                $F++;
                $deleteCount = max(0, (int)($event['deleteCount'] ?? 1));
                if ($deleteCount > 0 && count($buffer) > 0) {
                    if (array_key_exists('deleteStart', $event) && $event['deleteStart'] !== null) {
                        $start = max(0, min(count($buffer), (int)$event['deleteStart']));
                        $removed = array_splice($buffer, $start, $deleteCount);
                        foreach ($removed as $item) {
                            if (!$item['correct']) {
                                $IF++;
                            }
                        }
                        $removedLen = count($removed);
                        for ($s = count($submittedPositions) - 1; $s >= 0; $s--) {
                            $pos = $submittedPositions[$s];
                            if ($pos > $start && $pos <= $start + $removedLen) {
                                array_splice($submittedPositions, $s, 1);
                            } elseif ($pos > $start + $removedLen) {
                                $submittedPositions[$s] = $pos - $removedLen;
                            }
                        }
                    } else {
                        for ($k = 0; $k < $deleteCount && count($buffer) > 0; $k++) {
                            $popped = array_pop($buffer);
                            if (!$popped['correct']) {
                                $IF++;
                            }
                        }
                        while (count($submittedPositions) > 0 && $submittedPositions[count($submittedPositions) - 1] > count($buffer)) {
                            array_pop($submittedPositions);
                        }
                    }
                }
                continue;
            }

            if ($kind === 'commit') {
                $submittedPositions[] = count($buffer);
                continue;
            }

            if ($kind === 'char') {
                $normChar = self::normalizeMetricText((string)($event['char'] ?? ''), $strictQuotes, $codeMode);
                $rawUnits = self::graphemes($normChar);
                $rawCount = count($rawUnits);
                if ($rawCount === 0) {
                    continue;
                }

                $hasExpectedKey = array_key_exists('expected', $event);
                $expectedUnits = null;
                $expectedIsImplicit = false;
                if ($hasExpectedKey) {
                    if ($event['expected'] === null) {
                        $expectedUnits = null;
                    } else {
                        $expectedUnits = self::graphemes(
                            self::normalizeMetricText((string)$event['expected'], $strictQuotes, $codeMode)
                        );
                    }
                } else {
                    $expectedIsImplicit = true;
                }

                $insertCursor = array_key_exists('insertAt', $event) && $event['insertAt'] !== null
                    ? max(0, min(count($buffer), (int)$event['insertAt']))
                    : count($buffer);

                for ($uIdx = 0; $uIdx < $rawCount; $uIdx++) {
                    $unit = $rawUnits[$uIdx];
                    $cmpUnit = self::foldCase($unit, $caseSensitive);

                    $expectedCmp = null;
                    if (!$expectedIsImplicit) {
                        if ($expectedUnits === null) {
                            $expectedCmp = null;
                        } else {
                            $expUnit = $expectedUnits[$uIdx] ?? ($rawCount === 1 ? ($expectedUnits[0] ?? null) : null);
                            $expectedCmp = $expUnit !== null
                                ? self::foldCase($expUnit, $caseSensitive)
                                : ($presentedCmp[$insertCursor] ?? null);
                        }
                    } else {
                        $expectedCmp = $presentedCmp[$insertCursor] ?? null;
                    }

                    $bufferedExplicit = array_key_exists('buffered', $event) && $event['buffered'] !== null
                        ? (bool)$event['buffered']
                        : null;
                    $isStray = (($event['stray'] ?? false) === true)
                        || ($hasExpectedKey && $event['expected'] === null && $bufferedExplicit !== true);
                    $isCorrect = !$isStray && $expectedCmp !== null && $cmpUnit === $expectedCmp;

                    $charKeystrokes++;
                    if ($isStray) {
                        $strayKeystrokes++;
                    }
                    if ($isCorrect) {
                        $correctCharKeystrokes++;
                        $currentCombo++;
                        if ($currentCombo > $peakCombo) {
                            $peakCombo = $currentCombo;
                        }
                        $targetId = $event['targetId'] ?? null;
                        if (is_string($targetId) && $targetId !== '' && !array_key_exists($targetId, $firstCorrectByTarget)) {
                            $firstCorrectByTarget[$targetId] = $activeT;
                        }
                    } else {
                        $currentCombo = 0;
                    }

                    $charActiveTimestamps[] = $activeT;
                    $charRawTimestamps[] = $eventT;
                    $codeVal = $uIdx === 0 && isset($event['code']) && is_string($event['code']) && $event['code'] !== ''
                        ? $event['code']
                        : null;
                    $charCodes[] = $codeVal;

                    $shouldBuffer = $bufferedExplicit !== null
                        ? $bufferedExplicit
                        : (!$isStray && (!$rejectIncorrect || $isCorrect));
                    if ($shouldBuffer) {
                        $entry = ['char' => $unit, 'cmpChar' => $cmpUnit, 'correct' => $isCorrect];
                        if ($insertCursor === count($buffer)) {
                            $buffer[] = $entry;
                        } else {
                            array_splice($buffer, $insertCursor, 0, [$entry]);
                            for ($s = 0, $sn = count($submittedPositions); $s < $sn; $s++) {
                                if ($submittedPositions[$s] > $insertCursor) {
                                    $submittedPositions[$s]++;
                                }
                            }
                        }
                        $insertCursor++;
                    }
                }
            }
        }

        $hasExplicitTranscribed = array_key_exists('transcribedText', $input) && $input['transcribedText'] !== null;
        if ($hasExplicitTranscribed) {
            $transcribedRaw = self::graphemes(
                self::normalizeMetricText((string)$input['transcribedText'], $strictQuotes, $codeMode)
            );
        } else {
            $transcribedRaw = array_map(static fn(array $item): string => $item['char'], $buffer);
        }
        $transcribedCmp = array_map(static fn(string $u): string => self::foldCase($u, $caseSensitive), $transcribedRaw);

        // A target ended by a submit event (arcade) has no typed separator in the transcript.
        // Leave that untyped separator out of the presented side of the error distance as well,
        // or every clean word boundary would count as an uncorrected error. No credit is granted.
        $rateSubs = count($transcribedCmp) === count($buffer) ? $submittedPositions : [];
        $presentedForRates = $presentedCmp;
        if (count($rateSubs) > 0 && !$codeMode) {
            $typedWords = self::splitWords($transcribedCmp, $rateSubs);
            $presentedForRates = [];
            $word = 0;
            foreach ($presentedCmp as $unit) {
                if ($unit === ' ') {
                    $typed = $typedWords[$word++] ?? null;
                    if ($typed !== null && $typed['submitted']) {
                        continue;
                    }
                }
                $presentedForRates[] = $unit;
            }
        }
        $rates = self::soukoreffRates($presentedForRates, $transcribedCmp, $IF, $F, $charKeystrokes);
        $keystrokeAccuracy = $charKeystrokes === 0 ? null : ($correctCharKeystrokes / $charKeystrokes) * 100.0;
        $strayRate = $charKeystrokes === 0 ? null : ($strayKeystrokes / $charKeystrokes);

        $creditedWordChars = 0;
        $wordsCompleted = 0;
        $wordsMissed = 0;

        if (array_key_exists('arcadeTargets', $input) && is_array($input['arcadeTargets'])) {
            foreach ($input['arcadeTargets'] as $target) {
                if (($target['completed'] ?? false) === true) {
                    $wordsCompleted++;
                    $creditedWordChars += count(
                        self::graphemes(self::normalizeMetricText((string)($target['word'] ?? ''), $strictQuotes, $codeMode))
                    );
                } elseif (($target['missed'] ?? false) === true) {
                    $wordsMissed++;
                }
            }
        } elseif ($codeMode) {
            $pWords = self::splitWords($presentedCmp);
            $tWords = self::splitWords($transcribedCmp);
            $pairCount = min(count($pWords), count($tWords));
            for ($i = 0; $i < $pairCount; $i++) {
                $pw = $pWords[$i];
                $tw = $tWords[$i];
                $isLast = !$pw['hasTrailingSpace'];
                $exact = $pw['chars'] === $tw['chars'];
                if ($exact && ($tw['hasTrailingSpace'] || $isLast)) {
                    if (count($pw['chars']) > 0) {
                        $wordsCompleted++;
                    }
                    $creditedWordChars += count($pw['chars']) + (($pw['hasTrailingSpace'] && $tw['hasTrailingSpace']) ? 1 : 0);
                }
            }
            $nonEmptyTargetWords = count(array_filter($pWords, static fn(array $w): bool => count($w['chars']) > 0));
            $wordsMissed = max(0, $nonEmptyTargetWords - $wordsCompleted);
        } else {
            $pWords = self::splitWords($presentedCmp);
            $subs = count($transcribedCmp) === count($buffer) ? $submittedPositions : [];
            $tWords = self::splitWords($transcribedCmp, $subs);
            $pairCount = min(count($pWords), count($tWords));
            for ($i = 0; $i < $pairCount; $i++) {
                $pw = $pWords[$i];
                $tw = $tWords[$i];
                $isLast = !$pw['hasTrailingSpace'];
                $exact = count($pw['chars']) > 0 && $pw['chars'] === $tw['chars'];
                if ($exact && ($tw['hasTrailingSpace'] || $tw['submitted'] || $isLast)) {
                    $wordsCompleted++;
                    $sepCredit = ($pw['hasTrailingSpace'] && $tw['hasTrailingSpace']) ? 1 : 0;
                    $creditedWordChars += count($pw['chars']) + $sepCredit;
                }
            }
            $nonEmptyTargetWords = count(array_filter($pWords, static fn(array $w): bool => count($w['chars']) > 0));
            $wordsMissed = max(0, $nonEmptyTargetWords - $wordsCompleted);
        }

        $scalarPausedMs = count($pauses) > 0 ? 0.0 : max(0.0, (float)($input['pausedMs'] ?? 0.0));
        if ($scalarPausedMs > 0.0) {
            $compressed = self::compressScalarPause($charActiveTimestamps, $scalarPausedMs);
            $timelineActive = $compressed['adjusted'];
            $pausedGapIndices = $compressed['pausedGapIndices'];
        } else {
            $timelineActive = $charActiveTimestamps;
            $pausedGapIndices = [];
        }

        $activeDurationMs = 0.0;
        if (array_key_exists('explicitActiveDurationMs', $input) && $input['explicitActiveDurationMs'] !== null) {
            $activeDurationMs = max(0.0, (float)$input['explicitActiveDurationMs'] - $scalarPausedMs);
        } elseif (count($timelineActive) >= 2) {
            $activeDurationMs = max(0.0, $timelineActive[count($timelineActive) - 1] - $timelineActive[0]);
        }

        $relTimestamps = [];
        if (count($timelineActive) > 0) {
            $t0 = $timelineActive[0];
            foreach ($timelineActive as $tVal) {
                $relTimestamps[] = max(0.0, $tVal - $t0);
            }
        }

        $netWpm = self::computeWpmRate($creditedWordChars, $activeDurationMs, $minWpmDurationMs);
        $rawWpm = self::computeWpmRate($charKeystrokes, $activeDurationMs, $minWpmDurationMs);

        // Consistency
        $consistency = null;
        $fullSeconds = (int)floor($activeDurationMs / 1000.0);
        if ($fullSeconds >= 2 && count($relTimestamps) > 0) {
            $bucketCounts = array_fill(0, $fullSeconds, 0);
            $upperBound = $fullSeconds * 1000.0;
            foreach ($relTimestamps as $relT) {
                if ($relT >= 0.0 && $relT < $upperBound) {
                    $bucketCounts[(int)floor($relT / 1000.0)]++;
                }
            }
            $activeWpms = [];
            foreach ($bucketCounts as $cnt) {
                if ($cnt >= 1) {
                    $activeWpms[] = $cnt * 12.0;
                }
            }
            $consistency = self::computeSeriesConsistency($activeWpms);
        }

        // Burst WPM
        $burstWpm = null;
        $relCount = count($relTimestamps);
        if ($activeDurationMs >= self::BURST_WINDOW_MS && $relCount > 0) {
            $bestCount = 0;
            $maxGridStart = (int)floor(($activeDurationMs - self::BURST_WINDOW_MS) / 1000.0) * 1000;
            $left = 0;
            $right = 0;
            for ($start = 0; $start <= $maxGridStart; $start += 1000) {
                $end = $start + self::BURST_WINDOW_MS;
                while ($left < $relCount && $relTimestamps[$left] < $start) {
                    $left++;
                }
                while ($right < $relCount && $relTimestamps[$right] < $end) {
                    $right++;
                }
                $cnt = $right - $left;
                if ($cnt > $bestCount) {
                    $bestCount = $cnt;
                }
            }
            $trailStart = $activeDurationMs - self::BURST_WINDOW_MS;
            $trailCount = 0;
            for ($i = $relCount - 1; $i >= 0; $i--) {
                if ($relTimestamps[$i] <= $trailStart) {
                    break;
                }
                if ($relTimestamps[$i] <= $activeDurationMs) {
                    $trailCount++;
                }
            }
            if ($trailCount > $bestCount) {
                $bestCount = $trailCount;
            }
            $burstWpm = ($bestCount * 12000.0) / self::BURST_WINDOW_MS;
        }

        // Arcade median time-to-lock (ms)
        $medianTimeToLockMs = null;
        if (array_key_exists('arcadeTargets', $input) && is_array($input['arcadeTargets']) && count($input['arcadeTargets']) > 0) {
            $lockDelays = [];
            foreach ($input['arcadeTargets'] as $target) {
                $tid = (string)($target['id'] ?? '');
                if ($tid !== '' && array_key_exists($tid, $firstCorrectByTarget)) {
                    $firstHitT = $firstCorrectByTarget[$tid];
                    $spawnRaw = (float)($target['spawnedAt'] ?? 0.0);
                    $spawnActive = count($pauses) > 0 ? self::activeOffset($spawnRaw, $pauses) : $spawnRaw;
                    $lockDelays[] = max(0.0, $firstHitT - $spawnActive);
                }
            }
            $medianTimeToLockMs = self::computeMedian($lockDelays);
        }

        // Per-code median inter-keystroke latency (ms)
        $codeLatencies = [];
        for ($i = 1; $i < $relCount; $i++) {
            $code = $charCodes[$i];
            if ($code === null || $code === '') {
                continue;
            }
            if (isset($pausedGapIndices[$i])) {
                continue;
            }
            if (count($pauses) > 0 && self::crossesAnyPause($charRawTimestamps[$i - 1], $charRawTimestamps[$i], $pauses)) {
                continue;
            }
            $delta = $relTimestamps[$i] - $relTimestamps[$i - 1];
            if ($delta >= 0.0) {
                $codeLatencies[$code][] = $delta;
            }
        }
        ksort($codeLatencies, SORT_STRING);
        $perCodeMedianLatencyMs = [];
        foreach ($codeLatencies as $code => $deltas) {
            $med = self::computeMedian($deltas);
            if ($med !== null) {
                $perCodeMedianLatencyMs[$code] = $med;
            }
        }

        return [
            ...$rates,
            'keystrokeAccuracy' => $keystrokeAccuracy,
            'netWpm' => $netWpm,
            'rawWpm' => $rawWpm,
            'consistency' => $consistency,
            'burstWpm' => $burstWpm,
            'activeDurationMs' => $activeDurationMs,
            'charKeystrokes' => $charKeystrokes,
            'correctCharKeystrokes' => $correctCharKeystrokes,
            'creditedWordChars' => $creditedWordChars,
            'strayKeystrokes' => $strayKeystrokes,
            'strayRate' => $strayRate,
            'wordsCompleted' => $wordsCompleted,
            'wordsMissed' => $wordsMissed,
            'peakCombo' => $peakCombo,
            'medianTimeToLockMs' => $medianTimeToLockMs,
            'perCodeMedianLatencyMs' => $perCodeMedianLatencyMs,
        ];
    }
}

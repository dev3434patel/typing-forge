<?php
declare(strict_types=1);

namespace SparowType\Metrics;

require_once __DIR__ . '/Canonical.php';

/**
 * Server-side replay plausibility & anti-cheat analyzer (§5.6).
 * Never auto-bans; flags suspicious runs with `status: 'needs_review'`.
 */
final class Plausibility
{
    public const MIN_SUSTAINED_KEYS = 200;
    public const MIN_HUMAN_MEDIAN_IKI_MS = 35.0;
    public const MAX_WPM_CAP = 320.0;
    public const MIN_IKI_SAMPLES_FOR_VARIANCE = 20;
    public const FAST_TYPING_MEDIAN_IKI_MS = 250.0;
    public const MIN_IKI_STDEV_MS = 1.5;
    public const MIN_IKI_CV = 0.015;

    private static function crossesAnyPause(float $prevRawT, float $currRawT, array $pauses): bool
    {
        foreach ($pauses as $pause) {
            $start = (float)($pause['startMs'] ?? 0.0);
            $end = (float)($pause['endMs'] ?? 0.0);
            if ($start < $currRawT && $end >= $prevRawT && $end > $start) {
                return true;
            }
        }
        return false;
    }

    /** @param list<float> $values */
    private static function stdev(array $values): float
    {
        $n = count($values);
        if ($n < 2) {
            return 0.0;
        }
        $mean = array_sum($values) / $n;
        $sumSq = 0.0;
        foreach ($values as $v) {
            $d = $v - $mean;
            $sumSq += $d * $d;
        }
        return sqrt($sumSq / $n);
    }

    /**
     * Evaluate plausibility flags on a keystroke or session event log (§5.6).
     *
     * @return array{
     *   verified: bool,
     *   status: 'verified'|'needs_review',
     *   flags: list<array{code: string, reason: string}>
     * }
     */
    public static function evaluate(array $input): array
    {
        $flags = [];
        $events = is_array($input['events'] ?? null) ? $input['events'] : [];
        $pauses = is_array($input['pauseIntervals'] ?? null) ? $input['pauseIntervals'] : [];
        $ranked = (bool)($input['ranked'] ?? false);

        $nonMonotonic = false;
        $pasteDetected = false;
        $prevRawT = null;

        $individualActiveTs = [];
        $individualRawTs = [];
        $holdTimes = [];

        if (is_array($input['holdTimes'] ?? null)) {
            foreach ($input['holdTimes'] as $ht) {
                if ((is_int($ht) || is_float($ht)) && is_finite((float)$ht) && (float)$ht >= 0.0) {
                    $holdTimes[] = (float)$ht;
                }
            }
        }

        if (is_array($input['assistance'] ?? null)) {
            foreach ($input['assistance'] as $prov) {
                if ($prov === 'paste' || $prov === 'drop') {
                    $pasteDetected = true;
                }
            }
        }

        foreach ($events as $event) {
            if (!is_array($event)) {
                continue;
            }
            $hasT = array_key_exists('t', $event);
            $rawTimeField = $hasT ? $event['t'] : ($event['offsetMs'] ?? null);
            if (!(is_int($rawTimeField) || is_float($rawTimeField)) || !is_finite((float)$rawTimeField) || (float)$rawTimeField < 0.0) {
                $nonMonotonic = true;
                continue;
            }
            $rawT = (float)$rawTimeField;
            if ($prevRawT !== null && $rawT < $prevRawT) {
                $nonMonotonic = true;
            }
            $prevRawT = $rawT;

            $prov = $event['provenance'] ?? null;
            $kind = $event['kind'] ?? ($event['type'] ?? '');
            if (
                $prov === 'paste' ||
                $prov === 'drop' ||
                $kind === 'paste' ||
                ($kind === 'rejected' && (($event['reason'] ?? null) === 'paste'))
            ) {
                $pasteDetected = true;
            }

            if (array_key_exists('holdMs', $event) && (is_int($event['holdMs']) || is_float($event['holdMs']))) {
                $hm = (float)$event['holdMs'];
                if (is_finite($hm) && $hm >= 0.0) {
                    $holdTimes[] = $hm;
                }
            }

            // Collect individual keyboard character presses for IKI dynamics
            $isComposition = ($prov === 'composition')
                || (($event['source'] ?? null) === 'ime')
                || (isset($event['compositionId']) && is_string($event['compositionId']) && $event['compositionId'] !== '');
            $isAssist = in_array($prov, ['paste', 'drop', 'autocorrect', 'generated'], true);

            if ($kind === 'char') {
                $charText = (string)($event['char'] ?? '');
                $units = Canonical::graphemes($charText);
                if (!$isComposition && !$isAssist && count($units) === 1) {
                    $activeT = (!$nonMonotonic && count($pauses) > 0) ? Canonical::activeOffset($rawT, $pauses) : $rawT;
                    $individualActiveTs[] = $activeT;
                    $individualRawTs[] = $rawT;
                }
            } elseif (in_array($kind, ['insert', 'replace', 'reject'], true)) {
                $text = (string)($event['text'] ?? '');
                $units = Canonical::graphemes($text);
                if (!$isComposition && !$isAssist && count($units) === 1) {
                    $activeT = (!$nonMonotonic && count($pauses) > 0) ? Canonical::activeOffset($rawT, $pauses) : $rawT;
                    $individualActiveTs[] = $activeT;
                    $individualRawTs[] = $rawT;
                }
            }
        }

        if ($nonMonotonic) {
            $flags[] = [
                'code' => 'non_monotonic_timestamps',
                'reason' => 'Keystroke log contains non-monotonic, negative, or non-finite timestamps.',
            ];
        }

        if ($ranked && $pasteDetected) {
            $flags[] = [
                'code' => 'paste_in_ranked_run',
                'reason' => 'Paste or drop input event detected during a ranked run.',
            ];
        }

        // Check WPM cap (> 320 WPM)
        $netWpm = array_key_exists('netWpm', $input) && (is_int($input['netWpm']) || is_float($input['netWpm']))
            ? (float)$input['netWpm']
            : null;
        $wpm = array_key_exists('wpm', $input) && (is_int($input['wpm']) || is_float($input['wpm']))
            ? (float)$input['wpm']
            : null;
        $rawWpm = array_key_exists('rawWpm', $input) && (is_int($input['rawWpm']) || is_float($input['rawWpm']))
            ? (float)$input['rawWpm']
            : null;

        $effectiveWpm = $netWpm ?? $wpm ?? $rawWpm;
        if ($netWpm !== null && $wpm !== null) {
            $effectiveWpm = max($netWpm, $wpm);
        }
        if ($effectiveWpm !== null && is_finite($effectiveWpm) && $effectiveWpm > self::MAX_WPM_CAP) {
            $flags[] = [
                'code' => 'wpm_above_cap',
                'reason' => sprintf('Measured speed %.2f WPM exceeds the %.0f WPM plausibility cap.', $effectiveWpm, self::MAX_WPM_CAP),
            ];
        }

        // Compute inter-key intervals across monotonic individual presses
        if (!$nonMonotonic && count($individualActiveTs) >= 2) {
            $ikis = [];
            for ($i = 1, $n = count($individualActiveTs); $i < $n; $i++) {
                if (count($pauses) > 0 && self::crossesAnyPause($individualRawTs[$i - 1], $individualRawTs[$i], $pauses)) {
                    continue;
                }
                $delta = $individualActiveTs[$i] - $individualActiveTs[$i - 1];
                if ($delta >= 0.0) {
                    $ikis[] = $delta;
                }
            }

            // 1) Sustained median IKI < 35 ms over >= 200 keys (>= 199 intervals)
            $keyCount = count($individualActiveTs);
            $intervalWindow = self::MIN_SUSTAINED_KEYS - 1;
            if ($keyCount >= self::MIN_SUSTAINED_KEYS && count($ikis) >= $intervalWindow) {
                $minWindowMedian = Canonical::computeMedian($ikis);
                $ikiCount = count($ikis);
                if ($minWindowMedian !== null && $minWindowMedian >= self::MIN_HUMAN_MEDIAN_IKI_MS && $ikiCount > $intervalWindow) {
                    $step = max(1, intdiv($ikiCount - $intervalWindow, 20));
                    for ($offset = 0; $offset + $intervalWindow <= $ikiCount; $offset += $step) {
                        $winMed = Canonical::computeMedian(array_slice($ikis, $offset, $intervalWindow));
                        if ($winMed !== null && $winMed < $minWindowMedian) {
                            $minWindowMedian = $winMed;
                        }
                    }
                    $tailMed = Canonical::computeMedian(array_slice($ikis, $ikiCount - $intervalWindow, $intervalWindow));
                    if ($tailMed !== null && $tailMed < $minWindowMedian) {
                        $minWindowMedian = $tailMed;
                    }
                }
                if ($minWindowMedian !== null && $minWindowMedian < self::MIN_HUMAN_MEDIAN_IKI_MS) {
                    $flags[] = [
                        'code' => 'sustained_subhuman_iki',
                        'reason' => sprintf(
                            'Sustained median inter-key interval %.2f ms is below %.1f ms human floor across >= %d keys.',
                            $minWindowMedian,
                            self::MIN_HUMAN_MEDIAN_IKI_MS,
                            self::MIN_SUSTAINED_KEYS
                        ),
                    ];
                }
            }

            // 2) Implausibly low IKI variance for speed
            if (count($ikis) >= self::MIN_IKI_SAMPLES_FOR_VARIANCE) {
                $medianIki = Canonical::computeMedian($ikis);
                if ($medianIki !== null && $medianIki <= self::FAST_TYPING_MEDIAN_IKI_MS) {
                    $meanIki = array_sum($ikis) / count($ikis);
                    $stdevIki = self::stdev($ikis);
                    $cvIki = $meanIki > 0.0 ? ($stdevIki / $meanIki) : 0.0;
                    if ($stdevIki < self::MIN_IKI_STDEV_MS || $cvIki < self::MIN_IKI_CV) {
                        $flags[] = [
                            'code' => 'implausibly_low_iki_variance',
                            'reason' => sprintf(
                                'Inter-key interval dispersion (stdev %.2f ms, CV %.4f at median %.2f ms) is implausibly low.',
                                $stdevIki,
                                $cvIki,
                                $medianIki
                            ),
                        ];
                    }
                }
            }
        }

        // 3) Zero hold-time variation when hold times exist
        if (count($holdTimes) >= 2) {
            $holdStdev = self::stdev($holdTimes);
            if ($holdStdev < 1e-6) {
                $flags[] = [
                    'code' => 'zero_hold_time_variation',
                    'reason' => sprintf(
                        'Logged key hold durations (%d samples) have zero variation (stdev %.4f ms).',
                        count($holdTimes),
                        $holdStdev
                    ),
                ];
            }
        }

        $verified = count($flags) === 0;
        return [
            'verified' => $verified,
            'status' => $verified ? 'verified' : 'needs_review',
            'flags' => $flags,
        ];
    }

    /**
     * Convenience entry point for `SessionValidator` candidates & replays.
     *
     * @return array{
     *   verified: bool,
     *   status: 'verified'|'needs_review',
     *   flags: list<array{code: string, reason: string}>
     * }
     */
    public static function evaluateSessionCandidate(array $candidate, ?array $replay = null, ?bool $ranked = null): array
    {
        $config = is_array($candidate['configuration'] ?? null) ? $candidate['configuration'] : [];
        $isRanked = $ranked ?? (
            (($config['mode'] ?? null) === 'race') ||
            (isset($config['challengeId']) && is_string($config['challengeId']) && !str_starts_with($config['challengeId'], 'local-bot:'))
        );
        $metrics = is_array($replay['metrics'] ?? null)
            ? $replay['metrics']
            : (is_array($candidate['metrics'] ?? null) ? $candidate['metrics'] : []);

        return self::evaluate([
            'events' => is_array($candidate['events'] ?? null) ? $candidate['events'] : [],
            'pauseIntervals' => is_array($candidate['pauseIntervals'] ?? null) ? $candidate['pauseIntervals'] : [],
            'assistance' => is_array($candidate['assistance'] ?? null) ? $candidate['assistance'] : [],
            'holdTimes' => is_array($candidate['holdTimes'] ?? null) ? $candidate['holdTimes'] : [],
            'wpm' => $metrics['wpm'] ?? null,
            'rawWpm' => $metrics['rawWpm'] ?? null,
            'ranked' => $isRanked,
        ]);
    }

    /**
     * Unified assessment entry point accepting either a full session candidate or a raw event/metric input map.
     *
     * @return array{
     *   verified: bool,
     *   status: 'verified'|'needs_review',
     *   flags: list<array{code: string, reason: string}>
     * }
     */
    public static function assess(array $candidateOrInput, ?array $replay = null, ?bool $ranked = null): array
    {
        if (isset($candidateOrInput['schemaVersion']) || isset($candidateOrInput['configuration'])) {
            return self::evaluateSessionCandidate($candidateOrInput, $replay, $ranked);
        }
        $input = $candidateOrInput;
        if ($ranked !== null && !array_key_exists('ranked', $input)) {
            $input['ranked'] = $ranked;
        }
        return self::evaluate($input);
    }
}

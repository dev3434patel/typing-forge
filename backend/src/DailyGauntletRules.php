<?php
declare(strict_types=1);
namespace SparowType;

/**
 * Online Daily Gauntlet: the server issues one word list per UTC day and replays
 * every ranked submission against it. Pure rules, no database access.
 */
final class DailyGauntletRules
{
    public const VERSION = 'daily-gauntlet-v1';
    public const STAGE_SIZES = ['accuracy' => 18, 'speed' => 22, 'survival' => 24];
    public const MIN_ACCURACY = 90.0;
    private const MAX_ELAPSED_MS = 900000;

    /** @var list<string>|null */
    private static ?array $words = null;

    /** @return list<string> */
    public static function words(): array
    {
        if (self::$words === null) {
            $raw = file_get_contents(dirname(__DIR__) . '/resources/daily-gauntlet-words-v1.json');
            $decoded = is_string($raw) ? json_decode($raw, true, 8, JSON_THROW_ON_ERROR) : null;
            $words = is_array($decoded['words'] ?? null) ? $decoded['words'] : [];
            if (count($words) < 40) throw new \RuntimeException('Daily Gauntlet word list is missing.');
            self::$words = array_values($words);
        }
        return self::$words;
    }

    public static function assertDate(mixed $date): string
    {
        if (!is_string($date) || !preg_match('/^\d{4}-\d{2}-\d{2}$/D', $date)) {
            throw new ApiException(422, 'daily-date', 'Use a UTC calendar date like 2026-12-08.');
        }
        $parsed = \DateTimeImmutable::createFromFormat('!Y-m-d', $date, new \DateTimeZone('UTC'));
        if (!$parsed || $parsed->format('Y-m-d') !== $date) {
            throw new ApiException(422, 'daily-date', 'Use a real UTC calendar date.');
        }
        return $date;
    }

    /**
     * Deterministic for a date and secret; unpredictable without the secret.
     * @return array{utcDate:string,version:string,seed:string,text:string,stageBoundaries:list<int>}
     */
    public static function challenge(string $date, string $secret): array
    {
        $date = self::assertDate($date);
        $seed = hash_hmac('sha256', self::VERSION . ':' . $date, $secret !== '' ? $secret : 'sparowtype-local-development');
        $all = self::words();
        $pools = [
            'accuracy' => array_values(array_filter($all, static fn(string $w): bool => mb_strlen($w) >= 5)),
            'speed' => array_values(array_filter($all, static fn(string $w): bool => mb_strlen($w) <= 4)),
            'survival' => $all,
        ];
        $counter = 0;
        $next = static function (int $bound) use ($seed, &$counter): int {
            // Rejection sampling over 32-bit HMAC-chained draws keeps the choice unbiased.
            $limit = intdiv(0xFFFFFFFF, $bound) * $bound;
            do {
                $value = unpack('N', substr(hash('sha256', $seed . ':' . $counter++, true), 0, 4))[1];
            } while ($value >= $limit);
            return $value % $bound;
        };
        $words = [];
        $boundaries = [];
        foreach (self::STAGE_SIZES as $stage => $size) {
            $pool = $pools[$stage];
            for ($i = 0; $i < $size; $i++) {
                do {
                    $word = $pool[$next(count($pool))];
                } while (in_array($word, array_slice($words, -3), true));
                $words[] = $word;
            }
            $boundaries[] = count($words);
        }
        return ['utcDate' => $date, 'version' => self::VERSION, 'seed' => $seed, 'text' => implode(' ', $words), 'stageBoundaries' => $boundaries];
    }

    /**
     * Replays a finished Daily Gauntlet session against the issued words.
     * @return array{metrics:array,completedWords:int,score:int,elapsedMs:float|int,plausibility:array}
     */
    public static function verify(SessionValidator $validator, array $challenge, mixed $candidate): array
    {
        if (!is_array($candidate)) throw new ApiException(422, 'daily-evidence', 'Send the finished run as canonical session evidence.');
        $config = $candidate['configuration'] ?? null;
        if (!is_array($config)) throw new ApiException(422, 'daily-evidence', 'The run configuration is missing.');
        if (($config['mode'] ?? null) !== 'zen' || ($config['scoringPolicy'] ?? null) !== 'prose' || ($config['initialTarget'] ?? null) !== ''
            || ($config['correctionPolicy'] ?? null) !== 'current-word' || !is_bool($config['rejectIncorrect'] ?? null)
            || (($config['settings']['arcadeGame'] ?? null) !== 'daily-gauntlet')) {
            throw new ApiException(422, 'daily-configuration', 'Only an unmodified Daily Gauntlet run can be ranked.');
        }
        if (($candidate['status'] ?? null) !== 'finished') throw new ApiException(422, 'daily-unfinished', 'Finish the run before submitting it.');
        foreach (['events' => 20000, 'issuedTargetSegments' => 200, 'pauseIntervals' => 200] as $key => $limit) {
            if (!is_array($candidate[$key] ?? null) || !array_is_list($candidate[$key]) || count($candidate[$key]) > $limit) {
                throw new ApiException(422, 'daily-evidence', 'Invalid or excessive ' . $key . '.');
            }
        }
        $elapsed = $candidate['elapsedMs'] ?? null;
        if (!is_int($elapsed) && !is_float($elapsed) || !is_finite((float) $elapsed) || $elapsed < 2000 || $elapsed > self::MAX_ELAPSED_MS) {
            throw new ApiException(422, 'daily-duration', 'A ranked run lasts between 2 seconds and 15 minutes.');
        }
        $issued = explode(' ', $challenge['text']);
        $segments = $candidate['issuedTargetSegments'];
        if (count($segments) === 0 || count($segments) > count($issued)) throw new ApiException(422, 'daily-words', 'The run does not match today’s words.');
        $last = -1;
        foreach ($segments as $index => $segment) {
            $text = is_array($segment) ? ($segment['text'] ?? null) : null;
            $offset = is_array($segment) ? ($segment['offsetMs'] ?? null) : null;
            if ($text !== $issued[$index] . ' ' || (!is_int($offset) && !is_float($offset)) || $offset < $last) {
                throw new ApiException(422, 'daily-words', 'The run does not match today’s words, in order.');
            }
            $last = $offset;
        }
        // The board ranks typing only: pasted, dropped, autocorrected or generated input is not eligible.
        foreach ($candidate['events'] as $event) {
            if (is_array($event) && in_array($event['provenance'] ?? null, ['paste', 'drop', 'autocorrect', 'generated'], true)) {
                throw new ApiException(422, 'daily-assisted', 'Ranked Daily runs must be typed: pasted, autocorrected or generated input is not ranked.');
            }
        }
        $replay = $validator->replay($config, $candidate['events'], $elapsed, [
            'issuedTargetSegments' => $segments,
            'pauseIntervals' => $candidate['pauseIntervals'],
            'finiteFinal' => false,
            'includeTimeSeries' => false,
        ]);
        $metrics = $replay['metrics'];
        if (($metrics['inputAccuracy'] ?? null) === null || ($metrics['wpm'] ?? null) === null) {
            throw new ApiException(422, 'daily-no-input', 'A ranked run needs measured typing.');
        }
        $completed = self::completedWords($replay['finalText'] ?? '', $issued);
        $plausibility = $validator->assessPlausibility($candidate, $replay, true);
        return [
            'metrics' => $metrics,
            'completedWords' => $completed,
            'score' => self::score((float) $metrics['wpm'], (float) $metrics['inputAccuracy'], $completed),
            'elapsedMs' => $elapsed,
            'plausibility' => $plausibility,
        ];
    }

    /** Words typed exactly, in issue order (arcade targets are delimited by submissions, not spaces). */
    public static function completedWords(string $finalText, array $issued): int
    {
        $typed = $finalText;
        $count = 0;
        foreach ($issued as $word) {
            if (!str_starts_with($typed, $word)) break;
            $typed = substr($typed, strlen($word));
            $count++;
        }
        return $count;
    }

    /** Published formula: Net WPM, weighted by accuracy squared, plus 5 per completed word. */
    public static function score(float $wpm, float $accuracy, int $completedWords): int
    {
        $accuracy = max(0.0, min(100.0, $accuracy));
        return (int) round($wpm * ($accuracy / 100) ** 2 * 10 + $completedWords * 5);
    }
}

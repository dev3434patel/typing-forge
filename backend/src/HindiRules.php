<?php
declare(strict_types=1);
namespace SparowType;

/**
 * Pure validation for the Hindi typing test: certificate eligibility, certificate summaries,
 * leaderboard plausibility and certificate identifiers. No database access.
 *
 * certificateEligibility() mirrors src/domain/indic/certificate-rules.ts exactly; both read
 * backend/tests/fixtures/hindi-eligibility.json in their parity tests.
 */
final class HindiRules
{
    public const DEFAULT_CERTIFICATE_THRESHOLDS = [
        'min_duration_seconds' => 600,
        'min_net_wpm' => 25,
        'min_accuracy' => 90,
    ];

    public const LEADERBOARD_MIN_CORRECT_WORDS = 100;
    public const LEADERBOARD_MIN_ACCURACY = 90;
    public const LEADERBOARD_MAX_NET_WPM = 200;
    public const LEADERBOARD_MIN_MEDIAN_INTERKEY_MS = 30;
    public const LEADERBOARD_MIN_INTERKEY_MS = 8;

    /** Crockford base32: digits and capitals without I, L, O and U. */
    private const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
    private const CERTIFICATE_ID_PATTERN = '/^[0-9A-HJKMNP-TV-Z]{20}$/D';
    private const MAX_WPM = 250;
    private const MAX_WORDS = 15000;
    private const MAX_KDPH = 60000;
    private const MIN_DURATION_SECONDS = 60;
    private const MAX_DURATION_SECONDS = 3600;
    private const TAKEN_AT_MAX_AGE_MS = 24 * 60 * 60 * 1000;
    private const TAKEN_AT_MAX_FUTURE_MS = 5 * 60 * 1000;

    /**
     * Whether a finished test may receive a certificate. Missing or non-numeric metrics never qualify.
     * Thresholds come from $config['hindi_certificate'] when they are finite, non-negative numbers.
     *
     * @return array{ok: bool, reasons: list<string>}
     */
    public static function certificateEligibility(array $summary, array $config): array
    {
        $thresholds = self::certificateThresholds($config);
        $reasons = [];
        if (!self::atLeast($summary['duration_seconds'] ?? null, $thresholds['min_duration_seconds'])) {
            $reasons[] = 'duration-too-short';
        }
        if (!self::atLeast($summary['net_wpm'] ?? null, $thresholds['min_net_wpm'])) {
            $reasons[] = 'net-wpm-too-low';
        }
        if (!self::atLeast($summary['accuracy'] ?? null, $thresholds['min_accuracy'])) {
            $reasons[] = 'accuracy-too-low';
        }
        return ['ok' => $reasons === [], 'reasons' => $reasons];
    }

    /** @return array{min_duration_seconds: int|float, min_net_wpm: int|float, min_accuracy: int|float} */
    public static function certificateThresholds(array $config): array
    {
        $overrides = is_array($config['hindi_certificate'] ?? null) ? $config['hindi_certificate'] : [];
        $thresholds = self::DEFAULT_CERTIFICATE_THRESHOLDS;
        foreach (array_keys($thresholds) as $key) {
            $value = $overrides[$key] ?? null;
            if (self::isNumber($value) && $value >= 0) $thresholds[$key] = $value;
        }
        return $thresholds;
    }

    /**
     * Validate a certificate request. Returns only the columns that are stored; extra keys are ignored.
     * taken_at is returned as a UTC MySQL DATETIME(3) string.
     */
    public static function validateSummary(array $body, ?int $nowMs = null): array
    {
        $grossWpm = self::number($body, 'gross_wpm', 0, self::MAX_WPM);
        $netWpm = self::number($body, 'net_wpm', 0, self::MAX_WPM);
        if ($netWpm > $grossWpm + 0.01) {
            throw new ApiException(422, 'hindi-net-wpm', 'Net WPM cannot be higher than gross WPM.');
        }
        return [
            'holder_name' => self::holderName($body['holder_name'] ?? null),
            'preset_id' => self::slug($body, 'preset_id', 48, 'hindi-preset'),
            'layout_id' => self::slug($body, 'layout_id', 32, 'hindi-layout'),
            'passage_id' => self::slug($body, 'passage_id', 32, 'hindi-passage'),
            'duration_seconds' => self::duration($body),
            'gross_wpm' => $grossWpm,
            'net_wpm' => $netWpm,
            'accuracy' => self::number($body, 'accuracy', 0, 100),
            'error_percent' => self::number($body, 'error_percent', 0, 100),
            'kdph' => self::integer($body, 'kdph', 0, self::MAX_KDPH),
            'full_mistakes' => self::integer($body, 'full_mistakes', 0, self::MAX_WORDS),
            'half_mistakes' => self::integer($body, 'half_mistakes', 0, self::MAX_WORDS),
            'typed_words' => self::integer($body, 'typed_words', 0, self::MAX_WORDS),
            'taken_at' => self::takenAt($body['taken_at'] ?? null, $nowMs ?? self::nowMs()),
        ];
    }

    /**
     * Validate a leaderboard submission and apply the ranking rules (no paste, no focus loss,
     * humanly possible keystroke timing, enough correct words, enough accuracy).
     */
    public static function leaderboardEntry(array $body): array
    {
        $grossWpm = self::number($body, 'gross_wpm', 0, self::MAX_WPM);
        $netWpm = self::number($body, 'net_wpm', 0, self::MAX_WPM);
        if ($netWpm > $grossWpm + 0.01) {
            throw new ApiException(422, 'hindi-net-wpm', 'Net WPM cannot be higher than gross WPM.');
        }
        $entry = [
            'preset_id' => self::slug($body, 'preset_id', 48, 'hindi-preset'),
            'layout_id' => self::slug($body, 'layout_id', 32, 'hindi-layout'),
            'net_wpm' => $netWpm,
            'gross_wpm' => $grossWpm,
            'accuracy' => self::number($body, 'accuracy', 0, 100),
            'correct_words' => self::integer($body, 'correct_words', 0, self::MAX_WORDS),
            'duration_seconds' => self::duration($body),
        ];
        $pasteEvents = self::integer($body, 'paste_events', 0, 100000);
        $focusLost = $body['focus_lost'] ?? null;
        if (!is_bool($focusLost)) throw new ApiException(422, 'hindi-metric', 'focus_lost must be true or false.');
        $medianMs = self::number($body, 'median_interkey_ms', 0, 60000);
        $minMs = self::number($body, 'min_interkey_ms', 0, 60000);
        if ($minMs > $medianMs) {
            throw new ApiException(422, 'hindi-metric', 'min_interkey_ms cannot exceed median_interkey_ms.');
        }

        if ($pasteEvents !== 0) self::ineligible('Runs with pasted text cannot be ranked.');
        if ($focusLost) self::ineligible('Runs where the test window lost focus cannot be ranked.');
        $impossible = $medianMs < self::LEADERBOARD_MIN_MEDIAN_INTERKEY_MS
            || $minMs < self::LEADERBOARD_MIN_INTERKEY_MS
            || $netWpm > self::LEADERBOARD_MAX_NET_WPM;
        if ($impossible) self::ineligible('Impossible keystroke timing: this run cannot be ranked.');
        if ($entry['correct_words'] < self::LEADERBOARD_MIN_CORRECT_WORDS) {
            self::ineligible('Type at least '.self::LEADERBOARD_MIN_CORRECT_WORDS.' correct words to be ranked.');
        }
        if ($entry['accuracy'] < self::LEADERBOARD_MIN_ACCURACY) {
            self::ineligible('Reach at least '.self::LEADERBOARD_MIN_ACCURACY.'% accuracy to be ranked.');
        }
        return $entry;
    }

    /** ISO week start (Monday, UTC) as Y-m-d for a Unix timestamp in seconds. */
    public static function weekStart(int $unixSeconds): string
    {
        $dayOfWeek = (int) gmdate('N', $unixSeconds);
        return gmdate('Y-m-d', $unixSeconds - ($dayOfWeek - 1) * 86400);
    }

    /** 100 random bits as 20 Crockford base32 characters. */
    public static function newCertificateId(): string
    {
        $bits = '';
        foreach (str_split(random_bytes(13)) as $byte) {
            $bits .= str_pad(decbin(ord($byte)), 8, '0', STR_PAD_LEFT);
        }
        $id = '';
        for ($offset = 0; $offset < 100; $offset += 5) {
            $id .= self::CROCKFORD[bindec(substr($bits, $offset, 5))];
        }
        return $id;
    }

    public static function isCertificateId(string $id): bool
    {
        return preg_match(self::CERTIFICATE_ID_PATTERN, $id) === 1;
    }

    /** Accept ids typed by hand: lower case, hyphens, and Crockford's O/I/L look-alikes. */
    public static function normalizeCertificateId(string $id): ?string
    {
        if (strlen($id) > 40) return null;
        $normalized = strtr(strtoupper(str_replace('-', '', $id)), 'OIL', '011');
        return self::isCertificateId($normalized) ? $normalized : null;
    }

    private static function holderName(mixed $value): string
    {
        $message = 'Enter the name for the certificate: 1–80 letters, spaces, dots, hyphens or apostrophes.';
        if (!is_string($value) || strlen($value) > 400) throw new ApiException(422, 'hindi-holder-name', $message);
        if (class_exists(\Normalizer::class)) {
            $normalized = \Normalizer::normalize($value, \Normalizer::FORM_C);
            if (!is_string($normalized)) throw new ApiException(422, 'hindi-holder-name', $message);
            $value = $normalized;
        }
        $name = preg_replace('/ {2,}/', ' ', trim($value, ' '));
        // Letters and combining marks in any script, ZWNJ/ZWJ for Indic conjuncts, and . - ' ’ and space.
        $allowed = '/^[\p{L}\p{M}\x{200C}\x{200D} .\'\x{2019}-]+$/uD';
        $valid = is_string($name)
            && preg_match($allowed, $name) === 1
            && preg_match('/\p{L}/u', $name) === 1
            && mb_strlen($name, 'UTF-8') <= 80;
        if (!$valid) throw new ApiException(422, 'hindi-holder-name', $message);
        return $name;
    }

    private static function slug(array $body, string $key, int $maxLength, string $code): string
    {
        $value = $body[$key] ?? null;
        if (!is_string($value) || preg_match('/^[a-z0-9-]{1,'.$maxLength.'}$/D', $value) !== 1) {
            $message = $key.' must be 1–'.$maxLength.' lowercase letters, digits or hyphens.';
            throw new ApiException(422, $code, $message);
        }
        return $value;
    }

    private static function duration(array $body): int
    {
        $value = $body['duration_seconds'] ?? null;
        if (!is_int($value) || $value < self::MIN_DURATION_SECONDS || $value > self::MAX_DURATION_SECONDS) {
            throw new ApiException(422, 'hindi-duration', 'duration_seconds must be a whole number from 60 to 3600.');
        }
        return $value;
    }

    private static function number(array $body, string $key, float $min, float $max): float
    {
        $value = $body[$key] ?? null;
        if (!self::isNumber($value) || $value < $min || $value > $max) {
            throw new ApiException(422, 'hindi-metric', $key.' must be a number from '.$min.' to '.$max.'.');
        }
        return (float) $value;
    }

    private static function integer(array $body, string $key, int $min, int $max): int
    {
        $value = $body[$key] ?? null;
        if (!is_int($value) || $value < $min || $value > $max) {
            throw new ApiException(422, 'hindi-metric', $key.' must be a whole number from '.$min.' to '.$max.'.');
        }
        return $value;
    }

    private static function takenAt(mixed $value, int $nowMs): string
    {
        $message = 'taken_at must be an ISO-8601 time from the last 24 hours.';
        $pattern = '/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/D';
        if (!is_string($value) || preg_match($pattern, $value, $parts) !== 1) {
            throw new ApiException(422, 'hindi-taken-at', $message);
        }
        $validClock = (int) $parts[4] < 24 && (int) $parts[5] < 60 && (int) $parts[6] < 60;
        if (!checkdate((int) $parts[2], (int) $parts[3], (int) $parts[1]) || !$validClock) {
            throw new ApiException(422, 'hindi-taken-at', $message);
        }
        try {
            $moment = (new \DateTimeImmutable($value))->setTimezone(new \DateTimeZone('UTC'));
        } catch (\Exception) {
            throw new ApiException(422, 'hindi-taken-at', $message);
        }
        $takenMs = (int) $moment->format('U') * 1000 + (int) $moment->format('v');
        if ($takenMs < $nowMs - self::TAKEN_AT_MAX_AGE_MS || $takenMs > $nowMs + self::TAKEN_AT_MAX_FUTURE_MS) {
            throw new ApiException(422, 'hindi-taken-at', $message);
        }
        return $moment->format('Y-m-d H:i:s.v');
    }

    private static function ineligible(string $message): never
    {
        throw new ApiException(422, 'leaderboard-ineligible', $message);
    }

    private static function atLeast(mixed $value, int|float $minimum): bool
    {
        return self::isNumber($value) && $value >= $minimum;
    }

    private static function isNumber(mixed $value): bool
    {
        return is_int($value) || (is_float($value) && is_finite($value));
    }

    private static function nowMs(): int
    {
        return (int) floor(microtime(true) * 1000);
    }
}

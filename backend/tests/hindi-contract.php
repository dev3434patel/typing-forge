<?php
declare(strict_types=1);

// Pure contract for HindiRules: certificate eligibility (shared fixture with the TypeScript rules),
// summary validation, leaderboard plausibility and certificate ids. No database is needed.
spl_autoload_register(static function (string $class): void {
    $prefix = 'SparowType\\';
    if (!str_starts_with($class, $prefix)) return;
    $name = substr($class, strlen($prefix));
    if (preg_match('/^[A-Za-z][A-Za-z0-9]*$/D', $name)) require_once dirname(__DIR__).'/src/'.$name.'.php';
});

use SparowType\ApiException;
use SparowType\HindiRules;

$failures = [];
$checks = 0;

function check(bool $condition, string $label): void
{
    global $failures, $checks;
    $checks++;
    if (!$condition) $failures[] = $label;
}

/** Run $fn and return [errorCode, message] of the ApiException, or null when it did not throw. */
function rejection(callable $fn): ?array
{
    try {
        $fn();
        return null;
    } catch (ApiException $error) {
        return [$error->errorCode, $error->getMessage(), $error->status];
    }
}

// --- Certificate eligibility: shared fixture --------------------------------------------------------
$fixturePath = __DIR__.'/fixtures/hindi-eligibility.json';
$fixture = json_decode((string) file_get_contents($fixturePath), true, 512, JSON_THROW_ON_ERROR);
check($fixture['defaults'] === HindiRules::DEFAULT_CERTIFICATE_THRESHOLDS, 'fixture defaults match PHP defaults');
foreach ($fixture['cases'] as $case) {
    $actual = HindiRules::certificateEligibility($case['summary'], $case['config'] ?? []);
    check($actual === $case['expected'], 'eligibility: '.$case['name'].' got '.json_encode($actual));
}

// --- Summary validation ------------------------------------------------------------------------------
$nowMs = 1_766_400_000_000; // 2025-12-22T10:40:00Z, fixed so the 24-hour window is deterministic.
$iso = static fn (int $ms): string => gmdate('Y-m-d\TH:i:s', intdiv($ms, 1000)).sprintf('.%03dZ', $ms % 1000);
$valid = [
    'holder_name' => '  राहुल   कुमार  ',
    'preset_id' => 'ssc-chsl-hindi',
    'layout_id' => 'inscript-hindi',
    'passage_id' => 'hi-42',
    'duration_seconds' => 600,
    'gross_wpm' => 34.5,
    'net_wpm' => 31.2,
    'accuracy' => 94.1,
    'error_percent' => 5.9,
    'kdph' => 10350,
    'full_mistakes' => 6,
    'half_mistakes' => 3,
    'typed_words' => 345,
    'taken_at' => $iso($nowMs - 60_000),
    'keystrokes' => ['never', 'stored'],
];
$summary = HindiRules::validateSummary($valid, $nowMs);
check($summary['holder_name'] === 'राहुल कुमार', 'holder name trimmed and inner spaces collapsed');
check($summary['taken_at'] === gmdate('Y-m-d H:i:s', intdiv($nowMs - 60_000, 1000)).'.000', 'taken_at to UTC');
check(!array_key_exists('keystrokes', $summary), 'unknown keys are dropped');
check(count($summary) === 14, 'only stored columns are returned');
check(is_float($summary['gross_wpm']) && is_int($summary['kdph']), 'numbers keep their types');

$accepted = [
    'latin name with dot, hyphen and apostrophe' => ['holder_name' => "Dr. Anne-Marie O'Neil"],
    'devanagari conjunct with ZWJ' => ['holder_name' => "क्\u{200D}ष"],
    'gujarati name' => ['holder_name' => 'પ્રિયા પટેલ'],
    'eighty characters' => ['holder_name' => str_repeat('अ', 80)],
    'offset timestamp' => ['taken_at' => gmdate('Y-m-d\TH:i:s', intdiv($nowMs, 1000) + 19800).'+05:30'],
    'four minutes in the future' => ['taken_at' => $iso($nowMs + 240_000)],
    'net equals gross plus rounding' => ['gross_wpm' => 30.0, 'net_wpm' => 30.009],
    'duration bounds' => ['duration_seconds' => 3600],
    'zero metrics' => ['net_wpm' => 0, 'gross_wpm' => 0, 'accuracy' => 0, 'kdph' => 0, 'typed_words' => 0],
];
foreach ($accepted as $label => $patch) {
    check(rejection(static fn () => HindiRules::validateSummary(array_merge($valid, $patch), $nowMs)) === null,
        'summary accepts '.$label);
}

$rejected = [
    'empty name' => [['holder_name' => '   '], 'hindi-holder-name'],
    'name of punctuation only' => [['holder_name' => '.-'], 'hindi-holder-name'],
    'eighty-one characters' => [['holder_name' => str_repeat('a', 81)], 'hindi-holder-name'],
    'control character' => [['holder_name' => "Ravi\u{0007}"], 'hindi-holder-name'],
    'newline' => [['holder_name' => "Ravi\nKumar"], 'hindi-holder-name'],
    'digits' => [['holder_name' => 'Ravi 2'], 'hindi-holder-name'],
    'markup' => [['holder_name' => '<b>Ravi</b>'], 'hindi-holder-name'],
    'invalid utf-8' => [['holder_name' => "Ravi\xC3\x28"], 'hindi-holder-name'],
    'name not a string' => [['holder_name' => 42], 'hindi-holder-name'],
    'upper-case preset' => [['preset_id' => 'SSC'], 'hindi-preset'],
    'preset too long' => [['preset_id' => str_repeat('a', 49)], 'hindi-preset'],
    'layout with slash' => [['layout_id' => 'a/b'], 'hindi-layout'],
    'missing passage' => [['passage_id' => null], 'hindi-passage'],
    'passage too long' => [['passage_id' => str_repeat('p', 33)], 'hindi-passage'],
    'duration too short' => [['duration_seconds' => 59], 'hindi-duration'],
    'duration too long' => [['duration_seconds' => 3601], 'hindi-duration'],
    'fractional duration' => [['duration_seconds' => 600.5], 'hindi-duration'],
    'string duration' => [['duration_seconds' => '600'], 'hindi-duration'],
    'wpm above 250' => [['gross_wpm' => 250.5], 'hindi-metric'],
    'negative wpm' => [['net_wpm' => -1], 'hindi-metric'],
    'boolean wpm' => [['net_wpm' => true], 'hindi-metric'],
    'accuracy above 100' => [['accuracy' => 100.01], 'hindi-metric'],
    'error above 100' => [['error_percent' => 101], 'hindi-metric'],
    'kdph above 60000' => [['kdph' => 60001], 'hindi-metric'],
    'negative mistakes' => [['full_mistakes' => -1], 'hindi-metric'],
    'fractional words' => [['typed_words' => 1.5], 'hindi-metric'],
    'net above gross' => [['gross_wpm' => 30.0, 'net_wpm' => 30.02], 'hindi-net-wpm'],
    'taken over 24 hours ago' => [['taken_at' => $iso($nowMs - 86_400_001)], 'hindi-taken-at'],
    'taken over 5 minutes ahead' => [['taken_at' => $iso($nowMs + 300_001)], 'hindi-taken-at'],
    'impossible date' => [['taken_at' => '2025-02-30T10:00:00Z'], 'hindi-taken-at'],
    'no timezone' => [['taken_at' => gmdate('Y-m-d\TH:i:s', intdiv($nowMs, 1000))], 'hindi-taken-at'],
    'not iso' => [['taken_at' => 'yesterday'], 'hindi-taken-at'],
];
foreach ($rejected as $label => [$patch, $code]) {
    $error = rejection(static fn () => HindiRules::validateSummary(array_merge($valid, $patch), $nowMs));
    check($error !== null && $error[0] === $code && $error[2] === 422,
        'summary rejects '.$label.' with '.$code.', got '.json_encode($error));
}

// --- Leaderboard plausibility -----------------------------------------------------------------------
$run = [
    'preset_id' => 'cpct-hindi',
    'layout_id' => 'remington-gail',
    'net_wpm' => 42.5,
    'gross_wpm' => 45.0,
    'accuracy' => 95.5,
    'correct_words' => 420,
    'duration_seconds' => 600,
    'paste_events' => 0,
    'focus_lost' => false,
    'median_interkey_ms' => 180,
    'min_interkey_ms' => 40,
];
$entry = HindiRules::leaderboardEntry($run);
check(array_keys($entry) === ['preset_id', 'layout_id', 'net_wpm', 'gross_wpm', 'accuracy', 'correct_words',
    'duration_seconds'], 'leaderboard entry is normalized to stored columns');
check(rejection(static fn () => HindiRules::leaderboardEntry(array_merge($run, [
    'correct_words' => 100, 'accuracy' => 90, 'median_interkey_ms' => 30, 'min_interkey_ms' => 8, 'net_wpm' => 200,
    'gross_wpm' => 210,
]))) === null, 'leaderboard accepts a run exactly at every limit');

$ineligible = [
    'one paste' => [['paste_events' => 1], '/pasted/'],
    'lost focus' => [['focus_lost' => true], '/lost focus/'],
    'median too fast' => [['median_interkey_ms' => 29.9, 'min_interkey_ms' => 20], '/Impossible keystroke timing/'],
    'minimum too fast' => [['min_interkey_ms' => 7.9], '/Impossible keystroke timing/'],
    'net above 200' => [['net_wpm' => 200.5, 'gross_wpm' => 210], '/Impossible keystroke timing/'],
    'too few words' => [['correct_words' => 99], '/100 correct words/'],
    'low accuracy' => [['accuracy' => 89.9], '/90% accuracy/'],
];
foreach ($ineligible as $label => [$patch, $pattern]) {
    $error = rejection(static fn () => HindiRules::leaderboardEntry(array_merge($run, $patch)));
    check($error !== null && $error[0] === 'leaderboard-ineligible' && preg_match($pattern, $error[1]) === 1,
        'leaderboard rejects '.$label.', got '.json_encode($error));
}
$malformed = [
    'focus_lost as string' => [['focus_lost' => 'false'], 'hindi-metric'],
    'missing paste count' => [['paste_events' => null], 'hindi-metric'],
    'min above median' => [['min_interkey_ms' => 200], 'hindi-metric'],
    'bad layout' => [['layout_id' => 'Inscript'], 'hindi-layout'],
    'net above gross' => [['net_wpm' => 50], 'hindi-net-wpm'],
];
foreach ($malformed as $label => [$patch, $code]) {
    $error = rejection(static fn () => HindiRules::leaderboardEntry(array_merge($run, $patch)));
    check($error !== null && $error[0] === $code, 'leaderboard rejects malformed '.$label.', got '.json_encode($error));
}

// --- ISO week start ---------------------------------------------------------------------------------
check(HindiRules::weekStart(gmmktime(0, 0, 0, 12, 22, 2026)) === '2026-12-21', 'Tuesday maps to Monday');
check(HindiRules::weekStart(gmmktime(0, 0, 0, 12, 21, 2026)) === '2026-12-21', 'Monday maps to itself');
check(HindiRules::weekStart(gmmktime(23, 59, 59, 12, 27, 2026)) === '2026-12-21', 'Sunday night stays in week');
check(HindiRules::weekStart(gmmktime(12, 0, 0, 1, 1, 2027)) === '2026-12-28', 'week crosses the year');

// --- Certificate ids --------------------------------------------------------------------------------
$ids = [];
for ($i = 0; $i < 1000; $i++) $ids[] = HindiRules::newCertificateId();
check(count(array_unique($ids)) === 1000, '1,000 generated ids are unique');
check(count(array_filter($ids, static fn (string $id): bool => HindiRules::isCertificateId($id))) === 1000,
    'every generated id matches the Crockford pattern');
check(strlen($ids[0]) === 20, 'ids are 20 characters');
$symbols = count_chars(implode('', $ids), 3);
check(strlen($symbols) === 32, 'generated ids use all 32 Crockford symbols, got '.strlen($symbols));
check(!HindiRules::isCertificateId('0123456789ABCDEFGHIJ'), 'I is not a Crockford symbol');
check(!HindiRules::isCertificateId('0123456789abcdefghjk'), 'lower case is not canonical');
check(!HindiRules::isCertificateId('0123456789ABCDEFGHJ'), '19 characters is too short');
check(!HindiRules::isCertificateId("0123456789ABCDEFGHJK\n"), 'trailing newline is rejected');
check(HindiRules::normalizeCertificateId('o123-4567-89ab-cdef-ghjk') === '0123456789ABCDEFGHJK',
    'hand-typed ids normalize');
check(HindiRules::normalizeCertificateId('../../etc/passwd') === null, 'path-like ids are rejected');

// --- Service smoke on in-memory SQLite (portable SQL paths only; MySQL-only admin SQL is not covered) -------
$serviceSmoke = extension_loaded('pdo_sqlite');
if ($serviceSmoke) {
    $db = new PDO('sqlite::memory:', null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    $stamp = "DEFAULT '2026-12-22 10:00:00.000'";
    $db->exec('CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT, handle TEXT)');
    $db->exec("CREATE TABLE hindi_certificates (id TEXT PRIMARY KEY, user_id TEXT, holder_name TEXT, preset_id TEXT,
        layout_id TEXT, duration_seconds INTEGER, gross_wpm REAL, net_wpm REAL, accuracy REAL, error_percent REAL,
        kdph INTEGER, full_mistakes INTEGER, half_mistakes INTEGER, typed_words INTEGER, passage_id TEXT,
        taken_at TEXT, created_at TEXT $stamp, revoked INTEGER DEFAULT 0)");
    $db->exec("CREATE TABLE hindi_leaderboard (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, preset_id TEXT,
        layout_id TEXT, net_wpm REAL, gross_wpm REAL, accuracy REAL, correct_words INTEGER,
        duration_seconds INTEGER, week_start TEXT, created_at TEXT $stamp)");
    $db->exec('CREATE TABLE hindi_entitlements (user_id TEXT PRIMARY KEY)');
    $alice = ['id' => '00000000-0000-4000-8000-00000000000a', 'email' => 'alice@example.test', 'handle' => 'alice'];
    $bob = ['id' => '00000000-0000-4000-8000-00000000000b', 'email' => 'bob@example.test', 'handle' => 'bob'];
    $users = $db->prepare('INSERT INTO users(id,email,handle) VALUES(?,?,?)');
    foreach ([$alice, $bob] as $user) $users->execute(array_values($user));
    $service = new SparowType\HindiService($db, ['admin_emails' => [' Bob@Example.test ']]);

    $liveSummary = array_merge($valid, ['taken_at' => $iso((int) floor(microtime(true) * 1000) - 60_000)]);
    $created = $service->createCertificate(null, $liveSummary);
    check(HindiRules::isCertificateId($created['id']) && $created['verifyPath'] === '/verify/'.$created['id'],
        'createCertificate returns an id and verify path');
    $stored = $db->query('SELECT user_id, holder_name FROM hindi_certificates')->fetch();
    check($stored['user_id'] === null && $stored['holder_name'] === 'राहुल कुमार', 'anonymous certificate is stored');
    $public = $service->getCertificate(strtolower($created['id']))['certificate'];
    check($public['id'] === $created['id'] && $public['netWpm'] === 31.2 && $public['revoked'] === false,
        'getCertificate finds a hand-typed id and returns metrics');
    check(!array_key_exists('userId', $public) && !array_key_exists('user_id', $public), 'certificate hides owner');
    $isoPattern = '/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/D';
    check(preg_match($isoPattern, $public['takenAt']) === 1, 'takenAt is ISO-8601 UTC');
    $error = rejection(static fn () => $service->getCertificate('0000000000000000000Z'));
    check($error !== null && $error[0] === 'certificate-not-found' && $error[2] === 404, 'unknown id is 404');
    $error = rejection(static fn () => $service->createCertificate($alice, array_merge($liveSummary, [
        'duration_seconds' => 300,
    ])));
    check($error !== null && $error[0] === 'certificate-ineligible' && str_contains($error[1], 'duration-too-short'),
        'an ineligible summary gets no certificate');
    check((int) $db->query('SELECT COUNT(*) FROM hindi_certificates')->fetchColumn() === 1, 'nothing extra stored');

    $service->submitLeaderboard($alice, $run);
    $service->submitLeaderboard($alice, array_merge($run, ['net_wpm' => 44.0]));
    $service->submitLeaderboard($bob, array_merge($run, ['net_wpm' => 43.0]));
    $service->submitLeaderboard($bob, array_merge($run, ['layout_id' => 'inscript-hindi', 'net_wpm' => 44.9]));
    $board = $service->board(['preset' => 'cpct-hindi', 'layout' => 'remington-gail'], $bob)['board'];
    check(array_column($board['entries'], 'handle') === ['alice', 'bob'], 'board keeps one best entry per user');
    check($board['entries'][0]['netWpm'] === 44.0 && $board['entries'][1]['isYou'] === true, 'best run and isYou');
    check($board['weekStart'] === HindiRules::weekStart(time()), 'weekly board is the current ISO week');
    check(!str_contains(json_encode($board), '@'), 'board never exposes email');
    $limited = $service->board(['preset' => 'cpct-hindi', 'layout' => 'remington-gail', 'period' => 'all',
        'limit' => '1'])['board'];
    check(count($limited['entries']) === 1 && $limited['weekStart'] === null, 'all-time board honours limit');
    foreach ([['limit' => '51'], ['limit' => '0'], ['period' => 'day'], ['preset' => 'X']] as $bad) {
        $error = rejection(static fn () => $service->board(array_merge(
            ['preset' => 'cpct-hindi', 'layout' => 'remington-gail'],
            $bad
        )));
        check($error !== null && $error[2] === 422, 'board rejects '.json_encode($bad));
    }
    $error = rejection(static fn () => $service->submitLeaderboard($alice, array_merge($run, ['paste_events' => 2])));
    check($error !== null && $error[0] === 'leaderboard-ineligible', 'service applies leaderboard rules');

    check($service->entitlement(null) === ['pro' => false, 'validUntil' => null], 'anonymous visitors are not Pro');
    foreach (['adminList' => [], 'adminGrant' => [['userId' => $bob['id'], 'days' => 30]]] as $method => $args) {
        $error = rejection(static fn () => $service->$method($alice, ...$args));
        check($error !== null && $error[0] === 'admin-required' && $error[2] === 403, $method.' refuses non-admins');
    }
    $error = rejection(static fn () => $service->adminRevoke($alice, $bob['id']));
    check($error !== null && $error[0] === 'admin-required', 'adminRevoke refuses non-admins');
    $noAdmins = new SparowType\HindiService($db, []);
    $error = rejection(static fn () => $noAdmins->adminList($bob));
    check($error !== null && $error[0] === 'admin-required', 'no admins are configured by default');
    $error = rejection(static fn () => $service->adminGrant($bob, ['userId' => $bob['id'], 'days' => 0]));
    check($error !== null && $error[0] === 'hindi-days', 'configured admin passes the check; days are validated');
    $error = rejection(static fn () => $service->adminGrant($bob, [
        'userId' => $bob['id'], 'userEmail' => $bob['email'], 'days' => 5,
    ]));
    check($error !== null && $error[0] === 'hindi-user', 'grant needs exactly one target');
}

$result = [
    'status' => $failures === [] ? 'PASS' : 'FAIL',
    'checks' => $checks,
    'serviceSmoke' => $serviceSmoke ? 'sqlite' : 'skipped: pdo_sqlite not loaded',
    'failures' => $failures,
];
echo json_encode($result, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT).PHP_EOL;
exit($failures === [] ? 0 : 1);

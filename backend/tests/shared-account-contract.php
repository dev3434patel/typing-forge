<?php
declare(strict_types=1);

// Contract for the optional shared Sparow account: who is signed in here follows the account service, and an
// installation without it behaves as before. Runs on in-memory SQLite, so no database is needed.
if (!extension_loaded('pdo_sqlite')) {
    echo json_encode(['status' => 'SKIPPED', 'checks' => 0, 'failed' => [], 'reason' => 'pdo_sqlite not loaded']).PHP_EOL;
    exit;
}
ob_start();
spl_autoload_register(static function (string $class): void {
    if (preg_match('/^SparowType\\\\([A-Za-z][A-Za-z0-9]*)$/D', $class, $match)) require_once dirname(__DIR__).'/src/'.$match[1].'.php';
});

use SparowType\ApiException;
use SparowType\AuthService;

$visitor = null;
$ended = 0;
$checks = [];
function check(string $name, bool $pass): void { global $checks; $checks[] = ['name' => $name, 'pass' => $pass]; }
function refused(callable $work): ?string
{
    try { $work(); return null; } catch (ApiException $error) { return $error->errorCode; }
}

$db = new PDO('sqlite::memory:', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
$db->exec("CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT UNIQUE, password_hash TEXT, handle TEXT UNIQUE, auth_version INTEGER DEFAULT 1, created_at TEXT DEFAULT '2026-12-26 10:00:00.000')");
$db->exec('CREATE TABLE shared_accounts (account_uid TEXT PRIMARY KEY, user_id TEXT UNIQUE REFERENCES users(id) ON DELETE CASCADE)');
$db->exec("INSERT INTO users(id,email,password_hash,handle) VALUES('old','old@example.test','sha256:x','old_hand')");
session_save_path(sys_get_temp_dir());
session_start();
$_SESSION['csrf'] = 'first';
$count = static fn (): int => (int) $db->query('SELECT COUNT(*) FROM users')->fetchColumn();
$uid = static fn (string $letter): string => str_repeat($letter, 32);

// Without the setting nothing of this is used.
$own = new AuthService($db, []);
check('an installation of its own ignores the account service', $own->user() === null && !function_exists('signedIn'));
$_SESSION['user_id'] = 'old'; $_SESSION['auth_version'] = 1;
check('and keeps its own sessions', $own->user()['handle'] === 'old_hand');
check('a wrong folder is a clear refusal', refused(static fn () => new AuthService($db, ['sparow_account' => '/nowhere'])) === 'configuration');

$auth = new AuthService($db, ['sparow_account' => __DIR__.'/shared-account']);
check('a session of the old kind ends when nobody is signed in to the account', $auth->user() === null && !isset($_SESSION['user_id']));

$visitor = ['uid' => $uid('a'), 'email' => 'anna@example.test'];
$csrf = $_SESSION['csrf'];
$state = $auth->state();
check('a new account gets a row and a handle that does not show the address', $state['user']['email'] === 'anna@example.test' && preg_match('/^typist_[0-9a-f]{16}$/D', $state['user']['handle']) === 1);
check('signing in gives a new request token', $state['csrfToken'] !== $csrf);
check('asking again changes nothing', $auth->state()['user']['id'] === $state['user']['id'] && $auth->state()['csrfToken'] === $state['csrfToken'] && $count() === 2);
check('a password can never open that row', !str_starts_with($db->query("SELECT password_hash FROM users WHERE email='anna@example.test'")->fetchColumn(), 'sha256:'));

$visitor = ['uid' => $uid('b'), 'email' => 'bela@example.test'];
$bela = $auth->user();
check('another account is another owner at once', $bela['id'] !== $state['user']['id'] && $_SESSION['user_id'] === $bela['id']);

$visitor = ['uid' => $uid('c'), 'email' => 'old@example.test'];
$old = $auth->user();
$row = $db->query("SELECT password_hash,auth_version FROM users WHERE id='old'")->fetch();
check('an older account with the proved address is taken over', $old['id'] === 'old' && $old['handle'] === 'old_hand');
check('and its own password and sessions end', $row['password_hash'] === 'shared-account' && (int) $row['auth_version'] === 2);

$before = $count();
$visitor = ['uid' => $uid('d'), 'email' => 'anna@example.test'];
$next = $auth->user();
check('a new account with the address of a deleted one does not get its work', $next['id'] !== $state['user']['id'] && $next['email'] === 'anna@example.test' && $count() === $before + 1);

foreach (['signup', 'signin'] as $way) check("$way with an own password is closed", refused(static fn () => $auth->$way(['email' => 'x@example.test', 'password' => 'long enough password'])) === 'shared-account');
check('signing out needs the right owner', refused(static fn () => $auth->signout(['expectedOwner' => 'old'])) === 'owner-changed' && $ended === 0);
$out = $auth->signout(['expectedOwner' => $next['id']]);
check('signing out here ends the account session too', $out['user'] === null && $ended === 1 && $auth->user() === null);
$visitor = ['uid' => 'short', 'email' => 'e@example.test'];
$bad = false;
try { $auth->user(); } catch (RuntimeException) { $bad = true; }
check('an unusable id is refused', $bad);

session_destroy();
ob_end_clean();
$failed = array_values(array_filter($checks, static fn (array $check): bool => !$check['pass']));
echo json_encode(['status' => $failed === [] ? 'PASS' : 'FAIL', 'checks' => count($checks), 'failed' => array_column($failed, 'name')]).PHP_EOL;
exit($failed === [] ? 0 : 1);

<?php
declare(strict_types=1);
namespace SparowType;

use PDO;
use PDOException;

/**
 * Sign-in through one Sparow account that several sites share. Off unless the configuration names its folder.
 * The account service decides who is signed in; this class finds or makes the local row that owns the
 * sessions, rankings and rooms. See docs/SHARED_ACCOUNT.md.
 */
final class SharedAccount
{
    /** Can never match a password: the ordinary sign-in accepts only values that start with "sha256:". */
    private const NO_PASSWORD = 'shared-account';

    private function __construct(private PDO $db) {}

    public static function from(PDO $db, array $config): ?self
    {
        $folder = $config['sparow_account'] ?? '';
        if (!is_string($folder) || $folder === '') return null;
        if (!function_exists('signedIn')) {
            $file = rtrim($folder, '/').'/lib/who.php';
            if (!is_file($file)) throw new ApiException(503, 'configuration', 'The shared account service was not found. Check sparow_account in the backend configuration.');
            require_once $file;
        }
        return new self($db);
    }

    /** @return array{id: string, auth_version: int, handle: string}|null The local owner of whoever this browser is signed in as. */
    public function owner(): ?array
    {
        $account = \signedIn();
        return $account === null ? null : $this->local((string) $account['uid'], (string) $account['email']);
    }

    public function signOut(): void
    {
        \end_();
    }

    /** @return array{id: string, auth_version: int, handle: string}|null */
    public static function find(PDO $db, string $uid): ?array
    {
        try {
            $statement = $db->prepare('SELECT u.id,u.auth_version,u.handle FROM shared_accounts s JOIN users u ON u.id=s.user_id WHERE s.account_uid=?');
            $statement->execute([$uid]);
        } catch (PDOException $error) {
            // The table is missing: the shared account was switched on before the migration ran.
            if ($error->getCode() === '42S02') throw new ApiException(503, 'configuration', 'Apply backend/migrations/008_shared_account.sql before switching the shared account on.');
            throw $error;
        }
        $row = $statement->fetch(PDO::FETCH_ASSOC);
        return $row ? ['id' => $row['id'], 'auth_version' => (int) $row['auth_version'], 'handle' => $row['handle']] : null;
    }

    private function local(string $uid, string $email): array
    {
        if (!preg_match('/^[0-9a-f]{32}$/D', $uid)) throw new \RuntimeException('The shared account has no usable id.');
        $known = self::find($this->db, $uid);
        if ($known !== null) return $known;
        $this->db->beginTransaction();
        try {
            $this->link($uid, $email);
            $this->db->commit();
        } catch (\Throwable $error) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            // Two first requests at once: the other one has made the row.
            if (!$error instanceof PDOException || $error->getCode() !== '23000') throw $error;
        }
        return self::find($this->db, $uid) ?? throw new \RuntimeException('The local account row could not be made.');
    }

    private function link(string $uid, string $email): void
    {
        $statement = $this->db->prepare('SELECT u.id,s.account_uid FROM users u LEFT JOIN shared_accounts s ON s.user_id=u.id WHERE u.email=?');
        $statement->execute([$email]);
        $same = $statement->fetch(PDO::FETCH_ASSOC);
        if ($same && $same['account_uid'] === null) {
            // The account service has proved who owns this address, so an older account of this installation with the
            // same address is the same person's. It is taken over, and its own password and sessions end.
            $id = $same['id'];
            $this->db->prepare('UPDATE users SET password_hash=?,auth_version=auth_version+1 WHERE id=?')->execute([self::NO_PASSWORD, $id]);
        } else {
            // An address belongs to one shared account at a time, so the account that this row was linked to is gone.
            if ($same) $this->db->prepare('UPDATE users SET email=? WHERE id=?')->execute([$same['id'].'@gone.invalid', $same['id']]);
            $id = Database::uuid();
            $this->db->prepare('INSERT INTO users(id,email,password_hash,handle) VALUES(?,?,?,?)')
                ->execute([$id, $email, self::NO_PASSWORD, 'typist_'.substr(str_replace('-', '', $id), 0, 16)]);
        }
        $this->db->prepare('INSERT INTO shared_accounts(account_uid,user_id) VALUES(?,?)')->execute([$uid, $id]);
    }
}

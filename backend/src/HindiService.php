<?php
declare(strict_types=1);
namespace SparowType;

use PDO;

/** Hindi typing test: shareable certificates, a weekly leaderboard and Pro entitlements. */
final class HindiService
{
    private const BOARD_LIMIT = 50;
    private const CERTIFICATE_COLUMNS = 'id,holder_name,preset_id,layout_id,duration_seconds,gross_wpm,net_wpm,'
        .'accuracy,error_percent,kdph,full_mistakes,half_mistakes,typed_words,passage_id,taken_at,created_at,revoked';

    public function __construct(private PDO $db, private array $config) {}

    private function requireSchema(): void
    {
        try {
            $this->db->query('SELECT 1 FROM hindi_certificates, hindi_leaderboard, hindi_entitlements LIMIT 0');
        } catch (\PDOException $error) {
            if ((int) ($error->errorInfo[1] ?? 0) === 1146) {
                throw new ApiException(
                    503,
                    'hindi-schema',
                    'Hindi certificates and rankings are not installed. Apply backend/migrations/007_hindi_typing.sql.'
                );
            }
            throw $error;
        }
    }

    /** POST /hindi/certificates — signed in or not; only eligible summaries get a certificate. */
    public function createCertificate(?array $user, array $body): array
    {
        $this->requireSchema();
        $summary = HindiRules::validateSummary($body);
        $eligibility = HindiRules::certificateEligibility($summary, $this->config);
        if (!$eligibility['ok']) {
            throw new ApiException(
                422,
                'certificate-ineligible',
                'This result does not meet the certificate requirements: '.implode(', ', $eligibility['reasons']).'.'
            );
        }
        $insert = $this->db->prepare(
            'INSERT INTO hindi_certificates(id,user_id,holder_name,preset_id,layout_id,duration_seconds,gross_wpm,'
            .'net_wpm,accuracy,error_percent,kdph,full_mistakes,half_mistakes,typed_words,passage_id,taken_at) '
            .'VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
        );
        $values = [
            $user['id'] ?? null, $summary['holder_name'], $summary['preset_id'], $summary['layout_id'],
            $summary['duration_seconds'], $summary['gross_wpm'], $summary['net_wpm'], $summary['accuracy'],
            $summary['error_percent'], $summary['kdph'], $summary['full_mistakes'], $summary['half_mistakes'],
            $summary['typed_words'], $summary['passage_id'], $summary['taken_at'],
        ];
        // 100 random bits make a collision practically impossible; retry once anyway rather than fail.
        for ($attempt = 1; ; $attempt++) {
            $id = HindiRules::newCertificateId();
            try {
                $insert->execute([$id, ...$values]);
                break;
            } catch (\PDOException $error) {
                if ($attempt >= 2 || (int) ($error->errorInfo[1] ?? 0) !== 1062) throw $error;
            }
        }
        return ['id' => $id, 'verifyPath' => '/verify/'.$id];
    }

    /** GET /hindi/certificates/{id} — public verification. Never returns the owner account. */
    public function getCertificate(string $id): array
    {
        $this->requireSchema();
        $normalized = HindiRules::normalizeCertificateId($id);
        if ($normalized === null) throw new ApiException(404, 'certificate-not-found', 'No certificate has that id.');
        $statement = $this->db->prepare('SELECT '.self::CERTIFICATE_COLUMNS.' FROM hindi_certificates WHERE id=?');
        $statement->execute([$normalized]);
        $row = $statement->fetch();
        if (!$row) throw new ApiException(404, 'certificate-not-found', 'No certificate has that id.');
        return ['certificate' => [
            'id' => $row['id'],
            'holderName' => $row['holder_name'],
            'presetId' => $row['preset_id'],
            'layoutId' => $row['layout_id'],
            'passageId' => $row['passage_id'],
            'durationSeconds' => (int) $row['duration_seconds'],
            'grossWpm' => (float) $row['gross_wpm'],
            'netWpm' => (float) $row['net_wpm'],
            'accuracy' => (float) $row['accuracy'],
            'errorPercent' => (float) $row['error_percent'],
            'kdph' => (int) $row['kdph'],
            'fullMistakes' => (int) $row['full_mistakes'],
            'halfMistakes' => (int) $row['half_mistakes'],
            'typedWords' => (int) $row['typed_words'],
            'takenAt' => Database::iso((string) $row['taken_at']),
            'createdAt' => Database::iso((string) $row['created_at']),
            'revoked' => (int) $row['revoked'] === 1,
            // Metrics are measured in the browser; the server checks ranges and eligibility, not keystrokes.
            'evidence' => 'self-reported',
        ]];
    }

    /** POST /hindi/leaderboard — signed-in users only; plausibility rules decide eligibility. */
    public function submitLeaderboard(array $user, array $body): array
    {
        $this->requireSchema();
        $entry = HindiRules::leaderboardEntry($body);
        $weekStart = HindiRules::weekStart(time());
        $insert = $this->db->prepare(
            'INSERT INTO hindi_leaderboard(user_id,preset_id,layout_id,net_wpm,gross_wpm,accuracy,correct_words,'
            .'duration_seconds,week_start) VALUES(?,?,?,?,?,?,?,?,?)'
        );
        $insert->execute([
            $user['id'], $entry['preset_id'], $entry['layout_id'], $entry['net_wpm'], $entry['gross_wpm'],
            $entry['accuracy'], $entry['correct_words'], $entry['duration_seconds'], $weekStart,
        ]);
        return [
            'accepted' => [
                'presetId' => $entry['preset_id'],
                'layoutId' => $entry['layout_id'],
                'netWpm' => $entry['net_wpm'],
                'grossWpm' => $entry['gross_wpm'],
                'accuracy' => $entry['accuracy'],
                'correctWords' => $entry['correct_words'],
                'durationSeconds' => $entry['duration_seconds'],
                'weekStart' => $weekStart,
            ],
        ];
    }

    /** GET /hindi/leaderboard?preset=&layout=&period=week|all&limit= — best entry per user, handles only. */
    public function board(array $query, ?array $user = null): array
    {
        $this->requireSchema();
        $preset = $query['preset'] ?? null;
        $layout = $query['layout'] ?? null;
        if (!is_string($preset) || preg_match('/^[a-z0-9-]{1,48}$/D', $preset) !== 1) {
            throw new ApiException(422, 'hindi-preset', 'Choose a valid preset.');
        }
        if (!is_string($layout) || preg_match('/^[a-z0-9-]{1,32}$/D', $layout) !== 1) {
            throw new ApiException(422, 'hindi-layout', 'Choose a valid layout.');
        }
        $period = $query['period'] ?? 'week';
        if (!in_array($period, ['week', 'all'], true)) {
            throw new ApiException(422, 'hindi-period', 'period must be week or all.');
        }
        $limit = $this->boardLimit($query['limit'] ?? null);
        $weekStart = $period === 'week' ? HindiRules::weekStart(time()) : null;

        $where = 'l.preset_id=? AND l.layout_id=?'.($weekStart !== null ? ' AND l.week_start=?' : '');
        $params = $weekStart !== null ? [$preset, $layout, $weekStart] : [$preset, $layout];
        $sql = 'WITH best AS (SELECT l.user_id,l.net_wpm,l.gross_wpm,l.accuracy,l.correct_words,l.duration_seconds,'
            .'l.created_at,ROW_NUMBER() OVER(PARTITION BY l.user_id ORDER BY l.net_wpm DESC,l.accuracy DESC,'
            .'l.created_at ASC,l.id ASC) AS pick FROM hindi_leaderboard l WHERE '.$where.') '
            .'SELECT b.user_id,u.handle,b.net_wpm,b.gross_wpm,b.accuracy,b.correct_words,b.duration_seconds '
            .'FROM best b JOIN users u ON u.id=b.user_id WHERE b.pick=1 '
            .'ORDER BY b.net_wpm DESC,b.accuracy DESC,b.created_at ASC,b.user_id ASC LIMIT '.$limit;
        $statement = $this->db->prepare($sql);
        $statement->execute($params);
        $entries = [];
        foreach ($statement->fetchAll() as $index => $row) {
            $entries[] = [
                'rank' => $index + 1,
                'handle' => $row['handle'],
                'netWpm' => (float) $row['net_wpm'],
                'grossWpm' => (float) $row['gross_wpm'],
                'accuracy' => (float) $row['accuracy'],
                'correctWords' => (int) $row['correct_words'],
                'durationSeconds' => (int) $row['duration_seconds'],
                'isYou' => $user !== null && $row['user_id'] === $user['id'],
            ];
        }
        return ['board' => [
            'presetId' => $preset,
            'layoutId' => $layout,
            'period' => $period,
            'weekStart' => $weekStart,
            'entries' => $entries,
        ]];
    }

    /** GET /hindi/entitlement — anonymous visitors are never Pro. */
    public function entitlement(?array $user): array
    {
        if ($user === null) return ['pro' => false, 'validUntil' => null];
        $this->requireSchema();
        $statement = $this->db->prepare(
            "SELECT valid_until FROM hindi_entitlements WHERE user_id=? AND plan='pro' AND valid_until>NOW(3)"
        );
        $statement->execute([$user['id']]);
        $validUntil = $statement->fetchColumn();
        return $validUntil === false
            ? ['pro' => false, 'validUntil' => null]
            : ['pro' => true, 'validUntil' => Database::iso((string) $validUntil)];
    }

    /** GET /hindi/admin/entitlements — every grant, newest change first. */
    public function adminList(array $admin): array
    {
        $this->requireAdmin($admin);
        $this->requireSchema();
        $rows = $this->db->query(
            'SELECT e.user_id,u.email,u.handle,e.plan,e.valid_until,e.granted_by,e.note,e.updated_at,'
            .'e.valid_until>NOW(3) AS active FROM hindi_entitlements e JOIN users u ON u.id=e.user_id '
            .'ORDER BY e.updated_at DESC LIMIT 500'
        )->fetchAll();
        return ['entitlements' => array_map(fn (array $row): array => $this->adminRow($row), $rows)];
    }

    /** POST /hindi/admin/entitlements {userEmail|userId, days, note} — extends any active grant. */
    public function adminGrant(array $admin, array $body): array
    {
        $this->requireAdmin($admin);
        $this->requireSchema();
        $days = $body['days'] ?? null;
        if (!is_int($days) || $days < 1 || $days > 3660) {
            throw new ApiException(422, 'hindi-days', 'days must be a whole number from 1 to 3660.');
        }
        $note = $this->adminNote($body['note'] ?? null);
        $this->db->beginTransaction();
        try {
            $userId = $this->findUserId($body);
            $current = $this->db->prepare('SELECT valid_until FROM hindi_entitlements WHERE user_id=? FOR UPDATE');
            $current->execute([$userId]);
            $existing = $current->fetchColumn();
            $upsert = $this->db->prepare(
                'INSERT INTO hindi_entitlements(user_id,plan,valid_until,granted_by,note,updated_at) '
                .'VALUES(?,\'pro\',DATE_ADD(NOW(3),INTERVAL ? DAY),?,?,NOW(3)) ON DUPLICATE KEY UPDATE '
                .'plan=\'pro\',valid_until=DATE_ADD(GREATEST(valid_until,NOW(3)),INTERVAL ? DAY),'
                .'granted_by=VALUES(granted_by),note=VALUES(note),updated_at=NOW(3)'
            );
            $upsert->execute([$userId, $days, $admin['id'], $note, $days]);
            $this->db->commit();
        } catch (\Throwable $error) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            throw $error;
        }
        return ['entitlement' => $this->adminEntitlement($userId), 'extended' => $existing !== false];
    }

    /** DELETE /hindi/admin/entitlements/{userId} — ends access now and keeps the row as a record. */
    public function adminRevoke(array $admin, string $userId): array
    {
        $this->requireAdmin($admin);
        $this->requireSchema();
        if (preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/D', $userId) !== 1) {
            throw new ApiException(404, 'entitlement-not-found', 'That user has no Pro grant.');
        }
        $update = $this->db->prepare(
            'UPDATE hindi_entitlements SET valid_until=LEAST(valid_until,NOW(3)),granted_by=?,updated_at=NOW(3) '
            .'WHERE user_id=?'
        );
        $update->execute([$admin['id'], $userId]);
        if ($update->rowCount() === 0) {
            throw new ApiException(404, 'entitlement-not-found', 'That user has no Pro grant.');
        }
        return ['entitlement' => $this->adminEntitlement($userId)];
    }

    private function requireAdmin(array $user): void
    {
        $admins = is_array($this->config['admin_emails'] ?? null) ? $this->config['admin_emails'] : [];
        $admins = array_map(static fn (mixed $email): string => strtolower(trim((string) $email)), $admins);
        $email = strtolower(trim((string) ($user['email'] ?? '')));
        if ($email === '' || !in_array($email, $admins, true)) {
            throw new ApiException(403, 'admin-required', 'Only SparowTyping administrators can manage Pro access.');
        }
    }

    private function boardLimit(mixed $value): int
    {
        if ($value === null) return self::BOARD_LIMIT;
        if (!is_string($value) || preg_match('/^[1-9][0-9]?$/D', $value) !== 1 || (int) $value > self::BOARD_LIMIT) {
            throw new ApiException(422, 'hindi-limit', 'limit must be a whole number from 1 to 50.');
        }
        return (int) $value;
    }

    /** Resolve the grant target inside the caller's transaction. Exactly one of userEmail or userId. */
    private function findUserId(array $body): string
    {
        $email = $body['userEmail'] ?? null;
        $id = $body['userId'] ?? null;
        if (($email === null) === ($id === null)) {
            throw new ApiException(422, 'hindi-user', 'Send exactly one of userEmail or userId.');
        }
        if ($email !== null) {
            $valid = is_string($email) && strlen($email) <= 254
                && filter_var($email = strtolower(trim($email)), FILTER_VALIDATE_EMAIL) !== false;
            if (!$valid) throw new ApiException(422, 'hindi-user', 'Enter a valid email address.');
            $lookup = $this->db->prepare('SELECT id FROM users WHERE email=?');
            $lookup->execute([$email]);
        } else {
            $uuid = '/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/D';
            if (!is_string($id) || preg_match($uuid, $id) !== 1) {
                throw new ApiException(422, 'hindi-user', 'userId must be an account id.');
            }
            $lookup = $this->db->prepare('SELECT id FROM users WHERE id=?');
            $lookup->execute([$id]);
        }
        $found = $lookup->fetchColumn();
        if (!is_string($found)) throw new ApiException(404, 'user-not-found', 'No account matches that user.');
        return $found;
    }

    private function adminNote(mixed $note): ?string
    {
        if ($note === null) return null;
        $valid = is_string($note) && mb_check_encoding($note, 'UTF-8')
            && mb_strlen($note, 'UTF-8') <= 200 && preg_match('/[\p{Cc}]/u', $note) === 0;
        if (!$valid) {
            throw new ApiException(422, 'hindi-note', 'note must be up to 200 characters without control codes.');
        }
        $note = trim($note);
        return $note === '' ? null : $note;
    }

    private function adminEntitlement(string $userId): array
    {
        $statement = $this->db->prepare(
            'SELECT e.user_id,u.email,u.handle,e.plan,e.valid_until,e.granted_by,e.note,e.updated_at,'
            .'e.valid_until>NOW(3) AS active FROM hindi_entitlements e JOIN users u ON u.id=e.user_id WHERE e.user_id=?'
        );
        $statement->execute([$userId]);
        return $this->adminRow($statement->fetch());
    }

    private function adminRow(array $row): array
    {
        return [
            'userId' => $row['user_id'],
            'email' => $row['email'],
            'handle' => $row['handle'],
            'plan' => $row['plan'],
            'validUntil' => Database::iso((string) $row['valid_until']),
            'active' => (int) $row['active'] === 1,
            'grantedBy' => $row['granted_by'],
            'note' => $row['note'],
            'updatedAt' => Database::iso((string) $row['updated_at']),
        ];
    }
}

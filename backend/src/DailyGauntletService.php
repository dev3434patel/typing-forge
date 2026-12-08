<?php
declare(strict_types=1);
namespace SparowType;

use PDO;

/** Online Daily Gauntlet: today's server-issued words, one counted replayed run, and a public board. */
final class DailyGauntletService
{
    private const BOARD_LIMIT = 50;
    /** A run that started just before UTC midnight may still be submitted shortly after. */
    private const MIDNIGHT_GRACE_MS = 15 * 60 * 1000;

    public function __construct(private PDO $db, private SessionValidator $validator, private array $config) {}

    private function requireSchema(): void
    {
        try { $this->db->query('SELECT 1 FROM daily_gauntlet_runs LIMIT 0'); }
        catch (\PDOException $error) {
            if ((int) ($error->errorInfo[1] ?? 0) === 1146) throw new ApiException(503, 'daily-schema', 'The online Daily Gauntlet is not installed. Apply backend/migrations/006_daily_gauntlet.sql.');
            throw $error;
        }
    }

    private function nowMs(): int { return (int) floor(microtime(true) * 1000); }
    private static function utcDate(int $ms): string { return gmdate('Y-m-d', intdiv($ms, 1000)); }
    private function secret(): string { return (string) ($this->config['app_key'] ?? ''); }

    /** GET /arcade/daily — public; today's words are the same for every player. */
    public function today(): array
    {
        $challenge = DailyGauntletRules::challenge(self::utcDate($this->nowMs()), $this->secret());
        unset($challenge['seed']);
        $tomorrow = (intdiv($this->nowMs(), 86400000) + 1) * 86400000;
        return $challenge + ['resetsAt' => gmdate('Y-m-d\TH:i:s\Z', intdiv($tomorrow, 1000))];
    }

    /** POST /arcade/daily/submit — one counted run per account per UTC day. */
    public function submit(array $user, array $body): array
    {
        $this->requireSchema();
        $date = DailyGauntletRules::assertDate($body['utcDate'] ?? null);
        $now = $this->nowMs();
        $today = self::utcDate($now);
        $yesterdayInGrace = self::utcDate($now - self::MIDNIGHT_GRACE_MS) === $date;
        if ($date !== $today && !$yesterdayInGrace) throw new ApiException(410, 'daily-closed', 'That day’s Daily Gauntlet is closed. Today’s words are ready.');
        $candidate = $body['candidate'] ?? null;
        $sessionId = is_array($candidate) ? ($candidate['clientSessionId'] ?? null) : null;
        if (!is_string($sessionId) || !preg_match('/^[A-Za-z0-9:_-]{1,128}$/D', $sessionId)) throw new ApiException(422, 'daily-evidence', 'The run needs its session identity.');
        if (($candidate['ownerScope'] ?? null) !== $user['id']) throw new ApiException(403, 'daily-owner', 'Submit a run recorded while signed in to this account.');

        $result = DailyGauntletRules::verify($this->validator, DailyGauntletRules::challenge($date, $this->secret()), $candidate);
        $status = ($result['plausibility']['status'] ?? 'needs_review') === 'verified' ? 'verified' : 'review';

        $this->db->beginTransaction();
        try {
            $existing = $this->db->prepare('SELECT client_session_id FROM daily_gauntlet_runs WHERE run_date=? AND user_id=? FOR UPDATE');
            $existing->execute([$date, $user['id']]);
            $previous = $existing->fetchColumn();
            if ($previous !== false && $previous !== $sessionId) {
                throw new ApiException(409, 'daily-already-ranked', 'Your ranked run for today is already on the board. Practice runs are unlimited.');
            }
            if ($previous === false) {
                $insert = $this->db->prepare('INSERT INTO daily_gauntlet_runs(run_date,user_id,score,wpm,accuracy,completed_words,elapsed_ms,status,client_session_id) VALUES(?,?,?,?,?,?,?,?,?)');
                $insert->execute([$date, $user['id'], $result['score'], (float) $result['metrics']['wpm'], (float) $result['metrics']['inputAccuracy'], $result['completedWords'], (int) round((float) $result['elapsedMs']), $status, $sessionId]);
            }
            $this->db->commit();
        } catch (\Throwable $error) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            throw $error;
        }
        return [
            'accepted' => [
                'utcDate' => $date,
                'score' => $result['score'],
                'wpm' => (float) $result['metrics']['wpm'],
                'accuracy' => (float) $result['metrics']['inputAccuracy'],
                'completedWords' => $result['completedWords'],
                'status' => $status,
            ],
            'notice' => $status === 'verified'
                ? 'Replayed on the server and added to today’s board.'
                : 'Replayed on the server. It needs a quick review before it appears on the board.',
        ] + $this->board(['date' => $date], $user);
    }

    /** GET /arcade/daily/board?date= — public top 50 of verified runs, plus your own row when signed in. */
    public function board(array $query, ?array $user): array
    {
        $this->requireSchema();
        $date = isset($query['date']) ? DailyGauntletRules::assertDate($query['date']) : self::utcDate($this->nowMs());
        $rows = $this->db->prepare("SELECT r.user_id,u.handle,r.score,r.wpm,r.accuracy,r.completed_words,r.elapsed_ms FROM daily_gauntlet_runs r JOIN users u ON u.id=r.user_id WHERE r.run_date=? AND r.status='verified' ORDER BY r.score DESC,r.wpm DESC,r.created_at ASC LIMIT " . self::BOARD_LIMIT);
        $rows->execute([$date]);
        $entries = [];
        foreach ($rows->fetchAll() as $index => $row) {
            $entries[] = ['rank' => $index + 1, 'handle' => $row['handle'], 'score' => (int) $row['score'], 'wpm' => (float) $row['wpm'], 'accuracy' => (float) $row['accuracy'], 'completedWords' => (int) $row['completed_words'], 'elapsedMs' => (int) $row['elapsed_ms'], 'isYou' => $user !== null && $row['user_id'] === $user['id']];
        }
        $own = null;
        if ($user !== null) {
            $mine = $this->db->prepare('SELECT score,wpm,accuracy,completed_words,status,created_at FROM daily_gauntlet_runs WHERE run_date=? AND user_id=?');
            $mine->execute([$date, $user['id']]);
            $row = $mine->fetch();
            if ($row) {
                $rank = null;
                if ($row['status'] === 'verified') {
                    $ahead = $this->db->prepare("SELECT COUNT(*) FROM daily_gauntlet_runs WHERE run_date=? AND status='verified' AND (score>? OR (score=? AND wpm>?) OR (score=? AND wpm=? AND created_at<?))");
                    $ahead->execute([$date, $row['score'], $row['score'], $row['wpm'], $row['score'], $row['wpm'], $row['created_at']]);
                    $rank = (int) $ahead->fetchColumn() + 1;
                }
                $own = ['rank' => $rank, 'score' => (int) $row['score'], 'wpm' => (float) $row['wpm'], 'accuracy' => (float) $row['accuracy'], 'completedWords' => (int) $row['completed_words'], 'status' => $row['status']];
            }
        }
        $total = $this->db->prepare("SELECT COUNT(*) FROM daily_gauntlet_runs WHERE run_date=? AND status='verified'");
        $total->execute([$date]);
        return ['board' => ['utcDate' => $date, 'entries' => $entries, 'players' => (int) $total->fetchColumn(), 'you' => $own]];
    }
}

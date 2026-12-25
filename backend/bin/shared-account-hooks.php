<?php
declare(strict_types=1);

// Read by the shared Sparow account service ('also' in its configuration), never by a browser. One account covers
// all sites, so its "delete" and "download everything" have to reach what this installation keeps as well.
use SparowType\DataService;
use SparowType\Database;
use SparowType\SessionValidator;
use SparowType\SharedAccount;

$config = require dirname(__DIR__).'/bootstrap.php';
$open = static function () use ($config): array {
    $db = Database::connect($config);
    return [$db, new DataService($db, new SessionValidator(), $config)];
};
return [
    'delete' => static function (string $uid) use ($open): void {
        [$db, $data] = $open();
        $owner = SharedAccount::find($db, $uid);
        if ($owner !== null) $data->deleteAccount($owner, ['expectedOwner' => $owner['id'], 'confirmation' => 'DELETE MY ACCOUNT']);
    },
    'export' => static function (string $uid) use ($open): ?array {
        [$db, $data] = $open();
        $owner = SharedAccount::find($db, $uid);
        if ($owner === null) return null;
        $sessions = [];
        for ($offset = 0; ; $offset += 500) {
            $page = $data->history($owner, ['offset' => (string) $offset, 'limit' => '500']);
            array_push($sessions, ...$page['sessions']);
            if (!$page['hasMore']) break;
        }
        return ['profile' => $data->profile($owner), 'preferences' => $data->preferences($owner)['preferences'], 'sessions' => $sessions];
    },
];

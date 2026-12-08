<?php
declare(strict_types=1);

// Environment variables take precedence over the local, uncommitted .env file.
$envFile = __DIR__ . '/.env';
if (is_file($envFile)) {
    foreach (file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
        if (preg_match('/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/', $line, $m) && getenv($m[1]) === false) {
            $v = $m[2];
            if (strlen($v) >= 2 && (($v[0] === '"' && substr($v, -1) === '"') || ($v[0] === "'" && substr($v, -1) === "'"))) $v = substr($v, 1, -1);
            putenv($m[1] . '=' . $v);
        }
    }
}
// Prehash passwords before bcrypt so long passphrases are never silently truncated.
function passwordForStorage(string $password): string { return 'sc1$' . password_hash(hash('sha256', $password), PASSWORD_DEFAULT); }
function passwordNeedsUpgrade(string $hash): bool { return !str_starts_with($hash, 'sc1$') || password_needs_rehash(substr($hash, 4), PASSWORD_DEFAULT); }
function db(): PDO {
    static $db = null;
    if ($db) return $db;
    $url = getenv('DATABASE_URL');
    $parts = $url ? parse_url($url) : false;
    if (!$parts || ($parts['scheme'] ?? '') !== 'mysql' || empty($parts['host']) || empty($parts['path'])) throw new RuntimeException('Set DATABASE_URL to a MySQL connection URL.');
    if (!preg_match('/^[A-Za-z0-9._:-]+$/D', $parts['host']) || !preg_match('/^\/[A-Za-z0-9_.-]+$/D', $parts['path'])) throw new RuntimeException('Invalid MySQL host or database name.');
    if (!empty($parts['query']) || isset($parts['fragment'])) throw new RuntimeException('DATABASE_URL query parameters are not supported. Configure TLS via MYSQL_SSL_CA.');
    $dsn = 'mysql:host=' . $parts['host'] . ';port=' . (int)($parts['port'] ?? 3306) . ';dbname=' . ltrim($parts['path'], '/') . ';charset=utf8mb4';
    $options = [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => false, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::MYSQL_ATTR_FOUND_ROWS => true];
    $ca = getenv('MYSQL_SSL_CA');
    if (getenv('MYSQL_SSL_REQUIRED') === '1' && !$ca) throw new RuntimeException('Set MYSQL_SSL_CA when MYSQL_SSL_REQUIRED=1.');
    if ($ca) { $options[PDO::MYSQL_ATTR_SSL_CA] = $ca; $options[PDO::MYSQL_ATTR_SSL_VERIFY_SERVER_CERT] = true; }
    $db = new PDO($dsn, rawurldecode($parts['user'] ?? ''), rawurldecode($parts['pass'] ?? ''), $options);
    $db->exec("SET time_zone = '+00:00'");
    $db->exec("SET SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ENGINE_SUBSTITUTION'");
    if (getenv('MYSQL_SSL_REQUIRED') === '1') {
        $cipher = $db->query("SHOW SESSION STATUS LIKE 'Ssl_cipher'")->fetch();
        if (!$cipher || empty($cipher['Value'])) { $db = null; throw new RuntimeException('MySQL TLS connection required.'); }
    }
    return $db;
}
function sql(string $query, array $values = []): PDOStatement {
    $stmt = db()->prepare($query);
    foreach (array_values($values) as $i => $value) $stmt->bindValue($i + 1, $value, is_bool($value) ? PDO::PARAM_BOOL : (is_int($value) ? PDO::PARAM_INT : ($value === null ? PDO::PARAM_NULL : PDO::PARAM_STR)));
    $stmt->execute(); return $stmt;
}
function row(string $q, array $v = []): ?array { $r = sql($q, $v)->fetch(); return $r === false ? null : $r; }
function rows(string $q, array $v = []): array { return sql($q, $v)->fetchAll(); }
function transaction(callable $fn) {
    $db = db(); $db->beginTransaction();
    try { $value = $fn(); $db->commit(); return $value; }
    catch (Throwable $e) { if ($db->inTransaction()) $db->rollBack(); throw $e; }
}
function encode($v): string { return json_encode($v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR); }
function sqlDate(?string $value): ?string {
    if ($value === null) return null;
    return (new DateTimeImmutable($value, new DateTimeZone('UTC')))->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s.u');
}
function decodeRow(array $r): array {
    foreach (['date','starts_at','ends_at'] as $k) if (isset($r[$k])) $r[$k] = (new DateTimeImmutable($r[$k], new DateTimeZone('UTC')))->format('Y-m-d\TH:i:s.u\Z');
    foreach (['images','tags','items','latest_review'] as $k) if (array_key_exists($k, $r) && is_string($r[$k])) $r[$k] = json_decode($r[$k], true);
    foreach (['price','total','subtotal','discount','delivery_fee','fee','percent','discount_value','min_subtotal','max_discount','usage_limit','used_count','rating','review_count'] as $k) if (isset($r[$k])) $r[$k] = (int)$r[$k];
    if (isset($r['review_average'])) $r['review_average'] = (float)$r['review_average'];
    if (isset($r['active'])) $r['active'] = $r['active'] === true || $r['active'] === 't' || $r['active'] === '1' || $r['active'] === 1;
    return $r;
}
function decodedRows(string $q, array $v = []): array { return array_map('decodeRow', rows($q, $v)); }
function uuid(): string { $b = random_bytes(16); $b[6] = chr((ord($b[6]) & 15) | 64); $b[8] = chr((ord($b[8]) & 63) | 128); $h = bin2hex($b); return substr($h,0,8).'-'.substr($h,8,4).'-'.substr($h,12,4).'-'.substr($h,16,4).'-'.substr($h,20); }

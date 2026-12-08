<?php
declare(strict_types=1);
require __DIR__ . '/bootstrap.php';
try {
    // MySQL DDL implicitly commits; each idempotent statement runs separately.
    foreach (explode(';', file_get_contents(__DIR__ . '/schema.sql')) as $statement) if (trim($statement) !== '') db()->exec($statement);
    $email = getenv('ADMIN_EMAIL'); $password = getenv('ADMIN_PASSWORD');
    if ($email && $password) {
        if (strlen($password) < 12 || strlen($password) > 1024) throw new RuntimeException('ADMIN_PASSWORD must contain 12 to 1,024 bytes.');
        sql('INSERT INTO admins(id,email,password_hash) VALUES(1,?,?) ON DUPLICATE KEY UPDATE id=id', [strtolower(trim($email)), passwordForStorage($password)]);
    }
    echo "Database migrated. Existing admin credentials are unchanged.\n";
} catch (Throwable $e) { fwrite(STDERR, "Migration failed: " . $e->getMessage() . "\n"); exit(1); }

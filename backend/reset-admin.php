<?php
declare(strict_types=1);
require __DIR__ . '/bootstrap.php';
try {
    $email = getenv('ADMIN_EMAIL'); $password = getenv('ADMIN_PASSWORD');
    if (!$email || !$password || (strlen($password) < 12 || strlen($password) > 1024)) throw new RuntimeException('Set ADMIN_EMAIL and ADMIN_PASSWORD (12 to 1,024 bytes).');
    transaction(function () use ($email, $password) {
        sql('INSERT INTO admins(id,email,password_hash) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET email=excluded.email,password_hash=excluded.password_hash', [strtolower(trim($email)), passwordForStorage($password)]);
        sql('DELETE FROM sessions');
    });
    echo "Admin credentials updated; all sessions signed out.\n";
} catch (Throwable $e) { fwrite(STDERR, $e->getMessage() . "\n"); exit(1); }

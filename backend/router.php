<?php
declare(strict_types=1);
// Built-in server router. Production deployments should serve frontend/ directly and route /api/* to api.php.
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if (str_starts_with($path, '/api/')) { require __DIR__ . '/api.php'; return; }
$frontend = realpath(__DIR__ . '/../frontend');
$file = $path === '/' ? '/index.html' : $path;
$resolved = realpath($frontend . $file);
if (!$resolved || !str_starts_with($resolved, $frontend . DIRECTORY_SEPARATOR) || !is_file($resolved)) { http_response_code(404); echo 'Not found'; return; }
$types = ['html'=>'text/html; charset=utf-8','css'=>'text/css; charset=utf-8','js'=>'text/javascript; charset=utf-8','png'=>'image/png','jpg'=>'image/jpeg','jpeg'=>'image/jpeg','gif'=>'image/gif','webp'=>'image/webp'];
$ext = strtolower(pathinfo($resolved, PATHINFO_EXTENSION));
if (!isset($types[$ext])) { http_response_code(404); return; }
header('Content-Type: '.$types[$ext]); header('X-Content-Type-Options: nosniff'); readfile($resolved);

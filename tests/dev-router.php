<?php
// Servidor local de teste: php -S 127.0.0.1:8090 tests/dev-router.php (na raiz do repositório).
// Faz o papel do .htaccess do Hostinger: /api/* vai para api/index.php; o resto é arquivo estático.
$p = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if (preg_match('#^/api(/|$)#', $p)) { require __DIR__ . '/../api/index.php'; return true; }
return false;

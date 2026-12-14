<?php
// Servidor local: php -S 127.0.0.1:8090 api/testes/servidor-dev.php (na raiz do repositório).
// Faz o papel do Hostinger: /api/* vai para api/index.php; o resto é arquivo estático.
if (preg_match('#^/api(/|$)#', (string) parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH))) { require __DIR__ . '/../index.php'; return true; }
return false;

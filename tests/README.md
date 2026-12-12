# Testes

Precisam de PHP 8.2+ (com pdo_mysql) e MySQL ou MariaDB local, com um usuário `nm`/`nm` que possa criar o banco `novameta_teste`.

```bash
# API (sobe o servidor sozinho e recria o banco de teste)
php tests/api/api.test.php

# Portal no navegador (computador e celular)
mysql -e "DROP DATABASE IF EXISTS novameta_teste; CREATE DATABASE novameta_teste CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
mysql novameta_teste < api/sql/001_base_comum.sql
NOVAMETA_CONFIG=tests/api/config-teste.php php -S 127.0.0.1:8092 tests/dev-router.php &
LIBS=<pasta node_modules com htm, xlsx> PLAYWRIGHT=<caminho do playwright> node tests/portal.test.js
```

`tests/dev-router.php` faz o papel do `.htaccess` do Hostinger no servidor embutido do PHP.

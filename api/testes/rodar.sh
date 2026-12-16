#!/usr/bin/env bash
# Testes da API contra um MariaDB/MySQL local. Uso:
#   NM_DB_SOCKET=/caminho/s.sock NM_DB_PORTA=3307 api/testes/rodar.sh
# Precisa de: php 8.1+ (pdo_mysql, curl), cliente mariadb/mysql, node (para gerar o seed).
set -euo pipefail
API="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
PORTA_HTTP=${NM_HTTP:-8091}
mariadb -S "${NM_DB_SOCKET}" -uroot -e "DROP DATABASE IF EXISTS nm_teste; CREATE DATABASE nm_teste CHARACTER SET utf8mb4;
  CREATE USER IF NOT EXISTS 'nm'@'127.0.0.1' IDENTIFIED BY 'nm'; GRANT ALL ON nm_teste.* TO 'nm'@'127.0.0.1';"
rm -f "$(php -r 'echo sys_get_temp_dir();')"/novameta-migracao-*
cat > "$TMP/config.php" <<PHP
<?php return ['db_host' => '127.0.0.1', 'db_porta' => ${NM_DB_PORTA:-3306}, 'db_nome' => 'nm_teste', 'db_usuario' => 'nm', 'db_senha' => 'nm',
  'url_base' => 'http://127.0.0.1:${PORTA_HTTP}', 'cookie_seguro' => false, 'admin_email' => 'dono@teste.com', 'email_arquivo' => '$TMP/emails.log', 'arquivos_dir' => '$TMP/arquivos', 'drive_fake_dir' => '$TMP/drive', 'ia_fake' => true];
PHP
(cd "$API/../passeios" && npx vite-node scripts/gerar-seed-json.ts > "$TMP/seed.json")
NOVAMETA_CONFIG="$TMP/config.php" php -S 127.0.0.1:$PORTA_HTTP "$API/index.php" > "$TMP/server.log" 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null; rm -rf "$TMP"' EXIT
sleep 1
NM_URL="http://127.0.0.1:$PORTA_HTTP" NM_SEED="$TMP/seed.json" NM_EMAILS="$TMP/emails.log" php "$API/testes/api_test.php" || { echo "--- log do servidor"; tail -30 "$TMP/server.log"; exit 1; }
NM_URL="http://127.0.0.1:$PORTA_HTTP" php "$API/testes/uniforme_test.php" || { echo "--- log do servidor"; tail -30 "$TMP/server.log"; exit 1; }
NM_URL="http://127.0.0.1:$PORTA_HTTP" php "$API/testes/bus_novas_test.php" || { echo "--- log do servidor"; tail -30 "$TMP/server.log"; exit 1; }
NM_URL="http://127.0.0.1:$PORTA_HTTP" NM_EMAILS="$TMP/emails.log" php "$API/testes/limpeza_test.php" || { echo "--- log do servidor"; tail -30 "$TMP/server.log"; exit 1; }
NM_URL="http://127.0.0.1:$PORTA_HTTP" NM_DRIVE="$TMP/drive" php "$API/testes/curriculos_test.php" || { echo "--- log do servidor"; tail -30 "$TMP/server.log"; exit 1; }
NM_URL="http://127.0.0.1:$PORTA_HTTP" php "$API/testes/portal_test.php" || { echo "--- log do servidor"; tail -30 "$TMP/server.log"; exit 1; }

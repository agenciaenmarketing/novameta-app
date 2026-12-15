<?php
// Cópia diária do banco (cron do Hostinger): php api/ferramentas/backup.php [pasta]
// Grava <pasta>/novameta-AAAAMMDD-HHMM.sql.gz (padrão: domains/novameta.app/backups, fora do public_html)
// e mantém as 14 mais recentes. Só roda na linha de comando.
declare(strict_types=1);

if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once dirname(__DIR__) . '/nucleo/base.php';

const MANTER = 14;
const LOTE = 500;

$pasta = $argv[1] ?? dirname(__DIR__, 3) . '/backups';
if (!is_dir($pasta) && !mkdir($pasta, 0700, true)) { fwrite(STDERR, "sem pasta $pasta\n"); exit(1); }

$db = pdo();
$final = sprintf('%s/novameta-%s.sql.gz', $pasta, gmdate('Ymd-Hi'));
$tmp = $final . '.parcial';
$gz = gzopen($tmp, 'wb6');
$w = static function (string $s) use ($gz): void { gzwrite($gz, $s); };

$w("-- novameta.app " . gmdate('c') . "\nSET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS=0;\nSET time_zone='+00:00';\n\n");
$linhas = [];
foreach ($db->query('SHOW FULL TABLES WHERE Table_type = "BASE TABLE"')->fetchAll(PDO::FETCH_NUM) as [$t]) {
    $cria = $db->query("SHOW CREATE TABLE `$t`")->fetch(PDO::FETCH_NUM)[1];
    $w("DROP TABLE IF EXISTS `$t`;\n$cria;\n");
    $n = 0;
    $st = $db->query("SELECT * FROM `$t`", PDO::FETCH_NUM);
    $buf = [];
    $sai = static function () use (&$buf, $w, $t): void {
        if ($buf) $w("INSERT INTO `$t` VALUES\n" . implode(",\n", $buf) . ";\n");
        $buf = [];
    };
    while ($r = $st->fetch()) {
        $buf[] = '(' . implode(',', array_map(static fn($v) => $v === null ? 'NULL' : $db->quote((string) $v), $r)) . ')';
        $n++;
        if (count($buf) >= LOTE) $sai();
    }
    $sai();
    $w("\n");
    $linhas[$t] = $n;
}
$w("SET FOREIGN_KEY_CHECKS=1;\n-- fim\n");
gzclose($gz);

// Confere: o arquivo abre e termina com o marcador.
$fim = '';
$h = gzopen($tmp, 'rb');
while (!gzeof($h)) $fim = substr($fim . gzread($h, 1 << 16), -20);
gzclose($h);
if (!str_ends_with($fim, "-- fim\n")) { @unlink($tmp); fwrite(STDERR, "backup incompleto\n"); exit(1); }
rename($tmp, $final);
chmod($final, 0600);

$todos = glob($pasta . '/novameta-*.sql.gz') ?: [];
rsort($todos);
foreach (array_slice($todos, MANTER) as $velho) @unlink($velho);

echo basename($final), ' ', filesize($final), ' bytes; ', json_encode($linhas), "\n";

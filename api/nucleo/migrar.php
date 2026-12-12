<?php
// Aplica os arquivos de api/sql/ que ainda não rodaram (uma vez cada, em ordem).
declare(strict_types=1);

function migrar(): void
{
    $dir = dirname(__DIR__) . '/sql';
    $arquivos = glob($dir . '/*.sql') ?: [];
    sort($arquivos);
    $ultimo = basename((string) end($arquivos));
    // Caminho rápido: cache local da última migração aplicada.
    $cache = sys_get_temp_dir() . '/novameta-migracao-' . md5((string) cfg('db_nome'));
    if (is_file($cache) && trim((string) file_get_contents($cache)) === $ultimo) return;

    pdo()->exec('CREATE TABLE IF NOT EXISTS schema_migracoes (arquivo VARCHAR(120) NOT NULL PRIMARY KEY, aplicado_em DATETIME(3) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    $ok = (int) q("SELECT GET_LOCK('novameta_migracao', 30)")->fetchColumn();
    if ($ok !== 1) throw new ErroApi('Banco ocupado. Tente de novo.', 503);
    try {
        $feitas = q('SELECT arquivo FROM schema_migracoes')->fetchAll(PDO::FETCH_COLUMN);
        foreach ($arquivos as $a) {
            $nome = basename($a);
            if (in_array($nome, $feitas, true)) continue;
            foreach (comandos_sql((string) file_get_contents($a)) as $cmd) pdo()->exec($cmd);
            q('INSERT INTO schema_migracoes (arquivo, aplicado_em) VALUES (?, ?)', [$nome, agora_sql()]);
        }
    } finally {
        q("SELECT RELEASE_LOCK('novameta_migracao')");
    }
    @file_put_contents($cache, $ultimo);
}

/** Separa comandos por ";" no fim da linha, ignorando comentários "--". */
function comandos_sql(string $sql): array
{
    $out = [];
    $atual = '';
    foreach (preg_split('/\R/', $sql) as $linha) {
        if (preg_match('/^\s*--/', $linha) || trim($linha) === '') continue;
        $atual .= $linha . "\n";
        if (preg_match('/;\s*$/', $linha)) {
            $out[] = rtrim(trim($atual), ';');
            $atual = '';
        }
    }
    if (trim($atual) !== '') $out[] = trim($atual);
    return $out;
}

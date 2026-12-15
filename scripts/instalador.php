<?php
// Instalador de uso único (modelo). publicar.sh troca __TOKEN__, __ALVO__ e __MODO__, sobe junto com o pacote e chama.
// publicar: guarda a versão atual em ../versoes/ (fora do public_html) e põe a nova no lugar.
// voltar: põe de volta a última versão guardada (a atual também é guardada, como "-desfeita").
// No fim apaga a si mesmo e o pacote. Guarda as 3 últimas versões de cada alvo.
declare(strict_types=1);
header('Content-Type: text/plain; charset=utf-8');
if (!hash_equals('__TOKEN__', (string) ($_GET['t'] ?? ''))) { http_response_code(404); exit; }

$alvo = '__ALVO__';
$modo = '__MODO__';
$raiz = __DIR__;
$versoes = dirname($raiz) . '/versoes';
$zip = $raiz . '/pacote-' . $alvo . '.zip';
$PORTAL = ['index.html', 'favicon.png', 'icone-180.png', '.htaccess'];

function apagar(string $d): void
{
    if (is_file($d) || is_link($d)) { unlink($d); return; }
    if (!is_dir($d)) return;
    foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($d, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST) as $f) {
        $f->isDir() && !$f->isLink() ? rmdir($f->getPathname()) : unlink($f->getPathname());
    }
    rmdir($d);
}
function fim(string $msg): never
{
    global $zip;
    if (is_file($zip)) unlink($zip);
    @unlink(__FILE__);
    echo $msg, "\n";
    exit;
}
/** Caminhos (no public_html) que o alvo ocupa. */
function caminhos(string $alvo, string $raiz, array $portal): array
{
    return $alvo === 'portal' ? array_map(fn ($f) => "$raiz/$f", $portal) : ["$raiz/$alvo"];
}
/** Move os caminhos atuais para uma pasta de versão. */
function guardar(array $cams, string $destino): void
{
    mkdir($destino, 0755, true);
    foreach ($cams as $c) if (file_exists($c)) rename($c, $destino . '/' . basename($c));
}
function copiar(string $de, string $para): void
{
    mkdir($para, 0755, true);
    foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($de, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::SELF_FIRST) as $f) {
        $alvo = $para . substr($f->getPathname(), strlen($de));
        $f->isDir() ? (is_dir($alvo) || mkdir($alvo, 0755, true)) : copy($f->getPathname(), $alvo);
    }
}
function limpar_antigas(string $versoes, string $alvo): void
{
    $l = glob("$versoes/$alvo-*") ?: [];
    sort($l);
    foreach (array_slice($l, 0, max(0, count($l) - 3)) as $v) apagar($v);
}

if (!is_dir($versoes)) mkdir($versoes, 0700, true);
$agora = date('Ymd-His');
$cams = caminhos($alvo, $raiz, $PORTAL);

if ($modo === 'voltar') {
    $l = array_values(array_filter(glob("$versoes/$alvo-*") ?: [], fn ($v) => !str_ends_with($v, '-desfeita')));
    sort($l);
    $ultima = end($l);
    if (!$ultima) fim('ERRO: nenhuma versão guardada de ' . $alvo);
    guardar($cams, "$versoes/$alvo-$agora-desfeita");
    foreach (scandir($ultima) as $f) if ($f !== '.' && $f !== '..') rename("$ultima/$f", "$raiz/$f");
    rmdir($ultima);
    fim('voltou para ' . basename($ultima) . "\nFIM");
}

if (!is_file($zip)) fim('ERRO: pacote ausente');
$tmp = $raiz . '/.novameta-tmp-' . $alvo;
apagar($tmp);
mkdir($tmp, 0755);
$z = new ZipArchive();
if ($z->open($zip) !== true) fim('ERRO: zip inválido');
$z->extractTo($tmp);
$z->close();
foreach ($cams as $c) {
    if (!file_exists($tmp . '/' . basename($c))) { apagar($tmp); fim('ERRO: pacote sem ' . basename($c) . '; nada foi trocado'); }
}

$guardada = "$versoes/$alvo-$agora";
guardar($cams, $guardada);
foreach ($cams as $c) rename($tmp . '/' . basename($c), $c);
// A API publicada sem vendor/ reaproveita o do servidor.
if ($alvo === 'api' && !is_dir("$raiz/api/vendor") && is_dir("$guardada/api/vendor")) {
    copiar("$guardada/api/vendor", "$raiz/api/vendor");
}
apagar($tmp);
limpar_antigas($versoes, $alvo);
echo "$alvo publicado; anterior guardada em versoes/", basename($guardada), "\n";
fim('FIM');

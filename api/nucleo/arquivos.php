<?php
// Fotos enviadas pelos sistemas: guardadas fora do public_html (cfg arquivos_dir) e entregues pela API só a quem tem acesso à BU.
declare(strict_types=1);

const FOTO_MIMES = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];

function arquivos_dir(): string
{
    return rtrim((string) (cfg('arquivos_dir') ?: dirname(__DIR__, 3) . '/arquivos'), '/');
}

/** Recebe a foto em base64 (com ou sem "data:image/...;base64,") e devolve o id. */
function salvar_foto(string $b64, string $bu, ?string $ref, string $tipo, ?string $usuario): string
{
    $b64 = preg_replace('#^data:[\w/+.-]+;base64,#', '', trim($b64));
    $bin = base64_decode($b64, true);
    if ($bin === false || $bin === '') throw new ErroApi('Foto inválida. Tire de novo.');
    $max = (int) cfg('foto_max_bytes', 3 * 1024 * 1024);
    if (strlen($bin) > $max) throw new ErroApi('Foto grande demais. Tire de novo.');
    $info = @getimagesizefromstring($bin);
    if (!$info || !isset(FOTO_MIMES[$info['mime'] ?? ''])) throw new ErroApi('O arquivo não é uma foto (use JPG, PNG ou WebP).');
    $id = uuid();
    $rel = $bu . '/' . gmdate('Y/m') . '/' . $id . '.' . FOTO_MIMES[$info['mime']];
    $dest = arquivos_dir() . '/' . $rel;
    if (!is_dir(dirname($dest)) && !mkdir(dirname($dest), 0750, true) && !is_dir(dirname($dest))) throw new RuntimeException('Sem pasta para fotos: ' . dirname($dest));
    if (file_put_contents($dest, $bin) === false) throw new RuntimeException('Não gravou a foto em ' . $dest);
    q('INSERT INTO arquivos (id, bu, ref, tipo, caminho, mime, bytes, largura, altura, criado_por, criado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        [$id, $bu, $ref, $tipo, $rel, $info['mime'], strlen($bin), $info[0], $info[1], $usuario, agora_sql()]);
    return $id;
}

const DOC_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Tipo de um documento pelo conteúdo (não pelo nome): pdf, xml, xlsx ou csv. Nulo se não for nenhum. */
function documento_tipo(string $bin): ?array
{
    if (str_starts_with($bin, '%PDF-')) return ['application/pdf', 'pdf'];
    if (str_starts_with($bin, "PK\x03\x04")) return [DOC_XLSX, 'xlsx'];
    $t = ltrim(preg_replace('/^\xEF\xBB\xBF/', '', substr($bin, 0, 2000)));
    if (str_starts_with($t, '<')) return ['application/xml', 'xml'];
    if (!str_contains(substr($bin, 0, 8000), "\0")) return ['text/csv', 'csv'];
    return null;
}

/** Documento (nota fiscal PDF/XML, planilha CSV/XLSX) em base64. Devolve [id, binário, extensão]. */
function salvar_documento(string $b64, string $nome, string $bu, ?string $ref, string $tipo, ?string $usuario): array
{
    $bin = base64_decode(preg_replace('#^data:[^,]*;base64,#', '', trim($b64)), true);
    if ($bin === false || $bin === '') throw new ErroApi('Arquivo inválido. Envie de novo.');
    if (strlen($bin) > (int) cfg('doc_max_bytes', 8 * 1024 * 1024)) throw new ErroApi('Arquivo grande demais (máx. 8 MB).');
    $t = documento_tipo($bin);
    if (!$t) throw new ErroApi('Envie PDF, XML, CSV ou XLSX.');
    $id = uuid();
    $rel = $bu . '/' . gmdate('Y/m') . '/' . $id . '.' . $t[1];
    $dest = arquivos_dir() . '/' . $rel;
    if (!is_dir(dirname($dest)) && !mkdir(dirname($dest), 0750, true) && !is_dir(dirname($dest))) throw new RuntimeException('Sem pasta para arquivos: ' . dirname($dest));
    if (file_put_contents($dest, $bin) === false) throw new RuntimeException('Não gravou o arquivo em ' . $dest);
    $nome = mb_substr(preg_replace('#[\x00-\x1f"\\\\/]#u', '', $nome) ?: 'arquivo.' . $t[1], 0, 160);
    q('INSERT INTO arquivos (id, bu, ref, tipo, caminho, mime, bytes, nome, criado_por, criado_em) VALUES (?,?,?,?,?,?,?,?,?,?)',
        [$id, $bu, $ref, $tipo, $rel, $t[0], strlen($bin), $nome, $usuario, agora_sql()]);
    return [$id, $bin, $t[1]];
}

/** Lista as fotos de um registro: [{id, tipo, em, por}]. */
function fotos_de(string $bu, string $ref): array
{
    $l = q('SELECT id, tipo, criado_em, criado_por FROM arquivos WHERE bu = ? AND ref = ? ORDER BY criado_em', [$bu, $ref])->fetchAll();
    return array_map(fn ($r) => ['id' => $r['id'], 'tipo' => $r['tipo'], 'em' => iso_ts($r['criado_em']), 'por' => $r['criado_por']], $l);
}

function apagar_foto(string $id): void
{
    $a = q('SELECT caminho FROM arquivos WHERE id = ?', [$id])->fetch();
    if (!$a) return;
    @unlink(arquivos_dir() . '/' . $a['caminho']);
    q('DELETE FROM arquivos WHERE id = ?', [$id]);
}

function apagar_fotos_de(string $bu, string $ref): void
{
    foreach (q('SELECT id FROM arquivos WHERE bu = ? AND ref = ?', [$bu, $ref])->fetchAll(PDO::FETCH_COLUMN) as $id) apagar_foto($id);
}

/** GET /api/arquivo?id=... */
function arquivo_servir(): never
{
    $u = exigir_login();
    $id = (string) ($_GET['id'] ?? '');
    $a = e_uuid($id) ? q('SELECT * FROM arquivos WHERE id = ?', [$id])->fetch() : null;
    if (!$a) throw new ErroApi('Foto não encontrada.', 404);
    if ($a['bu'] === 'avisos') { require_once dirname(__DIR__) . '/portal/avisos.php'; if (!aviso_pode_ver_anexo($u, $a['ref'])) throw new ErroApi('Sem acesso a este anexo.', 403); }
    elseif (!papeis($u, $a['bu']) && !admin_portal($u)) throw new ErroApi('Sem acesso a esta foto.', 403);
    $f = arquivos_dir() . '/' . $a['caminho'];
    if (!is_file($f)) throw new ErroApi('Foto não encontrada.', 404);
    header('Content-Type: ' . $a['mime']);
    header('Content-Length: ' . filesize($f));
    header('Cache-Control: private, max-age=604800, immutable');
    header('X-Content-Type-Options: nosniff');
    if (!isset(FOTO_MIMES[$a['mime']])) {
        // Documento: PDF abre no navegador, o resto baixa; nada roda script.
        $inline = $a['mime'] === 'application/pdf' && empty($_GET['baixar']);
        header('Content-Disposition: ' . ($inline ? 'inline' : 'attachment') . "; filename*=UTF-8''" . rawurlencode((string) ($a['nome'] ?: 'arquivo')));
        header("Content-Security-Policy: default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; plugin-types application/pdf; sandbox");
    }
    readfile($f);
    exit;
}

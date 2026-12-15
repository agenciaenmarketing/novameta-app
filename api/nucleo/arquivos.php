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
    if (!papeis($u, $a['bu']) && !admin_portal($u)) throw new ErroApi('Sem acesso a esta foto.', 403);
    $f = arquivos_dir() . '/' . $a['caminho'];
    if (!is_file($f)) throw new ErroApi('Foto não encontrada.', 404);
    header('Content-Type: ' . $a['mime']);
    header('Content-Length: ' . filesize($f));
    header('Cache-Control: private, max-age=604800, immutable');
    header('X-Content-Type-Options: nosniff');
    readfile($f);
    exit;
}

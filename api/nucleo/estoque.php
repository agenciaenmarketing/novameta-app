<?php
// Motor de estoque comum (tabelas est_*): produtos com mínimo e ideal, movimentações com motivo e usuário,
// lista "Precisa comprar" (pedido feito / recebido) e relatórios de consumo. Hoje usado pela Limpeza;
// a Central de Compras lê daqui e do modelo da Cozinha (lotes e validades).
declare(strict_types=1);

const EST_TIPOS = ['ENTRADA' => 'Entrada', 'SAIDA' => 'Saída (uso)', 'BAIXA_AUTO' => 'Baixa automática', 'AJUSTE' => 'Ajuste de inventário', 'PERDA' => 'Perda / avaria'];
const EST_UNIDADES = ['unidade', 'rolo', 'pacote', 'litro', 'frasco', 'caixa', 'galão', 'kg'];

function est_num(mixed $v): float { return round((float) str_replace(',', '.', (string) $v), 2); }

function est_linha(array $p): array
{
    $e = (float) $p['estoque']; $min = (float) $p['minimo']; $ideal = (float) $p['ideal'];
    return [
        'id' => (int) $p['id'], 'bu' => $p['bu'], 'nome' => $p['nome'], 'categoria' => $p['categoria'], 'unidade' => $p['unidade'],
        'estoque' => $e, 'minimo' => $min, 'ideal' => $ideal, 'local' => $p['local'], 'fornecedor' => $p['fornecedor'], 'ativo' => (bool) $p['ativo'],
        'situacao' => $e <= 0 ? 'ZERADO' : ($e <= $min ? 'BAIXO' : 'OK'),
        'sugerido' => max(0, round(max($ideal, $min) - $e, 2)),
        'pedido_em' => iso_ts($p['pedido_em']), 'pedido_qtd' => $p['pedido_qtd'] === null ? null : (float) $p['pedido_qtd'],
        'fotos' => array_column(fotos_de($p['bu'], 'P' . $p['id']), 'id'),
    ];
}

function est_produto(int $id, string $bu): array
{
    $p = q('SELECT * FROM est_produtos WHERE id = ? AND bu = ?', [$id, $bu])->fetch();
    if (!$p) throw new ErroApi('Produto não encontrado.', 404);
    return $p;
}

function est_produtos(string $bu, bool $todos = false): array
{
    return array_map('est_linha', q('SELECT * FROM est_produtos WHERE bu = ?' . ($todos ? '' : ' AND ativo = 1') . ' ORDER BY nome', [$bu])->fetchAll());
}

function est_produto_salvar(string $bu, array $d, string $uid): array
{
    $nome = mb_substr(trim((string) ($d['nome'] ?? '')), 0, 80);
    if ($nome === '') throw new ErroApi('Dê um nome ao produto.');
    $un = mb_strtolower(trim((string) ($d['unidade'] ?? 'unidade')));
    $c = [
        'nome' => $nome, 'categoria' => mb_substr(trim((string) ($d['categoria'] ?? '')), 0, 40) ?: null,
        'unidade' => mb_substr($un ?: 'unidade', 0, 20),
        'minimo' => max(0, est_num($d['minimo'] ?? 0)), 'ideal' => max(0, est_num($d['ideal'] ?? 0)),
        'local' => mb_substr(trim((string) ($d['local'] ?? '')), 0, 80) ?: null,
        'fornecedor' => mb_substr(trim((string) ($d['fornecedor'] ?? '')), 0, 80) ?: null,
        'ativo' => array_key_exists('ativo', $d) ? (int) !empty($d['ativo']) : 1,
    ];
    if ($c['ideal'] && $c['ideal'] < $c['minimo']) throw new ErroApi('O estoque ideal não pode ser menor que o mínimo.');
    $id = (int) ($d['id'] ?? 0);
    if ($id) {
        $antes = est_produto($id, $bu);
        q('UPDATE est_produtos SET nome=?, categoria=?, unidade=?, minimo=?, ideal=?, local=?, fornecedor=?, ativo=? WHERE id=?', [...array_values($c), $id]);
        auditar($bu, 'est_produtos', (string) $id, 'editar', $uid, array_intersect_key($antes, $c), $c);
    } else {
        if (q('SELECT 1 FROM est_produtos WHERE bu = ? AND nome = ?', [$bu, $nome])->fetchColumn()) throw new ErroApi('Já existe um produto com esse nome.');
        q('INSERT INTO est_produtos (bu, nome, categoria, unidade, minimo, ideal, local, fornecedor, ativo, criado_em) VALUES (?,?,?,?,?,?,?,?,?,?)', [$bu, ...array_values($c), agora_sql()]);
        $id = (int) pdo()->lastInsertId();
        auditar($bu, 'est_produtos', (string) $id, 'criar', $uid, null, $c);
        $ini = est_num($d['estoque'] ?? 0);
        if ($ini > 0) est_mover($bu, $id, 'AJUSTE', $ini, 'Estoque inicial', ['usuario_id' => $uid]);
    }
    if (is_string($d['foto'] ?? null) && $d['foto'] !== '') { apagar_fotos_de($bu, 'P' . $id); salvar_foto($d['foto'], $bu, 'P' . $id, 'produto', $uid); }
    return est_linha(est_produto($id, $bu));
}

/**
 * Lança uma movimentação. $qtd é sempre positiva, menos no AJUSTE, em que é a quantidade contada (o saldo passa a ser ela).
 * Saída, baixa e perda tiram do estoque; a baixa automática nunca deixa negativo (tira só o que tem).
 * $ctx: usuario_id, colaborador_id, ambiente_id, ref.
 */
function est_mover(string $bu, int $produtoId, string $tipo, float $qtd, string $motivo, array $ctx = []): ?array
{
    if (!isset(EST_TIPOS[$tipo])) throw new ErroApi('Tipo de movimentação inválido.');
    $motivo = mb_substr(trim($motivo), 0, 200);
    if ($motivo === '') throw new ErroApi('Diga o motivo da movimentação.');
    if ($tipo === 'AJUSTE' ? $qtd < 0 : $qtd <= 0) throw new ErroApi('Quantidade inválida.');
    $propria = !pdo()->inTransaction();
    if ($propria) pdo()->beginTransaction();
    try {
        $p = q('SELECT * FROM est_produtos WHERE id = ? AND bu = ? FOR UPDATE', [$produtoId, $bu])->fetch();
        if (!$p) throw new ErroApi('Produto não encontrado.', 404);
        $antes = (float) $p['estoque'];
        $delta = match ($tipo) {
            'ENTRADA' => $qtd,
            'AJUSTE' => round($qtd - $antes, 2),
            'BAIXA_AUTO' => -min($qtd, max(0, $antes)),
            default => -$qtd,
        };
        if (in_array($tipo, ['SAIDA', 'PERDA'], true) && $antes + $delta < 0)
            throw new ErroApi('Estoque insuficiente de ' . $p['nome'] . ' (tem ' . est_fmt($antes) . ' ' . $p['unidade'] . ').');
        if ($delta == 0 && $tipo !== 'AJUSTE') { if ($propria) pdo()->commit(); return null; }
        $depois = round($antes + $delta, 2);
        q('UPDATE est_produtos SET estoque = ? WHERE id = ?', [$depois, $produtoId]);
        q('INSERT INTO est_movimentos (produto_id, tipo, qtd, saldo, motivo, ambiente_id, ref, usuario_id, colaborador_id, em) VALUES (?,?,?,?,?,?,?,?,?,?)', [
            $produtoId, $tipo, $delta, $depois, $motivo, $ctx['ambiente_id'] ?? null, $ctx['ref'] ?? null, $ctx['usuario_id'] ?? null, $ctx['colaborador_id'] ?? null, agora_sql()]);
        $movId = (string) pdo()->lastInsertId();
        auditar($bu, 'est_movimentos', $movId, strtolower($tipo), $ctx['usuario_id'] ?? null, ['produto' => $p['nome'], 'estoque' => $antes], ['estoque' => $depois], $motivo);
        if ($propria) pdo()->commit();
    } catch (Throwable $e) {
        if ($propria && pdo()->inTransaction()) pdo()->rollBack();
        throw $e;
    }
    // Cruzou o mínimo agora: avisa quem recebe o alerta de estoque.
    $min = (float) $p['minimo'];
    if ($antes > $min && $depois <= $min && $p['ativo']) {
        $sug = max(0, max((float) $p['ideal'], $min) - $depois);
        alertar('estoque_minimo', 'Precisa comprar: ' . $p['nome'],
            $p['nome'] . ' chegou a ' . est_fmt($depois) . ' ' . $p['unidade'] . ' (mínimo ' . est_fmt($min) . ").\nSugestão de compra: " . est_fmt($sug) . ' ' . $p['unidade'] . ".\n\n"
            . rtrim((string) cfg('url_base', 'https://novameta.app'), '/') . '/' . $bu . '/');
    }
    return ['id' => (int) $movId, 'estoque' => $depois];
}

function est_fmt(float $n): string { return rtrim(rtrim(number_format($n, 2, ',', ''), '0'), ','); }

/** Precisa comprar: abaixo ou no mínimo, zerados primeiro, depois os mais longe do mínimo. */
function est_compras(?string $bu = null): array
{
    $rows = q('SELECT * FROM est_produtos WHERE ativo = 1 AND estoque <= minimo' . ($bu ? ' AND bu = ?' : '') . ' ORDER BY estoque > 0, estoque / GREATEST(minimo, 0.01), nome', $bu ? [$bu] : [])->fetchAll();
    return array_map('est_linha', $rows);
}

function est_pedido(string $bu, int $id, bool $feito, float $qtd, string $uid): array
{
    $p = est_produto($id, $bu);
    if ($feito) {
        if ($qtd <= 0) $qtd = est_linha($p)['sugerido'] ?: 1;
        q('UPDATE est_produtos SET pedido_em = ?, pedido_qtd = ?, pedido_por = ? WHERE id = ?', [agora_sql(), $qtd, $uid, $id]);
    } else q('UPDATE est_produtos SET pedido_em = NULL, pedido_qtd = NULL, pedido_por = NULL WHERE id = ?', [$id]);
    auditar($bu, 'est_produtos', (string) $id, $feito ? 'pedido_feito' : 'pedido_cancelado', $uid, null, $feito ? ['qtd' => $qtd] : null);
    return est_linha(est_produto($id, $bu));
}

/** Pedido chegou: vira entrada no estoque e o produto sai da lista de pedidos. */
function est_recebido(string $bu, int $id, float $qtd, string $uid): array
{
    $p = est_produto($id, $bu);
    if ($qtd <= 0) $qtd = (float) ($p['pedido_qtd'] ?? 0);
    if ($qtd <= 0) throw new ErroApi('Diga quanto chegou.');
    pdo()->beginTransaction();
    try {
        est_mover($bu, $id, 'ENTRADA', $qtd, 'Pedido recebido', ['usuario_id' => $uid]);
        q('UPDATE est_produtos SET pedido_em = NULL, pedido_qtd = NULL, pedido_por = NULL WHERE id = ?', [$id]);
        pdo()->commit();
    } catch (Throwable $e) { pdo()->rollBack(); throw $e; }
    return est_linha(est_produto($id, $bu));
}

function est_movimentos(string $bu, array $f): array
{
    $w = ['p.bu = ?']; $a = [$bu];
    if ((int) ($f['produto_id'] ?? 0)) { $w[] = 'm.produto_id = ?'; $a[] = (int) $f['produto_id']; }
    if (isset(EST_TIPOS[$f['tipo'] ?? ''])) { $w[] = 'm.tipo = ?'; $a[] = $f['tipo']; }
    $rows = q('SELECT m.*, p.nome produto, p.unidade FROM est_movimentos m JOIN est_produtos p ON p.id = m.produto_id WHERE ' . implode(' AND ', $w) . ' ORDER BY m.em DESC, m.id DESC LIMIT 300', $a)->fetchAll();
    return array_map(fn ($m) => ['id' => (int) $m['id'], 'produto_id' => (int) $m['produto_id'], 'produto' => $m['produto'], 'unidade' => $m['unidade'], 'tipo' => $m['tipo'],
        'qtd' => (float) $m['qtd'], 'saldo' => (float) $m['saldo'], 'motivo' => $m['motivo'], 'ambiente_id' => $m['ambiente_id'],
        'usuario_id' => $m['usuario_id'], 'colaborador_id' => $m['colaborador_id'], 'em' => iso_ts($m['em'])], $rows);
}

/** Consumo (saídas, baixas e perdas) no período: por produto, com média diária e dias até zerar; e por ambiente. */
function est_relatorio(string $bu, string $de, string $ate): array
{
    $tz = new DateTimeZone('America/Sao_Paulo');
    $ini = (new DateTimeImmutable($de . ' 00:00', $tz))->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s');
    $fim = (new DateTimeImmutable($ate . ' 00:00', $tz))->modify('+1 day')->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s');
    $dias = max(1, (int) (new DateTimeImmutable($de))->diff(new DateTimeImmutable($ate))->days + 1);
    $cons = "m.tipo IN ('SAIDA','BAIXA_AUTO','PERDA')";
    $prod = q("SELECT p.*, COALESCE(SUM(CASE WHEN $cons AND m.em >= ? AND m.em < ? THEN -m.qtd END), 0) consumo
        FROM est_produtos p LEFT JOIN est_movimentos m ON m.produto_id = p.id WHERE p.bu = ? AND p.ativo = 1 GROUP BY p.id ORDER BY consumo DESC, p.nome", [$ini, $fim, $bu])->fetchAll();
    $porProduto = array_map(function ($p) use ($dias) {
        $c = (float) $p['consumo']; $media = round($c / $dias, 2);
        return ['id' => (int) $p['id'], 'nome' => $p['nome'], 'unidade' => $p['unidade'], 'consumo' => $c, 'media_dia' => $media,
            'estoque' => (float) $p['estoque'], 'dias_ate_zerar' => $media > 0 ? (int) floor((float) $p['estoque'] / $media) : null];
    }, $prod);
    $amb = q("SELECT m.ambiente_id, p.nome, p.unidade, SUM(-m.qtd) consumo FROM est_movimentos m JOIN est_produtos p ON p.id = m.produto_id
        WHERE p.bu = ? AND $cons AND m.ambiente_id IS NOT NULL AND m.em >= ? AND m.em < ? GROUP BY m.ambiente_id, p.id ORDER BY m.ambiente_id, consumo DESC", [$bu, $ini, $fim])->fetchAll();
    return ['de' => $de, 'ate' => $ate, 'dias' => $dias, 'produtos' => $porProduto,
        'ambientes' => array_map(fn ($r) => ['ambiente_id' => $r['ambiente_id'], 'produto' => $r['nome'], 'unidade' => $r['unidade'], 'consumo' => (float) $r['consumo']], $amb)];
}

function est_csv(string $nome, array $cab, array $linhas): never
{
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="' . $nome . '-' . hoje_sp() . '.csv"');
    $o = fopen('php://output', 'w');
    fwrite($o, "\xEF\xBB\xBF");
    fputcsv($o, $cab, ';');
    foreach ($linhas as $l) fputcsv($o, $l, ';');
    exit;
}

function est_compras_csv(?string $bu): never
{
    est_csv('precisa-comprar', ['modulo', 'produto', 'categoria', 'unidade', 'estoque', 'minimo', 'ideal', 'comprar', 'fornecedor', 'situacao', 'pedido_feito_em'],
        array_map(fn ($p) => [$p['bu'], $p['nome'], $p['categoria'], $p['unidade'], est_fmt($p['estoque']), est_fmt($p['minimo']), est_fmt($p['ideal']), est_fmt($p['sugerido']),
            $p['fornecedor'], $p['situacao'] === 'ZERADO' ? 'Zerado' : 'Abaixo do mínimo', $p['pedido_em'] ? substr($p['pedido_em'], 0, 10) : ''], est_compras($bu)));
}

<?php
// Central de Compras (Direção) e Painel da Direção.
// Compras: tudo abaixo do mínimo em qualquer módulo (estoque comum est_* e itens da Cozinha) + material pedido pela Manutenção.
// Status: pendente → pedido → recebido. No estoque comum, "recebido" já lança a entrada; na Cozinha a entrada é pela nota/lote;
// na Manutenção, "recebido" devolve a tarefa para "A fazer".
declare(strict_types=1);

const COMPRA_MODULOS = ['limpeza' => 'Limpeza', 'cozinha' => 'Cozinha', 'manutencao' => 'Manutenção'];

function compras_lista(): array
{
    $st = q('SELECT chave, status, qtd, em FROM compras_status')->fetchAll(PDO::FETCH_UNIQUE);
    $itens = [];
    foreach (est_compras() as $p) $itens[] = ['chave' => 'est:' . $p['id'], 'modulo' => $p['bu'], 'nome' => $p['nome'], 'fornecedor' => $p['fornecedor'] ?: 'Sem fornecedor',
        'estoque' => $p['estoque'], 'minimo' => $p['minimo'], 'unidade' => $p['unidade'], 'sugerido' => $p['sugerido'],
        'status' => $p['pedido_em'] ? 'pedido' : 'pendente', 'pedido_em' => $p['pedido_em'], 'pedido_qtd' => $p['pedido_qtd']];
    $coz = q("SELECT i.id, i.nome, i.unidade, i.minimo, i.ideal, COALESCE((SELECT SUM(l.saldo) FROM coz_lotes l WHERE l.item_id = i.id), 0) saldo,
            (SELECT n.fornecedor_nome FROM coz_movimentos m JOIN coz_notas n ON n.id = m.nota_id WHERE m.item_id = i.id ORDER BY m.em DESC LIMIT 1) forn_nf,
            (SELECT m.fornecedor FROM coz_movimentos m WHERE m.item_id = i.id AND m.tipo = 'entrada' AND m.fornecedor IS NOT NULL ORDER BY m.em DESC LIMIT 1) forn
        FROM coz_itens i WHERE i.ativo = 1 AND i.minimo > 0")->fetchAll();
    foreach ($coz as $c) {
        if ((float) $c['saldo'] >= (float) $c['minimo']) { if (isset($st['coz:' . $c['id']])) q('DELETE FROM compras_status WHERE chave = ?', ['coz:' . $c['id']]); continue; }
        $s = $st['coz:' . $c['id']] ?? null;
        $itens[] = ['chave' => 'coz:' . $c['id'], 'modulo' => 'cozinha', 'nome' => $c['nome'], 'fornecedor' => $c['forn_nf'] ?: ($c['forn'] ?: 'Sem fornecedor'),
            'estoque' => (float) $c['saldo'], 'minimo' => (float) $c['minimo'], 'unidade' => $c['unidade'],
            'sugerido' => max(0, round(max((float) $c['ideal'], (float) $c['minimo']) - (float) $c['saldo'], 3)),
            'status' => $s['status'] ?? 'pendente', 'pedido_em' => $s ? iso_ts($s['em']) : null, 'pedido_qtd' => $s && $s['qtd'] !== null ? (float) $s['qtd'] : null];
    }
    foreach (q("SELECT id, titulo, local, material FROM man_tarefas WHERE status = 'falta_material' ORDER BY prioridade DESC, criado_em")->fetchAll() as $t) {
        $s = $st['man:' . $t['id']] ?? null;
        $itens[] = ['chave' => 'man:' . $t['id'], 'modulo' => 'manutencao', 'nome' => trim((string) $t['material']) ?: 'Material para: ' . $t['titulo'],
            'detalhe' => $t['titulo'] . ($t['local'] ? ' · ' . $t['local'] : ''), 'fornecedor' => 'Manutenção (a definir)',
            'status' => $s['status'] ?? 'pendente', 'pedido_em' => $s ? iso_ts($s['em']) : null, 'pedido_qtd' => null];
    }
    $rec = q("SELECT c.chave, c.qtd, c.em, u.nome por FROM compras_status c LEFT JOIN usuarios u ON u.id = c.usuario_id WHERE c.status = 'recebido' ORDER BY c.em DESC LIMIT 30")->fetchAll();
    return ['itens' => $itens, 'modulos' => COMPRA_MODULOS, 'recebidos' => $rec];
}

function compra_status(array $u, array $d): array
{
    $chave = (string) ($d['chave'] ?? '');
    $novo = (string) ($d['status'] ?? '');
    if (!in_array($novo, ['pendente', 'pedido', 'recebido'], true)) throw new ErroApi('Status inválido.');
    $qtd = est_num($d['qtd'] ?? 0);
    [$tipo, $id] = array_pad(explode(':', $chave, 2), 2, '');
    if ($tipo === 'est') {
        $bu = (string) q('SELECT bu FROM est_produtos WHERE id = ?', [(int) $id])->fetchColumn() ?: throw new ErroApi('Produto não encontrado.', 404);
        if ($novo === 'recebido') est_recebido($bu, (int) $id, $qtd, $u['id']);
        else est_pedido($bu, (int) $id, $novo === 'pedido', $qtd, $u['id']);
        return compras_lista();
    }
    if ($tipo === 'coz') q('SELECT id FROM coz_itens WHERE id = ?', [$id])->fetchColumn() ?: throw new ErroApi('Item não encontrado.', 404);
    elseif ($tipo === 'man') $t = q('SELECT * FROM man_tarefas WHERE id = ?', [$id])->fetch() ?: throw new ErroApi('Tarefa não encontrada.', 404);
    else throw new ErroApi('Item inválido.');
    if ($novo === 'pendente') q('DELETE FROM compras_status WHERE chave = ?', [$chave]);
    else q('REPLACE INTO compras_status (chave, status, qtd, usuario_id, em) VALUES (?,?,?,?,?)', [$chave, $novo, $qtd ?: null, $u['id'], agora_sql()]);
    if ($tipo === 'man' && $novo === 'recebido' && $t['status'] === 'falta_material') {
        q("UPDATE man_tarefas SET status = 'a_fazer', atualizado_em = ? WHERE id = ?", [agora_sql(), $id]);
        auditar('manutencao', 'man_tarefas', $id, 'mover', $u['id'], ['status' => 'falta_material'], ['status' => 'a_fazer'], 'Material recebido (Central de Compras)');
    }
    auditar('compras', 'compras_status', $chave, $novo, $u['id'], null, ['qtd' => $qtd ?: null]);
    return compras_lista();
}

/** Cartões da home da Direção. */
function painel_direcao(array $u): array
{
    $hoje = hoje_sp();
    require_once dirname(__DIR__) . '/limpeza/rotas.php';
    CtxLim::$u = $u;
    $q = lim_quadro($hoje);
    $lim = ['feitas' => count(array_filter($q, fn ($a) => $a['status_dia'] === 'REALIZADA')),
        'pendentes' => count(array_filter($q, fn ($a) => in_array($a['status_dia'], ['PENDENTE', 'ATRASADA', 'NAO_REALIZADA'], true))),
        'atrasadas' => count(array_filter($q, fn ($a) => in_array($a['status_dia'], ['ATRASADA', 'NAO_REALIZADA'], true)))];
    $ab = "status NOT IN ('feito','aprovado')";
    $man = ['urgentes' => (int) q("SELECT COUNT(*) FROM man_tarefas WHERE $ab AND prioridade >= 3")->fetchColumn(),
        'atrasadas' => (int) q("SELECT COUNT(*) FROM man_tarefas WHERE $ab AND prazo < ?", [$hoje])->fetchColumn()];
    $baixoEst = (int) q('SELECT COUNT(*) FROM est_produtos WHERE ativo = 1 AND estoque <= minimo')->fetchColumn();
    $baixoCoz = (int) q('SELECT COUNT(*) FROM (SELECT i.id FROM coz_itens i LEFT JOIN coz_lotes l ON l.item_id = i.id WHERE i.ativo = 1 AND i.minimo > 0
        GROUP BY i.id, i.minimo HAVING COALESCE(SUM(l.saldo),0) < i.minimo) x')->fetchColumn();
    $limVal = (new DateTimeImmutable($hoje))->modify('+' . (int) cfg('cozinha_dias_validade', 7) . ' days')->format('Y-m-d');
    $venc = (int) q('SELECT COUNT(*) FROM coz_lotes l JOIN coz_itens i ON i.id = l.item_id WHERE l.saldo > 0 AND l.validade IS NOT NULL AND l.validade <= ? AND i.ativo = 1', [$limVal])->fetchColumn();
    $ck = q('SELECT momento FROM coz_checkins WHERE data = ?', [$hoje])->fetchAll(PDO::FETCH_COLUMN);
    $cand = (int) q('SELECT COUNT(*) FROM cur_candidatos WHERE lido_em IS NULL AND arquivado = 0 AND teste = 0')->fetchColumn();
    // Avisos no ar que pedem leitura e ainda têm gente sem ler.
    $agora = agora_sql(); $semLeitura = 0; $pessoas = 0;
    foreach (q('SELECT * FROM avisos WHERE removido = 0 AND exige_leitura = 1 AND publicar_em <= ? AND (expira_em IS NULL OR expira_em > ?)', [$agora, $agora])->fetchAll() as $a) {
        $dest = array_column(aviso_destinatarios($a), 'id');
        $lidos = q('SELECT usuario_id FROM aviso_leituras WHERE aviso_id = ?', [$a['id']])->fetchAll(PDO::FETCH_COLUMN);
        $falta = count(array_diff($dest, $lidos));
        if ($falta) { $semLeitura++; $pessoas += $falta; }
    }
    return ['limpeza' => $lim, 'manutencao' => $man, 'abaixo_minimo' => $baixoEst + $baixoCoz, 'vencendo' => $venc,
        'checkin' => ['abertura' => in_array('abertura', $ck, true), 'fechamento' => in_array('fechamento', $ck, true)],
        'candidatos' => $cand, 'avisos_sem_leitura' => ['avisos' => $semLeitura, 'pessoas' => $pessoas]];
}

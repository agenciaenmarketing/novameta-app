<?php
// Rotas /api/portal/*: o que fazer hoje (todas as BUs, por perfil) e ficha única do aluno.
declare(strict_types=1);

require_once dirname(__DIR__) . '/uniforme/alunos.php';
require_once __DIR__ . '/usuarios.php';
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/avisos.php';
require_once __DIR__ . '/alunos.php';
require_once __DIR__ . '/compras.php';

const PUBLICOS_FIN = ['sim', 'emitidos_nao_pagos', 'vencidos'];

function rotas_portal(string $acao, string $metodo): never
{
    $u = exigir_login();
    if ($acao === 'auditoria_csv') { exigir_admin_portal($u); portal_auditoria_csv($_GET); }
    if ($acao === 'prioridades') responder(['prioridades' => prioridades()]);
    $pas = papeis($u, 'passeios');
    $uni = papeis($u, 'uniforme');
    $verAlunos = fn () => (portal_perfis($pas, $uni)['eventos'] || portal_perfis($pas, $uni)['uni_ver'] || admin_portal($u)) ?: throw new ErroApi('Seu acesso não permite ver alunos.', 403);
    if ($acao === 'alunos_csv') { $verAlunos(); alunos_csv($_GET); }
    if ($metodo !== 'POST') throw new ErroApi('Use POST.', 405);
    $d = entrada();
    // Avisos: todo usuário logado lê os seus; só o administrador cria, edita e vê o relatório de leitura.
    if (str_starts_with($acao, 'aviso')) {
        if (in_array($acao, ['aviso_salvar', 'aviso_excluir', 'aviso_leituras'], true)) exigir_admin_portal($u);
        responder(match ($acao) {
            'avisos' => avisos_listar($u, $d),
            'aviso_ler' => aviso_ler($u, (string) ($d['id'] ?? '')),
            'aviso_salvar' => aviso_salvar($u, (array) ($d['aviso'] ?? [])),
            'aviso_excluir' => aviso_excluir($u, (string) ($d['id'] ?? '')),
            'aviso_leituras' => aviso_leituras((string) ($d['id'] ?? '')),
            default => throw new ErroApi('Rota não encontrada.', 404),
        });
    }
    if (in_array($acao, ['alunos', 'aluno_situacao', 'aluno_anotar'], true)) {
        $verAlunos();
        if ($acao !== 'alunos' && !aluno_edita($u, $pas, $uni)) throw new ErroApi('Seu acesso não permite mudar a ficha do aluno.', 403);
        responder(match ($acao) {
            'alunos' => alunos_lista($d) + ['pode_editar' => aluno_edita($u, $pas, $uni)],
            'aluno_situacao' => aluno_situacao($u, $d),
            'aluno_anotar' => aluno_anotar($u, $d),
        });
    }
    if (in_array($acao, ['compras', 'compra_status', 'painel'], true)) {
        exigir_admin_portal($u);
        responder(match ($acao) {
            'compras' => compras_lista(),
            'compra_status' => compra_status($u, $d),
            'painel' => painel_direcao($u),
        });
    }
    if (in_array($acao, ['config', 'config_salvar', 'auditoria'], true)) {
        exigir_admin_portal($u);
        responder(match ($acao) {
            'config' => portal_config(),
            'config_salvar' => portal_config_salvar($u, $d),
            'auditoria' => portal_auditoria($d),
        });
    }
    if (str_starts_with($acao, 'usuarios')) {
        exigir_admin_portal($u);
        responder(match ($acao) {
            'usuarios' => usuarios_listar(),
            'usuarios_convidar' => usuarios_convidar($u, $d),
            'usuarios_salvar' => usuarios_salvar($u, $d),
            'usuarios_ativar' => usuarios_ativar($u, (string) ($d['id'] ?? ''), (bool) ($d['ativo'] ?? false)),
            'usuarios_excluir' => usuarios_excluir($u, (string) ($d['id'] ?? ''), (string) ($d['motivo'] ?? '')),
            'usuarios_link' => usuarios_link($u, (string) ($d['id'] ?? '')),
            default => throw new ErroApi('Rota não encontrada.', 404),
        });
    }
    responder(match ($acao) {
        'hoje' => (function () use ($u, $pas, $uni) { tarefas_periodicas(); return portal_hoje($u, $pas, $uni); })(),
        'buscar_aluno' => portal_buscar_aluno((string) ($d['q'] ?? ''), $pas, $uni),
        'ficha' => portal_ficha((string) ($d['id'] ?? ''), $pas, $uni),
        default => throw new ErroApi('Rota não encontrada.', 404),
    });
}

function hoje_sp(): string
{
    return (new DateTimeImmutable('now', new DateTimeZone('America/Sao_Paulo')))->format('Y-m-d');
}

/** Quem vê o quê. Eventos: financeiro (cobrança) e coordenação (avisos); direção tudo. Uniforme: direção e secretaria. */
function portal_perfis(array $pas, array $uni): array
{
    $dirP = in_array('direcao', $pas, true);
    return [
        'fin' => $dirP || in_array('financeiro', $pas, true),
        'coord' => $dirP || in_array('coordenacao', $pas, true),
        'eventos' => (bool) array_intersect(['direcao', 'financeiro', 'coordenacao'], $pas),
        'uni' => (bool) array_intersect(['direcao', 'secretaria'], $uni),
        'uni_ver' => (bool) $uni,
    ];
}

function portal_hoje(array $u, array $pas, array $uni): array
{
    $p = portal_perfis($pas, $uni);
    $man = papeis($u, 'manutencao');
    $coz = papeis($u, 'cozinha');
    $lim = papeis($u, 'limpeza');
    $cur = papeis($u, 'curriculos');
    $hoje = hoje_sp();
    $itens = [];
    $add = static function (string $bu, string $nivel, string $titulo, string $detalhe, string $link) use (&$itens) {
        $itens[] = compact('bu', 'nivel', 'titulo', 'detalhe', 'link');
    };

    if ($p['eventos']) {
        // Avisos do dia (a régua completa e exata fica no Início do Eventos).
        $rows = q("SELECT c.publico, p.status FROM pas_comunicados c JOIN pas_passeios p ON p.id = c.passeio_id
            WHERE c.status IN ('rascunho','aprovado') AND c.data_prevista <= ? AND p.status NOT IN ('cancelado','fechado')", [$hoje])->fetchAll();
        $n = 0;
        foreach ($rows as $r) {
            $fin = in_array($r['publico'], PUBLICOS_FIN, true);
            if ($r['status'] === 'realizado' && !$fin) continue; // depois do evento só a cobrança segue
            if (($fin && $p['fin']) || (!$fin && $p['coord'])) $n++;
        }
        if ($n) $add('passeios', 'atencao', "$n aviso(s) para enviar", 'Comunicados do dia nos eventos', 'passeios/');
    }

    if ($p['fin']) {
        $v = q("SELECT COUNT(*) n, COALESCE(SUM(c.valor),0) s, COUNT(DISTINCT c.passeio_id) e FROM pas_cobrancas c JOIN pas_passeios p ON p.id = c.passeio_id
            WHERE c.status = 'emitido' AND c.vencimento < ? AND p.status NOT IN ('cancelado')", [$hoje])->fetch();
        if ((int) $v['n']) $add('passeios', 'urgente', "{$v['n']} cobrança(s) vencida(s)", 'R$ ' . number_format((float) $v['s'], 2, ',', '.') . " em {$v['e']} evento(s)", 'passeios/');
        $e = (int) q("SELECT COUNT(*) FROM pas_cobrancas c JOIN pas_passeios p ON p.id = c.passeio_id JOIN pas_participacoes pt ON pt.id = c.participacao_id
            WHERE c.status = 'nao_emitido' AND pt.resposta = 'sim' AND p.status NOT IN ('cancelado','fechado')")->fetchColumn();
        if ($e) $add('passeios', 'atencao', "$e cobrança(s) a emitir", 'Alunos confirmados ainda sem cobrança', 'passeios/');
        $r = q("SELECT p.nome FROM pas_passeios p JOIN pas_cobrancas c ON c.passeio_id = p.id
            WHERE p.status = 'realizado' AND c.status IN ('nao_emitido','emitido') GROUP BY p.id, p.nome")->fetchAll(PDO::FETCH_COLUMN);
        if ($r) $add('passeios', 'urgente', count($r) . ' evento(s) realizado(s) com cobrança em aberto', implode(', ', array_slice($r, 0, 3)) . (count($r) > 3 ? '…' : ''), 'passeios/');
    }

    if ($p['uni']) {
        $cfg = json_decode((string) q("SELECT dados FROM uni_docs WHERE colecao = 'config' AND id = 'geral' AND removido = 0")->fetchColumn(), true) ?: [];
        $prazoEnc = (int) ($cfg['prazoEncomendaDias'] ?? 15);
        $prazoRet = (int) ($cfg['prazoRetiradaDias'] ?? 7);
        $prontas = 0; $paradas = 0; $atrasadas = 0; $receber = 0.0; $vendasSaldo = 0;
        foreach (q("SELECT dados FROM uni_docs WHERE colecao = 'vendas' AND removido = 0")->fetchAll(PDO::FETCH_COLUMN) as $j) {
            $v = json_decode($j, true);
            if (!$v || !empty($v['cancelada'])) continue;
            foreach ((array) ($v['itens'] ?? []) as $it) {
                if (($it['status'] ?? '') === 'chegou') {
                    $prontas++;
                    if (!empty($it['chegouEm']) && dias_entre(substr($it['chegouEm'], 0, 10), $hoje) > $prazoRet) $paradas++;
                }
                if (($it['status'] ?? '') === 'aguardando' && !empty($v['data']) && dias_entre(substr($v['data'], 0, 10), $hoje) > $prazoEnc) $atrasadas++;
            }
            $s = venda_saldo($v);
            if ($s > 0.009) { $receber += $s; $vendasSaldo++; }
        }
        if ($prontas) $add('uniforme', 'atencao', "$prontas encomenda(s) pronta(s) para retirada", $paradas ? "$paradas parada(s) há mais de $prazoRet dias: avise a família" : 'Avise a família que chegou', 'uniforme/');
        if ($atrasadas) $add('uniforme', 'urgente', "$atrasadas encomenda(s) atrasada(s)", "Aguardando a confecção há mais de $prazoEnc dias", 'uniforme/');
        if ($vendasSaldo) $add('uniforme', 'info', "$vendasSaldo venda(s) com saldo a receber", 'R$ ' . number_format($receber, 2, ',', '.'), 'uniforme/');
    }

    if ($man) {
        // Zeladoria vê as próprias tarefas (e as sem responsável); gestão vê todas e o que espera aprovação.
        $ger = in_array('direcao', $man, true) || in_array('consulta', $man, true);
        $filtro = $ger ? '' : ' AND (responsavel_id = ? OR responsavel_id IS NULL)';
        $arg = $ger ? [] : [$u['id']];
        $abertas = "status NOT IN ('feito','aprovado')";
        $atr = (int) q("SELECT COUNT(*) FROM man_tarefas WHERE $abertas AND prazo < ?$filtro", array_merge([$hoje], $arg))->fetchColumn();
        if ($atr) $add('manutencao', 'urgente', "$atr tarefa(s) de manutenção atrasada(s)", 'Prazo de entrega já passou', 'manutencao/');
        $pri = (int) q("SELECT COUNT(*) FROM man_tarefas WHERE $abertas AND prioridade >= 2 AND (prazo IS NULL OR prazo >= ?)$filtro", array_merge([$hoje], $arg))->fetchColumn();
        if ($pri) $add('manutencao', 'atencao', "$pri tarefa(s) prioritária(s) em aberto", 'Quadro da manutenção', 'manutencao/');
        $mat = (int) q("SELECT COUNT(*) FROM man_tarefas WHERE status = 'falta_material'$filtro", $arg)->fetchColumn();
        if ($mat && $ger) $add('manutencao', 'atencao', "$mat tarefa(s) esperando material", 'Comprar para a zeladoria seguir', 'manutencao/');
        if (in_array('direcao', $man, true)) {
            $apr = (int) q("SELECT COUNT(*) FROM man_tarefas WHERE status = 'feito'")->fetchColumn();
            if ($apr) $add('manutencao', 'info', "$apr serviço(s) feito(s) para aprovar", 'Confira e aprove no quadro', 'manutencao/');
        }
    }

    if ($lim) {
        // Situação de hoje dos banheiros (mesma regra da tela da Limpeza).
        require_once __DIR__ . '/../limpeza/rotas.php';
        CtxLim::$u = $u;
        $q = lim_quadro($hoje);
        $atr = array_column(array_filter($q, fn ($a) => in_array($a['status_dia'], ['ATRASADA', 'NAO_REALIZADA'], true)), 'nome');
        $pen = array_column(array_filter($q, fn ($a) => $a['status_dia'] === 'PENDENTE'), 'nome');
        if ($atr) $add('limpeza', 'urgente', count($atr) . ' banheiro(s) com limpeza atrasada', implode(', ', array_slice($atr, 0, 4)) . (count($atr) > 4 ? '…' : ''), 'limpeza/');
        if ($pen) $add('limpeza', 'atencao', count($pen) . ' banheiro(s) para limpar hoje', implode(', ', array_slice($pen, 0, 4)) . (count($pen) > 4 ? '…' : ''), 'limpeza/');
        if (array_intersect(['direcao', 'supervisao'], $lim)) {
            $val = (int) q("SELECT COUNT(*) FROM lim_execucoes WHERE validacao = 'PENDENTE'")->fetchColumn();
            if ($val) $add('limpeza', 'info', "$val limpeza(s) para validar", 'Confira as fotos', 'limpeza/');
            $oco = (int) q("SELECT COUNT(*) FROM lim_ocorrencias WHERE status = 'ABERTA'")->fetchColumn();
            if ($oco) $add('limpeza', 'atencao', "$oco problema(s) reportado(s) nos banheiros", 'Ocorrências abertas da limpeza', 'limpeza/');
        }
    }

    if (array_intersect(['direcao', 'selecao'], $cur)) {
        $novos = (int) q('SELECT COUNT(*) FROM cur_candidatos WHERE lido_em IS NULL AND arquivado = 0')->fetchColumn();
        if ($novos) $add('curriculos', 'info', "$novos currículo(s) novo(s) para ver", 'Banco de talentos', 'curriculos/');
        $pend = (int) q("SELECT COUNT(*) FROM cur_inscricoes WHERE drive_status = 'PENDENTE'")->fetchColumn();
        if ($pend && in_array('direcao', $cur, true)) $add('curriculos', 'atencao', "$pend currículo(s) esperando ir para o Google Drive", 'Abra Configurações e confira o Drive', 'curriculos/');
    }

    if ($coz) {
        $baixo = q("SELECT i.nome FROM coz_itens i LEFT JOIN coz_lotes l ON l.item_id = i.id
            WHERE i.ativo = 1 AND i.minimo > 0 GROUP BY i.id, i.nome, i.minimo HAVING COALESCE(SUM(l.saldo),0) < i.minimo ORDER BY i.nome")->fetchAll(PDO::FETCH_COLUMN);
        if ($baixo) $add('cozinha', 'atencao', count($baixo) . ' item(ns) da cozinha abaixo do mínimo', implode(', ', array_slice($baixo, 0, 4)) . (count($baixo) > 4 ? '…' : ''), 'cozinha/');
        $lim = (new DateTimeImmutable($hoje))->modify('+' . (int) cfg('cozinha_dias_validade', 7) . ' days')->format('Y-m-d');
        $v = q("SELECT SUM(l.validade < ?) vencidos, SUM(l.validade >= ? AND l.validade <= ?) vencendo FROM coz_lotes l JOIN coz_itens i ON i.id = l.item_id
            WHERE l.saldo > 0 AND l.validade IS NOT NULL AND i.ativo = 1", [$hoje, $hoje, $lim])->fetch();
        if ((int) $v['vencidos']) $add('cozinha', 'urgente', "{$v['vencidos']} lote(s) vencido(s) na cozinha", 'Registre a perda ou confira a validade', 'cozinha/');
        if ((int) $v['vencendo']) $add('cozinha', 'atencao', "{$v['vencendo']} lote(s) vencendo em até " . (int) cfg('cozinha_dias_validade', 7) . ' dias', 'Use primeiro', 'cozinha/');
    }

    $ordem = ['urgente' => 0, 'atencao' => 1, 'info' => 2];
    usort($itens, static fn($a, $b) => $ordem[$a['nivel']] <=> $ordem[$b['nivel']]);
    $nl = avisos_nao_lidos($u);
    if ($nl) array_unshift($itens, ['bu' => 'avisos', 'nivel' => 'atencao', 'titulo' => "$nl aviso(s) novo(s) para ler", 'detalhe' => 'Avisos do colégio', 'link' => '?v=avisos']);
    return ['hoje' => $hoje, 'itens' => $itens, 'ficha' => $p['eventos'] || $p['uni_ver'] || admin_portal($u), 'avisos_nao_lidos' => $nl,
        'alunos_editar' => aluno_edita($u, $pas, $uni)];
}

function dias_entre(string $de, string $ate): int
{
    try { return (int) (new DateTimeImmutable($de))->diff(new DateTimeImmutable($ate))->format('%r%a'); } catch (Throwable) { return 0; }
}

/** Mesma conta do front do Uniforme (part2-core.js: totV/pagoV/saldoV). */
function venda_saldo(array $v): float
{
    if (!empty($v['cancelada'])) return 0.0;
    $sub = 0.0;
    foreach ((array) ($v['itens'] ?? []) as $i) {
        if (in_array($i['status'] ?? '', ['cancelado', 'trocado', 'devolvido'], true)) continue;
        $sub += (float) ($i['qtd'] ?? 0) * (float) ($i['preco'] ?? 0);
    }
    $tot = max(0, $sub - (float) ($v['desconto'] ?? 0));
    $pago = 0.0;
    foreach ((array) ($v['pagamentos'] ?? []) as $pg) $pago += (float) ($pg['valor'] ?? 0);
    return round(max(0, $tot - $pago), 2);
}

function portal_buscar_aluno(string $busca, array $pas, array $uni): array
{
    $p = portal_perfis($pas, $uni);
    if (!$p['eventos'] && !$p['uni_ver'] && !admin_portal(exigir_login())) throw new ErroApi('Seu acesso não permite ver fichas de alunos.', 403);
    $busca = trim($busca);
    if (mb_strlen($busca) < 2) return ['alunos' => []];
    $like = '%' . str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $busca) . '%';
    $rows = q('SELECT a.id, a.nome, a.matricula, a.responsavel, t.nome turma FROM alunos a LEFT JOIN turmas t ON t.id = a.turma_id
        WHERE a.nome LIKE ? OR a.responsavel LIKE ? OR a.matricula LIKE ? ORDER BY a.ativo DESC, a.nome LIMIT 15', [$like, $like, $like])->fetchAll();
    return ['alunos' => $rows];
}

function portal_ficha(string $id, array $pas, array $uni): array
{
    $p = portal_perfis($pas, $uni);
    if (!$p['eventos'] && !$p['uni_ver'] && !admin_portal(exigir_login())) throw new ErroApi('Seu acesso não permite ver fichas de alunos.', 403);
    $a = q('SELECT a.id, a.nome, a.matricula, a.responsavel, a.telefone, a.email, a.ativo, a.situacao, a.ano_entrada, a.ano_saida, a.criado_em, t.nome turma FROM alunos a LEFT JOIN turmas t ON t.id = a.turma_id WHERE a.id = ?', [$id])->fetch();
    if (!$a) throw new ErroApi('Aluno não encontrado.', 404);
    $out = ['aluno' => $a, 'eventos' => null, 'uniforme' => null, 'historico' => aluno_historico($id), 'situacoes' => aluno_situacoes(), 'tipos' => ALUNO_EVENTOS,
        'pode_editar' => aluno_edita(exigir_login(), $pas, $uni)];

    if ($p['eventos']) {
        $out['eventos'] = q("SELECT p.id passeio_id, p.nome, p.data, p.status status_evento, pt.resposta,
                c.status cobranca, c.valor, c.vencimento, c.pago_em, c.valor_pago, c.forma
            FROM pas_participacoes pt JOIN pas_passeios p ON p.id = pt.passeio_id
            LEFT JOIN pas_cobrancas c ON c.participacao_id = pt.id
            WHERE pt.aluno_id = ? ORDER BY p.data DESC", [$id])->fetchAll();
        if (!$p['fin']) foreach ($out['eventos'] as &$e) { $e['valor'] = $e['valor_pago'] = $e['forma'] = null; } // coordenação vê o status, não valores
        unset($e);
    }

    if ($p['uni_ver']) {
        $vendas = [];
        foreach (q("SELECT id, dados FROM uni_docs WHERE colecao = 'vendas' AND removido = 0")->fetchAll() as $r) {
            $v = json_decode($r['dados'], true);
            if (!$v || ($v['alunoId'] ?? null) !== $id) continue;
            $vendas[] = [
                'id' => $r['id'], 'numero' => $v['numero'] ?? null, 'data' => $v['data'] ?? null, 'cancelada' => !empty($v['cancelada']),
                'saldo' => venda_saldo($v),
                'itens' => array_map(static fn($i) => ['nome' => $i['nome'] ?? '', 'tamanho' => $i['tamanho'] ?? '', 'qtd' => $i['qtd'] ?? 1, 'status' => $i['status'] ?? ''], (array) ($v['itens'] ?? [])),
            ];
        }
        usort($vendas, static fn($x, $y) => strcmp((string) $y['data'], (string) $x['data']));
        $out['uniforme'] = $vendas;
    }
    return $out;
}

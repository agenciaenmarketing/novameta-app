<?php
// Configurações da Direção (administrador do Portal): prioridades, destinatários de alertas e auditoria.
declare(strict_types=1);

const ALERTAS = [
    'estoque_minimo' => 'Produto abaixo do mínimo (Limpeza e Cozinha)',
    'problema_limpeza' => 'Problema reportado pela limpeza',
    'manutencao_urgente' => 'Tarefa urgente na Manutenção',
    'checkin_cozinha' => 'Check-in da cozinha não feito no horário',
    'candidato_novo' => 'Currículo novo recebido',
];
const BUS_AUDIT = ['portal' => 'Portal', 'passeios' => 'Eventos', 'uniforme' => 'Uniformes', 'manutencao' => 'Manutenção', 'cozinha' => 'Cozinha',
    'limpeza' => 'Limpeza', 'curriculos' => 'Currículos', 'avisos' => 'Avisos', 'compras' => 'Compras', 'auth' => 'Acesso'];

function portal_config(): array
{
    $al = [];
    foreach (ALERTAS as $k => $t) $al[] = ['tipo' => $k, 'nome' => $t, 'emails' => config_geral('alerta_' . $k)];
    return ['prioridades' => prioridades(), 'alertas' => $al, 'bus' => BUS_AUDIT, 'avisos_categorias' => aviso_categorias(), 'alunos_situacoes' => aluno_situacoes(),
        'usuarios' => q('SELECT id, nome FROM usuarios ORDER BY nome')->fetchAll()];
}

function portal_config_salvar(array $u, array $d): array
{
    foreach ((array) ($d['prioridades'] ?? []) as $p) {
        $n = (int) ($p['nivel'] ?? -1);
        $nome = mb_substr(trim((string) ($p['nome'] ?? '')), 0, 30);
        $cor = strtoupper((string) ($p['cor'] ?? ''));
        if ($n < 0 || $n > 3 || $nome === '' || !preg_match('/^#[0-9A-F]{6}$/', $cor)) throw new ErroApi('Prioridade inválida: confira nome e cor.');
        $ant = q('SELECT * FROM prioridades WHERE nivel = ?', [$n])->fetch();
        $sla = max(1, min(8760, (int) ($p['sla_horas'] ?? 24)));
        q('UPDATE prioridades SET nome = ?, cor = ?, sla_horas = ? WHERE nivel = ?', [$nome, $cor, $sla, $n]);
        if ($ant && ($ant['nome'] !== $nome || $ant['cor'] !== $cor || (int) $ant['sla_horas'] !== $sla))
            auditar('portal', 'prioridades', (string) $n, 'editar', $u['id'], $ant, compact('nome', 'cor', 'sla'));
    }
    if (isset($d['avisos_categorias'])) avisos_config_salvar($u, (array) $d['avisos_categorias']);
    if (isset($d['alunos_situacoes'])) alunos_config_salvar($u, (array) $d['alunos_situacoes']);
    foreach ((array) ($d['alertas'] ?? []) as $tipo => $emails) {
        if (!isset(ALERTAS[$tipo])) continue;
        $l = array_values(array_unique(array_filter(array_map(fn ($e) => strtolower(trim($e)), preg_split('/[,;\s]+/', (string) $emails)))));
        foreach ($l as $e) if (!filter_var($e, FILTER_VALIDATE_EMAIL)) throw new ErroApi('E-mail inválido: ' . $e);
        $novo = implode(', ', $l);
        if ($novo !== config_geral('alerta_' . $tipo)) { auditar('portal', 'config_geral', 'alerta_' . $tipo, 'editar', $u['id'], config_geral('alerta_' . $tipo), $novo); config_geral_set('alerta_' . $tipo, $novo); }
    }
    return portal_config();
}

/** Filtros: bu, usuario_id, de, ate (AAAA-MM-DD, horário de São Paulo), q (texto), pagina. */
function portal_auditoria_query(array $f, int $limite, int $offset): array
{
    $w = []; $p = [];
    if (isset(BUS_AUDIT[$f['bu'] ?? ''])) { $w[] = 'a.bu = ?'; $p[] = $f['bu']; }
    if (e_uuid($f['usuario_id'] ?? null)) { $w[] = 'a.usuario_id = ?'; $p[] = $f['usuario_id']; }
    $tz = new DateTimeZone('America/Sao_Paulo');
    foreach (['de' => '>=', 'ate' => '<'] as $k => $op) {
        $v = (string) ($f[$k] ?? '');
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $v)) continue;
        $dt = new DateTimeImmutable($v . ' 00:00', $tz);
        if ($k === 'ate') $dt = $dt->modify('+1 day');
        $w[] = "a.em $op ?"; $p[] = $dt->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s');
    }
    if ($t = trim((string) ($f['q'] ?? ''))) { $like = '%' . str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $t) . '%'; $w[] = '(a.tabela LIKE ? OR a.acao LIKE ? OR a.registro_id LIKE ? OR a.antes LIKE ? OR a.depois LIKE ? OR a.motivo LIKE ?)'; array_push($p, $like, $like, $like, $like, $like, $like); }
    $sql = 'FROM auditoria a LEFT JOIN usuarios u ON u.id = a.usuario_id' . ($w ? ' WHERE ' . implode(' AND ', $w) : '');
    $total = (int) q('SELECT COUNT(*) ' . $sql, $p)->fetchColumn();
    $rows = q('SELECT a.*, u.nome usuario ' . $sql . ' ORDER BY a.em DESC, a.id DESC LIMIT ' . $limite . ' OFFSET ' . $offset, $p)->fetchAll();
    return [$total, $rows];
}

function portal_auditoria(array $f): array
{
    $pag = max(0, (int) ($f['pagina'] ?? 0));
    [$total, $rows] = portal_auditoria_query($f, 100, $pag * 100);
    return ['total' => $total, 'pagina' => $pag, 'linhas' => array_map(fn ($r) => ['id' => (int) $r['id'], 'bu' => $r['bu'], 'tabela' => $r['tabela'], 'registro' => $r['registro_id'],
        'acao' => $r['acao'], 'usuario' => $r['usuario'], 'antes' => $r['antes'], 'depois' => $r['depois'], 'motivo' => $r['motivo'], 'origem' => $r['origem'] ?? 'tela', 'em' => iso_ts($r['em'])], $rows)];
}

/** GET /api/portal/auditoria_csv?bu=&usuario_id=&de=&ate=&q= */
function portal_auditoria_csv(array $f): never
{
    [, $rows] = portal_auditoria_query($f, 50000, 0);
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="auditoria-' . hoje_sp() . '.csv"');
    $o = fopen('php://output', 'w');
    fwrite($o, "\xEF\xBB\xBF");
    fputcsv($o, ['data_hora', 'usuario', 'modulo', 'tabela', 'registro', 'acao', 'origem', 'antes', 'depois', 'motivo'], ';');
    $tz = new DateTimeZone('America/Sao_Paulo');
    foreach ($rows as $r) fputcsv($o, [(new DateTimeImmutable($r['em'] . 'Z'))->setTimezone($tz)->format('d/m/Y H:i:s'), $r['usuario'] ?? '', BUS_AUDIT[$r['bu']] ?? $r['bu'],
        $r['tabela'], $r['registro_id'], $r['acao'], $r['origem'] ?? 'tela', $r['antes'], $r['depois'], $r['motivo']], ';');
    exit;
}

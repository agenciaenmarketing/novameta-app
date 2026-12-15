<?php
// Rotas /api/manutencao/*: quadro de tarefas da zeladoria (kanban), registros do dia e aprovação pela gestão.
declare(strict_types=1);

const ETAPAS_MAN = ['a_fazer', 'em_andamento', 'falta_material', 'stand_by', 'feito', 'aprovado'];
const ETAPA_NOME = ['a_fazer' => 'A fazer', 'em_andamento' => 'Em andamento', 'falta_material' => 'Falta material', 'stand_by' => 'Em espera', 'feito' => 'Feito', 'aprovado' => 'Aprovado'];

final class CtxMan
{
    public static array $u = [];
    public static string $papel = '';
    public static function ger(): bool { return self::$papel === 'direcao'; }
    public static function zel(): bool { return self::$papel === 'zelador'; }
}

function rotas_manutencao(string $acao, string $metodo): never
{
    if ($metodo !== 'POST') throw new ErroApi('Use POST.', 405);
    $u = exigir_login();
    $p = papeis($u, 'manutencao');
    CtxMan::$u = $u;
    CtxMan::$papel = in_array('direcao', $p, true) ? 'direcao' : (in_array('zelador', $p, true) ? 'zelador' : (in_array('consulta', $p, true) ? 'consulta' : ''));
    if (!CtxMan::$papel) throw new ErroApi('Você não tem acesso à Manutenção. Peça ao administrador do Portal.', 403);
    $d = entrada();
    responder(match ($acao) {
        'carregar' => man_carregar(),
        'tarefa' => man_tarefa((string) ($d['id'] ?? '')),
        'salvar' => man_salvar((array) ($d['tarefa'] ?? [])),
        'mover' => man_mover((string) ($d['id'] ?? ''), (string) ($d['status'] ?? ''), trim((string) ($d['texto'] ?? '')), (array) ($d['fotos'] ?? [])),
        'registrar' => man_registrar((string) ($d['id'] ?? ''), (string) ($d['tipo'] ?? ''), trim((string) ($d['texto'] ?? ''))),
        'foto' => man_foto((string) ($d['id'] ?? ''), (string) ($d['tipo'] ?? ''), (string) ($d['foto'] ?? '')),
        'foto_excluir' => man_foto_excluir((string) ($d['foto_id'] ?? '')),
        'excluir' => man_excluir((string) ($d['id'] ?? ''), trim((string) ($d['motivo'] ?? ''))),
        'dia' => man_dia((string) ($d['data'] ?? '')),
        default => throw new ErroApi('Rota não encontrada.', 404),
    });
}

function man_hoje(): string
{
    return (new DateTimeImmutable('now', new DateTimeZone('America/Sao_Paulo')))->format('Y-m-d');
}

function man_linha(array $r): array
{
    return [
        'id' => $r['id'], 'titulo' => $r['titulo'], 'local' => $r['local'], 'orientacoes' => $r['orientacoes'], 'status' => $r['status'],
        'prioridade' => (int) $r['prioridade'], 'responsavel_id' => $r['responsavel_id'], 'prazo' => $r['prazo'], 'material' => $r['material'],
        'criado_por' => $r['criado_por'], 'criado_em' => iso_ts($r['criado_em']), 'atualizado_em' => iso_ts($r['atualizado_em']),
        'feito_em' => iso_ts($r['feito_em']), 'aprovado_em' => iso_ts($r['aprovado_em']), 'aprovado_por' => $r['aprovado_por'],
        'n_registros' => (int) ($r['n_registros'] ?? 0),
        'n_fotos' => (int) ($r['n_fotos'] ?? 0),
        'origem' => $r['origem'] ?? null, 'origem_id' => $r['origem_id'] ?? null,
    ];
}

function man_carregar(): array
{
    // Aprovadas só dos últimos 30 dias; o resto sempre.
    $desde = gmdate('Y-m-d H:i:s', time() - 30 * 86400);
    $rows = q("SELECT t.*, (SELECT COUNT(*) FROM man_registros r WHERE r.tarefa_id = t.id AND r.tipo <> 'etapa') n_registros,
        (SELECT COUNT(*) FROM arquivos a WHERE a.bu = 'manutencao' AND a.ref = t.id) n_fotos
        FROM man_tarefas t WHERE t.status <> 'aprovado' OR t.aprovado_em >= ? ORDER BY t.prioridade DESC, t.prazo IS NULL, t.prazo, t.criado_em", [$desde])->fetchAll();
    $equipe = q("SELECT u.id, u.nome, p.papel FROM usuarios u JOIN usuario_papeis p ON p.usuario_id = u.id AND p.bu = 'manutencao' WHERE u.ativo = 1 ORDER BY u.nome")->fetchAll();
    return [
        'eu' => ['id' => CtxMan::$u['id'], 'nome' => CtxMan::$u['nome'], 'papel' => CtxMan::$papel],
        'hoje' => man_hoje(),
        'prioridades' => prioridades(),
        'tarefas' => array_map('man_linha', $rows),
        'equipe' => $equipe,
        'nomes' => q('SELECT id, nome FROM usuarios')->fetchAll(PDO::FETCH_KEY_PAIR),
    ];
}

function man_buscar(string $id): array
{
    $t = q('SELECT * FROM man_tarefas WHERE id = ?', [$id])->fetch();
    if (!$t) throw new ErroApi('Tarefa não encontrada.', 404);
    return $t;
}

function man_tarefa(string $id): array
{
    $t = man_buscar($id);
    $reg = q('SELECT id, usuario_id, tipo, texto, em FROM man_registros WHERE tarefa_id = ? ORDER BY em DESC, id DESC', [$id])->fetchAll();
    foreach ($reg as &$r) $r['em'] = iso_ts($r['em']);
    return ['tarefa' => man_linha($t), 'registros' => $reg, 'fotos' => fotos_de('manutencao', $id)];
}

/** Zeladoria mexe nas tarefas dela e nas sem responsável. */
function man_pode_mexer(array $t): bool
{
    if (CtxMan::ger()) return true;
    if (!CtxMan::zel()) return false;
    return $t['responsavel_id'] === null || $t['responsavel_id'] === CtxMan::$u['id'];
}

function man_reg(string $tarefa, string $tipo, string $texto): void
{
    q('INSERT INTO man_registros (tarefa_id, usuario_id, tipo, texto, em) VALUES (?,?,?,?,?)', [$tarefa, CtxMan::$u['id'], $tipo, mb_substr($texto, 0, 4000), agora_sql()]);
}

function man_salvar(array $d): array
{
    if (CtxMan::$papel === 'consulta') throw new ErroApi('Seu acesso é só de consulta.', 403);
    $titulo = trim((string) ($d['titulo'] ?? ''));
    if ($titulo === '') throw new ErroApi('Diga o que precisa ser feito.');
    $prazo = trim((string) ($d['prazo'] ?? '')) ?: null;
    if ($prazo !== null && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $prazo)) throw new ErroApi('Prazo inválido.');
    $resp = trim((string) ($d['responsavel_id'] ?? '')) ?: null;
    if ($resp !== null && !q("SELECT 1 FROM usuario_papeis WHERE usuario_id = ? AND bu = 'manutencao'", [$resp])->fetchColumn()) throw new ErroApi('Responsável sem acesso à Manutenção.');
    $campos = [
        'titulo' => mb_substr($titulo, 0, 200),
        'local' => mb_substr(trim((string) ($d['local'] ?? '')), 0, 120) ?: null,
        'orientacoes' => trim((string) ($d['orientacoes'] ?? '')) ?: null,
        'material' => trim((string) ($d['material'] ?? '')) ?: null,
        'prioridade' => max(0, min(3, (int) ($d['prioridade'] ?? 1))),
        'prazo' => $prazo,
        'responsavel_id' => $resp,
    ];
    $id = (string) ($d['id'] ?? '');
    if ($id === '') {
        // Zeladoria pode lançar tarefa (ex.: serviço que apareceu); fica com ela.
        // Ela diz a urgência; orientação é da gestão.
        if (CtxMan::zel()) { $campos['responsavel_id'] = CtxMan::$u['id']; $campos['orientacoes'] = null; }
        $id = uuid();
        $agora = agora_sql();
        q('INSERT INTO man_tarefas (id, titulo, local, orientacoes, material, prioridade, prazo, responsavel_id, status, criado_por, criado_em, atualizado_em)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', [$id, $campos['titulo'], $campos['local'], $campos['orientacoes'], $campos['material'], $campos['prioridade'],
            $campos['prazo'], $campos['responsavel_id'], 'a_fazer', CtxMan::$u['id'], $agora, $agora]);
        auditar('manutencao', 'man_tarefas', $id, 'insert', CtxMan::$u['id'], null, $campos);
        man_fotos_novas($id, 'antes', (array) ($d['fotos'] ?? []));
        return man_tarefa($id);
    }
    $t = man_buscar($id);
    if (!man_pode_mexer($t)) throw new ErroApi('Essa tarefa é de outra pessoa.', 403);
    if (CtxMan::zel()) {
        // Zeladoria não muda prazo, prioridade nem responsável; orientação é da gestão.
        foreach (['prioridade', 'prazo', 'responsavel_id', 'orientacoes'] as $k) $campos[$k] = $t[$k] === null ? null : ($k === 'prioridade' ? (int) $t[$k] : $t[$k]);
    }
    $antes = array_intersect_key($t, $campos);
    q('UPDATE man_tarefas SET titulo=?, local=?, orientacoes=?, material=?, prioridade=?, prazo=?, responsavel_id=?, atualizado_em=? WHERE id=?',
        [$campos['titulo'], $campos['local'], $campos['orientacoes'], $campos['material'], $campos['prioridade'], $campos['prazo'], $campos['responsavel_id'], agora_sql(), $id]);
    auditar('manutencao', 'man_tarefas', $id, 'update', CtxMan::$u['id'], $antes, $campos);
    man_fotos_novas($id, 'antes', (array) ($d['fotos'] ?? []));
    return man_tarefa($id);
}

function man_mover(string $id, string $status, string $texto, array $fotos = []): array
{
    if (!in_array($status, ETAPAS_MAN, true)) throw new ErroApi('Etapa inválida.');
    $t = man_buscar($id);
    if (!man_pode_mexer($t)) throw new ErroApi(CtxMan::$papel === 'consulta' ? 'Seu acesso é só de consulta.' : 'Essa tarefa é de outra pessoa.', 403);
    $de = $t['status'];
    if ($de === $status) return man_tarefa($id);
    if ($de === 'aprovado' && !CtxMan::ger()) throw new ErroApi('Tarefa já aprovada.', 403);
    if ($status === 'aprovado') {
        if (!CtxMan::ger()) throw new ErroApi('Só a gestão aprova o serviço.', 403);
        if ($de !== 'feito') throw new ErroApi('Marque como feito antes de aprovar.');
    }
    if ($de === 'feito' && CtxMan::ger() && $status !== 'aprovado' && $texto === '') throw new ErroApi('Diga o que falta para devolver a tarefa.');
    if ($status === 'falta_material' && $texto === '' && trim((string) $t['material']) === '') throw new ErroApi('Diga qual material está faltando.');
    // Controle de qualidade: serviço só fica "feito" com foto de como ficou.
    if ($status === 'feito' && cfg('man_foto_feito_obrigatoria', true) && !$fotos
        && !q("SELECT 1 FROM arquivos WHERE bu = 'manutencao' AND ref = ? AND tipo = 'depois'", [$id])->fetchColumn()) {
        throw new ErroApi('Tire a foto do serviço pronto para marcar como feito.');
    }
    man_fotos_novas($id, 'depois', $fotos);
    $agora = agora_sql();
    $sets = ['status = ?', 'atualizado_em = ?'];
    $args = [$status, $agora];
    if ($status === 'feito') { $sets[] = 'feito_em = ?'; $args[] = $agora; }
    if ($status === 'aprovado') { $sets[] = 'aprovado_em = ?'; $sets[] = 'aprovado_por = ?'; $args[] = $agora; $args[] = CtxMan::$u['id']; }
    if ($de === 'aprovado' || $de === 'feito') { if ($status !== 'aprovado') { $sets[] = 'aprovado_em = NULL'; $sets[] = 'aprovado_por = NULL'; } }
    if ($status === 'falta_material' && $texto !== '') { $sets[] = 'material = ?'; $args[] = mb_substr($texto, 0, 2000); }
    $args[] = $id;
    q('UPDATE man_tarefas SET ' . implode(', ', $sets) . ' WHERE id = ?', $args);
    man_reg($id, 'etapa', ETAPA_NOME[$de] . ' → ' . ETAPA_NOME[$status] . ($texto !== '' ? ': ' . $texto : ''));
    auditar('manutencao', 'man_tarefas', $id, 'status', CtxMan::$u['id'], ['status' => $de], ['status' => $status], $texto ?: null);
    evento_tarefa_manutencao($t, $status, CtxMan::$u['id']);
    return man_tarefa($id);
}

function man_registrar(string $id, string $tipo, string $texto): array
{
    if (!in_array($tipo, ['servico', 'obs'], true)) throw new ErroApi('Tipo inválido.');
    if ($texto === '') throw new ErroApi('Escreva o que foi feito ou a observação.');
    $t = man_buscar($id);
    if (!man_pode_mexer($t)) throw new ErroApi(CtxMan::$papel === 'consulta' ? 'Seu acesso é só de consulta.' : 'Essa tarefa é de outra pessoa.', 403);
    man_reg($id, $tipo, $texto);
    q('UPDATE man_tarefas SET atualizado_em = ? WHERE id = ?', [agora_sql(), $id]);
    return man_tarefa($id);
}

function man_excluir(string $id, string $motivo): array
{
    if (!CtxMan::ger()) throw new ErroApi('Só a gestão exclui tarefas.', 403);
    if ($motivo === '') throw new ErroApi('Diga o motivo da exclusão.');
    $t = man_buscar($id);
    apagar_fotos_de('manutencao', $id);
    q('DELETE FROM man_tarefas WHERE id = ?', [$id]);
    q('UPDATE lim_ocorrencias SET man_tarefa_id = NULL WHERE man_tarefa_id = ?', [$id]);
    auditar('manutencao', 'man_tarefas', $id, 'delete', CtxMan::$u['id'], $t, null, $motivo);
    return ['ok' => true];
}

/** Serviços feitos num dia (fuso de São Paulo): registros de serviço e tarefas concluídas. */
function man_dia(string $data): array
{
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $data)) $data = man_hoje();
    $tz = new DateTimeZone('America/Sao_Paulo');
    $ini = (new DateTimeImmutable($data . ' 00:00:00', $tz))->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s');
    $fim = (new DateTimeImmutable($data . ' 00:00:00', $tz))->modify('+1 day')->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s');
    $reg = q("SELECT r.id, r.tarefa_id, t.titulo, t.local, r.usuario_id, r.tipo, r.texto, r.em FROM man_registros r JOIN man_tarefas t ON t.id = r.tarefa_id
        WHERE r.em >= ? AND r.em < ? ORDER BY r.em", [$ini, $fim])->fetchAll();
    foreach ($reg as &$r) $r['em'] = iso_ts($r['em']);
    return ['data' => $data, 'registros' => $reg];
}

/** Grava fotos novas (antes = o que precisa fazer; depois = serviço pronto). No máximo 6 por tipo. */
function man_fotos_novas(string $id, string $tipo, array $fotos): void
{
    $fotos = array_values(array_filter($fotos, 'is_string'));
    if (!$fotos) return;
    $ja = (int) q('SELECT COUNT(*) FROM arquivos WHERE bu = ? AND ref = ? AND tipo = ?', ['manutencao', $id, $tipo])->fetchColumn();
    if ($ja + count($fotos) > 6) throw new ErroApi('No máximo 6 fotos de cada tipo por tarefa.');
    foreach ($fotos as $f) salvar_foto($f, 'manutencao', $id, $tipo, CtxMan::$u['id']);
    man_reg($id, 'obs', count($fotos) . ' foto(s) ' . ($tipo === 'antes' ? 'do que precisa fazer' : 'do serviço pronto'));
}

function man_foto(string $id, string $tipo, string $foto): array
{
    if (!in_array($tipo, ['antes', 'depois'], true)) throw new ErroApi('Tipo de foto inválido.');
    $t = man_buscar($id);
    if (!man_pode_mexer($t)) throw new ErroApi(CtxMan::$papel === 'consulta' ? 'Seu acesso é só de consulta.' : 'Essa tarefa é de outra pessoa.', 403);
    if ($t['status'] === 'aprovado' && !CtxMan::ger()) throw new ErroApi('Tarefa já aprovada.', 403);
    man_fotos_novas($id, $tipo, [$foto]);
    q('UPDATE man_tarefas SET atualizado_em = ? WHERE id = ?', [agora_sql(), $id]);
    return man_tarefa($id);
}

function man_foto_excluir(string $fotoId): array
{
    $a = e_uuid($fotoId) ? q("SELECT * FROM arquivos WHERE id = ? AND bu = 'manutencao'", [$fotoId])->fetch() : null;
    if (!$a) throw new ErroApi('Foto não encontrada.', 404);
    $t = man_buscar((string) $a['ref']);
    if (!CtxMan::ger() && $a['criado_por'] !== CtxMan::$u['id']) throw new ErroApi('Só quem tirou a foto ou a gestão pode apagar.', 403);
    if ($t['status'] === 'aprovado' && !CtxMan::ger()) throw new ErroApi('Tarefa já aprovada.', 403);
    apagar_foto($fotoId);
    auditar('manutencao', 'arquivos', $fotoId, 'delete', CtxMan::$u['id'], ['tarefa' => $t['id'], 'tipo' => $a['tipo']], null);
    return man_tarefa($t['id']);
}

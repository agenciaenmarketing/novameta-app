<?php
// Rotas /api/passeios/*: CRUD genérico, funções (antigas RPCs), usuários e IA.
declare(strict_types=1);

require_once __DIR__ . '/esquema.php';
require_once __DIR__ . '/regras.php';
require_once __DIR__ . '/crud.php';
require_once __DIR__ . '/ia.php';

const PAPEIS_PASSEIOS = ['coordenacao', 'financeiro', 'direcao', 'professor'];

function rotas_passeios(string $acao, string $metodo): never
{
    if ($metodo !== 'POST') throw new ErroApi('Use POST.', 405);
    $u = exigir_login();
    Ctx::definir($u, papeis($u, 'passeios'));
    $d = entrada();
    $t = (string) ($d['tabela'] ?? '');
    if ($acao === 'select' && $t === 'passeios') marcar_realizados();
    if ($acao === 'select') responder(crud_select($t, isset($d['filtro']) ? (array) $d['filtro'] : null));

    if ($acao === 'ia') {
        $txt = ia_gerar((string) ($d['tarefa'] ?? ''), $d['contexto'] ?? null);
        responder(['texto' => $txt]);
    }

    pdo()->beginTransaction();
    try {
        $r = match ($acao) {
            'insert' => crud_insert($t, (array) ($d['linhas'] ?? [])),
            'update' => crud_update($t, isset($d['filtro']) ? (array) $d['filtro'] : null, (array) ($d['patch'] ?? [])),
            'upsert' => crud_upsert($t, (array) ($d['linhas'] ?? []), (string) ($d['on_conflict'] ?? '')),
            'remove' => (crud_remove($t, isset($d['filtro']) ? (array) $d['filtro'] : null) ?? ['ok' => true]),
            'gerar_participacoes' => gerar_participacoes((string) ($d['passeio_id'] ?? '')),
            'status_pagamento' => status_pagamento((string) ($d['passeio_id'] ?? '')),
            'marcar_comunicado_enviado' => mudar_comunicado((string) ($d['id'] ?? ''), 'enviado'),
            'dispensar_comunicado' => mudar_comunicado((string) ($d['id'] ?? ''), 'dispensado'),
            'convidar' => negar('A gestão de usuários fica no Portal (novameta.app), com o administrador.'),
            'definir_papeis' => negar('A gestão de usuários fica no Portal (novameta.app), com o administrador.'),
            'importar' => importar((array) ($d['dados'] ?? [])),
            'ativar' => negar('A gestão de usuários fica no Portal (novameta.app), com o administrador.'),
            'excluir_usuario' => negar('A gestão de usuários fica no Portal (novameta.app), com o administrador.'),
            default => throw new ErroApi('Rota não encontrada.', 404),
        };
        pdo()->commit();
    } catch (Throwable $e) {
        if (pdo()->inTransaction()) pdo()->rollBack();
        throw $e;
    }
    responder($r);
}

/** Evento cuja data já passou vira "realizado" sozinho (uma vez por dia, registrado na auditoria). */
function marcar_realizados(): void
{
    $hoje = (new DateTimeImmutable('now', new DateTimeZone('America/Sao_Paulo')))->format('Y-m-d');
    // Viagem de vários dias: termina no último dia do plano mais longo.
    $ids = q("SELECT p.id, p.status FROM pas_passeios p LEFT JOIN pas_planos pl ON pl.passeio_id = p.id
        WHERE p.status IN ('aberto','em_cobranca','confirmado')
        GROUP BY p.id, p.status, p.data
        HAVING DATE_ADD(p.data, INTERVAL GREATEST(COALESCE(MAX(pl.dias), 1), 1) - 1 DAY) < ?", [$hoje])->fetchAll();
    foreach ($ids as $r) {
        $n = q("UPDATE pas_passeios SET status = 'realizado' WHERE id = ? AND status = ?", [$r['id'], $r['status']])->rowCount();
        if ($n) auditar('passeios', 'passeios', $r['id'], 'update', null, ['status' => $r['status']], ['status' => 'realizado'], 'automático: data do evento passou');
    }
}

/** Migração única do Supabase: só a Direção e só com o banco do Passeios vazio. */
function importar(array $dados): array
{
    if (!Ctx::dir()) negar();
    if ((int) q('SELECT COUNT(*) FROM pas_passeios')->fetchColumn() > 0) throw new ErroApi('Já existem eventos no sistema: a importação só roda com o banco vazio.');
    require_once dirname(__DIR__) . '/ferramentas/importar.php';
    return importar_dados($dados, Ctx::id());
}

function gerar_participacoes(string $passeioId): int
{
    if (!Ctx::coordOuDir()) negar();
    if (!passeio_editavel($passeioId)) negar('Passeio fechado: somente leitura.');
    $alunos = q('SELECT a.id, a.turma_id FROM alunos a JOIN pas_passeio_turmas pt ON pt.turma_id = a.turma_id AND pt.passeio_id = ?
                 WHERE a.ativo = 1 AND NOT EXISTS (SELECT 1 FROM pas_participacoes x WHERE x.passeio_id = ? AND x.aluno_id = a.id)', [$passeioId, $passeioId])->fetchAll();
    foreach ($alunos as $a) inserir_um('participacoes', ['passeio_id' => $passeioId, 'aluno_id' => $a['id'], 'turma_id' => $a['turma_id']]);
    return count($alunos);
}

/** Coordenação vê só Pago / Não pago (sem valores). */
function status_pagamento(string $passeioId): array
{
    if (!Ctx::staff()) return [];
    return array_map(fn ($r) => ['participacao_id' => $r['participacao_id'], 'pago' => in_array($r['status'], ['pago', 'isento'], true)],
        q('SELECT participacao_id, status FROM pas_cobrancas WHERE passeio_id = ?', [$passeioId])->fetchAll());
}

/** Qualquer perfil marca um disparo como enviado ou dispensado (registra quem e quando). */
function mudar_comunicado(string $id, string $status): array
{
    if (!Ctx::staff()) negar();
    $c = q('SELECT * FROM pas_comunicados WHERE id = ? FOR UPDATE', [$id])->fetch();
    if (!$c) throw new ErroApi('Comunicado não encontrado.', 404);
    if ($status === 'enviado' && $c['chave'] === 'oficial' && $c['status'] !== 'aprovado') negar('O comunicado oficial precisa ser aprovado pela Direção antes do envio.');
    if ($status === 'dispensado' && $c['chave'] === 'oficial') negar('O comunicado oficial não pode ser dispensado.');
    if (!passeio_editavel($c['passeio_id'])) negar('Passeio fechado: somente leitura.');
    q('UPDATE pas_comunicados SET status = ?, enviado_por = ?, enviado_em = ? WHERE id = ?', [$status, Ctx::id(), agora_sql(), $id]);
    auditar('passeios', 'comunicados', $id, 'update', Ctx::id(), ['status' => $c['status']], ['status' => $status]);
    return ['ok' => true];
}

function convidar(string $email, string $nome, string $papel, mixed $retorno): array
{
    if (!Ctx::dir()) negar('Somente a Direção gerencia usuários.');
    if (!in_array($papel, PAPEIS_PASSEIOS, true)) throw new ErroApi('Papel inválido.');
    $email = normalizar_email($email);
    $nome = trim($nome) ?: strstr($email, '@', true);
    $u = q('SELECT id, senha_hash FROM usuarios WHERE email = ?', [$email])->fetch();
    if ($u) {
        // Login único: a pessoa já usa outra BU; só ganha o papel aqui.
        if (q("SELECT 1 FROM usuario_papeis WHERE usuario_id = ? AND bu = 'passeios'", [$u['id']])->fetchColumn()) throw new ErroApi('E-mail já cadastrado.');
        q("INSERT INTO usuario_papeis (usuario_id, bu, papel) VALUES (?, 'passeios', ?)", [$u['id'], $papel]);
        auditar('passeios', 'user_roles', $u['id'], 'insert', Ctx::id(), null, ['papel' => $papel]);
        if ($u['senha_hash']) return ['user_id' => $u['id'], 'link' => null, 'email_enviado' => false];
        $id = $u['id'];
    } else {
        $id = uuid();
        q('INSERT INTO usuarios (id, nome, email, criado_em) VALUES (?,?,?,?)', [$id, mb_substr($nome, 0, 160), $email, agora_sql()]);
        q("INSERT INTO usuario_papeis (usuario_id, bu, papel) VALUES (?, 'passeios', ?)", [$id, $papel]);
        auditar('comum', 'usuarios', $id, 'insert', Ctx::id(), null, ['id' => $id, 'nome' => $nome, 'email' => $email, 'papel' => $papel]);
    }
    $link = criar_link($id, 'convite', is_string($retorno) ? $retorno : null);
    $ok = enviar_email($email, 'Convite — Nova Meta Eventos',
        "Olá, $nome.\n\nVocê foi convidado(a) para o sistema Nova Meta Eventos do Colégio Nova Meta.\nPara criar sua senha e entrar, abra o link abaixo (vale por 7 dias):\n\n$link\n\nColégio Nova Meta");
    return ['user_id' => $id, 'link' => $link, 'email_enviado' => $ok];
}

function definir_papeis(string $userId, array $papeis): array
{
    if (!Ctx::dir()) negar('Somente a Direção gerencia usuários.');
    $papeis = array_values(array_unique(array_filter($papeis, fn ($p) => in_array($p, PAPEIS_PASSEIOS, true))));
    if ($userId === Ctx::id() && !in_array('direcao', $papeis, true)) throw new ErroApi('Você não pode remover o próprio papel de Direção.');
    if (!q('SELECT 1 FROM usuarios WHERE id = ?', [$userId])->fetchColumn()) throw new ErroApi('Usuário não encontrado.', 404);
    $antes = q("SELECT papel FROM usuario_papeis WHERE usuario_id = ? AND bu = 'passeios'", [$userId])->fetchAll(PDO::FETCH_COLUMN);
    q("DELETE FROM usuario_papeis WHERE usuario_id = ? AND bu = 'passeios'", [$userId]);
    foreach ($papeis as $p) q("INSERT INTO usuario_papeis (usuario_id, bu, papel) VALUES (?, 'passeios', ?)", [$userId, $p]);
    auditar('passeios', 'user_roles', $userId, 'update', Ctx::id(), $antes, $papeis);
    return ['ok' => true];
}

/** Apaga a conta (login, papéis, sessões). Registros antigos guardam só o id de quem fez. */
function excluir_usuario(string $userId): array
{
    if (!Ctx::dir()) negar('Somente a Direção gerencia usuários.');
    if ($userId === Ctx::id()) negar('Você não pode apagar a sua própria conta.');
    $u = q('SELECT id, nome, email FROM usuarios WHERE id = ? FOR UPDATE', [$userId])->fetch();
    if (!$u) throw new ErroApi('Usuário não encontrado.', 404);
    $papeis = q('SELECT bu, papel FROM usuario_papeis WHERE usuario_id = ?', [$userId])->fetchAll();
    q('DELETE FROM usuarios WHERE id = ?', [$userId]);
    auditar('passeios', 'profiles', $userId, 'delete', Ctx::id(), ['nome' => $u['nome'], 'email' => $u['email'], 'papeis' => $papeis], null);
    return ['ok' => true];
}

function ativar(string $userId, bool $ativo): array
{
    if (!Ctx::dir()) negar('Somente a Direção gerencia usuários.');
    $r = crud_update('profiles', ['id' => $userId], ['ativo' => $ativo]);
    if (!$r) throw new ErroApi('Usuário não encontrado.', 404);
    if (!$ativo) q('DELETE FROM sessoes WHERE usuario_id = ?', [$userId]);
    return ['ok' => true];
}

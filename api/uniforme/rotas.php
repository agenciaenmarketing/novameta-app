<?php
// Rotas /api/uniforme/*: o front v4 guarda coleções de documentos; aqui ficam permissões, auditoria e sincronização.
// carregar → tudo o que o papel pode ver; mudancas → só o que mudou desde o último seq; gravar → lote de set/update/delete.
declare(strict_types=1);

require_once __DIR__ . '/alunos.php';

const PAPEIS_UNIFORME = ['direcao', 'secretaria', 'consulta'];

/** Coleções que cada papel lê. Alunos vêm da base comum. */
const LEITURA_UNIFORME = [
    'direcao' => ['config', 'produtos', 'fornecedores', 'alunos', 'vendas', 'pedidosForn', 'ajustes', 'financeiro', 'cupons', 'professores', 'auditoria'],
    'secretaria' => ['config', 'produtos', 'fornecedores', 'alunos', 'vendas', 'pedidosForn', 'ajustes', 'cupons', 'professores'],
    'consulta' => ['config', 'produtos', 'alunos', 'vendas'],
];

final class CtxUni
{
    public static array $u = [];
    public static string $papel = '';
    public static function dir(): bool { return self::$papel === 'direcao'; }
    public static function sec(): bool { return self::$papel === 'secretaria'; }
}

function negar_uni(string $msg = 'Seu acesso não permite fazer isso.'): never { throw new ErroApi($msg, 403); }

/** Maior papel do usuário no Uniforme (direção > secretaria > consulta). */
function papel_uniforme(array $u): string
{
    $p = papeis($u, 'uniforme');
    foreach (PAPEIS_UNIFORME as $x) if (in_array($x, $p, true)) return $x;
    return '';
}

function rotas_uniforme(string $acao, string $metodo): never
{
    if ($metodo !== 'POST') throw new ErroApi('Use POST.', 405);
    $u = exigir_login();
    CtxUni::$u = $u;
    CtxUni::$papel = papel_uniforme($u);
    if (!CtxUni::$papel) negar_uni('Você não tem acesso ao Uniforme. Peça à Direção.');
    $d = entrada();

    if ($acao === 'carregar') responder(uni_carregar());
    if ($acao === 'mudancas') responder(uni_mudancas((int) ($d['desde'] ?? 0)));
    if ($acao === 'usuarios') responder(uni_usuarios());

    pdo()->beginTransaction();
    try {
        $r = match ($acao) {
            'gravar' => uni_gravar((array) ($d['ops'] ?? [])),
            'numero' => uni_numero((string) ($d['tipo'] ?? ''), (int) ($d['minimo'] ?? 0)),
            'convidar' => throw new ErroApi('A gestão de usuários fica no Portal (novameta.app), com o administrador.', 403),
            'definir_papel' => throw new ErroApi('A gestão de usuários fica no Portal (novameta.app), com o administrador.', 403),
            'ativar' => throw new ErroApi('A gestão de usuários fica no Portal (novameta.app), com o administrador.', 403),
            default => throw new ErroApi('Rota não encontrada.', 404),
        };
        pdo()->commit();
    } catch (Throwable $e) {
        if (pdo()->inTransaction()) pdo()->rollBack();
        throw $e;
    }
    responder($r);
}

function colecoes_visiveis(): array { return LEITURA_UNIFORME[CtxUni::$papel] ?? []; }

function seq_atual(): int { return (int) q("SELECT valor FROM uni_contadores WHERE nome = 'seq'")->fetchColumn(); }

function uni_carregar(): array
{
    $cols = colecoes_visiveis();
    $docs = array_fill_keys($cols, []);
    $seq = seq_atual(); // lido antes: o que entrar depois chega no próximo "mudancas"
    $bloco = array_values(array_diff($cols, ['alunos']));
    if ($bloco) {
        $params = [];
        foreach (q('SELECT colecao, id, dados FROM uni_docs WHERE removido = 0 AND ' . uni_in('colecao', $bloco, $params), $params) as $r) {
            $docs[$r['colecao']][$r['id']] = json_decode($r['dados'], true);
        }
    }
    if (in_array('alunos', $cols, true)) $docs['alunos'] = alunos_para_uniforme(null);
    return [
        'docs' => $docs,
        'seq' => $seq,
        'alunosEm' => alunos_marca(),
        'eu' => ['id' => CtxUni::$u['id'], 'nome' => CtxUni::$u['nome'], 'email' => CtxUni::$u['email'], 'papel' => CtxUni::$papel],
        'nomes' => q('SELECT id, nome FROM usuarios')->fetchAll(PDO::FETCH_KEY_PAIR),
    ];
}

/** Só o que mudou desde $desde. Alunos voltam inteiros quando a base comum muda (importação do SophiA). */
function uni_mudancas(int $desde): array
{
    $cols = array_values(array_diff(colecoes_visiveis(), ['alunos']));
    $out = [];
    $seq = seq_atual();
    if ($cols && $seq > $desde) {
        $params = [$desde];
        $st = q('SELECT colecao, id, dados, removido FROM uni_docs WHERE seq > ? AND ' . uni_in('colecao', $cols, $params) . ' ORDER BY seq', $params);
        foreach ($st as $r) $out[] = ['c' => $r['colecao'], 'id' => $r['id'], 'dados' => $r['removido'] ? null : json_decode($r['dados'], true)];
    }
    $r = ['docs' => $out, 'seq' => $seq, 'alunosEm' => alunos_marca()];
    if (in_array('alunos', colecoes_visiveis(), true) && (entrada()['alunosEm'] ?? null) !== $r['alunosEm']) {
        $r['alunos'] = alunos_para_uniforme(null);
    }
    return $r;
}

/** Regras de escrita por papel e coleção. $antes = documento atual (null se novo). */
function pode_gravar_uni(string $op, string $c, ?array $antes, ?array $novo): bool
{
    if (CtxUni::dir()) return true;
    if (!CtxUni::sec()) return false;
    return match ($c) {
        'vendas' => $op !== 'delete' && !(($antes['cancelada'] ?? false) && $op === 'update' && !($novo['cancelada'] ?? true)),
        'alunos', 'professores' => $op !== 'delete',
        // Secretaria registra entrada avulsa, devolução, troca e perda; contagem de inventário e desfazer ajuste são da Direção.
        'ajustes' => $op === 'set' && $antes === null && ($novo['motivo'] ?? '') !== 'Contagem de inventário',
        // Pedidos às confecções: cria, edita e registra chegada; só exclui rascunho.
        'pedidosForn' => $op !== 'delete' || ($antes['status'] ?? '') === 'rascunho',
        // O front grava o próprio registro de auditoria; nunca altera um existente.
        'auditoria' => $op === 'set' && $antes === null,
        default => false, // config, produtos, fornecedores, financeiro, cupons: Direção
    };
}

function proximo_seq(): int
{
    q("UPDATE uni_contadores SET valor = LAST_INSERT_ID(valor + 1) WHERE nome = 'seq'");
    return (int) pdo()->lastInsertId();
}

/** Lote de operações numa transação: [{op: set|update|delete, c, id, dados}]. */
function uni_gravar(array $ops): array
{
    if (!$ops || count($ops) > 500) throw new ErroApi('Lote vazio ou grande demais.');
    $todas = LEITURA_UNIFORME['direcao'];
    $seq = 0;
    foreach ($ops as $o) {
        $op = (string) ($o['op'] ?? '');
        $c = (string) ($o['c'] ?? '');
        $id = (string) ($o['id'] ?? '');
        if (!in_array($op, ['set', 'update', 'delete'], true) || !in_array($c, $todas, true)) throw new ErroApi('Operação inválida.');
        if ($id === '' || strlen($id) > 80 || !preg_match('/^[\w.-]+$/', $id)) throw new ErroApi('Identificador inválido.');
        $dados = $o['dados'] ?? null;
        if ($op !== 'delete' && !is_array($dados)) throw new ErroApi('Dados inválidos.');

        if ($c === 'alunos') {
            if ($op === 'delete') throw new ErroApi('Aluno não se exclui: marque como inativo.');
            if (!pode_gravar_uni($op, $c, null, $dados)) negar_uni();
            aluno_do_uniforme($id, $op, $dados);
            continue;
        }
        $atual = q('SELECT dados, removido FROM uni_docs WHERE colecao = ? AND id = ? FOR UPDATE', [$c, $id])->fetch();
        $antes = $atual && !$atual['removido'] ? json_decode($atual['dados'], true) : null;
        if ($op === 'update' && $antes === null) throw new ErroApi('Registro não encontrado (pode ter sido excluído por outra pessoa). Recarregue a página.', 409);
        $novo = match ($op) { 'set' => $dados, 'update' => array_replace($antes, $dados), 'delete' => null };
        if (!pode_gravar_uni($op, $c, $antes, $novo)) negar_uni();
        $json = $novo === null ? ($atual['dados'] ?? '{}') : json_encode($novo, JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION);
        if (strlen($json) > 4_000_000) throw new ErroApi('Registro grande demais.');
        $seq = proximo_seq();
        q('INSERT INTO uni_docs (colecao, id, dados, removido, seq, atualizado_em, atualizado_por) VALUES (?,?,?,?,?,?,?)
           ON DUPLICATE KEY UPDATE dados = VALUES(dados), removido = VALUES(removido), seq = VALUES(seq), atualizado_em = VALUES(atualizado_em), atualizado_por = VALUES(atualizado_por)',
          [$c, $id, $json, $op === 'delete' ? 1 : 0, $seq, agora_sql(), CtxUni::$u['id']]);
        // A auditoria do front já é um registro; não duplica.
        if ($c !== 'auditoria') auditar('uniforme', $c, $id, $op === 'set' && $antes === null ? 'insert' : $op, CtxUni::$u['id'], $antes, $op === 'update' ? $dados : $novo);
    }
    return ['ok' => true, 'seq' => $seq ?: seq_atual()];
}

/** Próximo número de venda/pedido, nunca repetido. $minimo cobre números já usados antes da API. */
function uni_numero(string $tipo, int $minimo): array
{
    if (!in_array($tipo, ['venda', 'pedido'], true)) throw new ErroApi('Tipo inválido.');
    if (!CtxUni::dir() && !CtxUni::sec()) negar_uni();
    q('UPDATE uni_contadores SET valor = LAST_INSERT_ID(GREATEST(valor, ?) + 1) WHERE nome = ?', [max(0, $minimo), $tipo]);
    return ['numero' => (int) pdo()->lastInsertId()];
}

/* ---------- usuários do Uniforme (só Direção) ---------- */

function uni_usuarios(): array
{
    if (!CtxUni::dir()) negar_uni('Somente a Direção gerencia usuários.');
    return ['usuarios' => array_map(fn ($r) => ['id' => $r['id'], 'nome' => $r['nome'], 'email' => $r['email'], 'ativo' => (bool) $r['ativo'], 'papel' => $r['papel'], 'pendente' => !$r['tem_senha']],
        q("SELECT u.id, u.nome, u.email, u.ativo, u.senha_hash IS NOT NULL AS tem_senha, p.papel FROM usuarios u
           JOIN usuario_papeis p ON p.usuario_id = u.id AND p.bu = 'uniforme' ORDER BY u.ativo DESC, u.nome")->fetchAll())];
}

function uni_convidar(string $email, string $nome, string $papel, mixed $retorno): array
{
    if (!CtxUni::dir()) negar_uni('Somente a Direção gerencia usuários.');
    if (!in_array($papel, PAPEIS_UNIFORME, true)) throw new ErroApi('Papel inválido.');
    $email = normalizar_email($email);
    $nome = trim($nome) ?: strstr($email, '@', true);
    $u = q('SELECT id, senha_hash FROM usuarios WHERE email = ?', [$email])->fetch();
    if ($u) {
        // Login único: a pessoa já usa outra BU; só ganha o papel aqui.
        if (q("SELECT 1 FROM usuario_papeis WHERE usuario_id = ? AND bu = 'uniforme'", [$u['id']])->fetchColumn()) throw new ErroApi('Essa pessoa já tem acesso ao Uniforme.');
        q("INSERT INTO usuario_papeis (usuario_id, bu, papel) VALUES (?, 'uniforme', ?)", [$u['id'], $papel]);
        auditar('uniforme', 'user_roles', $u['id'], 'insert', CtxUni::$u['id'], null, ['papel' => $papel]);
        if ($u['senha_hash']) return ['user_id' => $u['id'], 'link' => null, 'email_enviado' => false];
        $id = $u['id'];
    } else {
        $id = uuid();
        q('INSERT INTO usuarios (id, nome, email, criado_em) VALUES (?,?,?,?)', [$id, mb_substr($nome, 0, 160), $email, agora_sql()]);
        q("INSERT INTO usuario_papeis (usuario_id, bu, papel) VALUES (?, 'uniforme', ?)", [$id, $papel]);
        auditar('comum', 'usuarios', $id, 'insert', CtxUni::$u['id'], null, ['id' => $id, 'nome' => $nome, 'email' => $email, 'bu' => 'uniforme', 'papel' => $papel]);
    }
    $link = criar_link($id, 'convite', is_string($retorno) ? $retorno : null);
    $ok = enviar_email($email, 'Convite — Uniformes Nova Meta',
        "Olá, $nome.\n\nVocê foi convidado(a) para o sistema de Uniformes do Colégio Nova Meta.\nPara criar sua senha e entrar, abra o link abaixo (vale por 7 dias):\n\n$link\n\nColégio Nova Meta");
    return ['user_id' => $id, 'link' => $link, 'email_enviado' => $ok];
}

function uni_definir_papel(string $userId, string $papel): array
{
    if (!CtxUni::dir()) negar_uni('Somente a Direção gerencia usuários.');
    if ($papel !== '' && !in_array($papel, PAPEIS_UNIFORME, true)) throw new ErroApi('Papel inválido.');
    if ($userId === CtxUni::$u['id'] && $papel !== 'direcao') throw new ErroApi('Você não pode remover o próprio acesso de Direção.');
    if (!q('SELECT 1 FROM usuarios WHERE id = ?', [$userId])->fetchColumn()) throw new ErroApi('Usuário não encontrado.', 404);
    $antes = q("SELECT papel FROM usuario_papeis WHERE usuario_id = ? AND bu = 'uniforme'", [$userId])->fetchAll(PDO::FETCH_COLUMN);
    q("DELETE FROM usuario_papeis WHERE usuario_id = ? AND bu = 'uniforme'", [$userId]);
    if ($papel !== '') q("INSERT INTO usuario_papeis (usuario_id, bu, papel) VALUES (?, 'uniforme', ?)", [$userId, $papel]);
    auditar('uniforme', 'user_roles', $userId, 'update', CtxUni::$u['id'], $antes, $papel === '' ? [] : [$papel]);
    return ['ok' => true];
}

/** Desativar vale para o login único (todas as BUs) e derruba as sessões. */
function uni_ativar(string $userId, bool $ativo): array
{
    if (!CtxUni::dir()) negar_uni('Somente a Direção gerencia usuários.');
    if ($userId === CtxUni::$u['id'] && !$ativo) throw new ErroApi('Você não pode desativar a si mesmo.');
    $antes = q('SELECT ativo FROM usuarios WHERE id = ?', [$userId])->fetchColumn();
    if ($antes === false) throw new ErroApi('Usuário não encontrado.', 404);
    q('UPDATE usuarios SET ativo = ? WHERE id = ?', [(int) $ativo, $userId]);
    if (!$ativo) q('DELETE FROM sessoes WHERE usuario_id = ?', [$userId]);
    auditar('comum', 'usuarios', $userId, 'update', CtxUni::$u['id'], ['ativo' => (bool) $antes], ['ativo' => $ativo]);
    return ['ok' => true];
}

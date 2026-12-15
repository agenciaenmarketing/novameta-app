<?php
// Gestão de usuários do novameta.app (só administradores do Portal): convite, acessos por sistema, ativar, excluir.
declare(strict_types=1);

function exigir_admin_portal(array $u): void
{
    if (!admin_portal($u)) throw new ErroApi('Só a Direção (administrador do Portal) faz isso.', 403);
}

function usuarios_listar(): array
{
    $rows = q('SELECT id, nome, email, ativo, senha_hash IS NOT NULL AS tem_senha, criado_em FROM usuarios ORDER BY ativo DESC, nome')->fetchAll();
    $pap = [];
    foreach (q('SELECT usuario_id, bu, papel FROM usuario_papeis')->fetchAll() as $p) $pap[$p['usuario_id']][$p['bu']][] = $p['papel'];
    $cat = [];
    foreach (PAPEIS_BU as $bu => $c) $cat[] = ['bu' => $bu, 'nome' => $c['nome'], 'multi' => $c['multi'], 'papeis' => $c['papeis']];
    return [
        'sistemas' => $cat,
        'usuarios' => array_map(function ($r) use ($pap) {
            $p = $pap[$r['id']] ?? [];
            $admin = in_array('admin', $p['portal'] ?? [], true);
            unset($p['portal']);
            return ['id' => $r['id'], 'nome' => $r['nome'], 'email' => $r['email'], 'ativo' => (bool) $r['ativo'],
                'pendente' => !$r['tem_senha'], 'admin' => $admin, 'papeis' => (object) $p];
        }, $rows),
    ];
}

/** Valida { bu: [papel, ...] } contra o catálogo. */
function usuarios_papeis_validos(array $papeis): array
{
    $out = [];
    foreach ($papeis as $bu => $lista) {
        if (!isset(PAPEIS_BU[$bu])) continue;
        $lista = array_values(array_unique(array_filter((array) $lista, fn ($p) => is_string($p) && isset(PAPEIS_BU[$bu]['papeis'][$p]))));
        if (!PAPEIS_BU[$bu]['multi']) $lista = array_slice($lista, 0, 1);
        if ($lista) $out[$bu] = $lista;
    }
    return $out;
}

function usuarios_gravar_papeis(string $id, array $papeis, bool $admin): void
{
    q("DELETE FROM usuario_papeis WHERE usuario_id = ?", [$id]);
    foreach ($papeis as $bu => $lista) foreach ($lista as $p) q('INSERT INTO usuario_papeis (usuario_id, bu, papel) VALUES (?,?,?)', [$id, $bu, $p]);
    if ($admin) q("INSERT INTO usuario_papeis (usuario_id, bu, papel) VALUES (?, 'portal', 'admin')", [$id]);
}

function usuarios_papeis_atuais(string $id): array
{
    $out = [];
    foreach (q('SELECT bu, papel FROM usuario_papeis WHERE usuario_id = ? ORDER BY bu, papel', [$id])->fetchAll() as $p) $out[$p['bu']][] = $p['papel'];
    return $out;
}

function usuarios_convite_email(string $email, string $nome, string $link): bool
{
    return enviar_email($email, 'Convite — Colégio Nova Meta',
        "Olá, $nome.\n\nVocê foi convidado(a) para os sistemas do Colégio Nova Meta (novameta.app).\nPara criar sua senha e entrar, abra o link abaixo (vale por 7 dias):\n\n$link\n\nColégio Nova Meta");
}

function usuarios_convidar(array $eu, array $d): array
{
    $email = normalizar_email($d['email'] ?? '');
    $nome = trim((string) ($d['nome'] ?? '')) ?: strstr($email, '@', true);
    $papeis = usuarios_papeis_validos((array) ($d['papeis'] ?? []));
    $admin = !empty($d['admin']);
    if (!$papeis && !$admin) throw new ErroApi('Escolha pelo menos um sistema para essa pessoa.');
    if (q('SELECT 1 FROM usuarios WHERE email = ?', [$email])->fetchColumn()) throw new ErroApi('Esse e-mail já tem conta. Mude os acessos na lista.');
    $id = uuid();
    pdo()->beginTransaction();
    q('INSERT INTO usuarios (id, nome, email, criado_em) VALUES (?,?,?,?)', [$id, mb_substr($nome, 0, 160), $email, agora_sql()]);
    usuarios_gravar_papeis($id, $papeis, $admin);
    auditar('comum', 'usuarios', $id, 'insert', $eu['id'], null, ['nome' => $nome, 'email' => $email, 'papeis' => $papeis, 'admin' => $admin]);
    pdo()->commit();
    $link = criar_link($id, 'convite', null);
    return ['id' => $id, 'link' => $link, 'email_enviado' => usuarios_convite_email($email, $nome, $link)];
}

function usuarios_salvar(array $eu, array $d): array
{
    $id = (string) ($d['id'] ?? '');
    $u = q('SELECT id, nome FROM usuarios WHERE id = ?', [$id])->fetch();
    if (!$u) throw new ErroApi('Usuário não encontrado.', 404);
    $papeis = usuarios_papeis_validos((array) ($d['papeis'] ?? []));
    $admin = !empty($d['admin']);
    if ($id === $eu['id'] && !$admin) throw new ErroApi('Você não pode tirar o seu próprio acesso de administrador.');
    $nome = trim((string) ($d['nome'] ?? '')) ?: $u['nome'];
    $antes = usuarios_papeis_atuais($id);
    pdo()->beginTransaction();
    q('UPDATE usuarios SET nome = ? WHERE id = ?', [mb_substr($nome, 0, 160), $id]);
    usuarios_gravar_papeis($id, $papeis, $admin);
    auditar('comum', 'usuario_papeis', $id, 'update', $eu['id'], ['nome' => $u['nome'], 'papeis' => $antes], ['nome' => $nome, 'papeis' => usuarios_papeis_atuais($id)]);
    pdo()->commit();
    return ['ok' => true];
}

function usuarios_ativar(array $eu, string $id, bool $ativo): array
{
    if ($id === $eu['id'] && !$ativo) throw new ErroApi('Você não pode desativar a sua própria conta.');
    $u = q('SELECT ativo FROM usuarios WHERE id = ?', [$id])->fetch();
    if (!$u) throw new ErroApi('Usuário não encontrado.', 404);
    q('UPDATE usuarios SET ativo = ? WHERE id = ?', [$ativo ? 1 : 0, $id]);
    if (!$ativo) q('DELETE FROM sessoes WHERE usuario_id = ?', [$id]);
    auditar('comum', 'usuarios', $id, 'update', $eu['id'], ['ativo' => (bool) $u['ativo']], ['ativo' => $ativo]);
    return ['ok' => true];
}

function usuarios_excluir(array $eu, string $id, string $motivo): array
{
    if ($id === $eu['id']) throw new ErroApi('Você não pode apagar a sua própria conta.');
    if (trim($motivo) === '') throw new ErroApi('Diga o motivo da exclusão.');
    $u = q('SELECT id, nome, email FROM usuarios WHERE id = ?', [$id])->fetch();
    if (!$u) throw new ErroApi('Usuário não encontrado.', 404);
    $antes = ['nome' => $u['nome'], 'email' => $u['email'], 'papeis' => usuarios_papeis_atuais($id)];
    q('DELETE FROM usuarios WHERE id = ?', [$id]);
    auditar('comum', 'usuarios', $id, 'delete', $eu['id'], $antes, null, $motivo);
    return ['ok' => true];
}

/** Novo link de convite (quem ainda não criou senha) ou de nova senha. */
function usuarios_link(array $eu, string $id): array
{
    $u = q('SELECT id, nome, email, ativo, senha_hash IS NOT NULL AS tem_senha FROM usuarios WHERE id = ?', [$id])->fetch();
    if (!$u) throw new ErroApi('Usuário não encontrado.', 404);
    if (!$u['ativo']) throw new ErroApi('Ative a conta antes de mandar o link.');
    $tipo = $u['tem_senha'] ? 'recuperacao' : 'convite';
    $link = criar_link($id, $tipo, null);
    $ok = $tipo === 'convite' ? usuarios_convite_email($u['email'], $u['nome'], $link)
        : enviar_email($u['email'], 'Nova senha — Colégio Nova Meta', "Olá, {$u['nome']}.\n\nPara criar uma nova senha, abra o link abaixo (vale por 2 horas):\n\n$link\n\nColégio Nova Meta");
    auditar('comum', 'usuarios', $id, 'link_' . $tipo, $eu['id'], null, null);
    return ['link' => $link, 'tipo' => $tipo, 'email_enviado' => $ok];
}

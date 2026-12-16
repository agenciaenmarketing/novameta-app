<?php
// Avisos internos (Portal): público-alvo (todos, perfil, setor, pessoa), agenda (publicar em / expira em), fixar no topo,
// prioridade e categoria editáveis, confirmação de leitura com relatório e anexos (PDF, imagem, link de vídeo).
declare(strict_types=1);

const AVISO_PUBLICOS = ['todos', 'perfil', 'setor', 'pessoa'];
const AVISO_CATEGORIAS_PADRAO = ['Geral', 'Pedagógico', 'Administrativo', 'Eventos', 'Segurança', 'RH'];

function aviso_categorias(): array
{
    $l = json_decode(config_geral('avisos_categorias'), true);
    return is_array($l) && $l ? $l : AVISO_CATEGORIAS_PADRAO;
}

/** Perfis (papéis) e setores (sistemas) do usuário, para saber quais avisos ele recebe. */
function aviso_alvos(array $u): array
{
    $r = q('SELECT bu, papel FROM usuario_papeis WHERE usuario_id = ?', [$u['id']])->fetchAll();
    return ['setores' => array_values(array_unique(array_column($r, 'bu'))), 'perfis' => array_values(array_unique(array_column($r, 'papel')))];
}

function aviso_para(array $a, array $u, ?array $alvos = null): bool
{
    $v = json_decode((string) $a['publico_valores'], true) ?: [];
    if ($a['publico_tipo'] === 'todos') return true;
    if ($a['publico_tipo'] === 'pessoa') return in_array($u['id'], $v, true);
    $alvos ??= aviso_alvos($u);
    return (bool) array_intersect($v, $a['publico_tipo'] === 'perfil' ? $alvos['perfis'] : $alvos['setores']);
}

/** Quem deveria ler (usuários ativos do público). */
function aviso_destinatarios(array $a): array
{
    $us = q('SELECT id, nome, email, ativo FROM usuarios WHERE ativo = 1 ORDER BY nome')->fetchAll();
    $pap = [];
    foreach (q('SELECT usuario_id, bu, papel FROM usuario_papeis')->fetchAll() as $p) { $pap[$p['usuario_id']]['setores'][] = $p['bu']; $pap[$p['usuario_id']]['perfis'][] = $p['papel']; }
    return array_values(array_filter($us, fn ($u) => aviso_para($a, $u, ['setores' => $pap[$u['id']]['setores'] ?? [], 'perfis' => $pap[$u['id']]['perfis'] ?? []])));
}

function aviso_linha(array $a, ?array $lido, bool $gestao): array
{
    $out = [
        'id' => $a['id'], 'titulo' => $a['titulo'], 'texto' => $a['texto'], 'categoria' => $a['categoria'], 'prioridade' => (int) $a['prioridade'],
        'publico_tipo' => $a['publico_tipo'], 'publico_valores' => json_decode((string) $a['publico_valores'], true) ?: [],
        'publicar_em' => iso_ts($a['publicar_em']), 'expira_em' => $a['expira_em'] ? iso_ts($a['expira_em']) : null,
        'fixado' => (bool) $a['fixado'], 'exige_leitura' => (bool) $a['exige_leitura'], 'links' => json_decode((string) $a['links'], true) ?: [],
        'autor' => $a['autor'] ?? null, 'criado_em' => iso_ts($a['criado_em']),
        'anexos' => array_map(fn ($r) => ['id' => $r['id'], 'nome' => $r['nome'] ?: 'anexo', 'mime' => $r['mime']],
            q("SELECT id, nome, mime FROM arquivos WHERE bu = 'avisos' AND ref = ? ORDER BY criado_em", [$a['id']])->fetchAll()),
        'lido_em' => $lido ? iso_ts($lido['lido_em']) : null,
    ];
    $agora = agora_sql();
    $out['situacao'] = $a['publicar_em'] > $agora ? 'agendado' : ($a['expira_em'] && $a['expira_em'] <= $agora ? 'expirado' : 'no_ar');
    if ($gestao && $a['exige_leitura']) {
        $dest = aviso_destinatarios($a);
        $lidos = q('SELECT usuario_id FROM aviso_leituras WHERE aviso_id = ?', [$a['id']])->fetchAll(PDO::FETCH_COLUMN);
        $out['leitura'] = ['total' => count($dest), 'lidos' => count(array_intersect(array_column($dest, 'id'), $lidos))];
    }
    return $out;
}

/** Avisos que o usuário vê agora (no ar e para ele). A gestão (admin) também vê agendados e expirados com filtro. */
function avisos_listar(array $u, array $f): array
{
    $gestao = admin_portal($u) && !empty($f['gestao']);
    $agora = agora_sql();
    $w = ['a.removido = 0']; $p = [];
    if (!$gestao) { $w[] = 'a.publicar_em <= ?'; $w[] = '(a.expira_em IS NULL OR a.expira_em > ?)'; array_push($p, $agora, $agora); }
    if ($c = trim((string) ($f['categoria'] ?? ''))) { $w[] = 'a.categoria = ?'; $p[] = $c; }
    $rows = q('SELECT a.*, us.nome autor FROM avisos a LEFT JOIN usuarios us ON us.id = a.autor_id WHERE ' . implode(' AND ', $w)
        . ' ORDER BY a.fixado DESC, a.prioridade DESC, a.publicar_em DESC LIMIT 300', $p)->fetchAll();
    $alvos = aviso_alvos($u);
    $lidos = [];
    foreach (q('SELECT aviso_id, lido_em FROM aviso_leituras WHERE usuario_id = ?', [$u['id']])->fetchAll() as $l) $lidos[$l['aviso_id']] = $l;
    $out = [];
    foreach ($rows as $a) if ($gestao || aviso_para($a, $u, $alvos)) $out[] = aviso_linha($a, $lidos[$a['id']] ?? null, $gestao);
    $r = ['avisos' => $out, 'categorias' => aviso_categorias(), 'gestao' => admin_portal($u),
        'nao_lidos' => avisos_nao_lidos($u)];
    if ($r['gestao']) $r['opcoes'] = aviso_opcoes();
    return $r;
}

/** Opções do público-alvo para o editor: setores (sistemas), perfis (papéis) e pessoas ativas. */
function aviso_opcoes(): array
{
    $setores = []; $perfis = [];
    foreach (PAPEIS_BU as $bu => $c) {
        $setores[$bu] = $c['nome'];
        foreach ($c['papeis'] as $k => $n) $perfis[$k] = isset($perfis[$k]) && $perfis[$k] !== $n ? $perfis[$k] . ' / ' . $n : $n;
    }
    return ['setores' => $setores, 'perfis' => $perfis, 'pessoas' => q('SELECT id, nome FROM usuarios WHERE ativo = 1 ORDER BY nome')->fetchAll()];
}

/** Quantos avisos no ar o usuário ainda não leu (para o menu). */
function avisos_nao_lidos(array $u): int
{
    $agora = agora_sql();
    $rows = q('SELECT a.id, a.publico_tipo, a.publico_valores FROM avisos a LEFT JOIN aviso_leituras l ON l.aviso_id = a.id AND l.usuario_id = ?
        WHERE a.removido = 0 AND a.publicar_em <= ? AND (a.expira_em IS NULL OR a.expira_em > ?) AND l.aviso_id IS NULL', [$u['id'], $agora, $agora])->fetchAll();
    $alvos = aviso_alvos($u);
    return count(array_filter($rows, fn ($a) => aviso_para($a, $u, $alvos)));
}

function aviso_data(mixed $v, bool $obrig): ?string
{
    $v = trim((string) $v);
    if ($v === '') { if ($obrig) return agora_sql(); return null; }
    try { return (new DateTimeImmutable($v, new DateTimeZone('America/Sao_Paulo')))->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s.v'); }
    catch (Throwable) { throw new ErroApi('Data inválida.'); }
}

function aviso_salvar(array $u, array $d): array
{
    $titulo = mb_substr(trim((string) ($d['titulo'] ?? '')), 0, 160);
    $texto = mb_substr(trim((string) ($d['texto'] ?? '')), 0, 10000);
    if ($titulo === '' || $texto === '') throw new ErroApi('Preencha o título e o texto do aviso.');
    $tipo = (string) ($d['publico_tipo'] ?? 'todos');
    if (!in_array($tipo, AVISO_PUBLICOS, true)) $tipo = 'todos';
    $vals = array_values(array_unique(array_filter(array_map(fn ($x) => mb_substr(trim((string) $x), 0, 40), (array) ($d['publico_valores'] ?? [])))));
    if ($tipo !== 'todos' && !$vals) throw new ErroApi('Escolha para quem é o aviso.');
    if ($tipo === 'todos') $vals = [];
    $cat = mb_substr(trim((string) ($d['categoria'] ?? '')), 0, 40) ?: null;
    $pri = max(0, min(3, (int) ($d['prioridade'] ?? 0)));
    $pub = aviso_data($d['publicar_em'] ?? '', true);
    $exp = aviso_data($d['expira_em'] ?? '', false);
    if ($exp && $exp <= $pub) throw new ErroApi('A data de expirar tem que ser depois da publicação.');
    $links = [];
    foreach ((array) ($d['links'] ?? []) as $l) {
        $l = trim((string) $l);
        if ($l === '') continue;
        if (!preg_match('#^https://[^\s<>"]+$#i', $l)) throw new ErroApi('Link inválido (use https://): ' . $l);
        $links[] = mb_substr($l, 0, 400);
    }
    $agora = agora_sql();
    $campos = [$titulo, $texto, $cat, $pri, $tipo, json_encode($vals, JSON_UNESCAPED_UNICODE), $pub, $exp, !empty($d['fixado']) ? 1 : 0, !empty($d['exige_leitura']) ? 1 : 0, json_encode(array_slice($links, 0, 5))];
    $id = (string) ($d['id'] ?? '');
    if ($id !== '') {
        $ant = q('SELECT * FROM avisos WHERE id = ? AND removido = 0', [$id])->fetch() ?: throw new ErroApi('Aviso não encontrado.', 404);
        q('UPDATE avisos SET titulo=?, texto=?, categoria=?, prioridade=?, publico_tipo=?, publico_valores=?, publicar_em=?, expira_em=?, fixado=?, exige_leitura=?, links=?, atualizado_em=? WHERE id=?', [...$campos, $agora, $id]);
        auditar('avisos', 'avisos', $id, 'editar', $u['id'], array_intersect_key($ant, array_flip(['titulo', 'publico_tipo', 'publicar_em', 'expira_em'])), ['titulo' => $titulo, 'publico_tipo' => $tipo]);
    } else {
        $id = uuid();
        q('INSERT INTO avisos (titulo, texto, categoria, prioridade, publico_tipo, publico_valores, publicar_em, expira_em, fixado, exige_leitura, links, id, autor_id, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
            [...$campos, $id, $u['id'], $agora, $agora]);
        auditar('avisos', 'avisos', $id, 'criar', $u['id'], null, ['titulo' => $titulo, 'publico_tipo' => $tipo, 'publico' => $vals]);
    }
    foreach ((array) ($d['anexos_novos'] ?? []) as $an) {
        $dados = (string) ($an['dados'] ?? '');
        if (preg_match('#^data:image/#', $dados)) { $aid = salvar_foto($dados, 'avisos', $id, 'anexo', $u['id']); q('UPDATE arquivos SET nome = ? WHERE id = ?', [mb_substr((string) ($an['nome'] ?? 'imagem'), 0, 160), $aid]); }
        else salvar_documento($dados, (string) ($an['nome'] ?? 'anexo.pdf'), 'avisos', $id, 'anexo', $u['id']);
    }
    foreach ((array) ($d['anexos_remover'] ?? []) as $aid)
        if (q("SELECT 1 FROM arquivos WHERE id = ? AND bu = 'avisos' AND ref = ?", [(string) $aid, $id])->fetchColumn()) apagar_foto((string) $aid);
    return avisos_listar($u, ['gestao' => true]);
}

function aviso_excluir(array $u, string $id): array
{
    $a = q('SELECT titulo FROM avisos WHERE id = ? AND removido = 0', [$id])->fetch() ?: throw new ErroApi('Aviso não encontrado.', 404);
    q('UPDATE avisos SET removido = 1, atualizado_em = ? WHERE id = ?', [agora_sql(), $id]);
    auditar('avisos', 'avisos', $id, 'excluir', $u['id'], $a, null);
    return avisos_listar($u, ['gestao' => true]);
}

function aviso_ler(array $u, string $id): array
{
    $a = q('SELECT * FROM avisos WHERE id = ? AND removido = 0', [$id])->fetch();
    if (!$a || $a['publicar_em'] > agora_sql() || !aviso_para($a, $u)) throw new ErroApi('Aviso não encontrado.', 404);
    q('INSERT IGNORE INTO aviso_leituras (aviso_id, usuario_id, lido_em) VALUES (?,?,?)', [$id, $u['id'], agora_sql()]);
    return ['ok' => true, 'nao_lidos' => avisos_nao_lidos($u)];
}

/** Relatório: quem leu e quem não leu. */
function aviso_leituras(string $id): array
{
    $a = q('SELECT * FROM avisos WHERE id = ? AND removido = 0', [$id])->fetch() ?: throw new ErroApi('Aviso não encontrado.', 404);
    $lidos = q('SELECT usuario_id, lido_em FROM aviso_leituras WHERE aviso_id = ?', [$id])->fetchAll(PDO::FETCH_KEY_PAIR);
    $l = array_map(fn ($u) => ['id' => $u['id'], 'nome' => $u['nome'], 'email' => $u['email'], 'lido_em' => isset($lidos[$u['id']]) ? iso_ts($lidos[$u['id']]) : null], aviso_destinatarios($a));
    return ['titulo' => $a['titulo'], 'pessoas' => $l];
}

/** Anexo de aviso: só quem recebe o aviso (ou o administrador). */
function aviso_pode_ver_anexo(array $u, ?string $ref): bool
{
    if (admin_portal($u)) return true;
    $a = $ref ? q('SELECT * FROM avisos WHERE id = ? AND removido = 0', [$ref])->fetch() : null;
    return $a && $a['publicar_em'] <= agora_sql() && aviso_para($a, $u);
}

function avisos_config_salvar(array $u, array $cats): void
{
    $l = array_values(array_unique(array_filter(array_map(fn ($c) => mb_substr(trim((string) $c), 0, 40), $cats))));
    if (!$l) throw new ErroApi('Deixe pelo menos uma categoria de aviso.');
    $ant = aviso_categorias();
    if ($l !== $ant) { config_geral_set('avisos_categorias', json_encode($l, JSON_UNESCAPED_UNICODE)); auditar('portal', 'config_geral', 'avisos_categorias', 'editar', $u['id'], $ant, $l); }
}

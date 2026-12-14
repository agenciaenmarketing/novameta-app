<?php
// select / insert / update / upsert / remove genéricos, com as regras de regras.php.
declare(strict_types=1);

const TABELAS_SO_LEITURA = ['user_roles', 'audit_log', 'historico'];

/** SELECT com colunas convertidas para o formato do front. */
function sql_colunas(string $t, array $m): string
{
    if ($t === 'user_roles') return "CONCAT(usuario_id, ':', papel) AS id, usuario_id AS user_id, papel AS role";
    $out = [];
    foreach ($m['cols'] as $c => $def) {
        $s = col_sql($m, $c);
        $out[] = $s === $c ? "`$c`" : "`$s` AS `$c`";
    }
    return implode(', ', $out);
}

/** WHERE a partir do filtro {coluna: valor | [valores] | null}. */
function sql_filtro(string $t, array $m, ?array $filtro, array &$params): string
{
    $w = [];
    if ($t === 'user_roles') $w[] = "bu = 'passeios'";
    if ($t === 'audit_log') $w[] = "bu = 'passeios'";
    foreach ($filtro ?? [] as $c => $v) {
        if (!isset($m['cols'][$c])) throw new ErroApi("Coluna desconhecida: $c.");
        $tipo = $m['cols'][$c][0];
        $s = match (true) {
            $t === 'user_roles' && $c === 'user_id' => 'usuario_id',
            $t === 'user_roles' && $c === 'role' => 'papel',
            default => '`' . col_sql($m, $c) . '`',
        };
        if (is_array($v)) {
            $w[] = sql_in($s, array_map(fn ($x) => para_sql($tipo, $x), $v), $params);
        } elseif ($v === null) {
            $w[] = "$s IS NULL";
        } else {
            $w[] = "$s = ?";
            $params[] = para_sql($tipo, $v);
        }
    }
    $w[] = sql_visivel($t, $params);
    return implode(' AND ', $w);
}

function linha_do_sql(array $m, array $r): array
{
    $out = [];
    foreach ($m['cols'] as $c => $def) $out[$c] = array_key_exists($c, $r) ? do_sql($def[0], $r[$c]) : null;
    return $out;
}

function selecionar(string $t, ?array $filtro, bool $travar = false): array
{
    $m = meta($t);
    $params = [];
    $where = sql_filtro($t, $m, $filtro, $params);
    $sql = 'SELECT ' . sql_colunas($t, $m) . " FROM `{$m['sql']}` WHERE $where";
    if ($t === 'audit_log') $sql .= ' ORDER BY em DESC, id DESC LIMIT 300';
    if ($travar) $sql .= ' FOR UPDATE';
    return array_map(fn ($r) => linha_do_sql($m, $r), q($sql, $params)->fetchAll());
}

function pk_where(array $m, array $linha, array &$params): string
{
    $w = [];
    foreach ($m['pk'] as $k) { $w[] = '`' . col_sql($m, $k) . '` = ?'; $params[] = para_sql($m['cols'][$k][0], $linha[$k]); }
    return implode(' AND ', $w);
}

function reler(string $t, array $linha): array
{
    $m = meta($t);
    $params = [];
    $r = q('SELECT ' . sql_colunas($t, $m) . " FROM `{$m['sql']}` WHERE " . pk_where($m, $linha, $params), $params)->fetch();
    return $r ? linha_do_sql($m, $r) : $linha;
}

/** Só colunas conhecidas, já normalizadas. */
function limpar_linha(array $m, array $linha): array
{
    $out = [];
    foreach ($linha as $c => $v) {
        if (!isset($m['cols'][$c])) throw new ErroApi("Coluna desconhecida: $c.");
        $out[$c] = normalizar($m['cols'][$c][0], $v);
    }
    return $out;
}

function padrao(mixed $p): mixed
{
    return match ($p) {
        '@uuid' => uuid(),
        '@agora' => agora_iso(),
        '@usuario' => Ctx::id(),
        '@ano' => (int) gmdate('Y'),
        default => $p,
    };
}

function traduzir_erro_bd(PDOException $e, string $t): never
{
    $cod = (int) ($e->errorInfo[1] ?? 0);
    $msg = match ($cod) {
        1062 => match ($t) {
            'participacoes' => 'Aluno já está neste evento.',
            'alunos' => 'Matrícula já cadastrada.',
            'turmas' => 'Já existe uma turma com esse nome neste ano.',
            'comunicados' => 'Esse comunicado já existe neste evento.',
            'cobrancas' => 'Participação já tem cobrança.',
            default => "Registro duplicado em $t.",
        },
        1451 => 'Não é possível excluir: há registros ligados a este.',
        1452 => 'Referência inválida (registro ligado não existe).',
        1048, 1364 => 'Campo obrigatório não preenchido.',
        1265, 1366 => 'Valor fora da lista permitida.',
        1406 => 'Texto longo demais.',
        default => null,
    };
    if ($msg === null) { error_log('[novameta] ' . $e->getMessage()); $msg = 'Erro ao gravar.'; }
    throw new ErroApi($msg, 400);
}

function gravar_insert(string $t, array $m, array $novo): void
{
    $cols = []; $vals = [];
    foreach ($m['cols'] as $c => $def) {
        if (!array_key_exists($c, $novo)) continue;
        $cols[] = '`' . col_sql($m, $c) . '`';
        $vals[] = para_sql($def[0], $novo[$c]);
    }
    try {
        q("INSERT INTO `{$m['sql']}` (" . implode(',', $cols) . ') VALUES (' . implode(',', array_fill(0, count($cols), '?')) . ')', $vals);
    } catch (PDOException $e) { traduzir_erro_bd($e, $t); }
}

function inserir_um(string $t, array $linha): array
{
    if (in_array($t, TABELAS_SO_LEITURA, true) || $t === 'profiles') negar();
    $m = meta($t);
    $novo = [];
    foreach ($m['cols'] as $c => $def) if (array_key_exists(1, $def)) $novo[$c] = padrao($def[1]);
    $dados = limpar_linha($m, $linha);
    foreach ($dados as $c => $v) {
        // id/uuid vazio do front: gera um.
        if ($v === null && ($m['cols'][$c][1] ?? null) === '@uuid') continue;
        $novo[$c] = $v;
    }
    foreach ($m['cols'] as $c => $def) {
        if (!array_key_exists($c, $novo) && !array_key_exists(1, $def)) throw new ErroApi("Campo obrigatório: $c.");
    }
    if ($t === 'parametros_precificacao') {
        foreach (PADROES_PARAMETROS as $k => $v) if (!array_key_exists($k, $dados)) $novo[$k] = normalizar($m['cols'][$k][0], $v);
    }
    if (!pode_escrever($t, 'insert', $novo)) negar();
    antes_gravar($t, 'insert', $novo, null);
    carimbar($t, $novo, null);
    gravar_insert($t, $m, $novo);
    registrar_historico($t, $novo, null);
    auditar('passeios', $t, (string) ($novo['id'] ?? $novo['passeio_id'] ?? $novo['chave'] ?? $novo['user_id'] ?? ''), 'insert', Ctx::id(), null, $novo);
    depois_gravar($t, $novo, null);
    return reler($t, $novo);
}

function atualizar_um(string $t, array $atual, array $patch): ?array
{
    $m = meta($t);
    if (!pode_escrever($t, 'update', $atual)) return null; // RLS: some sem erro
    $novo = array_merge($atual, $patch);
    if ($t === 'profiles') {
        foreach ($patch as $c => $v) if (!in_array($c, ['nome', 'ativo'], true)) negar('Só o nome e o status do usuário podem ser alterados aqui.');
    }
    antes_gravar($t, 'update', $novo, $atual);
    carimbar($t, $novo, $atual);
    $sets = []; $vals = [];
    foreach ($m['cols'] as $c => $def) {
        if (in_array($c, $m['pk'], true)) {
            if (($novo[$c] ?? null) !== ($atual[$c] ?? null)) throw new ErroApi('A chave do registro não pode ser alterada.');
            continue;
        }
        if (($novo[$c] ?? null) === ($atual[$c] ?? null)) continue;
        $sets[] = '`' . col_sql($m, $c) . '` = ?';
        $vals[] = para_sql($def[0], $novo[$c]);
    }
    if ($sets) {
        $where = pk_where($m, $atual, $vals);
        try { q("UPDATE `{$m['sql']}` SET " . implode(', ', $sets) . " WHERE $where", $vals); }
        catch (PDOException $e) { traduzir_erro_bd($e, $t); }
        registrar_historico($t, $novo, $atual);
        auditar('passeios', $t, (string) ($atual['id'] ?? $atual['passeio_id'] ?? $atual['chave'] ?? ''), 'update', Ctx::id(), $atual, $novo);
        depois_gravar($t, $novo, $atual);
    }
    return reler($t, $novo);
}

function crud_select(string $t, ?array $filtro): array
{
    return selecionar($t, $filtro);
}

function crud_insert(string $t, array $linhas): array
{
    return array_map(fn ($l) => inserir_um($t, (array) $l), $linhas);
}

function crud_update(string $t, ?array $filtro, array $patch): array
{
    if (in_array($t, TABELAS_SO_LEITURA, true)) negar();
    if (!$filtro) throw new ErroApi('Atualização sem filtro não é permitida.');
    $m = meta($t);
    $patch = limpar_linha($m, $patch);
    $out = [];
    foreach (selecionar($t, $filtro, true) as $atual) {
        $r = atualizar_um($t, $atual, $patch);
        if ($r !== null) $out[] = $r;
    }
    return $out;
}

function crud_upsert(string $t, array $linhas, string $onConflict): array
{
    if (in_array($t, TABELAS_SO_LEITURA, true) || $t === 'profiles') negar();
    $m = meta($t);
    $cols = array_map('trim', explode(',', $onConflict));
    foreach ($cols as $c) if (!isset($m['cols'][$c])) throw new ErroApi("Coluna desconhecida: $c.");
    $out = [];
    foreach ($linhas as $l) {
        $l = (array) $l;
        $filtro = [];
        foreach ($cols as $c) {
            if (!array_key_exists($c, $l)) throw new ErroApi("Upsert sem a coluna $c.");
            $filtro[$c] = $l[$c];
        }
        // Procura sem a RLS (como o ON CONFLICT do banco) e aplica a RLS na decisão.
        $params = [];
        $where = [];
        foreach ($filtro as $c => $v) { $where[] = '`' . col_sql($m, $c) . '` = ?'; $params[] = para_sql($m['cols'][$c][0], $v); }
        $r = q('SELECT ' . sql_colunas($t, $m) . " FROM `{$m['sql']}` WHERE " . implode(' AND ', $where) . ' FOR UPDATE', $params)->fetch();
        if ($r) {
            $atual = linha_do_sql($m, $r);
            $vis = []; $w = sql_visivel($t, $vis);
            $patch = limpar_linha($m, $l);
            $res = $w === '0=1' ? null : atualizar_um($t, $atual, $patch);
            if ($res === null) negar();
            $out[] = $res;
        } else {
            $out[] = inserir_um($t, $l);
        }
    }
    return $out;
}

function crud_remove(string $t, ?array $filtro): void
{
    if (in_array($t, TABELAS_SO_LEITURA, true) || $t === 'profiles') negar();
    if (!$filtro) throw new ErroApi('Exclusão sem filtro não é permitida.');
    // Aluno nunca sai do histórico (Uniforme e Passeios usam a mesma base): quem saiu fica inativo.
    if ($t === 'alunos') throw new ErroApi('Aluno não se exclui: marque como inativo.', 400);
    $m = meta($t);
    foreach (selecionar($t, $filtro, true) as $a) {
        if (!pode_escrever($t, 'delete', $a)) continue;
        if ($t !== 'passeios') { $nada = null; antes_gravar($t, 'delete', $nada, $a); }
        $params = [];
        try { q("DELETE FROM `{$m['sql']}` WHERE " . pk_where($m, $a, $params), $params); }
        catch (PDOException $e) { traduzir_erro_bd($e, $t); }
        auditar('passeios', $t, (string) ($a['id'] ?? $a['passeio_id'] ?? $a['chave'] ?? $a['user_id'] ?? ''), 'delete', Ctx::id(), $a, null);
    }
}

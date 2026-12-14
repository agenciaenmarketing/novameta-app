<?php
// Alunos do Uniforme = base comum (alunos + turmas). O front v4 usa série e turma separadas;
// na base comum a turma é um nome só ("5º Ano A"). Aqui fica a tradução nos dois sentidos.
declare(strict_types=1);

function uni_in(string $col, array $vals, array &$params): string
{
    if (!$vals) return '0=1';
    foreach ($vals as $v) $params[] = $v;
    return $col . ' IN (' . implode(',', array_fill(0, count($vals), '?')) . ')';
}

function sem_acento(string $s): string
{
    $t = function_exists('transliterator_transliterate') ? transliterator_transliterate('Any-Latin; Latin-ASCII; Lower()', $s) : false;
    if (!is_string($t)) $t = strtolower((string) @iconv('UTF-8', 'ASCII//TRANSLIT', str_replace(['º', 'ª'], ['o', 'a'], $s)));
    return $t;
}

/** Mesma regra do Passeios (passeios/src/lib/importacao.ts → inferirSegmento). */
function inferir_segmento(string $turma): string
{
    $t = sem_acento($turma);
    if (preg_match('/infantil|maternal|jardim|bercario|pre|grupo|g[1-5]\b|ed\.? inf/', $t)) return 'infantil';
    if (preg_match('/medio|em\b|[1-3]a? ?serie|[1-3]o? ?ano em/', $t)) return 'medio';
    if (preg_match('/fund(amental)? ?(ii|2)|\b[6-9]o? ?ano|\b[6-9]a\b/', $t)) return 'fund2';
    return 'fund1';
}

/** Mesma chave do Passeios para aluno sem matrícula. */
function matricula_por_nome(string $nome): string
{
    return 'NOME-' . strtoupper(trim(preg_replace('/[^a-z0-9]+/', '-', sem_acento($nome)), '-'));
}

/** "5º Ano A" → ["5º Ano", "A"]; sem letra no fim, tudo vira série. */
function separar_turma(?string $nome): array
{
    $nome = trim((string) $nome);
    if (preg_match('/^(.*\S)\s+([A-Z])$/u', $nome, $m)) return [$m[1], $m[2]];
    return [$nome, ''];
}

/** Marca que muda quando qualquer aluno muda: o front recarrega a lista só nessa hora. */
function alunos_marca(): string
{
    $r = q('SELECT COUNT(*) AS n, MAX(updated_at) AS m FROM alunos')->fetch();
    $t = q('SELECT COUNT(*) FROM turmas')->fetchColumn();
    return $r['n'] . '|' . ($r['m'] ?? '') . '|' . $t;
}

function alunos_para_uniforme(?array $ids): array
{
    $params = [];
    $sql = 'SELECT a.id, a.matricula, a.nome, a.responsavel, a.telefone, a.email, a.ativo, t.nome AS turma FROM alunos a LEFT JOIN turmas t ON t.id = a.turma_id';
    if ($ids !== null) $sql .= ' WHERE ' . uni_in('a.id', $ids, $params);
    $out = [];
    foreach (q($sql, $params) as $r) {
        [$serie, $turma] = separar_turma($r['turma']);
        $out[$r['id']] = [
            'nome' => $r['nome'], 'matricula' => str_starts_with($r['matricula'], 'NOME-') ? '' : $r['matricula'],
            'serie' => $serie, 'turma' => $turma, 'responsavel' => $r['responsavel'] ?? '', 'telefone' => $r['telefone'] ?? '',
            'email' => $r['email'] ?? '', 'ativo' => (bool) $r['ativo'],
        ];
    }
    return $out;
}

/** Turma do ano letivo atual pelo nome; cria se não existir. */
function turma_id_por_nome(string $nome): ?string
{
    $nome = trim(preg_replace('/\s+/', ' ', $nome));
    if ($nome === '') return null;
    $ano = (int) gmdate('Y');
    $id = q('SELECT id FROM turmas WHERE nome = ? AND ano_letivo = ?', [$nome, $ano])->fetchColumn();
    if ($id) return $id;
    $id = uuid();
    q('INSERT INTO turmas (id, nome, segmento, ano_letivo, ativo) VALUES (?,?,?,?,1)', [$id, mb_substr($nome, 0, 120), inferir_segmento($nome), $ano]);
    auditar('comum', 'turmas', $id, 'insert', CtxUni::$u['id'], null, ['nome' => $nome, 'ano_letivo' => $ano, 'origem' => 'uniforme']);
    return $id;
}

/** Grava um aluno vindo do Uniforme na base comum. Ninguém exclui aluno: desativa. */
function aluno_do_uniforme(string $id, string $op, ?array $d): void
{
    if ($op === 'delete') throw new ErroApi('Aluno não se exclui: marque como inativo.');
    if (!e_uuid($id)) throw new ErroApi('Identificador de aluno inválido.');
    $antes = q('SELECT * FROM alunos WHERE id = ? FOR UPDATE', [$id])->fetch() ?: null;
    if ($op === 'update' && !$antes) throw new ErroApi('Aluno não encontrado.', 404);
    $atual = $antes ? (alunos_para_uniforme([$id])[$id] ?? []) : [];
    $a = $op === 'update' ? array_replace($atual, $d) : $d;
    $nome = trim((string) ($a['nome'] ?? ''));
    if ($nome === '') throw new ErroApi('Informe o nome do aluno.');
    $matricula = trim((string) ($a['matricula'] ?? '')) ?: ($antes['matricula'] ?? matricula_por_nome($nome));
    $outro = q('SELECT id FROM alunos WHERE matricula = ? AND id <> ?', [$matricula, $id])->fetchColumn();
    if ($outro) throw new ErroApi(str_starts_with($matricula, 'NOME-') ? "Já existe um aluno chamado $nome. Use o cadastro existente ou informe a matrícula." : "A matrícula $matricula já é de outro aluno.", 409);
    $turmaId = turma_id_por_nome(trim(($a['serie'] ?? '') . ' ' . ($a['turma'] ?? '')));
    $v = [
        mb_substr($matricula, 0, 40), mb_substr($nome, 0, 160), $turmaId,
        trim((string) ($a['responsavel'] ?? '')) ?: null, trim((string) ($a['telefone'] ?? '')) ?: null, trim((string) ($a['email'] ?? '')) ?: null,
        (int) ($a['ativo'] ?? true), agora_sql(),
    ];
    if ($antes) {
        q('UPDATE alunos SET matricula = ?, nome = ?, turma_id = ?, responsavel = ?, telefone = ?, email = ?, ativo = ?, updated_at = ? WHERE id = ?', [...$v, $id]);
    } else {
        q('INSERT INTO alunos (matricula, nome, turma_id, responsavel, telefone, email, ativo, updated_at, id, criado_em) VALUES (?,?,?,?,?,?,?,?,?,?)', [...$v, $id, agora_sql()]);
    }
    auditar('comum', 'alunos', $id, $antes ? 'update' : 'insert', CtxUni::$u['id'], $antes, ['matricula' => $matricula, 'nome' => $nome, 'turma_id' => $turmaId, 'origem' => 'uniforme']);
}

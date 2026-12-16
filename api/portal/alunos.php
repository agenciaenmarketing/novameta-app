<?php
// Ficha de alunos no Portal: situação (Ativo, Ex-aluno, Transferido, Trancado, Pré-matrícula; lista editável),
// filtros, exportação CSV e linha do tempo (matrícula, rematrícula, saída, ocorrências, observações). Nada é apagado.
declare(strict_types=1);

const ALUNO_SITUACOES_PADRAO = [['k' => 'ativo', 'nome' => 'Ativo'], ['k' => 'ex_aluno', 'nome' => 'Ex-aluno'], ['k' => 'transferido', 'nome' => 'Transferido'],
    ['k' => 'trancado', 'nome' => 'Trancado'], ['k' => 'pre_matricula', 'nome' => 'Pré-matrícula / Lead']];
const ALUNO_EVENTOS = ['matricula' => 'Matrícula', 'rematricula' => 'Rematrícula', 'saida' => 'Saída', 'ocorrencia' => 'Ocorrência', 'observacao' => 'Observação'];
const SITUACOES_SAIDA = ['ex_aluno', 'transferido'];

function aluno_situacoes(): array
{
    $l = json_decode(config_geral('alunos_situacoes'), true);
    return is_array($l) && $l ? $l : ALUNO_SITUACOES_PADRAO;
}

/** Quem pode mudar situação e anotar: administrador, direção/coordenação dos Eventos, direção/secretaria do Uniforme. */
function aluno_edita(array $u, array $pas, array $uni): bool
{
    return admin_portal($u) || array_intersect(['direcao', 'coordenacao'], $pas) || array_intersect(['direcao', 'secretaria'], $uni);
}

function alunos_where(array $f, array &$p): string
{
    $w = ['1=1'];
    if ($v = trim((string) ($f['q'] ?? ''))) {
        $like = '%' . str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $v) . '%';
        $w[] = '(a.nome LIKE ? OR a.responsavel LIKE ? OR a.matricula LIKE ?)'; array_push($p, $like, $like, $like);
    }
    if ($v = (string) ($f['situacao'] ?? '')) { $w[] = 'a.situacao = ?'; $p[] = $v; }
    if ($v = (string) ($f['turma_id'] ?? '')) { $w[] = 'a.turma_id = ?'; $p[] = $v; }
    if ($v = (string) ($f['segmento'] ?? '')) { $w[] = 't.segmento = ?'; $p[] = $v; }
    if ($v = (int) ($f['ano_entrada'] ?? 0)) { $w[] = 'a.ano_entrada = ?'; $p[] = $v; }
    if ($v = (int) ($f['ano_saida'] ?? 0)) { $w[] = 'a.ano_saida = ?'; $p[] = $v; }
    return implode(' AND ', $w);
}

function alunos_lista(array $f): array
{
    $p = [];
    $rows = q('SELECT a.id, a.nome, a.matricula, a.responsavel, a.telefone, a.situacao, a.ano_entrada, a.ano_saida, t.nome turma, t.segmento
        FROM alunos a LEFT JOIN turmas t ON t.id = a.turma_id WHERE ' . alunos_where($f, $p) . ' ORDER BY a.nome LIMIT 501', $p)->fetchAll();
    $cont = q('SELECT situacao, COUNT(*) FROM alunos GROUP BY situacao')->fetchAll(PDO::FETCH_KEY_PAIR);
    return ['alunos' => array_slice($rows, 0, 500), 'limite' => count($rows) > 500, 'por_situacao' => $cont, 'situacoes' => aluno_situacoes(),
        'turmas' => q('SELECT id, nome, segmento, ano_letivo FROM turmas ORDER BY ano_letivo DESC, nome')->fetchAll(),
        'anos' => q('SELECT DISTINCT ano FROM (SELECT ano_entrada ano FROM alunos UNION SELECT ano_saida FROM alunos) x WHERE ano IS NOT NULL ORDER BY ano DESC')->fetchAll(PDO::FETCH_COLUMN)];
}

function alunos_csv(array $f): never
{
    $p = [];
    $nomes = array_column(aluno_situacoes(), 'nome', 'k');
    $rows = q('SELECT a.matricula, a.nome, t.nome turma, a.situacao, a.ano_entrada, a.ano_saida, a.responsavel, a.telefone, a.email
        FROM alunos a LEFT JOIN turmas t ON t.id = a.turma_id WHERE ' . alunos_where($f, $p) . ' ORDER BY a.nome', $p)->fetchAll();
    est_csv('alunos-' . gmdate('Y-m-d') . '.csv', ['Matrícula', 'Nome', 'Turma', 'Situação', 'Ano de entrada', 'Ano de saída', 'Responsável', 'Telefone', 'E-mail'],
        array_map(fn ($r) => [$r['matricula'], $r['nome'], $r['turma'], $nomes[$r['situacao']] ?? $r['situacao'], $r['ano_entrada'], $r['ano_saida'], $r['responsavel'], $r['telefone'], $r['email']], $rows));
}

function aluno_historico(string $id): array
{
    return q('SELECT h.id, h.tipo, h.data, h.de, h.para, h.texto, h.em, u.nome por FROM aluno_historico h LEFT JOIN usuarios u ON u.id = h.usuario_id
        WHERE h.aluno_id = ? ORDER BY h.data DESC, h.id DESC', [$id])->fetchAll();
}

function aluno_dia(mixed $v): string
{
    $v = trim((string) $v);
    if ($v === '') return hoje_sp();
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $v)) throw new ErroApi('Data inválida.');
    return $v;
}

/** Muda a situação: guarda data, motivo e de/para; ajusta ano de entrada/saída e o "ativo" usado pelos outros sistemas. */
function aluno_situacao(array $u, array $d): array
{
    $id = (string) ($d['id'] ?? '');
    $a = q('SELECT * FROM alunos WHERE id = ?', [$id])->fetch() ?: throw new ErroApi('Aluno não encontrado.', 404);
    $nova = (string) ($d['situacao'] ?? '');
    if (!in_array($nova, array_column(aluno_situacoes(), 'k'), true)) throw new ErroApi('Situação inválida.');
    if ($nova === $a['situacao']) throw new ErroApi('O aluno já está nesta situação.');
    $motivo = mb_substr(trim((string) ($d['motivo'] ?? '')), 0, 1000);
    if ($motivo === '') throw new ErroApi('Diga o motivo da mudança.');
    $data = aluno_dia($d['data'] ?? '');
    $ano = (int) substr($data, 0, 4);
    $entrada = $a['ano_entrada'] ?: ($nova === 'ativo' ? $ano : null);
    $saida = in_array($nova, SITUACOES_SAIDA, true) ? $ano : ($nova === 'ativo' ? null : $a['ano_saida']);
    $ativo = in_array($nova, ['ativo', 'pre_matricula'], true) ? 1 : 0;
    q('UPDATE alunos SET situacao = ?, ano_entrada = ?, ano_saida = ?, ativo = ?, updated_at = ? WHERE id = ?', [$nova, $entrada, $saida, $ativo, agora_sql(), $id]);
    q('INSERT INTO aluno_historico (aluno_id, tipo, data, de, para, texto, usuario_id, em) VALUES (?,?,?,?,?,?,?,?)',
        [$id, in_array($nova, SITUACOES_SAIDA, true) ? 'saida' : 'situacao', $data, $a['situacao'], $nova, $motivo, $u['id'], agora_sql()]);
    auditar('portal', 'alunos', $id, 'situacao', $u['id'], ['situacao' => $a['situacao']], ['situacao' => $nova, 'data' => $data], $motivo);
    return ['ok' => true];
}

function aluno_anotar(array $u, array $d): array
{
    $id = (string) ($d['id'] ?? '');
    $a = q('SELECT * FROM alunos WHERE id = ?', [$id])->fetch() ?: throw new ErroApi('Aluno não encontrado.', 404);
    $tipo = (string) ($d['tipo'] ?? '');
    if (!isset(ALUNO_EVENTOS[$tipo]) || $tipo === 'saida') throw new ErroApi('Tipo de registro inválido.');
    $texto = mb_substr(trim((string) ($d['texto'] ?? '')), 0, 1000);
    if ($texto === '' && in_array($tipo, ['ocorrencia', 'observacao'], true)) throw new ErroApi('Escreva o que aconteceu.');
    $data = aluno_dia($d['data'] ?? '');
    q('INSERT INTO aluno_historico (aluno_id, tipo, data, texto, usuario_id, em) VALUES (?,?,?,?,?,?)', [$id, $tipo, $data, $texto ?: null, $u['id'], agora_sql()]);
    if ($tipo === 'matricula' && !$a['ano_entrada']) q('UPDATE alunos SET ano_entrada = ? WHERE id = ?', [(int) substr($data, 0, 4), $id]);
    auditar('portal', 'aluno_historico', $id, 'criar', $u['id'], null, ['tipo' => $tipo, 'data' => $data]);
    return ['ok' => true];
}

function alunos_config_salvar(array $u, array $l): void
{
    $out = []; $vistos = [];
    foreach ($l as $s) {
        $nome = mb_substr(trim((string) ($s['nome'] ?? '')), 0, 40);
        if ($nome === '') continue;
        $k = (string) ($s['k'] ?? '');
        if ($k === '') $k = trim(preg_replace('/[^a-z0-9]+/', '_', strtolower(iconv('UTF-8', 'ASCII//TRANSLIT', $nome) ?: $nome)), '_') ?: 'sit' . count($out);
        if (isset($vistos[$k])) continue;
        $vistos[$k] = 1; $out[] = ['k' => $k, 'nome' => $nome];
    }
    if (!isset($vistos['ativo'])) throw new ErroApi('A situação "Ativo" não pode sair da lista.');
    foreach (q('SELECT DISTINCT situacao FROM alunos')->fetchAll(PDO::FETCH_COLUMN) as $usada)
        if (!isset($vistos[$usada])) throw new ErroApi('Há alunos na situação "' . $usada . '": mude esses alunos antes de tirar da lista.');
    $ant = aluno_situacoes();
    if ($out !== $ant) { config_geral_set('alunos_situacoes', json_encode($out, JSON_UNESCAPED_UNICODE)); auditar('portal', 'config_geral', 'alunos_situacoes', 'editar', $u['id'], $ant, $out); }
}

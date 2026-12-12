<?php
// Base comum de alunos: todas as BUs leem; Direção e Secretaria importam e editam.
declare(strict_types=1);

const CAMPOS_ALUNO = ['matricula' => 40, 'nome' => 160, 'serie' => 60, 'turma' => 60, 'turno' => 30, 'responsavel' => 160, 'telefone' => 40, 'email' => 190];
const PODE_EDITAR_ALUNOS = ['direcao', 'secretaria'];

function rotaListarAlunos(): never {
  exigirLogin();
  $where = [];
  $p = [];
  if (($_GET['todos'] ?? '') !== '1') $where[] = 'ativo = 1';
  $busca = trim((string)($_GET['q'] ?? ''));
  if ($busca !== '') { $where[] = '(nome LIKE ? OR matricula = ? OR responsavel LIKE ?)'; array_push($p, "%$busca%", $busca, "%$busca%"); }
  $sql = 'SELECT id, matricula, nome, serie, turma, turno, responsavel, telefone, email, ativo, atualizado_em FROM alunos'
    . ($where ? ' WHERE ' . implode(' AND ', $where) : '') . ' ORDER BY nome';
  $lista = q($sql, $p)->fetchAll();
  foreach ($lista as &$a) { $a['id'] = (int)$a['id']; $a['ativo'] = (bool)$a['ativo']; }
  responder(['alunos' => $lista]);
}

function lerAluno(array $d): array {
  $a = [];
  foreach (CAMPOS_ALUNO as $k => $max) $a[$k] = texto($d, $k, $max, in_array($k, ['matricula', 'nome'], true));
  return $a;
}

function rotaSalvarAluno(?int $id): never {
  $u = exigirPerfil(null, PODE_EDITAR_ALUNOS);
  $d = corpo();
  $a = lerAluno($d);
  $ativo = !array_key_exists('ativo', $d) || (bool)$d['ativo'];
  $dup = q('SELECT id FROM alunos WHERE matricula = ?', [$a['matricula']])->fetchColumn();
  if ($dup && (int)$dup !== $id) throw new ErroApi(409, 'Já existe um aluno com essa matrícula.');
  if ($id === null) {
    q('INSERT INTO alunos (' . implode(',', array_keys($a)) . ', ativo, atualizado_por) VALUES (' . str_repeat('?,', count($a)) . '?, ?)', [...array_values($a), (int)$ativo, $u['id']]);
    $id = (int)db()->lastInsertId();
    auditar($u['id'], 'criar_aluno', "aluno:$id", null, null, $a);
    responder(['id' => $id], 201);
  }
  $antes = q('SELECT * FROM alunos WHERE id = ?', [$id])->fetch();
  if (!$antes) throw new ErroApi(404, 'Aluno não encontrado.');
  $sets = implode(', ', array_map(fn($k) => "$k = ?", array_keys($a)));
  q("UPDATE alunos SET $sets, ativo = ?, atualizado_por = ? WHERE id = ?", [...array_values($a), (int)$ativo, $u['id'], $id]);
  auditar($u['id'], 'editar_aluno', "aluno:$id", texto($d, 'motivo', 500), $antes, $a + ['ativo' => $ativo]);
  responder(['id' => $id]);
}

/**
 * Importa linhas já lidas da planilha do SophiA (o navegador converte CSV/XLSX em JSON).
 * Atualiza por matrícula, nunca duplica. Com desativarAusentes, quem não veio na planilha fica inativo.
 */
function rotaImportarAlunos(): never {
  $u = exigirPerfil(null, PODE_EDITAR_ALUNOS);
  $d = corpo();
  $linhas = $d['linhas'] ?? null;
  if (!is_array($linhas) || !$linhas) throw new ErroApi(422, 'A planilha está vazia.');
  if (count($linhas) > 10000) throw new ErroApi(422, 'Planilha grande demais (máximo 10 mil alunos).');
  $res = ['novos' => 0, 'atualizados' => 0, 'iguais' => 0, 'ignorados' => 0, 'desativados' => 0];
  $vistos = [];
  $pdo = db();
  $pdo->beginTransaction();
  $atuais = [];
  foreach (q('SELECT * FROM alunos') as $r) $atuais[$r['matricula']] = $r;
  $cols = array_keys(CAMPOS_ALUNO);
  foreach ($linhas as $l) {
    if (!is_array($l)) { $res['ignorados']++; continue; }
    try { $a = lerAluno($l); } catch (ErroApi) { $res['ignorados']++; continue; }
    if (isset($vistos[$a['matricula']])) { $res['ignorados']++; continue; }
    $vistos[$a['matricula']] = true;
    $ant = $atuais[$a['matricula']] ?? null;
    if (!$ant) {
      q('INSERT INTO alunos (' . implode(',', $cols) . ', atualizado_por) VALUES (' . str_repeat('?,', count($cols)) . '?)', [...array_values($a), $u['id']]);
      $res['novos']++;
      continue;
    }
    // Campo vazio na planilha não apaga o que já existe.
    $novo = array_map(fn($k) => $a[$k] ?? $ant[$k], array_combine($cols, $cols));
    $mudou = !$ant['ativo'] || array_filter($cols, fn($k) => (string)$novo[$k] !== (string)$ant[$k]);
    if (!$mudou) { $res['iguais']++; continue; }
    $sets = implode(', ', array_map(fn($k) => "$k = ?", $cols));
    q("UPDATE alunos SET $sets, ativo = 1, atualizado_por = ? WHERE id = ?", [...array_values($novo), $u['id'], $ant['id']]);
    $res['atualizados']++;
  }
  if (!empty($d['desativarAusentes'])) {
    foreach ($atuais as $mat => $r) {
      if ($r['ativo'] && !isset($vistos[$mat])) { q('UPDATE alunos SET ativo = 0, atualizado_por = ? WHERE id = ?', [$u['id'], $r['id']]); $res['desativados']++; }
    }
  }
  auditar($u['id'], 'importar_alunos', 'alunos', texto($d, 'arquivo', 200), null, $res);
  $pdo->commit();
  responder($res);
}

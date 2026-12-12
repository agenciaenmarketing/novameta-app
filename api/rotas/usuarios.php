<?php
// Gestão de usuários: só a Direção geral (admin).
declare(strict_types=1);

function lerPermissoes(mixed $p): array {
  if (!is_array($p)) return [];
  $ok = [];
  foreach ($p as $bu => $perfil) {
    if ($perfil === null || $perfil === '') continue;
    if (!isset(BUS[$bu]) || !in_array($perfil, BUS[$bu], true)) throw new ErroApi(422, "Perfil inválido para {$bu}.");
    $ok[$bu] = $perfil;
  }
  return $ok;
}

function gravarPermissoes(int $id, array $p): void {
  q('DELETE FROM permissoes WHERE usuario_id = ?', [$id]);
  foreach ($p as $bu => $perfil) q('INSERT INTO permissoes (usuario_id, bu, perfil) VALUES (?, ?, ?)', [$id, $bu, $perfil]);
}

function usuarioPorId(int $id): array {
  $r = q('SELECT id, nome, email, admin, ativo, trocar_senha, ultimo_acesso, criado_em FROM usuarios WHERE id = ?', [$id])->fetch();
  if (!$r) throw new ErroApi(404, 'Usuário não encontrado.');
  return $r;
}

function rotaListarUsuarios(): never {
  exigirAdmin();
  $perms = [];
  foreach (q('SELECT usuario_id, bu, perfil FROM permissoes') as $p) $perms[$p['usuario_id']][$p['bu']] = $p['perfil'];
  $lista = array_map(fn($r) => formatarUsuario($r, $perms[$r['id']] ?? []) + [
    'ativo' => (bool)$r['ativo'], 'ultimoAcesso' => $r['ultimo_acesso'], 'criadoEm' => $r['criado_em'],
  ], q('SELECT id, nome, email, admin, ativo, trocar_senha, ultimo_acesso, criado_em FROM usuarios ORDER BY ativo DESC, nome')->fetchAll());
  responder(['usuarios' => $lista]);
}

/** Cria o usuário com senha provisória, mostrada uma única vez para a Direção repassar. */
function rotaCriarUsuario(): never {
  $eu = exigirAdmin();
  $d = corpo();
  $nome = texto($d, 'nome', 120, true);
  $email = mb_strtolower(texto($d, 'email', 190, true));
  if (!filter_var($email, FILTER_VALIDATE_EMAIL)) throw new ErroApi(422, 'E-mail inválido.');
  if (q('SELECT 1 FROM usuarios WHERE email = ?', [$email])->fetchColumn()) throw new ErroApi(409, 'Já existe um usuário com esse e-mail.');
  $admin = !empty($d['admin']);
  $perms = lerPermissoes($d['permissoes'] ?? []);
  if (!$admin && !$perms) throw new ErroApi(422, 'Libere pelo menos uma BU para o usuário.');
  $senha = senhaProvisoria();
  $pdo = db();
  $pdo->beginTransaction();
  q('INSERT INTO usuarios (nome, email, senha_hash, admin, trocar_senha, criado_por) VALUES (?, ?, ?, ?, 1, ?)',
    [$nome, $email, password_hash($senha, PASSWORD_DEFAULT), (int)$admin, $eu['id']]);
  $id = (int)$pdo->lastInsertId();
  gravarPermissoes($id, $perms);
  auditar($eu['id'], 'criar_usuario', "usuario:$id", null, null, ['nome' => $nome, 'email' => $email, 'admin' => $admin, 'permissoes' => $perms]);
  $pdo->commit();
  responder(['id' => $id, 'senhaProvisoria' => $senha], 201);
}

function rotaEditarUsuario(int $id): never {
  $eu = exigirAdmin();
  $d = corpo();
  $antes = usuarioPorId($id);
  $antes['permissoes'] = permissoesDe($id);
  $nome = array_key_exists('nome', $d) ? texto($d, 'nome', 120, true) : $antes['nome'];
  $admin = array_key_exists('admin', $d) ? (bool)$d['admin'] : (bool)$antes['admin'];
  $ativo = array_key_exists('ativo', $d) ? (bool)$d['ativo'] : (bool)$antes['ativo'];
  $perms = array_key_exists('permissoes', $d) ? lerPermissoes($d['permissoes']) : $antes['permissoes'];
  if ($id === $eu['id'] && (!$admin || !$ativo)) throw new ErroApi(422, 'Você não pode tirar seu próprio acesso de Direção geral.');
  $motivo = texto($d, 'motivo', 500);
  if (!$ativo && $antes['ativo'] && !$motivo) throw new ErroApi(422, 'Informe o motivo para desativar o usuário.');
  $pdo = db();
  $pdo->beginTransaction();
  q('UPDATE usuarios SET nome = ?, admin = ?, ativo = ? WHERE id = ?', [$nome, (int)$admin, (int)$ativo, $id]);
  gravarPermissoes($id, $perms);
  if (!$ativo) q('DELETE FROM sessoes WHERE usuario_id = ?', [$id]);
  if (!(int)q('SELECT COUNT(*) FROM usuarios WHERE admin = 1 AND ativo = 1')->fetchColumn()) { $pdo->rollBack(); throw new ErroApi(422, 'O sistema precisa de pelo menos uma Direção geral ativa.'); }
  auditar($eu['id'], 'editar_usuario', "usuario:$id", $motivo, $antes, ['nome' => $nome, 'admin' => $admin, 'ativo' => $ativo, 'permissoes' => $perms]);
  $pdo->commit();
  responder(['ok' => true]);
}

function rotaRedefinirSenha(int $id): never {
  $eu = exigirAdmin();
  usuarioPorId($id);
  $senha = senhaProvisoria();
  q('UPDATE usuarios SET senha_hash = ?, trocar_senha = 1 WHERE id = ?', [password_hash($senha, PASSWORD_DEFAULT), $id]);
  q('DELETE FROM sessoes WHERE usuario_id = ?', [$id]);
  q('DELETE FROM tentativas_login WHERE email = (SELECT email FROM usuarios WHERE id = ?)', [$id]);
  auditar($eu['id'], 'redefinir_senha', "usuario:$id");
  responder(['senhaProvisoria' => $senha]);
}

function rotaAuditoria(): never {
  exigirAdmin();
  $bu = $_GET['bu'] ?? null;
  $limite = max(1, min(500, (int)($_GET['limite'] ?? 200)));
  $sql = 'SELECT a.id, a.em, a.bu, a.acao, a.alvo, a.motivo, a.antes, a.depois, u.nome AS usuario FROM auditoria a LEFT JOIN usuarios u ON u.id = a.usuario_id';
  $p = [];
  if ($bu) { $sql .= ' WHERE a.bu = ?'; $p[] = $bu; }
  $sql .= " ORDER BY a.id DESC LIMIT $limite";
  responder(['registros' => q($sql, $p)->fetchAll()]);
}

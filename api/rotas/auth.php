<?php
declare(strict_types=1);

function rotaEstado(): never {
  $tem = (bool)q('SELECT 1 FROM usuarios LIMIT 1')->fetchColumn();
  responder(['temUsuarios' => $tem, 'bus' => BUS]);
}

/** Só funciona com o banco vazio: o primeiro cadastro vira Direção geral. */
function rotaPrimeiroAcesso(): never {
  $d = corpo();
  $nome = texto($d, 'nome', 120, true);
  $email = mb_strtolower(texto($d, 'email', 190, true));
  if (!filter_var($email, FILTER_VALIDATE_EMAIL)) throw new ErroApi(422, 'E-mail inválido.');
  $senha = (string)($d['senha'] ?? '');
  validarSenha($senha);
  $pdo = db();
  $pdo->beginTransaction();
  // Trava a tabela para dois primeiros acessos simultâneos não criarem duas contas.
  if (q('SELECT id FROM usuarios LIMIT 1 FOR UPDATE')->fetchColumn()) { $pdo->rollBack(); throw new ErroApi(409, 'O primeiro acesso já foi feito. Peça um usuário à Direção.'); }
  q('INSERT INTO usuarios (nome, email, senha_hash, admin) VALUES (?, ?, ?, 1)', [$nome, $email, password_hash($senha, PASSWORD_DEFAULT)]);
  $id = (int)$pdo->lastInsertId();
  auditar($id, 'primeiro_acesso', "usuario:$id");
  $pdo->commit();
  abrirSessao($id);
  rotaEu();
}

function rotaEntrar(): never {
  $d = corpo();
  $email = mb_strtolower(trim((string)($d['email'] ?? '')));
  $senha = (string)($d['senha'] ?? '');
  if ($email === '' || $senha === '') throw new ErroApi(422, 'Informe e-mail e senha.');
  if (bloqueadoPorTentativas($email)) throw new ErroApi(429, 'Muitas tentativas. Espere 15 minutos ou peça à Direção para redefinir sua senha.');
  $u = q('SELECT id, senha_hash, ativo FROM usuarios WHERE email = ?', [$email])->fetch();
  if (!$u || !password_verify($senha, $u['senha_hash'])) {
    q('INSERT INTO tentativas_login (email, ip) VALUES (?, ?)', [$email, ip()]);
    throw new ErroApi(401, 'E-mail ou senha incorretos.');
  }
  if (!$u['ativo']) throw new ErroApi(403, 'Usuário desativado. Fale com a Direção.');
  if (password_needs_rehash($u['senha_hash'], PASSWORD_DEFAULT)) q('UPDATE usuarios SET senha_hash = ? WHERE id = ?', [password_hash($senha, PASSWORD_DEFAULT), $u['id']]);
  q('DELETE FROM tentativas_login WHERE email = ?', [$email]);
  abrirSessao((int)$u['id']);
  rotaEu();
}

function rotaSair(): never { fecharSessao(); responder(['ok' => true]); }

function rotaEu(): never {
  $u = usuarioAtual();
  if (!$u) throw new ErroApi(401, 'Entre com seu e-mail e senha.');
  responder(['usuario' => $u]);
}

function rotaTrocarSenha(): never {
  $u = usuarioAtual();
  if (!$u) throw new ErroApi(401, 'Entre com seu e-mail e senha.');
  $d = corpo();
  $nova = (string)($d['nova'] ?? '');
  validarSenha($nova);
  $hash = q('SELECT senha_hash FROM usuarios WHERE id = ?', [$u['id']])->fetchColumn();
  if (!password_verify((string)($d['atual'] ?? ''), $hash)) throw new ErroApi(422, 'A senha atual não confere.');
  if (password_verify($nova, $hash)) throw new ErroApi(422, 'A nova senha precisa ser diferente da atual.');
  q('UPDATE usuarios SET senha_hash = ?, trocar_senha = 0 WHERE id = ?', [password_hash($nova, PASSWORD_DEFAULT), $u['id']]);
  // Encerra as outras sessões e mantém só esta.
  q('DELETE FROM sessoes WHERE usuario_id = ? AND token_hash <> ?', [$u['id'], hash('sha256', $_COOKIE[COOKIE] ?? '')]);
  auditar($u['id'], 'trocar_senha', "usuario:{$u['id']}");
  responder(['ok' => true]);
}

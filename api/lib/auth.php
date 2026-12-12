<?php
// Login, sessão por cookie e checagem de permissões por BU.
declare(strict_types=1);

// BUs do portal e os perfis de cada uma. Novas BUs entram aqui.
const BUS = [
  'uniforme' => ['direcao', 'secretaria', 'consulta'],
  'passeios' => ['direcao', 'secretaria', 'consulta'],
];
const COOKIE = 'nm_sessao';
const MAX_TENTATIVAS = 5;      // erros de senha por e-mail em 15 minutos
const SENHA_MIN = 8;

function validarSenha(string $s): void {
  if (mb_strlen($s) < SENHA_MIN) throw new ErroApi(422, 'A senha precisa ter pelo menos ' . SENHA_MIN . ' caracteres.');
}

function senhaProvisoria(): string {
  $letras = 'abcdefghjkmnpqrstuvwxyz23456789';
  $s = '';
  for ($i = 0; $i < 10; $i++) $s .= $letras[random_int(0, strlen($letras) - 1)];
  return $s;
}

function abrirSessao(int $usuarioId): void {
  $token = bin2hex(random_bytes(32));
  $dias = (int)(config()['sessao_dias'] ?? 14);
  q('INSERT INTO sessoes (token_hash, usuario_id, expira_em, ip) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? DAY), ?)',
    [hash('sha256', $token), $usuarioId, $dias, ip()]);
  q('UPDATE usuarios SET ultimo_acesso = NOW() WHERE id = ?', [$usuarioId]);
  q('DELETE FROM sessoes WHERE expira_em < NOW()');
  setcookie(COOKIE, $token, [
    'expires' => time() + $dias * 86400, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax',
    'secure' => (bool)(config()['cookie_seguro'] ?? true),
  ]);
  $_COOKIE[COOKIE] = $token; // a resposta desta mesma requisição já sai com o usuário logado
}

function fecharSessao(): void {
  $t = $_COOKIE[COOKIE] ?? '';
  if ($t !== '') q('DELETE FROM sessoes WHERE token_hash = ?', [hash('sha256', $t)]);
  setcookie(COOKIE, '', ['expires' => time() - 3600, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax',
    'secure' => (bool)(config()['cookie_seguro'] ?? true)]);
}

/** Usuário da sessão atual, com permissões, ou null. */
function usuarioAtual(): ?array {
  static $u = false;
  if ($u !== false) return $u;
  $t = $_COOKIE[COOKIE] ?? '';
  if ($t === '') return $u = null;
  $row = q('SELECT u.id, u.nome, u.email, u.admin, u.trocar_senha FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id
            WHERE s.token_hash = ? AND s.expira_em > NOW() AND u.ativo = 1', [hash('sha256', $t)])->fetch();
  if (!$row) return $u = null;
  return $u = formatarUsuario($row, permissoesDe((int)$row['id']));
}

function permissoesDe(int $id): array {
  $p = [];
  foreach (q('SELECT bu, perfil FROM permissoes WHERE usuario_id = ?', [$id]) as $r) $p[$r['bu']] = $r['perfil'];
  return $p;
}

function formatarUsuario(array $r, array $permissoes): array {
  $admin = (bool)$r['admin'];
  // Direção geral é direção em todas as BUs.
  if ($admin) foreach (BUS as $bu => $_) $permissoes[$bu] = 'direcao';
  return [
    'id' => (int)$r['id'], 'nome' => $r['nome'], 'email' => $r['email'], 'admin' => $admin,
    'trocarSenha' => (bool)$r['trocar_senha'], 'permissoes' => $permissoes,
  ];
}

function exigirLogin(): array {
  $u = usuarioAtual();
  if (!$u) throw new ErroApi(401, 'Entre com seu e-mail e senha.');
  if ($u['trocarSenha']) throw new ErroApi(403, 'Troque a senha provisória antes de continuar.');
  return $u;
}

function exigirAdmin(): array {
  $u = exigirLogin();
  if (!$u['admin']) throw new ErroApi(403, 'Somente a Direção geral pode fazer isso.');
  return $u;
}

/** Exige um dos perfis na BU (ou em qualquer BU, se $bu for null). */
function exigirPerfil(?string $bu, array $perfis): array {
  $u = exigirLogin();
  $tem = $bu === null ? array_intersect($u['permissoes'], $perfis) : (in_array($u['permissoes'][$bu] ?? '', $perfis, true) ? [1] : []);
  if (!$tem) throw new ErroApi(403, 'Seu perfil não permite fazer isso.');
  return $u;
}

function bloqueadoPorTentativas(string $email): bool {
  $n = (int)q('SELECT COUNT(*) FROM tentativas_login WHERE email = ? AND em > DATE_SUB(NOW(), INTERVAL 15 MINUTE)', [$email])->fetchColumn();
  return $n >= MAX_TENTATIVAS;
}

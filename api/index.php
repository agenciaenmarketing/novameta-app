<?php
// API do portal novameta.app. Todas as rotas respondem JSON em /api/...
declare(strict_types=1);
require __DIR__ . '/lib/base.php';
require __DIR__ . '/lib/auth.php';
require __DIR__ . '/rotas/auth.php';
require __DIR__ . '/rotas/usuarios.php';
require __DIR__ . '/rotas/alunos.php';

header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');

try {
  $metodo = $_SERVER['REQUEST_METHOD'];
  $caminho = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
  $caminho = preg_replace('#^.*?/api(?=/|$)#', '', $caminho, 1);
  $partes = array_values(array_filter(explode('/', $caminho), 'strlen'));

  // Escritas só com o cabeçalho X-NM: outro site não consegue enviá-lo (proteção contra CSRF).
  if ($metodo !== 'GET' && ($_SERVER['HTTP_X_NM'] ?? '') !== '1') throw new ErroApi(403, 'Requisição recusada.');

  // Segmentos numéricos viram :id (ex.: PATCH usuarios/7 → "PATCH usuarios/:id").
  $id = null;
  foreach ($partes as $i => $seg) if (ctype_digit($seg)) { $id ??= (int)$seg; $partes[$i] = ':id'; }
  $rota = $metodo . ' ' . implode('/', $partes);

  match ($rota) {
    'GET estado' => rotaEstado(),
    'POST primeiro-acesso' => rotaPrimeiroAcesso(),
    'POST entrar' => rotaEntrar(),
    'POST sair' => rotaSair(),
    'GET eu' => rotaEu(),
    'POST senha' => rotaTrocarSenha(),
    'GET usuarios' => rotaListarUsuarios(),
    'POST usuarios' => rotaCriarUsuario(),
    'PATCH usuarios/:id' => rotaEditarUsuario($id),
    'POST usuarios/:id/redefinir-senha' => rotaRedefinirSenha($id),
    'GET alunos' => rotaListarAlunos(),
    'POST alunos' => rotaSalvarAluno(null),
    'PATCH alunos/:id' => rotaSalvarAluno($id),
    'POST alunos/importar' => rotaImportarAlunos(),
    'GET auditoria' => rotaAuditoria(),
    default => throw new ErroApi(404, 'Rota não encontrada.'),
  };
} catch (ErroApi $e) {
  responder(['erro' => $e->getMessage()], $e->status);
} catch (Throwable $e) {
  error_log('[novameta-api] ' . $e);
  responder(['erro' => 'Erro no servidor. Tente de novo em instantes.'], 500);
}

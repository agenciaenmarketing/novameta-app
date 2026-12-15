<?php
// API do novameta.app. Rotas: /api/auth/*, /api/passeios/*, /api/uniforme/*, /api/manutencao/*, /api/cozinha/*, /api/limpeza/*, /api/curriculos/*, /api/portal/*, /api/arquivo?id= (fotos).
declare(strict_types=1);

require __DIR__ . '/nucleo/base.php';
require __DIR__ . '/nucleo/migrar.php';
require __DIR__ . '/nucleo/sessao.php';
require __DIR__ . '/nucleo/arquivos.php';
require __DIR__ . '/nucleo/estoque.php';
require __DIR__ . '/nucleo/eventos.php';

set_exception_handler(function (Throwable $e) {
    if ($e instanceof ErroApi) responder(['error' => $e->getMessage()], $e->status);
    error_log('[novameta] ' . $e);
    responder(['error' => 'Erro interno. Tente de novo.'], 500);
});

$metodo = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$caminho = trim((string) parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH), '/');
$caminho = preg_replace('#^api/?#', '', $caminho);
[$modulo, $acao] = array_pad(explode('/', $caminho, 2), 2, '');

// Contra CSRF: escrita só com o cabeçalho do app (formulários de outros sites não conseguem enviá-lo).
if ($metodo !== 'GET' && ($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') !== 'novameta') throw new ErroApi('Requisição recusada.', 403);

migrar();

match ($modulo) {
    'auth' => rotas_auth($acao, $metodo),
    'passeios' => (function () use ($acao, $metodo) { require __DIR__ . '/passeios/rotas.php'; rotas_passeios($acao, $metodo); })(),
    'uniforme' => (function () use ($acao, $metodo) { require __DIR__ . '/uniforme/rotas.php'; rotas_uniforme($acao, $metodo); })(),
    'manutencao' => (function () use ($acao, $metodo) { require __DIR__ . '/manutencao/rotas.php'; rotas_manutencao($acao, $metodo); })(),
    'cozinha' => (function () use ($acao, $metodo) { require __DIR__ . '/cozinha/rotas.php'; rotas_cozinha($acao, $metodo); })(),
    'limpeza' => (function () use ($acao, $metodo) { require __DIR__ . '/limpeza/rotas.php'; rotas_limpeza($acao, $metodo); })(),
    'curriculos' => (function () use ($acao, $metodo) { require __DIR__ . '/curriculos/rotas.php'; rotas_curriculos($acao, $metodo); })(),
    'portal' => (function () use ($acao, $metodo) { require __DIR__ . '/portal/rotas.php'; rotas_portal($acao, $metodo); })(),
    'arquivo' => arquivo_servir(),
    'saude' => (function () { tarefas_periodicas(); responder(['ok' => true]); })(),
    default => throw new ErroApi('Rota não encontrada.', 404),
};

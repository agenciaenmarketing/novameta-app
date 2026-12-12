<?php
// Utilidades da API: configuração, banco, respostas JSON, erros e auditoria.
declare(strict_types=1);

final class ErroApi extends Exception {
  public function __construct(public int $status, string $mensagem) { parent::__construct($mensagem); }
}

function config(): array {
  static $cfg = null;
  if ($cfg !== null) return $cfg;
  $caminho = getenv('NOVAMETA_CONFIG') ?: dirname(__DIR__, 3) . '/novameta-config.php';
  if (!is_file($caminho)) throw new ErroApi(500, 'Configuração do servidor não encontrada.');
  return $cfg = require $caminho;
}

function db(): PDO {
  static $pdo = null;
  if ($pdo) return $pdo;
  $c = config()['db'];
  $pdo = new PDO("mysql:host={$c['host']};dbname={$c['nome']};charset=utf8mb4", $c['usuario'], $c['senha'], [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES => false,
  ]);
  $pdo->exec("SET time_zone = '-03:00'");
  return $pdo;
}

function q(string $sql, array $p = []): PDOStatement { $s = db()->prepare($sql); $s->execute($p); return $s; }

function responder(mixed $dados, int $status = 200): never {
  http_response_code($status);
  header('Content-Type: application/json; charset=utf-8');
  header('Cache-Control: no-store');
  echo json_encode($dados, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  exit;
}

function corpo(): array {
  static $c = null;
  if ($c !== null) return $c;
  $raw = file_get_contents('php://input') ?: '';
  if ($raw === '') return $c = [];
  $c = json_decode($raw, true);
  if (!is_array($c)) throw new ErroApi(400, 'Dados inválidos.');
  return $c;
}

function texto(array $d, string $k, int $max, bool $obrigatorio = false): ?string {
  $v = trim((string)($d[$k] ?? ''));
  if ($v === '') { if ($obrigatorio) throw new ErroApi(422, "Preencha o campo {$k}."); return null; }
  return mb_substr($v, 0, $max);
}

function ip(): ?string { return $_SERVER['REMOTE_ADDR'] ?? null; }

function auditar(?int $usuarioId, string $acao, ?string $alvo, ?string $motivo = null, mixed $antes = null, mixed $depois = null, string $bu = 'portal'): void {
  $j = fn($v) => $v === null ? null : json_encode($v, JSON_UNESCAPED_UNICODE);
  q('INSERT INTO auditoria (usuario_id, bu, acao, alvo, motivo, antes, depois, ip) VALUES (?,?,?,?,?,?,?,?)',
    [$usuarioId, $bu, $acao, $alvo, $motivo, $j($antes), $j($depois), ip()]);
}

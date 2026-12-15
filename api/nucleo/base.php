<?php
// Núcleo da API novameta.app: configuração, banco, HTTP e utilidades.
declare(strict_types=1);

final class ErroApi extends RuntimeException
{
    public function __construct(string $mensagem, public readonly int $status = 400)
    {
        parent::__construct($mensagem);
    }
}

/** Configuração fora do repositório (fora do public_html no servidor). */
function cfg(string $chave, mixed $padrao = null): mixed
{
    static $c = null;
    if ($c === null) {
        $arquivos = array_filter([
            getenv('NOVAMETA_CONFIG') ?: null,
            dirname(__DIR__, 3) . '/config/novameta.php', // domains/novameta.app/config/novameta.php
            dirname(__DIR__) . '/config.local.php',        // só desenvolvimento (ignorado pelo git)
        ]);
        $c = [];
        foreach ($arquivos as $a) {
            if (is_file($a)) { $c = require $a; break; }
        }
        if (!is_array($c) || !$c) throw new ErroApi('Servidor sem configuração.', 500);
    }
    return $c[$chave] ?? $padrao;
}

function pdo(): PDO
{
    static $p = null;
    if ($p === null) {
        $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', cfg('db_host', '127.0.0.1'), (int) cfg('db_porta', 3306), cfg('db_nome'));
        $p = new PDO($dsn, cfg('db_usuario'), cfg('db_senha'), [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
        $p->exec("SET time_zone = '+00:00', sql_mode = 'STRICT_ALL_TABLES,NO_ZERO_DATE,NO_ZERO_IN_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'");
    }
    return $p;
}

function q(string $sql, array $params = []): PDOStatement
{
    $st = pdo()->prepare($sql);
    $st->execute($params);
    return $st;
}

function uuid(): string
{
    $b = random_bytes(16);
    $b[6] = chr((ord($b[6]) & 0x0f) | 0x40);
    $b[8] = chr((ord($b[8]) & 0x3f) | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($b), 4));
}

function e_uuid(mixed $v): bool
{
    return is_string($v) && (bool) preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $v);
}

/** Agora em UTC no formato do MySQL. */
function agora_sql(): string
{
    return (new DateTimeImmutable('now', new DateTimeZone('UTC')))->format('Y-m-d H:i:s.v');
}

function agora_iso(): string
{
    return (new DateTimeImmutable('now', new DateTimeZone('UTC')))->format('Y-m-d\TH:i:s.v\Z');
}

function entrada(): array
{
    static $dados = null;
    if ($dados === null) {
        $bruto = file_get_contents('php://input') ?: '';
        $dados = $bruto === '' ? [] : json_decode($bruto, true);
        if (!is_array($dados)) throw new ErroApi('JSON inválido.');
    }
    return $dados;
}

function responder(mixed $dados, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($dados, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION);
    exit;
}

function ip_cliente(): string
{
    return substr((string) ($_SERVER['REMOTE_ADDR'] ?? ''), 0, 64);
}

function auditar(string $bu, string $tabela, ?string $registro, string $acao, ?string $usuario, mixed $antes, mixed $depois, ?string $motivo = null): void
{
    q('INSERT INTO auditoria (bu, tabela, registro_id, acao, usuario_id, antes, depois, motivo, origem, em) VALUES (?,?,?,?,?,?,?,?,?,?)', [
        $bu, $tabela, $registro === null ? null : substr($registro, 0, 80), $acao, $usuario,
        $antes === null ? null : json_encode($antes, JSON_UNESCAPED_UNICODE),
        $depois === null ? null : json_encode($depois, JSON_UNESCAPED_UNICODE),
        $motivo, auditar_origem(), agora_sql(),
    ]);
}

/** Origem das próximas gravações na auditoria: tela (padrão), importacao, integracao, automatico. */
function auditar_origem(?string $nova = null): string
{
    static $o = 'tela';
    if ($nova !== null) $o = $nova;
    return $o;
}

/* ---------- prioridades (Direção edita nome, cor e SLA) e configurações gerais ---------- */
function prioridades(): array
{
    static $l = null;
    if ($l === null) $l = array_map(fn ($p) => ['nivel' => (int) $p['nivel'], 'nome' => $p['nome'], 'cor' => $p['cor'], 'sla_horas' => (int) $p['sla_horas']],
        q('SELECT * FROM prioridades ORDER BY ordem, nivel DESC')->fetchAll());
    return $l;
}
function config_geral(string $k, string $padrao = ''): string
{
    $v = q('SELECT valor FROM config_geral WHERE chave = ?', [$k])->fetchColumn();
    return $v === false ? $padrao : (string) $v;
}
function config_geral_set(string $k, string $v): void { q('REPLACE INTO config_geral (chave, valor) VALUES (?, ?)', [$k, $v]); }

/** Avisa por e-mail os destinatários configurados para um tipo de alerta (lista separada por vírgula). */
function alertar(string $tipo, string $assunto, string $texto): void
{
    foreach (array_filter(array_map('trim', explode(',', config_geral('alerta_' . $tipo)))) as $e)
        if (filter_var($e, FILTER_VALIDATE_EMAIL)) { try { enviar_email($e, $assunto, $texto); } catch (Throwable $x) { error_log('[novameta] alerta: ' . $x->getMessage()); } }
}

function enviar_email(string $para, string $assunto, string $texto): bool
{
    $de = (string) cfg('email_remetente', 'nao-responda@novameta.app');
    $cab = implode("\r\n", [
        'From: Colégio Nova Meta <' . $de . '>',
        'Reply-To: ' . $de,
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: 8bit',
    ]);
    // Desenvolvimento/testes: grava num arquivo em vez de enviar.
    if ($arq = cfg('email_arquivo')) { file_put_contents($arq, json_encode(compact('para', 'texto'), JSON_UNESCAPED_UNICODE) . "\n", FILE_APPEND); return true; }
    // Produção: caixa nao-responda@ pela API de e-mail da Hostinger (token só no config do servidor).
    $token = (string) cfg('mail_api_token', '');
    $caixa = (string) cfg('mail_api_mailbox', '');
    if ($token !== '' && $caixa !== '' && function_exists('curl_init')) {
        $ch = curl_init('https://api.mail.hostinger.com/api/v1/mailboxes/' . rawurlencode($caixa) . '/send');
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 20,
            CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $token, 'Content-Type: application/json', 'Accept: application/json'],
            CURLOPT_POSTFIELDS => json_encode(['to' => [$para], 'displayName' => 'Colégio Nova Meta', 'subject' => $assunto, 'text' => $texto], JSON_UNESCAPED_UNICODE),
        ]);
        $resp = curl_exec($ch);
        $cod = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($cod >= 200 && $cod < 300) return true;
        error_log('enviar_email: API de e-mail respondeu ' . $cod . ' ' . substr((string) $resp, 0, 300));
    }
    $assunto = '=?UTF-8?B?' . base64_encode($assunto) . '?=';
    return @mail($para, $assunto, $texto, $cab, '-f' . $de);
}

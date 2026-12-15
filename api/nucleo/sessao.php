<?php
// Login único do novameta.app: sessão por cookie HttpOnly, convite e recuperação por link.
declare(strict_types=1);

const COOKIE_SESSAO = 'nm_sessao';
const DIAS_SESSAO = 30;
const SENHA_MINIMA = 8;

/** BUs que existem no portal (o primeiro cadastro vira Direção em todas). */
function bus(): array
{
    return (array) cfg('bus', array_keys(PAPEIS_BU));
}

/** Papéis de cada sistema (rótulos para o Portal). "multi": a pessoa pode ter mais de um papel ali. */
const PAPEIS_BU = [
    'passeios' => ['nome' => 'Eventos', 'multi' => true, 'papeis' => ['direcao' => 'Direção', 'financeiro' => 'Financeiro', 'coordenacao' => 'Coordenação', 'professor' => 'Professor(a)']],
    'uniforme' => ['nome' => 'Uniformes', 'multi' => false, 'papeis' => ['direcao' => 'Direção', 'secretaria' => 'Secretaria', 'consulta' => 'Consulta']],
    'manutencao' => ['nome' => 'Manutenção', 'multi' => false, 'papeis' => ['direcao' => 'Gestão', 'zelador' => 'Zeladoria', 'consulta' => 'Consulta']],
    'cozinha' => ['nome' => 'Cozinha', 'multi' => false, 'papeis' => ['direcao' => 'Gestão', 'cozinha' => 'Cozinha', 'consulta' => 'Consulta']],
    'limpeza' => ['nome' => 'Limpeza', 'multi' => false, 'papeis' => ['direcao' => 'Gestão', 'supervisao' => 'Supervisão', 'equipe' => 'Equipe (celular da limpeza)']],
    'curriculos' => ['nome' => 'Currículos', 'multi' => false, 'papeis' => ['direcao' => 'Gestão', 'selecao' => 'Seleção', 'consulta' => 'Consulta']],
];

/** Administrador do Portal: o único que convida e muda acessos (de todos os sistemas). */
function admin_portal(?array $u): bool
{
    if (!$u || !$u['ativo']) return false;
    if (q("SELECT 1 FROM usuario_papeis WHERE usuario_id = ? AND bu = 'portal' AND papel = 'admin'", [$u['id']])->fetchColumn()) return true;
    // Sem nenhum administrador ainda: o e-mail do config (dono do sistema) assume.
    $dono = strtolower(trim((string) cfg('admin_email', '')));
    if ($dono !== '' && strtolower($u['email']) === $dono && !q("SELECT 1 FROM usuario_papeis WHERE bu = 'portal' AND papel = 'admin'")->fetchColumn()) {
        q("INSERT IGNORE INTO usuario_papeis (usuario_id, bu, papel) VALUES (?, 'portal', 'admin')", [$u['id']]);
        return true;
    }
    return false;
}

function usuario_logado(): ?array
{
    static $cache = false;
    if ($cache !== false) return $cache;
    $token = $_COOKIE[COOKIE_SESSAO] ?? '';
    $cache = null;
    if (!is_string($token) || strlen($token) < 40) return null;
    $u = q('SELECT u.id, u.nome, u.email, u.ativo, u.criado_em, s.expira_em FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id
            WHERE s.hash = ? AND s.expira_em > ?', [hash('sha256', $token), agora_sql()])->fetch();
    if (!$u) return null;
    // Renova a sessão quando passou da metade.
    if (strtotime($u['expira_em'] . ' UTC') - time() < DIAS_SESSAO * 43200) {
        q('UPDATE sessoes SET expira_em = ? WHERE hash = ?', [expira_sessao(), hash('sha256', $token)]);
        gravar_cookie($token);
    }
    unset($u['expira_em']);
    $u['ativo'] = (bool) $u['ativo'];
    return $cache = $u;
}

/** Papéis do usuário numa BU (vazio se desativado). */
function papeis(?array $u, string $bu): array
{
    if (!$u || !$u['ativo']) return [];
    return q('SELECT papel FROM usuario_papeis WHERE usuario_id = ? AND bu = ? ORDER BY papel', [$u['id'], $bu])->fetchAll(PDO::FETCH_COLUMN);
}

function exigir_login(): array
{
    $u = usuario_logado();
    if (!$u) throw new ErroApi('Sessão expirada. Entre de novo.', 401);
    return $u;
}

function expira_sessao(): string
{
    return gmdate('Y-m-d H:i:s', time() + DIAS_SESSAO * 86400);
}

function gravar_cookie(string $token, bool $apagar = false): void
{
    setcookie(COOKIE_SESSAO, $apagar ? '' : $token, [
        'expires' => $apagar ? time() - 3600 : time() + DIAS_SESSAO * 86400,
        'path' => '/',
        'secure' => (bool) cfg('cookie_seguro', true),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

function iniciar_sessao(string $usuarioId): void
{
    $token = bin2hex(random_bytes(32));
    q('INSERT INTO sessoes (hash, usuario_id, criada_em, expira_em) VALUES (?,?,?,?)', [hash('sha256', $token), $usuarioId, agora_sql(), expira_sessao()]);
    q('DELETE FROM sessoes WHERE expira_em < ?', [agora_sql()]);
    gravar_cookie($token);
}

function encerrar_sessao(): void
{
    $token = $_COOKIE[COOKIE_SESSAO] ?? '';
    if (is_string($token) && $token !== '') q('DELETE FROM sessoes WHERE hash = ?', [hash('sha256', $token)]);
    gravar_cookie('', true);
}

function normalizar_email(mixed $e): string
{
    $e = strtolower(trim((string) $e));
    if (!filter_var($e, FILTER_VALIDATE_EMAIL)) throw new ErroApi('E-mail inválido.');
    return $e;
}

function validar_senha(mixed $s): string
{
    $s = (string) $s;
    if (mb_strlen($s) < SENHA_MINIMA) throw new ErroApi('Use pelo menos ' . SENHA_MINIMA . ' caracteres.');
    if (strlen($s) > 200) throw new ErroApi('Senha longa demais.');
    return $s;
}

/** Cria token de uso único e devolve o link para o e-mail. */
function criar_link(string $usuarioId, string $tipo, ?string $retorno): string
{
    $token = bin2hex(random_bytes(32));
    $horas = $tipo === 'convite' ? 24 * 7 : 2;
    q('DELETE FROM tokens_acesso WHERE usuario_id = ? AND tipo = ?', [$usuarioId, $tipo]);
    q('INSERT INTO tokens_acesso (hash, usuario_id, tipo, expira_em) VALUES (?,?,?,?)', [hash('sha256', $token), $usuarioId, $tipo, gmdate('Y-m-d H:i:s', time() + $horas * 3600)]);
    $base = rtrim((string) cfg('url_base', 'https://novameta.app'), '/');
    // Só aceita retorno dentro do próprio site.
    $destino = is_string($retorno) && str_starts_with($retorno, $base . '/') ? strtok($retorno, '?#') : $base . '/';
    return $destino . '?type=' . ($tipo === 'convite' ? 'invite' : 'recovery') . '&token=' . $token;
}

function rotas_auth(string $acao, string $metodo): never
{
    $d = $metodo === 'POST' ? entrada() : [];
    switch ($acao) {
        case 'eu': {
            $u = usuario_logado();
            $bu = (string) ($_GET['bu'] ?? 'passeios');
            if (!$u) responder(['usuario' => null]);
            responder(['usuario' => [
                'profile' => ['id' => $u['id'], 'nome' => $u['nome'], 'email' => $u['email'], 'ativo' => $u['ativo'], 'created_at' => iso_ts($u['criado_em'])],
                'papeis' => papeis($u, $bu),
                'bus' => $u['ativo'] ? q("SELECT DISTINCT bu FROM usuario_papeis WHERE usuario_id = ? AND bu <> 'portal'", [$u['id']])->fetchAll(PDO::FETCH_COLUMN) : [],
                'admin' => admin_portal($u),
            ]]);
        }
        case 'entrar': {
            $email = normalizar_email($d['email'] ?? '');
            $ip = ip_cliente();
            $limite = gmdate('Y-m-d H:i:s', time() - 900);
            $porEmail = (int) q('SELECT COUNT(*) FROM tentativas_login WHERE email = ? AND em > ?', [$email, $limite])->fetchColumn();
            $porIp = (int) q('SELECT COUNT(*) FROM tentativas_login WHERE ip = ? AND em > ?', [$ip, $limite])->fetchColumn();
            if ($porEmail >= 8 || $porIp >= 30) throw new ErroApi('Muitas tentativas. Aguarde 15 minutos ou use "Esqueci minha senha".', 429);
            $u = q('SELECT id, senha_hash, ativo FROM usuarios WHERE email = ?', [$email])->fetch();
            if (!$u || !$u['senha_hash'] || !password_verify((string) ($d['senha'] ?? ''), $u['senha_hash'])) {
                q('INSERT INTO tentativas_login (email, ip, em) VALUES (?,?,?)', [$email, $ip, agora_sql()]);
                q('DELETE FROM tentativas_login WHERE em < ?', [gmdate('Y-m-d H:i:s', time() - 86400)]);
                throw new ErroApi('E-mail ou senha incorretos.', 401);
            }
            if (!$u['ativo']) throw new ErroApi('Usuário desativado. Fale com a Direção.', 403);
            if (password_needs_rehash($u['senha_hash'], PASSWORD_DEFAULT)) {
                q('UPDATE usuarios SET senha_hash = ? WHERE id = ?', [password_hash((string) $d['senha'], PASSWORD_DEFAULT), $u['id']]);
            }
            q('DELETE FROM tentativas_login WHERE email = ?', [$email]);
            iniciar_sessao($u['id']);
            responder(['ok' => true]);
        }
        case 'sair':
            encerrar_sessao();
            responder(['ok' => true]);
        case 'cadastrar': {
            // Só o primeiro acesso do sistema (vira Direção). Os demais entram por convite.
            $email = normalizar_email($d['email'] ?? '');
            $senha = validar_senha($d['senha'] ?? '');
            $nome = trim((string) ($d['nome'] ?? '')) ?: strstr($email, '@', true);
            pdo()->beginTransaction();
            $existe = (int) q('SELECT COUNT(*) FROM usuarios FOR UPDATE')->fetchColumn();
            $admin = strtolower(trim((string) cfg('admin_email', '')));
            if ($existe > 0 || ($admin !== '' && $admin !== $email)) {
                pdo()->rollBack();
                throw new ErroApi('Cadastro só por convite. Peça à Direção para enviar o seu.', 403);
            }
            $id = uuid();
            q('INSERT INTO usuarios (id, nome, email, senha_hash, criado_em) VALUES (?,?,?,?,?)', [$id, mb_substr($nome, 0, 160), $email, password_hash($senha, PASSWORD_DEFAULT), agora_sql()]);
            foreach (bus() as $bu) q('INSERT INTO usuario_papeis (usuario_id, bu, papel) VALUES (?,?,?)', [$id, $bu, 'direcao']);
            q("INSERT INTO usuario_papeis (usuario_id, bu, papel) VALUES (?, 'portal', 'admin')", [$id]);
            auditar('comum', 'usuarios', $id, 'insert', $id, null, ['id' => $id, 'nome' => $nome, 'email' => $email, 'papel' => 'direcao']);
            pdo()->commit();
            iniciar_sessao($id);
            responder(['ok' => true]);
        }
        case 'recuperar': {
            $email = normalizar_email($d['email'] ?? '');
            $u = q('SELECT id, nome FROM usuarios WHERE email = ? AND ativo = 1', [$email])->fetch();
            if ($u) {
                $link = criar_link($u['id'], 'recuperacao', $d['retorno'] ?? null);
                enviar_email($email, 'Nova senha — Colégio Nova Meta',
                    "Olá, {$u['nome']}.\n\nPara criar uma nova senha, abra o link abaixo (vale por 2 horas):\n\n$link\n\nSe você não pediu, ignore este e-mail.\n\nColégio Nova Meta");
            }
            responder(['ok' => true]); // mesma resposta sempre: não revela quem tem conta
        }
        case 'token': {
            $token = (string) ($d['token'] ?? '');
            $t = q('SELECT t.hash, t.usuario_id, t.tipo, u.ativo FROM tokens_acesso t JOIN usuarios u ON u.id = t.usuario_id
                    WHERE t.hash = ? AND t.usado_em IS NULL AND t.expira_em > ?', [hash('sha256', $token), agora_sql()])->fetch();
            if (!$t) throw new ErroApi('Link vencido ou já usado. Peça um novo.', 400);
            if (!$t['ativo']) throw new ErroApi('Usuário desativado. Fale com a Direção.', 403);
            q('UPDATE tokens_acesso SET usado_em = ? WHERE hash = ?', [agora_sql(), $t['hash']]);
            encerrar_sessao();
            iniciar_sessao($t['usuario_id']);
            responder(['ok' => true, 'tipo' => $t['tipo']]);
        }
        case 'senha': {
            $u = exigir_login();
            $senha = validar_senha($d['senha'] ?? '');
            q('UPDATE usuarios SET senha_hash = ? WHERE id = ?', [password_hash($senha, PASSWORD_DEFAULT), $u['id']]);
            auditar('comum', 'usuarios', $u['id'], 'senha', $u['id'], null, null);
            responder(['ok' => true]);
        }
    }
    throw new ErroApi('Rota não encontrada.', 404);
}

function iso_ts(?string $v): ?string
{
    if ($v === null || $v === '') return null;
    return (new DateTimeImmutable($v, new DateTimeZone('UTC')))->format('Y-m-d\TH:i:s.v\Z');
}

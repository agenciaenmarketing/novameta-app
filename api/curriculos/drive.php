<?php
// Google Drive da escola para os currículos. A gestão conecta uma conta Google uma vez (OAuth, permissão drive.file:
// o sistema só enxerga as pastas e arquivos que ele mesmo criou). O refresh token fica no banco, nunca no código.
// Config do servidor: google_client_id, google_client_secret. Testes: drive_fake_dir (grava numa pasta local).
declare(strict_types=1);

const DRIVE_ESCOPO = 'openid email https://www.googleapis.com/auth/drive.file';

function drive_fake(): ?string { $d = cfg('drive_fake_dir'); return $d ? rtrim((string) $d, '/') : null; }
function drive_configurado(): bool { return drive_fake() !== null || (cfg('google_client_id') && cfg('google_client_secret')); }
function drive_conectado(): bool { return drive_fake() !== null || cur_cfg('drive_refresh') !== ''; }
function drive_redirect(): string { return rtrim((string) cfg('url_base', ''), '/') . '/api/curriculos/drive_retorno'; }

/** Requisição HTTP simples (curl). Devolve [status, corpo]. */
function drive_http(string $metodo, string $url, array $cab = [], ?string $corpo = null): array
{
    $c = curl_init($url);
    curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_CUSTOMREQUEST => $metodo, CURLOPT_HTTPHEADER => $cab,
        CURLOPT_CONNECTTIMEOUT => 10, CURLOPT_TIMEOUT => 60]);
    if ($corpo !== null) curl_setopt($c, CURLOPT_POSTFIELDS, $corpo);
    $r = curl_exec($c);
    $st = (int) curl_getinfo($c, CURLINFO_RESPONSE_CODE);
    if ($r === false) { $e = curl_error($c); throw new RuntimeException('Drive: sem conexão (' . $e . ')'); }
    return [$st, (string) $r];
}

function drive_erro(int $st, string $corpo): string
{
    $j = json_decode($corpo, true);
    return 'Drive respondeu ' . $st . ': ' . substr((string) ($j['error']['message'] ?? $j['error_description'] ?? $j['error'] ?? $corpo), 0, 200);
}

/* ---------- conexão (OAuth) ---------- */
function drive_url_conectar(string $usuarioId): string
{
    if (!cfg('google_client_id') || !cfg('google_client_secret')) throw new ErroApi('Falta configurar o acesso ao Google no servidor (google_client_id e google_client_secret). Veja o passo a passo em api/README.md.');
    $state = bin2hex(random_bytes(16));
    cur_cfg_set('drive_state', $state . '|' . $usuarioId . '|' . (time() + 900));
    return 'https://accounts.google.com/o/oauth2/v2/auth?' . http_build_query([
        'client_id' => cfg('google_client_id'), 'redirect_uri' => drive_redirect(), 'response_type' => 'code',
        'scope' => DRIVE_ESCOPO, 'access_type' => 'offline', 'prompt' => 'consent', 'include_granted_scopes' => 'true', 'state' => $state,
    ]);
}

function drive_volta(string $q): never { header('Location: /curriculos/?' . $q, true, 302); exit; }

/** GET /api/curriculos/drive_retorno?code=&state= (volta do Google). */
function drive_retorno(): never
{
    $u = usuario_logado();
    [$st, $uid, $exp] = array_pad(explode('|', cur_cfg('drive_state')), 3, '');
    if (!$u || $st === '' || !hash_equals($st, (string) ($_GET['state'] ?? '')) || $uid !== $u['id'] || time() > (int) $exp) drive_volta('drive=erro&msg=' . rawurlencode('Pedido expirado. Clique em Conectar de novo.'));
    cur_cfg_set('drive_state', '');
    if (!empty($_GET['error'])) drive_volta('drive=erro&msg=' . rawurlencode('O Google não autorizou (' . substr((string) $_GET['error'], 0, 60) . ').'));
    [$s, $r] = drive_http('POST', 'https://oauth2.googleapis.com/token', ['Content-Type: application/x-www-form-urlencoded'], http_build_query([
        'code' => (string) ($_GET['code'] ?? ''), 'client_id' => cfg('google_client_id'), 'client_secret' => cfg('google_client_secret'),
        'redirect_uri' => drive_redirect(), 'grant_type' => 'authorization_code',
    ]));
    $j = json_decode($r, true) ?: [];
    if ($s !== 200 || empty($j['refresh_token'])) drive_volta('drive=erro&msg=' . rawurlencode($s !== 200 ? drive_erro($s, $r) : 'O Google não devolveu acesso permanente. Tente de novo.'));
    $conta = '';
    if (!empty($j['id_token'])) { $p = json_decode(base64_decode(strtr(explode('.', $j['id_token'])[1] ?? '', '-_', '+/')), true); $conta = (string) ($p['email'] ?? ''); }
    if (strpos((string) ($j['scope'] ?? ''), 'drive.file') === false) drive_volta('drive=erro&msg=' . rawurlencode('Marque a permissão do Google Drive na tela do Google.'));
    $antiga = cur_cfg('drive_conta');
    cur_cfg_set('drive_refresh', $j['refresh_token']);
    cur_cfg_set('drive_access', (string) $j['access_token']);
    cur_cfg_set('drive_expira', (string) (time() + (int) ($j['expires_in'] ?? 3600) - 120));
    cur_cfg_set('drive_conta', $conta);
    if ($antiga !== $conta) q('DELETE FROM cur_drive_pastas');
    auditar('curriculos', 'cur_config', 'drive', 'drive_conectado', $u['id'], null, ['conta' => $conta]);
    drive_volta('drive=ok');
}

function drive_desconectar(): void
{
    $rt = cur_cfg('drive_refresh');
    if ($rt !== '' && !drive_fake()) { try { drive_http('POST', 'https://oauth2.googleapis.com/revoke', ['Content-Type: application/x-www-form-urlencoded'], http_build_query(['token' => $rt])); } catch (Throwable) {} }
    foreach (['drive_refresh', 'drive_access', 'drive_expira', 'drive_conta'] as $k) cur_cfg_set($k, '');
}

function drive_token(): string
{
    if (drive_fake()) return 'fake';
    $rt = cur_cfg('drive_refresh');
    if ($rt === '') throw new RuntimeException('Google Drive não conectado.');
    if (cur_cfg('drive_access') !== '' && time() < (int) cur_cfg('drive_expira')) return cur_cfg('drive_access');
    [$s, $r] = drive_http('POST', 'https://oauth2.googleapis.com/token', ['Content-Type: application/x-www-form-urlencoded'], http_build_query([
        'refresh_token' => $rt, 'client_id' => cfg('google_client_id'), 'client_secret' => cfg('google_client_secret'), 'grant_type' => 'refresh_token',
    ]));
    $j = json_decode($r, true) ?: [];
    if ($s !== 200 || empty($j['access_token'])) {
        if (($j['error'] ?? '') === 'invalid_grant') cur_cfg_set('drive_refresh', ''); // acesso revogado: pede para conectar de novo
        throw new RuntimeException(drive_erro($s, $r));
    }
    cur_cfg_set('drive_access', (string) $j['access_token']);
    cur_cfg_set('drive_expira', (string) (time() + (int) ($j['expires_in'] ?? 3600) - 120));
    return (string) $j['access_token'];
}

/* ---------- pastas e arquivos ---------- */
function drive_nome_seguro(string $s): string { return trim(preg_replace('/[\\\\\/:*?"<>|\x00-\x1f]+/u', ' ', $s)) ?: 'sem nome'; }

/** Pasta (criada uma vez e lembrada). $pai null = raiz do Drive da conta. */
function drive_pasta(string $chave, string $nome, ?string $pai): string
{
    $id = q('SELECT pasta_id FROM cur_drive_pastas WHERE chave = ?', [$chave])->fetchColumn();
    if ($id) return (string) $id;
    $nome = drive_nome_seguro($nome);
    if ($f = drive_fake()) {
        $id = 'P' . bin2hex(random_bytes(8));
        @mkdir($f . '/' . $id, 0777, true);
        file_put_contents($f . '/' . $id . '.json', json_encode(['nome' => $nome, 'pai' => $pai], JSON_UNESCAPED_UNICODE));
    } else {
        $meta = ['name' => $nome, 'mimeType' => 'application/vnd.google-apps.folder'] + ($pai ? ['parents' => [$pai]] : []);
        [$s, $r] = drive_http('POST', 'https://www.googleapis.com/drive/v3/files?fields=id', ['Authorization: Bearer ' . drive_token(), 'Content-Type: application/json'], json_encode($meta, JSON_UNESCAPED_UNICODE));
        if ($s !== 200) throw new RuntimeException(drive_erro($s, $r));
        $id = (string) json_decode($r, true)['id'];
    }
    q('REPLACE INTO cur_drive_pastas (chave, pasta_id) VALUES (?, ?)', [$chave, $id]);
    return $id;
}

/** Pasta do cargo: <raiz>/<Área>/<Cargo>. */
function drive_pasta_cargo(array $insc): string
{
    $raiz = drive_pasta('raiz', cur_cfg('pasta_raiz_nome') ?: 'Currículos - Colégio Nova Meta', null);
    $area = drive_pasta('a:' . $insc['area_id'], $insc['area_nome'], $raiz);
    return $insc['cargo_id'] ? drive_pasta('c:' . $insc['cargo_id'], $insc['cargo_nome'] ?: 'Geral', $area) : $area;
}

/** Envia o arquivo. Devolve [id, link]. */
function drive_enviar(string $bin, string $nome, string $mime, string $pasta): array
{
    if ($f = drive_fake()) {
        $id = 'F' . bin2hex(random_bytes(8));
        file_put_contents($f . '/' . $pasta . '/' . $id, $bin);
        file_put_contents($f . '/' . $pasta . '/' . $id . '.nome', $nome);
        return [$id, 'https://drive.google.com/file/d/' . $id . '/view'];
    }
    $b = 'nm' . bin2hex(random_bytes(12));
    $meta = json_encode(['name' => drive_nome_seguro($nome), 'parents' => [$pasta]], JSON_UNESCAPED_UNICODE);
    $corpo = "--$b\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n$meta\r\n--$b\r\nContent-Type: $mime\r\n\r\n$bin\r\n--$b--";
    [$s, $r] = drive_http('POST', 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink',
        ['Authorization: Bearer ' . drive_token(), 'Content-Type: multipart/related; boundary=' . $b], $corpo);
    if ($s === 404) { q('DELETE FROM cur_drive_pastas'); throw new RuntimeException('Pasta do Drive não existe mais; será criada de novo.'); }
    if ($s !== 200) throw new RuntimeException(drive_erro($s, $r));
    $j = json_decode($r, true);
    return [(string) $j['id'], (string) ($j['webViewLink'] ?? 'https://drive.google.com/file/d/' . $j['id'] . '/view')];
}

function drive_baixar(string $id): ?string
{
    if ($f = drive_fake()) { $l = glob($f . '/*/' . basename($id)); return $l ? (string) file_get_contents($l[0]) : null; }
    [$s, $r] = drive_http('GET', 'https://www.googleapis.com/drive/v3/files/' . rawurlencode($id) . '?alt=media', ['Authorization: Bearer ' . drive_token()]);
    return $s === 200 ? $r : null;
}

function drive_apagar(string $id): void
{
    if ($f = drive_fake()) { foreach (glob($f . '/*/' . basename($id) . '*') as $x) @unlink($x); return; }
    drive_http('DELETE', 'https://www.googleapis.com/drive/v3/files/' . rawurlencode($id), ['Authorization: Bearer ' . drive_token()]);
}

<?php
// Testes da BU Limpeza (higienização dos banheiros): QR, PIN da equipe, registro com foto, validação, dispensa.
// Roda depois de api_test.php (usa o dono já cadastrado).
declare(strict_types=1);

$URL = getenv('NM_URL');
$falhas = 0;
$jarras = [];

function req(string $quem, string $rota, ?array $corpo = null, string $metodo = 'POST'): array
{
    global $URL, $jarras;
    $jarras[$quem] ??= tempnam(sys_get_temp_dir(), 'nmj');
    $c = curl_init($URL . '/api/' . $rota);
    curl_setopt_array($c, [
        CURLOPT_RETURNTRANSFER => true, CURLOPT_CUSTOMREQUEST => $metodo,
        CURLOPT_COOKIEJAR => $jarras[$quem], CURLOPT_COOKIEFILE => $jarras[$quem],
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'X-Requested-With: novameta'],
    ]);
    if ($corpo !== null) curl_setopt($c, CURLOPT_POSTFIELDS, json_encode($corpo));
    $r = curl_exec($c);
    return [curl_getinfo($c, CURLINFO_RESPONSE_CODE), json_decode((string) $r, true)];
}
function ok(bool $cond, string $msg, mixed $info = null): void
{
    global $falhas;
    if ($cond) echo "ok: $msg\n"; else { echo "FALHOU: $msg" . ($info === null ? '' : ' → ' . json_encode($info, JSON_UNESCAPED_UNICODE)) . "\n"; $falhas++; }
}
function convidar(string $quem, string $email, array $papeis): string
{
    [, $r] = req('dono', 'portal/usuarios_convidar', ['email' => $email, 'nome' => ucfirst($quem), 'papeis' => $papeis]);
    parse_str((string) parse_url($r['link'], PHP_URL_QUERY), $qs);
    req($quem, 'auth/token', ['token' => $qs['token']]);
    req($quem, 'auth/senha', ['senha' => SENHA]);
    return $r['id'];
}
const SENHA = 'senha-teste-123';
// PNG 1x1
const FOTO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
if (req('dono', 'auth/entrar', ['email' => 'dono@teste.com', 'senha' => SENHA])[0] !== 200) req('dono', 'auth/cadastrar', ['email' => 'dono@teste.com', 'senha' => SENHA, 'nome' => 'Dono']);

convidar('sem', 'sem-lim@teste.com', ['cozinha' => ['consulta']]);
ok(req('sem', 'limpeza/carregar', [])[0] === 403, 'sem papel na limpeza: 403');
ok(req('anon', 'limpeza/carregar', [])[0] === 401, 'limpeza exige login');
convidar('ges', 'ges@teste.com', ['limpeza' => ['direcao']]);
$cg = req('ges', 'limpeza/carregar', []);
ok($cg[0] === 200 && count($cg[1]['ambientes']) === 6 && count($cg[1]['procedimentos']) === 8, 'gestão vê 6 banheiros e 8 procedimentos', $cg[1]);
convidar('cel', 'cel@teste.com', ['limpeza' => ['equipe']]);
convidar('sup', 'sup@teste.com', ['limpeza' => ['supervisao']]);

// cadastros
ok(req('cel', 'limpeza/colab_salvar', ['colab' => ['nome' => 'Ana', 'pin' => '1234']])[0] === 403, 'equipe não cadastra');
ok(req('ges', 'limpeza/colab_salvar', ['colab' => ['nome' => 'Ana', 'pin' => '12']])[0] === 400, 'PIN curto recusado');
$r = req('ges', 'limpeza/colab_salvar', ['colab' => ['nome' => 'Ana', 'pin' => '1234']]);
$ana = array_values(array_filter($r[1]['colaboradores'], fn ($c) => $c['nome'] === 'Ana'))[0]['id'] ?? '';
ok($r[0] === 200 && $ana !== '', 'gestão cadastra colaboradora com PIN', $r[1]);
$qr = req('ges', 'limpeza/qr', []);
ok($qr[0] === 200 && count($qr[1]['qrs']) === 6 && str_contains($qr[1]['qrs'][0]['url'], '/limpeza/?amb=BAN01&k='), 'QR gerado com chave', $qr[1]);
parse_str((string) parse_url($qr[1]['qrs'][0]['url'], PHP_URL_QUERY), $q1);
$k = $q1['k'];

// PIN
ok(req('cel', 'limpeza/pin', ['colaborador_id' => $ana, 'pin' => '9999'])[0] === 400, 'PIN errado recusado');
$p = req('cel', 'limpeza/pin', ['colaborador_id' => $ana, 'pin' => '1234']);
$tok = $p[1]['token'] ?? '';
ok($p[0] === 200 && $tok !== '' && $p[1]['colab']['nome'] === 'Ana', 'PIN certo dá a sessão da colaboradora', $p[1]);
ok(req('sup', 'limpeza/carregar', ['pin_token' => $tok])[1]['colab'] === null, 'token de PIN não vale em outra conta');
ok(req('cel', 'limpeza/carregar', ['pin_token' => $tok . 'x'])[1]['colab'] === null, 'token adulterado não vale');
ok(req('cel', 'limpeza/carregar', ['pin_token' => $tok])[1]['colab']['id'] === $ana, 'token vale no celular');

// QR e registro
ok(req('cel', 'limpeza/ambiente', ['id' => 'BAN01', 'k' => 'errada', 'pin_token' => $tok])[0] === 403, 'QR com chave errada recusado');
ok(req('cel', 'limpeza/ambiente', ['id' => 'BAN01', 'k' => $k, 'pin_token' => $tok])[1]['ambiente']['id'] === 'BAN01', 'QR certo abre o ambiente');
$reg = ['ambiente_id' => 'BAN01', 'k' => $k, 'procedimentos' => [1, 2, 3, 4, 8], 'fotos' => [FOTO]];
ok(req('cel', 'limpeza/registrar', $reg)[0] === 428, 'sem PIN não registra');
ok(req('cel', 'limpeza/registrar', ['fotos' => []] + $reg + ['pin_token' => $tok])[0] === 400, 'sem foto não registra');
ok(req('cel', 'limpeza/registrar', ['k' => 'x'] + $reg + ['pin_token' => $tok])[0] === 403, 'QR inválido não registra');
$e1 = req('cel', 'limpeza/registrar', $reg + ['pin_token' => $tok]);
ok($e1[0] === 200 && $e1[1]['execucao']['colaborador_id'] === $ana && $e1[1]['execucao']['cumpriu'] && in_array($e1[1]['execucao']['status'], ['NO_PRAZO', 'ATRASADA'], true) && count($e1[1]['execucao']['fotos']) === 1, 'equipe registra com foto e hora do servidor', $e1[1]);
$e2 = req('cel', 'limpeza/registrar', ['procedimentos' => [5]] + $reg + ['pin_token' => $tok]);
ok($e2[0] === 200 && $e2[1]['execucao']['status'] === 'EXTRA' && !$e2[1]['execucao']['cumpriu'], 'segunda no mesmo dia é EXTRA e sem obrigatórios', $e2[1]);
$foto = $e1[1]['execucao']['fotos'][0];
ok(req('cel', 'arquivo?id=' . $foto, null, 'GET')[0] === 200, 'equipe vê a foto');
$cel = req('cel', 'limpeza/carregar', ['pin_token' => $tok])[1];
$b1 = array_values(array_filter($cel['ambientes'], fn ($a) => $a['id'] === 'BAN01'))[0];
ok($b1['status_dia'] === 'REALIZADA' && count($b1['execucoes']) === 2, 'quadro do dia mostra BAN01 feito', $b1);

// supervisão
ok(req('cel', 'limpeza/validar', ['id' => $e1[1]['execucao']['id'], 'ok' => true])[0] === 403, 'equipe não valida');
ok(req('sup', 'limpeza/validar', ['id' => $e1[1]['execucao']['id'], 'ok' => false])[0] === 400, 'reprovar exige motivo');
ok(req('sup', 'limpeza/validar', ['id' => $e1[1]['execucao']['id'], 'ok' => false, 'motivo' => 'Pia suja na foto'])[1]['execucao']['validacao'] === 'REPROVADA', 'supervisão reprova');
ok(req('sup', 'limpeza/validar', ['id' => $e2[1]['execucao']['id'], 'ok' => true])[1]['execucao']['validacao'] === 'VALIDADA', 'supervisão valida');
$d = req('sup', 'limpeza/dispensar', ['ambiente_id' => 'BAN02', 'motivo' => 'Interditado']);
$b2 = array_values(array_filter($d[1]['ambientes'], fn ($a) => $a['id'] === 'BAN02'))[0];
ok($d[0] === 200 && $b2['status_dia'] === 'DISPENSADA', 'supervisão dispensa o dia', $d[1]);
ok(req('sup', 'limpeza/dispensar', ['ambiente_id' => 'BAN03'])[0] === 400, 'dispensa exige motivo');
$ontem = date('Y-m-d', strtotime('-1 day'));
$rt = req('sup', 'limpeza/retroativo', ['data' => $ontem, 'ambiente_id' => 'BAN03', 'procedimentos' => [1, 2, 3, 4], 'motivo' => 'Sem internet, veio da folha', 'colaborador_id' => $ana]);
$b3 = array_values(array_filter($rt[1]['ambientes'] ?? [], fn ($a) => $a['id'] === 'BAN03'))[0] ?? null;
ok($rt[0] === 200 && $b3 && $b3['execucoes'][0]['status'] === 'RETROATIVA', 'lançamento retroativo da folha', $rt[1]);
ok(req('cel', 'limpeza/retroativo', ['data' => $ontem, 'ambiente_id' => 'BAN03', 'procedimentos' => [1], 'motivo' => 'x', 'pin_token' => $tok])[0] === 403, 'equipe não lança retroativo');
ok(req('sup', 'limpeza/retroativo', ['data' => date('Y-m-d', strtotime('+2 days')), 'ambiente_id' => 'BAN03', 'procedimentos' => [1], 'motivo' => 'x'])[0] === 400, 'retroativo no futuro recusado');

// ocorrência
ok(req('cel', 'limpeza/ocorrencia', ['ambiente_id' => 'BAN04', 'tipo' => 'VAZAMENTO', 'descricao' => 'Torneira pingando', 'foto' => FOTO, 'pin_token' => $tok])[0] === 200, 'equipe reporta problema com foto');
$oc = req('sup', 'limpeza/ocorrencias', []);
ok($oc[0] === 200 && count($oc[1]['ocorrencias']) === 1 && count($oc[1]['ocorrencias'][0]['fotos']) === 1, 'supervisão vê a ocorrência', $oc[1]);
ok(req('sup', 'limpeza/ocorrencia_resolver', ['id' => $oc[1]['ocorrencias'][0]['id']])[1]['ocorrencias'][0]['status'] === 'RESOLVIDA', 'supervisão resolve');

// QR regenerado invalida o antigo
req('ges', 'limpeza/qr_regenerar', ['id' => 'BAN01']);
ok(req('cel', 'limpeza/ambiente', ['id' => 'BAN01', 'k' => $k, 'pin_token' => $tok])[0] === 403, 'QR antigo deixa de valer');

// ambiente e config
$am = req('ges', 'limpeza/ambiente_salvar', ['ambiente' => ['id' => 'BAN01', 'nome' => 'Banheiro Feminino Térreo', 'local' => 'Térreo', 'horario_limite' => '09:30', 'obrigatorios' => [1, 2]]]);
$a1 = array_values(array_filter($am[1]['todos_ambientes'] ?? [], fn ($a) => $a['id'] === 'BAN01'))[0] ?? null;
ok($am[0] === 200 && $a1['nome'] === 'Banheiro Feminino Térreo' && $a1['horario_limite'] === '09:30' && $a1['obrigatorios'] === [1, 2], 'gestão edita ambiente', $am[1]);
ok(req('ges', 'limpeza/config_salvar', ['config' => ['horario_limite' => '25:00']])[0] === 400, 'config com horário inválido recusada');
ok(req('ges', 'limpeza/config_salvar', ['config' => ['horario_limite' => '10:30', 'fechamento' => '18:00', 'tolerancia_min' => 20, 'obrigatorios' => [1, 2, 3, 4], 'dias_operacao' => [1, 2, 3, 4, 5, 6], 'fotos_min' => 1, 'fotos_max' => 3]])[0] === 200, 'gestão salva configuração');

// portal
$hj = req('sup', 'portal/hoje', [])[1];
ok((bool) array_filter($hj['itens'] ?? [], fn ($i) => $i['bu'] === 'limpeza'), 'portal mostra itens da limpeza para a supervisão', $hj);

echo $falhas ? "\n$falhas falha(s)\n" : "\nLimpeza: todos os testes passaram\n";
exit($falhas ? 1 : 0);

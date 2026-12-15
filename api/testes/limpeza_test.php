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
$sem = req('cel', 'limpeza/registrar', ['procedimentos' => [1, 5]] + $reg + ['pin_token' => $tok]);
ok($sem[0] === 400 && str_contains($sem[1]['error'], 'Limpeza do vaso sanitário, Limpeza da pia, Limpeza do piso') && !str_contains($sem[1]['error'], 'Coleta'), 'falta de obrigatório bloqueia e lista só os que faltam', $sem[1]);
// estoque: entrada, baixa automática pelo checklist, mínimo e precisa comprar
$prods = req('ges', 'limpeza/carregar', [])[1]['produtos'];
ok(count($prods) === 12, '12 produtos iniciais', count($prods));
$ph = array_values(array_filter($prods, fn ($x) => $x['nome'] === 'Papel higiênico'))[0];
ok(req('cel', 'limpeza/mov', ['produto_id' => $ph['id'], 'tipo' => 'ENTRADA', 'qtd' => 30, 'motivo' => 'x', 'pin_token' => $tok])[0] === 403, 'equipe não lança estoque');
ok(req('sup', 'limpeza/mov', ['produto_id' => $ph['id'], 'tipo' => 'ENTRADA', 'qtd' => 30])[0] === 400, 'movimentação exige motivo');
$mv = req('sup', 'limpeza/mov', ['produto_id' => $ph['id'], 'tipo' => 'ENTRADA', 'qtd' => 30, 'motivo' => 'Compra do mês']);
ok($mv[0] === 200 && array_values(array_filter($mv[1]['produtos'], fn ($x) => $x['id'] === $ph['id']))[0]['estoque'] == 30, 'entrada soma no estoque', $mv[1]);
ok(req('sup', 'limpeza/mov', ['produto_id' => $ph['id'], 'tipo' => 'SAIDA', 'qtd' => 99, 'motivo' => 'uso'])[0] === 400, 'saída maior que o estoque recusada');
req('dono', 'portal/config_salvar', ['alertas' => ['estoque_minimo' => 'compras-lim@teste.com']]);
$e2 = req('cel', 'limpeza/registrar', ['procedimentos' => [1, 2, 3, 4, 5]] + $reg + ['pin_token' => $tok]);
ok($e2[0] === 200 && $e2[1]['execucao']['status'] === 'EXTRA' && $e2[1]['execucao']['cumpriu'], 'segunda no mesmo dia é EXTRA', $e2[1]);
$mvs = req('sup', 'limpeza/movimentos', ['produto_id' => $ph['id']])[1]['movimentos'];
ok($mvs[0]['tipo'] === 'BAIXA_AUTO' && $mvs[0]['qtd'] == -1 && $mvs[0]['saldo'] == 29 && $mvs[0]['ambiente_id'] === 'BAN01', 'refil de papel higiênico dá baixa automática de 1 rolo', $mvs[0]);
$aj = req('sup', 'limpeza/mov', ['produto_id' => $ph['id'], 'tipo' => 'AJUSTE', 'qtd' => 6, 'motivo' => 'Contagem de sexta']);
$cp = req('sup', 'limpeza/compras', [])[1]['compras'];
$cph = array_values(array_filter($cp, fn ($x) => $x['id'] === $ph['id']))[0] ?? null;
ok($aj[0] === 200 && $cph && $cph['situacao'] === 'BAIXO' && $cph['sugerido'] == 90 && $cp[0]['situacao'] === 'ZERADO', 'ajuste abaixo do mínimo entra no Precisa comprar (zerados primeiro, sugere ideal − atual)', $cp);
ok(str_contains((string) @file_get_contents((string) getenv('NM_EMAILS')), 'compras-lim@teste.com'), 'alerta por e-mail ao cruzar o mínimo');
ok(req('sup', 'limpeza/pedido', ['id' => $ph['id'], 'feito' => true])[1]['produto']['pedido_qtd'] == 90, 'marca pedido feito com a quantidade sugerida');
$rc = req('sup', 'limpeza/recebido', ['id' => $ph['id']]);
ok($rc[0] === 200 && $rc[1]['produto']['estoque'] == 96 && $rc[1]['produto']['pedido_em'] === null, 'recebido gera entrada e limpa o pedido', $rc[1]);
$rel = req('sup', 'limpeza/relatorio', ['de' => date('Y-m-d', strtotime('-6 days')), 'ate' => date('Y-m-d')])[1];
$rph = array_values(array_filter($rel['produtos'], fn ($x) => $x['id'] === $ph['id']))[0];
ok($rph['consumo'] == 1 && $rel['dias'] === 7 && $rel['ambientes'][0]['ambiente_id'] === 'BAN01', 'relatório de consumo por produto e por banheiro', $rel);
// checklist editável
ok(req('sup', 'limpeza/proc_salvar', ['proc' => ['nome' => 'X']])[0] === 403, 'só a gestão edita o checklist');
$pc = req('ges', 'limpeza/proc_salvar', ['proc' => ['id' => 6, 'nome' => 'Refil de copo', 'obrigatorio' => true, 'produto_id' => $ph['id'], 'qtd' => 2]]);
$p6 = array_values(array_filter($pc[1]['procs'], fn ($x) => $x['id'] === 6))[0];
ok($pc[0] === 200 && $p6['obrigatorio'] && $p6['qtd'] == 2, 'gestão marca item como obrigatório e vincula produto', $p6);
$a2 = array_values(array_filter($pc[1]['ambientes'], fn ($a) => $a['id'] === 'BAN02'))[0];
ok(in_array(6, $a2['obrigatorios'], true), 'banheiro sem regra própria segue a flag do item');
req('ges', 'limpeza/proc_salvar', ['proc' => ['id' => 6, 'nome' => 'Refil de copo', 'obrigatorio' => false]]);
$nv = req('ges', 'limpeza/proc_salvar', ['proc' => ['nome' => 'Limpeza do espelho']]);
ok($nv[0] === 200 && count($nv[1]['procs']) === 9, 'gestão cria item novo');
ok(req('ges', 'limpeza/csv_inexistente', [])[0] === 404, 'rota desconhecida 404');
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
ok(req('cel', 'limpeza/ocorrencia', ['ambiente_id' => 'BAN04', 'tipo' => 'NAOEXISTE', 'descricao' => 'x', 'pin_token' => $tok])[0] === 400, 'tipo de problema inválido recusado');
$ro = req('cel', 'limpeza/ocorrencia', ['ambiente_id' => 'BAN04', 'tipo' => 'VAZAMENTO', 'prioridade' => 3, 'descricao' => 'Torneira pingando', 'foto' => FOTO, 'pin_token' => $tok]);
ok($ro[0] === 200 && $ro[1]['man_tarefa_id'], 'problema do grupo Manutenção cria tarefa no quadro', $ro[1]);
$ro2 = req('cel', 'limpeza/ocorrencia', ['ambiente_id' => 'BAN05', 'tipo' => 'FALTA_PRODUTO', 'descricao' => 'Acabou sabonete', 'pin_token' => $tok]);
ok($ro2[0] === 200 && !$ro2[1]['man_tarefa_id'], 'falta de produto não vira tarefa');
$oc = req('sup', 'limpeza/ocorrencias', []);
$o1 = array_values(array_filter($oc[1]['ocorrencias'], fn ($o) => $o['id'] === $ro[1]['id']))[0];
ok($oc[0] === 200 && count($oc[1]['ocorrencias']) === 2 && count($o1['fotos']) === 1 && $o1['tarefa_status'] === 'a_fazer' && $o1['tipo_nome'] === 'Vazamento', 'supervisão vê a ocorrência com o status da tarefa', $o1);
ok(req('sup', 'limpeza/ocorrencia_resolver', ['id' => $o1['id']])[0] === 400, 'problema com tarefa fecha só pela Manutenção');
convidar('man', 'man-lim@teste.com', ['manutencao' => ['direcao']]);
$tm = array_values(array_filter(req('man', 'manutencao/carregar', [])[1]['tarefas'], fn ($t) => $t['id'] === $ro[1]['man_tarefa_id']))[0] ?? null;
ok($tm && $tm['origem'] === 'limpeza' && $tm['origem_id'] === $o1['id'] && $tm['prioridade'] === 3 && str_contains($tm['local'], 'Banheiro 04') && $tm['n_fotos'] >= 1, 'tarefa guarda origem, local, prioridade e foto', $tm);
ok(req('man', 'manutencao/mover', ['id' => $tm['id'], 'status' => 'feito', 'fotos' => [FOTO]])[0] === 200, 'manutenção conclui com foto');
$o1b = array_values(array_filter(req('sup', 'limpeza/ocorrencias', [])[1]['ocorrencias'], fn ($o) => $o['id'] === $o1['id']))[0];
ok($o1b['status'] === 'RESOLVIDA' && $o1b['tarefa_status'] === 'feito', 'concluir a tarefa fecha o problema da limpeza', $o1b);
ok(str_contains((string) @file_get_contents((string) getenv('NM_EMAILS')), 'concluiu o problema reportado'), 'quem reportou é avisado');
ok(req('sup', 'limpeza/ocorrencia_resolver', ['id' => $ro2[1]['id']])[0] === 200, 'supervisão resolve problema sem tarefa');
$tp = req('ges', 'limpeza/tipo_salvar', ['tipo' => ['nome' => 'Ar-condicionado', 'gera_tarefa_manutencao' => true]]);
ok($tp[0] === 200 && (bool) array_filter($tp[1]['tipos_problema'], fn ($t) => $t['nome'] === 'Ar-condicionado' && $t['gera_tarefa_manutencao']), 'gestão cria tipo de problema do grupo Manutenção');

// QR regenerado invalida o antigo
req('ges', 'limpeza/qr_regenerar', ['id' => 'BAN01']);
ok(req('cel', 'limpeza/ambiente', ['id' => 'BAN01', 'k' => $k, 'pin_token' => $tok])[0] === 403, 'QR antigo deixa de valer');

// ambiente e config
$am = req('ges', 'limpeza/ambiente_salvar', ['ambiente' => ['id' => 'BAN01', 'nome' => 'Banheiro Feminino Térreo', 'local' => 'Térreo', 'horario_limite' => '09:30', 'obrigatorios' => [1, 2]]]);
$a1 = array_values(array_filter($am[1]['todos_ambientes'] ?? [], fn ($a) => $a['id'] === 'BAN01'))[0] ?? null;
ok($am[0] === 200 && $a1['nome'] === 'Banheiro Feminino Térreo' && $a1['horario_limite'] === '09:30' && $a1['obrigatorios'] === [1, 2], 'gestão edita ambiente', $am[1]);
ok(req('ges', 'limpeza/config_salvar', ['config' => ['horario_limite' => '25:00']])[0] === 400, 'config com horário inválido recusada');
ok(req('ges', 'limpeza/config_salvar', ['config' => ['horario_limite' => '10:30', 'fechamento' => '18:00', 'tolerancia_min' => 20, 'dias_operacao' => [1, 2, 3, 4, 5, 6], 'fotos_min' => 1, 'fotos_max' => 3]])[0] === 200, 'gestão salva configuração');

// portal
$hj = req('sup', 'portal/hoje', [])[1];
ok((bool) array_filter($hj['itens'] ?? [], fn ($i) => $i['bu'] === 'limpeza'), 'portal mostra itens da limpeza para a supervisão', $hj);

echo $falhas ? "\n$falhas falha(s)\n" : "\nLimpeza: todos os testes passaram\n";
exit($falhas ? 1 : 0);

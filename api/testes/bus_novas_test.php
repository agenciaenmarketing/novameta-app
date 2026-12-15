<?php
// Testes das BUs Manutenção (quadro da zeladoria) e Cozinha (estoque com lotes).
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

// ---------- Manutenção ----------
$ze = convidar('ze', 'ze@teste.com', ['manutencao' => ['zelador']]);
$jo = convidar('jo', 'jo@teste.com', ['manutencao' => ['zelador']]);
convidar('ver', 'ver@teste.com', ['manutencao' => ['consulta'], 'cozinha' => ['consulta']]);
ok(req('anon', 'manutencao/carregar', [])[0] === 401, 'manutenção exige login');
ok(req('jo', 'cozinha/carregar', [])[0] === 403, 'sem papel na cozinha: 403');
[$st, $r] = req('dono', 'manutencao/carregar', []);
ok($st === 200 && $r['eu']['papel'] === 'direcao' && count($r['equipe']) === 4, 'gestão carrega quadro e equipe', $r);
$t1 = req('dono', 'manutencao/salvar', ['tarefa' => ['titulo' => 'Trocar lâmpada sala 3', 'local' => 'Sala 3', 'prioridade' => 3, 'prazo' => '2020-01-01', 'responsavel_id' => $ze, 'orientacoes' => 'Usar LED', 'fotos' => [FOTO]]])[1]['tarefa'];
ok($t1['status'] === 'a_fazer' && $t1['prioridade'] === 3 && $t1['n_fotos'] === 0, 'gestão cria tarefa urgente', $t1);
$t2 = req('ze', 'manutencao/salvar', ['tarefa' => ['titulo' => 'Consertar torneira', 'responsavel_id' => $jo, 'prioridade' => 2, 'orientacoes' => 'x']])[1]['tarefa'];
ok($t2['responsavel_id'] === $ze && $t2['prioridade'] === 2 && $t2['orientacoes'] === null, 'zelador cria tarefa para si com urgência, sem orientação', $t2);
[, $rt] = req('dono', 'manutencao/tarefa', ['id' => $t1['id']]);
ok(count($rt['fotos']) === 1 && $rt['fotos'][0]['tipo'] === 'antes', 'foto do que precisa fazer salva', $rt['fotos']);
$c = curl_init($URL . '/api/arquivo?id=' . $rt['fotos'][0]['id']); curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_COOKIEFILE => $jarras['ze']]);
$img = curl_exec($c); ok(curl_getinfo($c, CURLINFO_RESPONSE_CODE) === 200 && curl_getinfo($c, CURLINFO_CONTENT_TYPE) === 'image/png' && strlen((string) $img) > 50, 'zelador vê a foto');
$c = curl_init($URL . '/api/arquivo?id=' . $rt['fotos'][0]['id']); curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true]); curl_exec($c);
ok(curl_getinfo($c, CURLINFO_RESPONSE_CODE) === 401, 'foto exige login');
ok(req('dono', 'manutencao/salvar', ['tarefa' => ['titulo' => 'x', 'fotos' => [base64_encode('não é imagem')]]])[0] === 400, 'arquivo que não é foto recusado');
ok(req('jo', 'manutencao/mover', ['id' => $t1['id'], 'status' => 'em_andamento'])[0] === 403, 'zelador não mexe em tarefa de outro');
ok(req('ver', 'manutencao/mover', ['id' => $t1['id'], 'status' => 'em_andamento'])[0] === 403, 'consulta não mexe');
ok(req('ze', 'manutencao/mover', ['id' => $t1['id'], 'status' => 'falta_material'])[0] === 400, 'falta material exige dizer qual');
ok(req('ze', 'manutencao/mover', ['id' => $t1['id'], 'status' => 'falta_material', 'texto' => '2 lâmpadas LED 9W'])[1]['tarefa']['material'] === '2 lâmpadas LED 9W', 'falta material registra o material');
ok(req('ze', 'manutencao/registrar', ['id' => $t1['id'], 'tipo' => 'servico', 'texto' => 'Troquei a primeira'])[0] === 200, 'zelador registra serviço');
ok(req('ze', 'manutencao/mover', ['id' => $t1['id'], 'status' => 'aprovado'])[0] === 403, 'zelador não aprova');
ok(req('ze', 'manutencao/mover', ['id' => $t1['id'], 'status' => 'feito'])[0] === 400, 'feito sem foto do serviço pronto: recusado');
[, $rf] = req('ze', 'manutencao/mover', ['id' => $t1['id'], 'status' => 'feito', 'fotos' => [FOTO]]);
ok($rf['tarefa']['status'] === 'feito' && count(array_filter($rf['fotos'], fn ($f) => $f['tipo'] === 'depois')) === 1, 'zelador marca feito com foto', $rf);
ok(req('dono', 'manutencao/mover', ['id' => $t1['id'], 'status' => 'a_fazer'])[0] === 400, 'devolver exige dizer o que falta');
$d = req('dono', 'manutencao/tarefa', ['id' => $t1['id']])[1];
ok(count($d['registros']) === 5 && count($d['fotos']) === 2, 'linha do tempo com etapas e serviço', $d['registros']);
[, $h] = req('dono', 'portal/hoje', []);
$bus = array_column($h['itens'], 'titulo', 'bu');
ok(isset($bus['manutencao']), 'portal mostra pendência da manutenção', $h['itens']);
$apr = req('dono', 'manutencao/mover', ['id' => $t1['id'], 'status' => 'aprovado'])[1]['tarefa'];
ok($apr['status'] === 'aprovado' && $apr['aprovado_por'] !== null, 'gestão aprova');
ok(req('ze', 'manutencao/mover', ['id' => $t1['id'], 'status' => 'a_fazer'])[0] === 403, 'aprovada não volta pela zeladoria');
$dia = req('ze', 'manutencao/dia', [])[1];
ok(count(array_filter($dia['registros'], fn($r) => $r['tipo'] === 'servico')) === 1, 'serviços do dia', $dia);
ok(req('ze', 'manutencao/excluir', ['id' => $t2['id'], 'motivo' => 'x'])[0] === 403, 'zelador não exclui');
ok(req('dono', 'manutencao/excluir', ['id' => $t2['id']])[0] === 400, 'excluir exige motivo');
ok(req('dono', 'manutencao/excluir', ['id' => $t2['id'], 'motivo' => 'duplicada'])[0] === 200, 'gestão exclui com motivo');

// ---------- Cozinha ----------
convidar('cz', 'cz@teste.com', ['cozinha' => ['cozinha']]);
ok(req('cz', 'cozinha/item_salvar', ['item' => ['nome' => 'Arroz']])[0] === 403, 'cozinha não cadastra item');
$r = req('dono', 'cozinha/item_salvar', ['item' => ['nome' => 'Arroz', 'unidade' => 'kg', 'minimo' => 10, 'categoria' => 'Grãos']]);
$arroz = $r[1]['id'];
ok($r[0] === 200 && count($r[1]['itens']) === 1, 'gestão cadastra item');
ok(req('dono', 'cozinha/item_salvar', ['item' => ['nome' => 'Arroz']])[0] === 400, 'nome repetido recusado');
$h = date('Y-m-d');
$e1 = req('cz', 'cozinha/entrada', ['item_id' => $arroz, 'qtd' => 5, 'validade' => date('Y-m-d', strtotime('+3 days')), 'custo_total' => 30]);
ok($e1[0] === 200, 'cozinha lança entrada', $e1[1]);
$e2 = req('cz', 'cozinha/entrada', ['item_id' => $arroz, 'qtd' => '4,5', 'validade' => date('Y-m-d', strtotime('+60 days')), 'custo_total' => 36]);
$it = fn($r) => array_values(array_filter($r[1]['itens'], fn($i) => $i['id'] === $arroz))[0];
ok(abs($it($e2)['saldo'] - 9.5) < 0.001 && abs($it($e2)['valor'] - 66) < 0.01, 'saldo e valor somam os lotes', $it($e2));
ok(req('ver', 'cozinha/saida', ['item_id' => $arroz, 'qtd' => 1])[0] === 403, 'consulta não lança');
ok(req('cz', 'cozinha/saida', ['item_id' => $arroz, 'qtd' => 20])[0] === 400, 'não sai mais do que tem');
$s = req('cz', 'cozinha/saida', ['item_id' => $arroz, 'qtd' => 6]);
$lot = array_values(array_filter($s[1]['lotes'], fn($l) => $l['item_id'] === $arroz));
ok(count($lot) === 1 && abs($lot[0]['saldo'] - 3.5) < 0.001, 'saída consome primeiro o que vence antes', $lot);
ok(req('cz', 'cozinha/saida', ['item_id' => $arroz, 'qtd' => 1, 'tipo' => 'perda'])[0] === 400, 'perda exige motivo');
[, $hj] = req('dono', 'portal/hoje', []);
ok((bool) array_filter($hj['itens'], fn($i) => $i['bu'] === 'cozinha' && str_contains($i['titulo'], 'abaixo do mínimo')), 'portal avisa abaixo do mínimo', $hj['itens']);
$c = req('cz', 'cozinha/contagem', ['item_id' => $arroz, 'qtd' => 3]);
ok(abs($it($c)['saldo'] - 3) < 0.001, 'contagem ajusta o saldo', $it($c));
[, $m] = req('dono', 'cozinha/movimentos', []);
ok(count($m['movimentos']) === 4 && abs((float) $m['movimentos'][1]['custo_saida'] - 38) < 0.01, 'movimentos com custo da saída pelos lotes', $m['movimentos']);
$saidaId = $m['movimentos'][1]['id'];
ok(req('cz', 'cozinha/estornar', ['id' => $saidaId, 'motivo' => 'x'])[0] === 403, 'cozinha não desfaz');
$es = req('dono', 'cozinha/estornar', ['id' => $saidaId, 'motivo' => 'lançado errado']);
ok($es[0] === 200 && abs($it($es)['saldo'] - 9) < 0.001, 'gestão desfaz a saída e o saldo volta', $it($es));
ok(req('dono', 'cozinha/estornar', ['id' => $saidaId, 'motivo' => 'de novo'])[0] === 400, 'não desfaz duas vezes');

// Nota fiscal (vinda da Skill): várias entradas de uma vez, tudo ou nada.
$nota = ['fornecedor' => 'Atacadão', 'numero' => '123', 'data' => $h, 'itens' => [
    ['item_id' => $arroz, 'qtd' => '2', 'custo_total' => '20,00'],
    ['novo' => ['nome' => 'Feijão carioca', 'unidade' => 'kg'], 'qtd' => 3, 'custo_total' => 24, 'validade' => date('Y-m-d', strtotime('+90 days'))],
]];
ok(req('cz', 'cozinha/nota', $nota)[0] === 403, 'cozinha não cria item novo pela nota');
ok(abs($it(req('dono', 'cozinha/carregar', []))['saldo'] - 9) < 0.001, 'nota recusada não lança nada');
$rn = req('dono', 'cozinha/nota', $nota);
$feijao = array_values(array_filter($rn[1]['itens'] ?? [], fn($i) => $i['nome'] === 'Feijão carioca'))[0] ?? null;
ok($rn[0] === 200 && $rn[1]['lancados'] === 2 && abs($it($rn)['saldo'] - 11) < 0.001 && $feijao && abs($feijao['saldo'] - 3) < 0.001, 'gestão lança nota com item novo', $rn[1]);
$rc = req('cz', 'cozinha/nota', ['fornecedor' => 'X', 'itens' => [['item_id' => $arroz, 'qtd' => 1], ['item_id' => $arroz, 'qtd' => 0]]]);
ok($rc[0] === 400 && str_starts_with($rc[1]['error'], 'Linha 2'), 'erro diz a linha e nada é lançado', $rc[1]);
ok(req('cz', 'cozinha/nota', ['itens' => [['item_id' => $arroz, 'qtd' => 1]]])[0] === 200, 'cozinha lança nota de item existente');

// ---------- Notas fiscais: planilha padrão, XML da NF-e, duplicidade e vínculo memorizado ----------
$csv = "nf_numero;nf_serie;nf_data_emissao;fornecedor_nome;fornecedor_cnpj;produto_codigo;produto_descricao;categoria;quantidade;unidade;valor_unitario;valor_total;validade;lote;observacao\n"
    . "000777;1;2026-12-15;Atacadão;75315333000109;789100;ARROZ TIPO 1 5KG;Grãos;2;pacote;27.90;55.80;2027-06-30;L1;\n"
    . "000777;1;2026-12-15;Atacadão;75315333000109;;OLEO DE SOJA 900ML;Óleos;3;un;7.50;30;2027-01-10;;\n"
    . "000777;1;2026-12-15;Atacadão;75315333000109;;;;x;un;1;1;31/02/2027;;\n";
$pv = req('cz', 'cozinha/nf_previa', ['arquivo' => base64_encode($csv), 'nome' => 'nota.csv']);
ok($pv[0] === 200 && $pv[1]['tipo'] === 'csv' && count($pv[1]['linhas']) === 3 && $pv[1]['nota']['numero'] === '000777' && $pv[1]['duplicada'] === null, 'prévia da planilha', $pv[1]);
ok($pv[1]['linhas'][0]['item_id'] === $arroz && $pv[1]['linhas'][0]['como'] === 'parecido', 'descrição parecida sugere o item', $pv[1]['linhas'][0]);
ok(count($pv[1]['linhas'][2]['erros']) >= 3, 'linha com erro aponta os problemas', $pv[1]['linhas'][2]['erros']);
ok(req('cz', 'cozinha/nf_previa', ['arquivo' => base64_encode("a;b\n1;2\n")])[0] === 400, 'planilha fora do modelo recusada');
$imp = ['arquivo' => base64_encode($csv), 'arquivo_nome' => 'nota.csv', 'origem' => 'planilha',
    'nota' => ['numero' => '000777', 'serie' => '1', 'data' => '2026-12-15', 'fornecedor' => 'Atacadão', 'cnpj' => '75.315.333/0001-09'],
    'itens' => [['item_id' => $arroz, 'descricao' => 'ARROZ TIPO 1 5KG', 'codigo' => '789100', 'qtd' => 2, 'custo_total' => 55.8, 'validade' => '2027-06-30', 'lote' => 'L1'],
        ['novo' => ['nome' => 'Óleo de soja', 'unidade' => 'un'], 'descricao' => 'OLEO DE SOJA 900ML', 'qtd' => 3, 'custo_total' => 30, 'validade' => '2027-01-10']]];
ok(req('cz', 'cozinha/nf_importar', $imp)[0] === 403, 'cozinha não cria item novo na importação');
$ri = req('dono', 'cozinha/nf_importar', $imp);
ok($ri[0] === 200 && $ri[1]['lancados'] === 2 && abs($it($ri)['saldo'] - 14) < 0.001, 'gestão importa a nota', $ri[1]);
$dup = req('dono', 'cozinha/nf_importar', ['nota' => ['numero' => '777', 'data' => '2026-12-15', 'fornecedor' => 'Outro nome', 'cnpj' => '75315333000109'], 'itens' => [['item_id' => $arroz, 'qtd' => 1]]]);
ok($dup[0] === 409 && str_contains($dup[1]['error'], 'já foi lançada'), 'mesma nota (número + CNPJ) bloqueada', $dup[1]);
$pv2 = req('cz', 'cozinha/nf_previa', ['arquivo' => base64_encode($csv)]);
ok($pv2[1]['duplicada'] !== null && $pv2[1]['linhas'][1]['como'] === 'memorizado', 'prévia avisa duplicada e lembra o vínculo', $pv2[1]['linhas'][1]);
[, $nl] = req('dono', 'cozinha/nf_lista', []);
$n0 = $nl['notas'][0] ?? [];
ok(($n0['numero'] ?? '') === '000777' && $n0['itens'] === 2 && abs($n0['valor_total'] - 85.8) < 0.01 && $n0['arquivo_id'], 'nota registrada com arquivo anexado', $n0);
$c = curl_init($URL . '/api/arquivo?id=' . $n0['arquivo_id']);
curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_HEADER => true, CURLOPT_COOKIEFILE => $jarras['dono']]);
$resp = (string) curl_exec($c);
ok(curl_getinfo($c, CURLINFO_RESPONSE_CODE) === 200 && str_contains($resp, 'attachment') && str_contains($resp, 'sandbox'), 'arquivo da nota baixa com proteção');
$xml = '<?xml version="1.0"?><nfeProc xmlns="http://www.portalfiscal.inf.br/nfe"><NFe><infNFe Id="NFe1"><ide><serie>2</serie><nNF>9001</nNF><dhEmi>2026-12-14T10:00:00-03:00</dhEmi></ide>'
    . '<emit><CNPJ>11222333000181</CNPJ><xNome>Hortifruti Ltda</xNome></emit><det nItem="1"><prod><cProd>55</cProd><cEAN>SEM GTIN</cEAN><xProd>OLEO DE SOJA 900ML</xProd><uCom>UN</uCom>'
    . '<qCom>2.0000</qCom><vUnCom>7.00</vUnCom><vProd>14.00</vProd></prod></det><total><ICMSTot><vNF>14.00</vNF></ICMSTot></total></infNFe></NFe></nfeProc>';
$px = req('cz', 'cozinha/nf_previa', ['arquivo' => base64_encode($xml)]);
ok($px[0] === 200 && $px[1]['tipo'] === 'xml' && $px[1]['nota']['numero'] === '9001' && $px[1]['nota']['cnpj'] === '11222333000181' && $px[1]['nota']['data'] === '2026-12-14'
    && $px[1]['linhas'][0]['como'] === 'memorizado' && abs($px[1]['linhas'][0]['valor_total'] - 14) < 0.001, 'XML da NF-e lido', $px[1]);
$pdf = req('cz', 'cozinha/nf_previa', ['arquivo' => base64_encode("%PDF-1.4\n%fake\n")]);
ok($pdf[0] === 200 && $pdf[1]['tipo'] === 'pdf' && $pdf[1]['linhas'] === [], 'PDF entra só como anexo');
ok(req('cz', 'cozinha/nf_previa', ['arquivo' => base64_encode("\x00\x01binário")])[0] === 400, 'arquivo estranho recusado');

// ---------- Usei, favoritos, mínimo ----------
req('cz', 'cozinha/saida', ['item_id' => $arroz, 'qtd' => 1]);
$fv = req('cz', 'cozinha/favorito', ['item_id' => $arroz, 'favorito' => true]);
ok($fv[0] === 200 && $it($fv)['favorito'] === true, 'favorito marcado');
ok(isset($fv[1]['usos'][$arroz]) && $fv[1]['usos'][$arroz] >= 1, 'mais usados vêm na carga', $fv[1]['usos']);
ok(isset($fv[1]['checkin_itens'][0]) && $fv[1]['config']['dias_validade'] === 7, 'carga traz check-in e configuração');

// ---------- Configuração, check-in e manual ----------
ok(req('cz', 'cozinha/config_salvar', ['dias_validade' => 5, 'checkin_abertura_ate' => '08:30', 'checkin_fechamento_ate' => '16:00'])[0] === 403, 'cozinha não muda configuração');
$cf = req('dono', 'cozinha/config_salvar', ['dias_validade' => 5, 'checkin_abertura_ate' => '08:30', 'checkin_fechamento_ate' => '16:00']);
ok($cf[0] === 200 && $cf[1]['dias_validade'] === 5 && $cf[1]['config']['checkin_abertura_ate'] === '08:30', 'gestão muda dias de validade e horários');
ok(req('dono', 'cozinha/config_salvar', ['dias_validade' => 5, 'checkin_abertura_ate' => '8h', 'checkin_fechamento_ate' => '16:00'])[0] === 400, 'horário inválido recusado');
$ab = array_values(array_filter($cf[1]['checkin_itens'], fn($i) => $i['momento'] === 'abertura'));
$falta = req('cz', 'cozinha/checkin_salvar', ['momento' => 'abertura', 'respostas' => [$ab[0]['id'] => '4']]);
ok($falta[0] === 400 && str_contains($falta[1]['error'], 'Faltam itens obrigatórios') && str_contains($falta[1]['error'], 'freezer'), 'check-in sem obrigatórios recusado', $falta[1]);
$resp = [];
foreach ($ab as $i) $resp[$i['id']] = $i['tipo'] === 'numero' ? ($i['maximo'] < 0 ? '-20' : '7') : true;
$ff = req('cz', 'cozinha/checkin_salvar', ['momento' => 'abertura', 'respostas' => $resp]);
ok($ff[0] === 400 && str_contains($ff[1]['error'], 'fora da faixa'), 'temperatura fora da faixa pede observação', $ff[1]);
$ck = req('cz', 'cozinha/checkin_salvar', ['momento' => 'abertura', 'respostas' => $resp, 'obs' => 'Avisei a gestão']);
ok($ck[0] === 200 && $ck[1]['fora_faixa'] === true && $ck[1]['checkin_hoje']['abertura']['por'] === 'Cz', 'check-in de abertura salvo', $ck[1]);
$ci = req('dono', 'cozinha/checkin_item_salvar', ['item' => ['momento' => 'fechamento', 'texto' => 'Foto da bancada limpa', 'tipo' => 'foto', 'obrigatorio' => true]]);
$foto = array_values(array_filter($ci[1]['itens'] ?? [], fn($i) => $i['texto'] === 'Foto da bancada limpa'))[0] ?? null;
ok($ci[0] === 200 && $foto && $foto['tipo'] === 'foto', 'gestão cria item de foto no check-in');
$fe = array_values(array_filter($ci[1]['itens'], fn($i) => $i['momento'] === 'fechamento' && $i['ativo']));
$resp = []; foreach ($fe as $i) if ($i['tipo'] === 'check') $resp[$i['id']] = true;
ok(str_contains(req('cz', 'cozinha/checkin_salvar', ['momento' => 'fechamento', 'respostas' => $resp])[1]['error'] ?? '', 'Foto da bancada'), 'foto obrigatória cobrada');
$ok2 = req('cz', 'cozinha/checkin_salvar', ['momento' => 'fechamento', 'respostas' => $resp, 'fotos' => [$foto['id'] => FOTO]]);
ok($ok2[0] === 200 && $ok2[1]['checkin_hoje']['fechamento'] !== null, 'check-in de fechamento com foto');
[, $hist] = req('dono', 'cozinha/checkins', []);
ok(count($hist['checkins']) === 2 && $hist['checkins'][0]['respostas'], 'histórico do check-in', $hist);
[, $man] = req('cz', 'cozinha/manual', []);
ok(str_contains($man['texto'], 'Regras de ouro') && $man['lido_em'] === null && !isset($man['leituras']), 'manual com o conteúdo inicial');
$li = req('cz', 'cozinha/manual_lido', []);
ok($li[0] === 200 && $li[1]['lido_em'] !== null, 'lido e entendido registrado');
ok(req('cz', 'cozinha/manual_salvar', ['texto' => 'x'])[0] === 403, 'cozinha não edita o manual');
$ms = req('dono', 'cozinha/manual_salvar', ['texto' => "# Manual\nNovo texto", 'nova_leitura' => true]);
ok($ms[0] === 200 && $ms[1]['versao'] === 2, 'nova versão do manual');
[, $man2] = req('cz', 'cozinha/manual', []);
ok($man2['lido_em'] === null, 'nova versão pede nova leitura');
$quem = array_values(array_filter($ms[1]['leituras'], fn($l) => $l['nome'] === 'Cz'))[0] ?? null;
ok($quem && $quem['lido_em'] === null && $quem['ultima_versao'] === 1, 'gestão vê quem leu qual versão', $ms[1]['leituras']);

echo $falhas ? "\n$falhas falha(s)\n" : "\nManutenção e Cozinha: todos os testes passaram\n";
exit($falhas ? 1 : 0);

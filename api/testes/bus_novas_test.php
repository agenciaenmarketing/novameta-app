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

echo $falhas ? "\n$falhas falha(s)\n" : "\nManutenção e Cozinha: todos os testes passaram\n";
exit($falhas ? 1 : 0);

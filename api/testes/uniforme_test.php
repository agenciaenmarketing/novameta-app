<?php
// Testes da BU Uniforme: permissões por papel, sincronização, numeração e alunos da base comum.
// Roda depois de api_test.php (usa o dono já cadastrado) ou sozinho num banco vazio.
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
function gravar(string $quem, array ...$ops): array { return req($quem, 'uniforme/gravar', ['ops' => $ops]); }
/** Convida, aceita o link e cria a senha. */
function entrar_convidado(string $quem, string $email, string $papel): string
{
    [, $r] = req('dono', 'uniforme/convidar', ['email' => $email, 'nome' => ucfirst($quem), 'papel' => $papel]);
    parse_str((string) parse_url($r['link'], PHP_URL_QUERY), $qs);
    req($quem, 'auth/token', ['token' => $qs['token']]);
    req($quem, 'auth/senha', ['senha' => SENHA]);
    return $r['user_id'];
}
const SENHA = 'senha-teste-123';
const ALUNO = '20000000-0000-4000-8000-0000000000a1';

// ---------- acesso ----------
if (req('dono', 'auth/entrar', ['email' => 'dono@teste.com', 'senha' => SENHA])[0] !== 200) {
    req('dono', 'auth/cadastrar', ['email' => 'dono@teste.com', 'senha' => SENHA, 'nome' => 'Dono']);
}
ok(req('anon', 'uniforme/carregar', [])[0] === 401, 'sem sessão: 401');
[$st, $r] = req('dono', 'uniforme/carregar', []);
ok($st === 200 && $r['eu']['papel'] === 'direcao', 'primeiro cadastro é Direção do Uniforme', $r);
ok(isset($r['docs']['financeiro'], $r['docs']['auditoria']), 'Direção carrega financeiro e auditoria');
$seq0 = $r['seq'];

$idSec = entrar_convidado('sec', 'sec@teste.com', 'secretaria');
entrar_convidado('con', 'con@teste.com', 'consulta');
[$st, $r] = req('sec', 'uniforme/carregar', []);
ok($st === 200 && $r['eu']['papel'] === 'secretaria', 'secretaria entra pelo convite', $r);
ok(!isset($r['docs']['financeiro']) && !isset($r['docs']['auditoria']), 'secretaria não carrega financeiro nem auditoria');
[, $r] = req('con', 'uniforme/carregar', []);
ok(array_keys($r['docs']) === ['config', 'produtos', 'alunos', 'vendas'], 'consulta carrega só o necessário', array_keys($r['docs'] ?? []));
ok(req('outro', 'uniforme/convidar', ['email' => 'x@teste.com', 'papel' => 'direcao'])[0] === 401, 'convite exige login');
ok(req('sec', 'uniforme/convidar', ['email' => 'x@teste.com', 'papel' => 'direcao'])[0] === 403, 'secretaria não convida');
ok(req('dono', 'uniforme/convidar', ['email' => 'sec@teste.com', 'papel' => 'consulta'])[0] === 400, 'convite repetido recusado');

// ---------- Direção: catálogo e config ----------
[$st] = gravar('dono', ['op' => 'set', 'c' => 'produtos', 'id' => 'p1', 'dados' => ['nome' => 'Camiseta', 'precos' => ['g3' => 59.9]]],
    ['op' => 'set', 'c' => 'config', 'id' => 'geral', 'dados' => ['estoqueMinimo' => 3]]);
ok($st === 200, 'Direção grava produto e config num lote');
ok(gravar('sec', ['op' => 'update', 'c' => 'produtos', 'id' => 'p1', 'dados' => ['precos' => ['g3' => 1]]])[0] === 403, 'secretaria não muda preço');
ok(gravar('sec', ['op' => 'set', 'c' => 'financeiro', 'id' => 'f1', 'dados' => ['valor' => 10]])[0] === 403, 'secretaria não lança no financeiro');
ok(gravar('sec', ['op' => 'set', 'c' => 'cupons', 'id' => 'c1', 'dados' => ['codigo' => 'X']])[0] === 403, 'secretaria não cria cupom');

// ---------- vendas ----------
[, $n1] = req('sec', 'uniforme/numero', ['tipo' => 'venda']);
[, $n2] = req('dono', 'uniforme/numero', ['tipo' => 'venda']);
ok($n2['numero'] === $n1['numero'] + 1, 'numeração de venda não repete', [$n1, $n2]);
[, $n3] = req('sec', 'uniforme/numero', ['tipo' => 'venda', 'minimo' => 120]);
ok($n3['numero'] === 121, 'numeração respeita o maior número já usado');
ok(req('con', 'uniforme/numero', ['tipo' => 'venda'])[0] === 403, 'consulta não numera venda');
[$st, $r] = gravar('sec', ['op' => 'set', 'c' => 'vendas', 'id' => 'v1', 'dados' => ['numero' => $n1['numero'], 'itens' => [], 'cancelada' => false]]);
ok($st === 200 && $r['seq'] > $seq0, 'secretaria registra venda');
ok(gravar('sec', ['op' => 'update', 'c' => 'vendas', 'id' => 'v1', 'dados' => ['obs' => 'ok']])[0] === 200, 'secretaria edita venda');
ok(gravar('sec', ['op' => 'delete', 'c' => 'vendas', 'id' => 'v1'])[0] === 403, 'secretaria não exclui venda');
ok(gravar('con', ['op' => 'update', 'c' => 'vendas', 'id' => 'v1', 'dados' => ['obs' => 'x']])[0] === 403, 'consulta não grava');
ok(gravar('sec', ['op' => 'update', 'c' => 'vendas', 'id' => 'nao-existe', 'dados' => ['obs' => 'x']])[0] === 409, 'update de registro inexistente = 409');
ok(gravar('sec', ['op' => 'set', 'c' => 'vendas', 'id' => '../x', 'dados' => []])[0] === 400, 'id inválido recusado');

// ---------- estoque e pedidos ----------
ok(gravar('sec', ['op' => 'set', 'c' => 'ajustes', 'id' => 'a1', 'dados' => ['motivo' => 'Avaria / perda', 'itens' => []]])[0] === 200, 'secretaria lança perda');
ok(gravar('sec', ['op' => 'set', 'c' => 'ajustes', 'id' => 'a2', 'dados' => ['motivo' => 'Contagem de inventário', 'itens' => []]])[0] === 403, 'contagem de inventário só a Direção');
ok(gravar('sec', ['op' => 'delete', 'c' => 'ajustes', 'id' => 'a1'])[0] === 403, 'desfazer ajuste só a Direção');
ok(gravar('dono', ['op' => 'delete', 'c' => 'ajustes', 'id' => 'a1'])[0] === 200, 'Direção desfaz ajuste');
gravar('sec', ['op' => 'set', 'c' => 'pedidosForn', 'id' => 'po1', 'dados' => ['status' => 'rascunho']], ['op' => 'set', 'c' => 'pedidosForn', 'id' => 'po2', 'dados' => ['status' => 'enviado']]);
ok(gravar('sec', ['op' => 'delete', 'c' => 'pedidosForn', 'id' => 'po2'])[0] === 403, 'secretaria não exclui pedido enviado');
ok(gravar('sec', ['op' => 'delete', 'c' => 'pedidosForn', 'id' => 'po1'])[0] === 200, 'secretaria exclui rascunho');
ok(gravar('sec', ['op' => 'set', 'c' => 'auditoria', 'id' => 'au1', 'dados' => ['acao' => 'x']])[0] === 200, 'front grava registro de auditoria');
ok(gravar('sec', ['op' => 'set', 'c' => 'auditoria', 'id' => 'au1', 'dados' => ['acao' => 'apagado']])[0] === 403, 'registro de auditoria não se altera');

// ---------- sincronização ----------
[, $m] = req('dono', 'uniforme/mudancas', ['desde' => $seq0]);
$ids = array_map(fn ($x) => $x['c'] . '/' . $x['id'] . ($x['dados'] === null ? ' (removido)' : ''), $m['docs']);
ok(in_array('vendas/v1', $ids) && in_array('pedidosForn/po1 (removido)', $ids) && in_array('ajustes/a1 (removido)', $ids), 'mudanças trazem gravações e exclusões', $ids);
[, $m2] = req('sec', 'uniforme/mudancas', ['desde' => $seq0]);
ok(!array_filter($m2['docs'], fn ($x) => $x['c'] === 'auditoria'), 'mudanças respeitam o que o papel vê');
[, $m3] = req('dono', 'uniforme/mudancas', ['desde' => $m['seq'], 'alunosEm' => $m['alunosEm']]);
ok($m3['docs'] === [] && !isset($m3['alunos']), 'sem mudanças: resposta vazia');
[, $v] = req('dono', 'uniforme/carregar', []);
ok($v['docs']['vendas']['v1']['obs'] === 'ok' && !isset($v['docs']['pedidosForn']['po1']), 'carregar reflete update e exclusão');

// ---------- alunos (base comum) ----------
[$st, $r] = gravar('sec', ['op' => 'set', 'c' => 'alunos', 'id' => ALUNO, 'dados' => ['nome' => 'Lia Rocha', 'serie' => '5º Ano', 'turma' => 'B', 'responsavel' => 'Ana Rocha', 'telefone' => '91999990000', 'matricula' => '', 'ativo' => true]]);
ok($st === 200, 'secretaria cadastra aluno no PDV', $r);
[, $m4] = req('dono', 'uniforme/mudancas', ['desde' => $m3['seq'], 'alunosEm' => $m3['alunosEm']]);
ok(($m4['alunos'][ALUNO]['serie'] ?? '') === '5º Ano' && $m4['alunos'][ALUNO]['turma'] === 'B', 'aluno chega às outras telas com série e turma', $m4['alunos'][ALUNO] ?? null);
ok(($m4['alunos'][ALUNO]['matricula'] ?? 'x') === '', 'sem matrícula: chave interna não aparece');
ok(gravar('sec', ['op' => 'set', 'c' => 'alunos', 'id' => '20000000-0000-4000-8000-0000000000a2', 'dados' => ['nome' => 'Lia Rocha']])[0] === 409, 'aluno repetido sem matrícula recusado');
ok(gravar('sec', ['op' => 'update', 'c' => 'alunos', 'id' => ALUNO, 'dados' => ['matricula' => '2027555', 'ativo' => false]])[0] === 200, 'atualiza matrícula e desativa');
ok(gravar('sec', ['op' => 'delete', 'c' => 'alunos', 'id' => ALUNO])[0] === 400, 'aluno não se exclui');
ok(gravar('sec', ['op' => 'set', 'c' => 'alunos', 'id' => 'a-demo-1', 'dados' => ['nome' => 'X']])[0] === 400, 'id de aluno precisa ser UUID');
ok(gravar('con', ['op' => 'set', 'c' => 'alunos', 'id' => '20000000-0000-4000-8000-0000000000a3', 'dados' => ['nome' => 'Y']])[0] === 403, 'consulta não cadastra aluno');
[, $c] = req('con', 'uniforme/carregar', []);
ok(($c['docs']['alunos'][ALUNO]['matricula'] ?? '') === '2027555' && $c['docs']['alunos'][ALUNO]['ativo'] === false, 'base comum atualizada para todos');

// ---------- usuários ----------
[, $us] = req('dono', 'uniforme/usuarios', []);
ok(count($us['usuarios'] ?? []) === 3, 'Direção lista usuários do Uniforme', $us);
ok(req('sec', 'uniforme/usuarios', [])[0] === 403, 'secretaria não lista usuários');
ok(req('dono', 'uniforme/definir_papel', ['user_id' => $idSec, 'papel' => 'consulta'])[0] === 200, 'Direção muda papel');
[, $r] = req('sec', 'uniforme/carregar', []);
ok($r['eu']['papel'] === 'consulta', 'papel novo vale na hora');
ok(req('dono', 'uniforme/ativar', ['user_id' => $idSec, 'ativo' => false])[0] === 200, 'Direção desativa');
ok(req('sec', 'uniforme/carregar', [])[0] === 401, 'desativado perde a sessão');
[, $eu] = req('dono', 'auth/eu?bu=uniforme', null, 'GET');
ok(req('dono', 'uniforme/definir_papel', ['user_id' => $eu['usuario']['profile']['id'], 'papel' => 'secretaria'])[0] === 400, 'não tira a própria Direção');

echo $falhas ? "\n$falhas falha(s)\n" : "\nUniforme: todos os testes passaram\n";
exit($falhas ? 1 : 0);
